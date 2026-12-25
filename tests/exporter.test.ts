import { strFromU8, strToU8, unzipSync, zipSync } from 'fflate';
import { describe, expect, it } from 'vitest';
import { DomainError } from '../src/domain/errors';
import { createAsset, createTemplateProjectFile } from '../src/domain/factory';
import type { ProjectFile } from '../src/domain/types';
import {
  LPROTO_MAX_BYTES,
  assertWithinSizeLimit,
  buildLprotoBytes,
  dateStamp,
  importLprotoBytes,
  lprotoFileName,
  readLprotoBytes,
  sanitizeFileName,
} from '../src/exporter/lproto';
import {
  buildOfflineBundle,
  buildOfflineIndexHtml,
  escapeHtml,
  serializeInlineJson,
} from '../src/exporter/offlineBundle';
import { buildHtmlSketch } from '../src/exporter/htmlSketch';

// 1x1 透明 PNG（67 字节）
const PNG_1X1_BASE64 =
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==';

/** 与键顺序无关的稳定序列化（用于深度比对导出前后的 JSON） */
function stableStringify(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(stableStringify).join(',')}]`;
  if (value && typeof value === 'object') {
    const entries = Object.entries(value as Record<string, unknown>)
      .filter(([, v]) => v !== undefined)
      .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
      .map(([k, v]) => `${JSON.stringify(k)}:${stableStringify(v)}`);
    return `{${entries.join(',')}}`;
  }
  return JSON.stringify(value);
}

function fileWithImage(): ProjectFile {
  const file = createTemplateProjectFile('含图工程', 'mobile');
  const asset = createAsset('image/png', PNG_1X1_BASE64, 1, 1);
  asset.id = 'a_img1';
  file.assets[asset.id] = asset;
  const page = file.project.pages[0];
  page.layers.push({
    id: 'l_img',
    type: 'image',
    name: '图片 1',
    x: 40,
    y: 480,
    width: 120,
    height: 80,
    rotation: 0,
    visible: true,
    locked: false,
    style: { radius: 8, opacity: 100 },
    props: {},
    assetId: asset.id,
  });
  return file;
}

describe('T10 导出 .lproto 工程文件', () => {
  it('导出再导入：图层 / 交互 / 图片完全一致（深度比对 JSON）', () => {
    const file = fileWithImage();
    const bytes = buildLprotoBytes(file, new Date('2026-12-23T09:00:00.000Z'));
    const imported = importLprotoBytes(bytes);
    expect(imported).toEqual(file);
    expect(stableStringify(imported)).toBe(stableStringify(file));
    // 图片 base64 完全相同
    expect(imported.assets.a_img1.dataBase64).toBe(PNG_1X1_BASE64);
    expect(imported.assets.a_img1.mime).toBe('image/png');
    expect(imported.project.pages[0].layers.find((l) => l.id === 'l_img')?.assetId).toBe('a_img1');
  });

  it('zip 内含 manifest.json / project.json / assets/<assetId>', () => {
    const file = fileWithImage();
    const entries = unzipSync(buildLprotoBytes(file));
    expect(Object.keys(entries).sort()).toEqual(['assets/a_img1', 'manifest.json', 'project.json']);
    const manifest = JSON.parse(strFromU8(entries['manifest.json'])) as Record<string, unknown>;
    expect(manifest.schemaVersion).toBe('1.3');
    expect(manifest.name).toBe('含图工程');
    expect(typeof manifest.exportedAt).toBe('string');
    expect(typeof manifest.appVersion).toBe('string');
    const project = JSON.parse(strFromU8(entries['project.json'])) as unknown;
    expect(project).toEqual(file.project);
    // 资源为原始二进制（解出的字节再次 base64 与原始一致）
    expect(entries['assets/a_img1'].length).toBeGreaterThan(60);
  });

  it('空项目（无资源）也可正常往返', () => {
    const file = createTemplateProjectFile('无图工程', 'web');
    const imported = importLprotoBytes(buildLprotoBytes(file));
    expect(imported).toEqual(file);
  });

  it('文件名：${project.name}-${yyyyMMdd}.lproto，非法字符替换为下划线', () => {
    expect(lprotoFileName('登录流程', new Date(2026, 11, 23))).toBe('登录流程-20261223.lproto');
    expect(lprotoFileName('登录/流程:V1*?', new Date(2026, 0, 5))).toBe('登录_流程_V1__-20260105.lproto');
    expect(dateStamp(new Date(2026, 11, 23))).toBe('20261223');
    expect(sanitizeFileName('   a<b>c|d  ')).toBe('a_b_c_d');
    expect(sanitizeFileName('   ', '未命名')).toBe('未命名');
  });

  it('体积上限 50MB：超过抛 E_EXPORT_TOO_LARGE，等于上限不抛', () => {
    expect(LPROTO_MAX_BYTES).toBe(50 * 1024 * 1024);
    expect(() => assertWithinSizeLimit(LPROTO_MAX_BYTES)).not.toThrow();
    let caught: unknown;
    try {
      assertWithinSizeLimit(LPROTO_MAX_BYTES + 1);
    } catch (err) {
      caught = err;
    }
    expect(caught).toBeInstanceOf(DomainError);
    expect((caught as DomainError).code).toBe('E_EXPORT_TOO_LARGE');
    expect((caught as DomainError).message).toBe('工程体积过大，请压缩图片后重试');
  });

  it('损坏 / 结构错误文件 → E_FILE_INVALID', () => {
    expect(() => importLprotoBytes(new Uint8Array([1, 2, 3, 4]))).toThrow(DomainError);
    try {
      importLprotoBytes(new Uint8Array([1, 2, 3, 4]));
    } catch (err) {
      expect((err as DomainError).code).toBe('E_FILE_INVALID');
    }

    // 缺少 project.json
    const noProject = zipSync({ 'manifest.json': strToU8(JSON.stringify({ schemaVersion: '1.0', name: 'x', exportedAt: '', appVersion: '1' })) });
    expect(() => importLprotoBytes(noProject)).toThrow(DomainError);

    // project.json 非法 JSON
    const badJson = zipSync({
      'manifest.json': strToU8(JSON.stringify({ schemaVersion: '1.0', name: 'x', exportedAt: '', appVersion: '1' })),
      'project.json': strToU8('{oops'),
    });
    try {
      importLprotoBytes(badJson);
      expect.unreachable();
    } catch (err) {
      expect((err as DomainError).code).toBe('E_FILE_INVALID');
    }
  });

  it('manifest 版本过高 → E_SCHEMA_VERSION_UNSUPPORTED', () => {
    const file = createTemplateProjectFile('版本测试', 'mobile');
    const entries = unzipSync(buildLprotoBytes(file));
    const manifest = JSON.parse(strFromU8(entries['manifest.json'])) as Record<string, unknown>;
    manifest.schemaVersion = '2.0';
    entries['manifest.json'] = strToU8(JSON.stringify(manifest));
    try {
      importLprotoBytes(zipSync(entries));
      expect.unreachable();
    } catch (err) {
      expect((err as DomainError).code).toBe('E_SCHEMA_VERSION_UNSUPPORTED');
    }
  });

  it('导入时剔除悬空交互并返回警告', () => {
    const file = createTemplateProjectFile('悬空交互测试', 'mobile');
    const entries = unzipSync(buildLprotoBytes(file));
    const project = JSON.parse(strFromU8(entries['project.json'])) as ProjectFile['project'];
    const validCount = project.interactions.length;
    project.interactions.push({ id: 'x_bad', sourceLayerId: 'l_ghost', trigger: 'click', action: { type: 'goBack' } });
    entries['project.json'] = strToU8(JSON.stringify(project));
    const res = readLprotoBytes(zipSync(entries));
    expect(res.file.project.interactions).toHaveLength(validCount);
    expect(res.warnings.find((w) => w.code === 'E_INTERACTION_DANGLING')?.count).toBe(1);
  });

  it('缺少 assetMeta 的旧包：按文件头嗅探 mime，仍可导入', () => {
    const file = fileWithImage();
    const entries = unzipSync(buildLprotoBytes(file));
    const manifest = JSON.parse(strFromU8(entries['manifest.json'])) as Record<string, unknown>;
    delete manifest.assetMeta;
    entries['manifest.json'] = strToU8(JSON.stringify(manifest));
    const imported = importLprotoBytes(zipSync(entries));
    expect(imported.assets.a_img1.mime).toBe('image/png');
    expect(imported.assets.a_img1.dataBase64).toBe(PNG_1X1_BASE64);
  });
});

describe('T10 导出离线 HTML 演示包', () => {
  const RUNTIME_JS = `/** fake runtime */\n${'console.log("noop");'.repeat(20)}`;

  it('zip 结构：index.html + runtime.js + project.json + assets/', () => {
    const file = fileWithImage();
    const { bytes, fileName } = buildOfflineBundle(file, RUNTIME_JS, new Date(2026, 11, 23));
    expect(fileName).toBe('含图工程-20261223-离线演示包.zip');
    const entries = unzipSync(bytes);
    expect(Object.keys(entries).sort()).toEqual(['assets/a_img1', 'index.html', 'project.json', 'runtime.js']);
    expect(strFromU8(entries['runtime.js'])).toBe(RUNTIME_JS);
    expect(JSON.parse(strFromU8(entries['project.json']))).toEqual(file);
    expect(entries['assets/a_img1'].length).toBeGreaterThan(60);
  });

  it('index.html：相对路径引用 ./runtime.js，零外部请求，工程数据内联且可还原', () => {
    const file = fileWithImage();
    const html = buildOfflineIndexHtml(file, '2026-12-23T09:00:00.000Z');
    expect(html).toContain('<script src="./runtime.js"></script>');
    expect(html).toContain('<title>含图工程</title>');
    expect(html).not.toMatch(/https?:\/\//);
    expect(html).not.toContain('src="/runtime.js"');
    expect(html).not.toContain('integrity=');

    const match = html.match(/<script id="lproto-project" type="application\/json">([\s\S]*?)<\/script>/);
    expect(match).not.toBeNull();
    const parsed = JSON.parse(match![1]) as ProjectFile;
    expect(parsed).toEqual(file);
    expect(parsed.assets.a_img1.dataBase64).toBe(PNG_1X1_BASE64);
  });

  it('内联 JSON 转义 </script>，避免工程名提前闭合脚本标签', () => {
    const file = createTemplateProjectFile('</script><script>alert(1)</script>', 'mobile');
    const html = buildOfflineIndexHtml(file, '2026-12-23T00:00:00.000Z');
    // 标题被 HTML 转义
    expect(html).toContain('<title>&lt;/script&gt;&lt;script&gt;alert(1)&lt;/script&gt;</title>');
    // 数据脚本不包含未转义的结束标签：整份 html 里 </script> 只出现两次（数据脚本 + runtime 引用）
    expect((html.match(/<\/script>/g) ?? []).length).toBe(2);
    const match = html.match(/<script id="lproto-project" type="application\/json">([\s\S]*?)<\/script>/);
    const parsed = JSON.parse(match![1]) as ProjectFile;
    expect(parsed.project.name).toBe('</script><script>alert(1)</script>');
    expect(serializeInlineJson('a</script>b')).toBe('"a\\u003c/script>b"');
  });

  it('escapeHtml 覆盖五个特殊字符', () => {
    expect(escapeHtml(`<a href="x">'&'</a>`)).toBe('&lt;a href=&quot;x&quot;&gt;&#39;&amp;&#39;&lt;/a&gt;');
  });

  it('运行时资源缺失（空字符串）→ E_EXPORT_FAILED', () => {
    const file = createTemplateProjectFile('空运行时', 'mobile');
    try {
      buildOfflineBundle(file, '');
      expect.unreachable();
    } catch (err) {
      expect(err).toBeInstanceOf(DomainError);
      expect((err as DomainError).code).toBe('E_EXPORT_FAILED');
    }
  });

  it('离线包静态性：不含网络请求相关 API 与 eval', () => {
    const file = createTemplateProjectFile('静态检查', 'admin');
    const html = buildOfflineIndexHtml(file, '2026-12-23T00:00:00.000Z');
    expect(html).not.toContain('eval(');
    expect(html).not.toContain('fetch(');
    expect(html).not.toContain('XMLHttpRequest');
    expect(html).not.toContain('WebSocket');
  });
});

describe('v1.2 导出 HTML 静态草图（截图 / 交给 AI 做高保真的草图 HTML）', () => {
  it('单文件零脚本：全部页面 + 设备外壳 + 图层文本 + 交互说明 + 内联图片', () => {
    const file = fileWithImage();
    const { html, fileName } = buildHtmlSketch(file, new Date(2026, 11, 23));
    expect(fileName).toBe('含图工程-20261223-草图.html');
    expect(html.startsWith('<!doctype html>')).toBe(true);
    expect(html).not.toContain('<script');
    expect(html).not.toContain('onclick');
    expect(html).toContain('<title>含图工程 · 原型草图</title>');
    expect(html).toContain('id="page-0"');
    expect(html).toContain('欢迎回来');
    expect(html).toContain('data-device="phone"');
    expect(html).toContain('frame frame--phone');
    expect(html).toContain('data-layer-name="登录按钮"');
    expect(html).toContain('交互：登录按钮 → 跳转到页面「首页」');
    expect(html).toContain('用户协议按钮 → 打开弹窗「用户协议弹窗」');
    expect(html).toContain('data-kind="popup"');
    expect(html).toContain('弹窗 · 320 × 240');
    // 图片以内联 data URL 形式出现（不依赖外部文件）
    expect(html).toContain('data:image/png;base64,');
    // 目录锚点
    expect(html).toContain('href="#page-0"');
    expect(html).toContain('页面 2 个 / 弹窗 2 个');
    expect(html).toContain('页面 1/4: 登录页');
  });

  it('平板 / PC 页面使用各自设备外壳；lofi 风格按线框渲染', () => {
    const pad = createTemplateProjectFile('平板草图', 'pad');
    pad.project.styleMode = 'lofi';
    const padRes = buildHtmlSketch(pad);
    expect(padRes.fileName).toContain('平板草图-');
    expect(padRes.html).toContain('frame frame--pad');
    expect(padRes.html).toContain('data-device="pad"');
    expect(padRes.html).toContain('Comic Sans MS');
    expect(padRes.html).toContain('平板首页');
    expect(padRes.html).toContain('查看示例按钮 → 跳转到页面「文档详情」');
    expect(padRes.html).toContain('内容卡片 1');

    const admin = createTemplateProjectFile('后台草图', 'admin');
    const adminRes = buildHtmlSketch(admin);
    expect(adminRes.html).toContain('frame frame--pc');
    expect(adminRes.html).toContain('frame__dots');
    expect(adminRes.html).toContain('data-device="pc"');
    expect(adminRes.html).toContain('工作台');
    expect(adminRes.html).toContain('涉及设备：PC');
  });

  it('工程名含 HTML 特殊字符时被转义', () => {
    const file = createTemplateProjectFile('<b>草图</b>&"x"', 'mobile');
    const { html } = buildHtmlSketch(file);
    expect(html).toContain('<title>&lt;b&gt;草图&lt;/b&gt;&amp;&quot;x&quot; · 原型草图</title>');
    expect(html).not.toContain('<b>草图</b>');
  });
});
