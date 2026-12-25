import { describe, expect, it } from 'vitest';
import { COMPONENT_CATALOG } from '../src/components/catalog';
import {
  createLayer,
  createPage,
  createProjectFile,
  createTemplateProjectFile,
} from '../src/domain/factory';
import { migrate } from '../src/domain/migration';
import { isInteractionTargetValid, parseProjectJson, validateProjectFile } from '../src/domain/schema';
import type { Layer, LayerStyle, ProjectFile } from '../src/domain/types';

function mobileTemplate(): ProjectFile {
  return createTemplateProjectFile('登录流程', 'mobile');
}

function clone<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

describe('T02 领域模型与校验', () => {
  it('合法示例通过校验', () => {
    const result = validateProjectFile(mobileTemplate());
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.warnings).toEqual([]);
      expect(result.file.schemaVersion).toBe('1.2');
      expect(result.file.project.pages.length).toBeGreaterThanOrEqual(3);
    }
  });

  it('四种画板模板（手机 / 平板 / PC 网页 / PC 后台）都能通过校验，且交互全部指向合法目标', () => {
    const expected: Record<string, { w: number; h: number; device: string }> = {
      mobile: { w: 375, h: 812, device: 'phone' },
      pad: { w: 768, h: 1024, device: 'pad' },
      web: { w: 1440, h: 900, device: 'pc' },
      admin: { w: 1280, h: 800, device: 'pc' },
    };
    for (const type of ['mobile', 'pad', 'web', 'admin'] as const) {
      const file = createTemplateProjectFile(`${type} 模板`, type);
      const result = validateProjectFile(file);
      expect(result.ok).toBe(true);
      if (!result.ok) continue;
      expect(result.warnings).toEqual([]);
      expect(result.file.project.interactions.length).toBeGreaterThan(0);
      const first = result.file.project.pages[0];
      expect(first.artboard.width).toBe(expected[type].w);
      expect(first.artboard.height).toBe(expected[type].h);
      expect(first.device).toBe(expected[type].device);
      expect(result.file.project.pages.every((p) => p.device === expected[type].device)).toBe(true);
      const layerIds = new Set(result.file.project.pages.flatMap((p) => p.layers.map((l) => l.id)));
      for (const it of result.file.project.interactions) {
        expect(layerIds.has(it.sourceLayerId)).toBe(true);
        expect(isInteractionTargetValid(result.file.project.pages, it.action)).toBe(true);
      }
      // 每个普通页面/弹窗都能被访问到：模板必须包含 gotoPage、openPopup、closePopup、goBack 四类动作
      const types = new Set(result.file.project.interactions.map((i) => i.action.type));
      expect(types.has('gotoPage')).toBe(true);
      expect(types.has('openPopup')).toBe(true);
      expect(types.has('goBack')).toBe(true);
      expect(types.has('closePopup')).toBe(true);
    }
  });

  it('删掉 pages → E_FILE_INVALID', () => {
    const raw = clone(mobileTemplate()) as unknown as { project: Record<string, unknown> };
    delete raw.project.pages;
    const result = validateProjectFile(raw);
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.code).toBe('E_FILE_INVALID');
  });

  it('pages 为空数组 → E_FILE_INVALID', () => {
    const raw = clone(mobileTemplate());
    raw.project.pages = [];
    const result = validateProjectFile(raw);
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.code).toBe('E_FILE_INVALID');
  });

  it('版本改为 2.0 → E_SCHEMA_VERSION_UNSUPPORTED', () => {
    const raw = clone(mobileTemplate()) as unknown as { schemaVersion: string };
    raw.schemaVersion = '2.0';
    const result = validateProjectFile(raw);
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.code).toBe('E_SCHEMA_VERSION_UNSUPPORTED');
  });

  it('缺少 schemaVersion → E_FILE_INVALID', () => {
    const raw = clone(mobileTemplate()) as unknown as Record<string, unknown>;
    delete raw.schemaVersion;
    const result = validateProjectFile(raw);
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.code).toBe('E_FILE_INVALID');
  });

  it('悬空交互被剔除且返回警告（source 不存在 / 目标类型不匹配 / 目标不存在）', () => {
    const raw = clone(mobileTemplate());
    const boundSources = new Set(raw.project.interactions.map((i) => i.sourceLayerId));
    const freeLayer = raw.project.pages[0].layers.find((l) => !boundSources.has(l.id));
    expect(freeLayer).toBeDefined();
    const normalPage = raw.project.pages.find((p) => p.kind === 'page');
    expect(normalPage).toBeDefined();

    raw.project.interactions.push(
      { id: 'x_bad_source', sourceLayerId: 'l_missing', trigger: 'click', action: { type: 'goBack' } },
      {
        id: 'x_bad_target_type',
        sourceLayerId: freeLayer!.id,
        trigger: 'click',
        action: { type: 'openPopup', targetPageId: normalPage!.id },
      },
      {
        id: 'x_bad_target_missing',
        sourceLayerId: freeLayer!.id,
        trigger: 'click',
        action: { type: 'gotoPage', targetPageId: 'p_missing' },
      },
    );
    const validCount = mobileTemplate().project.interactions.length;
    const result = validateProjectFile(raw);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.file.project.interactions).toHaveLength(validCount);
    expect(result.file.project.interactions.some((i) => i.id.startsWith('x_bad'))).toBe(false);
    const warning = result.warnings.find((w) => w.code === 'E_INTERACTION_DANGLING');
    expect(warning).toBeDefined();
    expect(warning?.count).toBe(3);
    expect(warning?.message).toBe('已自动移除无效交互（3 条）');
  });

  it('同一图层重复交互时后者覆盖（sourceLayerId 唯一）', () => {
    const raw = clone(mobileTemplate());
    const page = raw.project.pages[0];
    const target = page.layers[0];
    raw.project.interactions = raw.project.interactions.filter((i) => i.sourceLayerId !== target.id);
    raw.project.interactions.push(
      { id: 'x_first', sourceLayerId: target.id, trigger: 'click', action: { type: 'goBack' } },
      { id: 'x_second', sourceLayerId: target.id, trigger: 'click', action: { type: 'goBack' } },
    );
    const result = validateProjectFile(raw);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    const kept = result.file.project.interactions.filter((i) => i.sourceLayerId === target.id);
    expect(kept).toHaveLength(1);
    expect(kept[0].id).toBe('x_second');
  });

  it('301 个图层 → E_LAYER_LIMIT', () => {
    const raw = createProjectFile('超限', 'mobile');
    const layer: Layer = createLayer('rect');
    raw.project.pages[0].layers = Array.from({ length: 301 }, () => ({ ...clone(layer), id: `l_${Math.random().toString(36).slice(2)}` }));
    const result = validateProjectFile(raw);
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.code).toBe('E_LAYER_LIMIT');
  });

  it('300 个图层仍可通过校验', () => {
    const raw = createProjectFile('临界', 'mobile');
    const layer = createLayer('rect');
    raw.project.pages[0].layers = Array.from({ length: 300 }, () => ({ ...clone(layer), id: `l_${Math.random().toString(36).slice(2)}` }));
    const result = validateProjectFile(raw);
    expect(result.ok).toBe(true);
  });

  it('图片资源缺失返回 E_ASSET_MISSING 警告但不阻断打开', () => {
    const raw = createProjectFile('图片', 'mobile');
    raw.project.pages[0].layers.push(createLayer('image', { assetId: 'a_missing' }));
    const result = validateProjectFile(raw);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.warnings.find((w) => w.code === 'E_ASSET_MISSING')?.message).toBe('图片资源丢失，已显示占位');
    expect(result.file.project.pages[0].layers[0].assetId).toBe('a_missing');
  });

  it('几何非法（宽为 0 / x 非有限数）→ E_FILE_INVALID', () => {
    const zero = clone(mobileTemplate());
    zero.project.pages[0].layers[0].width = 0;
    const r1 = validateProjectFile(zero);
    expect(r1.ok).toBe(false);
    if (!r1.ok) expect(r1.code).toBe('E_FILE_INVALID');

    const nan = clone(mobileTemplate());
    nan.project.pages[0].layers[0].x = Number.NaN;
    const r2 = validateProjectFile(nan);
    expect(r2.ok).toBe(false);
    if (!r2.ok) expect(r2.code).toBe('E_FILE_INVALID');
  });

  it('parseProjectJson：非法 JSON → E_FILE_INVALID；合法文本通过', () => {
    const bad = parseProjectJson('{ not json');
    expect(bad.ok).toBe(false);
    if (!bad.ok) expect(bad.code).toBe('E_FILE_INVALID');

    const good = parseProjectJson(JSON.stringify(mobileTemplate()));
    expect(good.ok).toBe(true);
  });

  it('migration：当前版本 1.2 原样返回；1.0 旧工程迁移到 1.2 并按项目画板补齐页面 device', () => {
    const file = mobileTemplate();
    const migrated = migrate(clone(file));
    expect(migrated.schemaVersion).toBe('1.2');
    expect(migrated.project.id).toBe(file.project.id);

    // 构造一份 1.0 旧工程（无页面 device 字段，schemaVersion = 1.0）
    const legacy = clone(file) as unknown as { schemaVersion: string; project: { pages: Record<string, unknown>[] } };
    legacy.schemaVersion = '1.0';
    for (const page of legacy.project.pages) delete page.device;
    const legacyResult = validateProjectFile(legacy);
    expect(legacyResult.ok).toBe(true);
    if (legacyResult.ok) {
      expect(legacyResult.file.schemaVersion).toBe('1.2');
      expect(legacyResult.file.project.pages.every((p) => p.device === 'phone')).toBe(true);
      expect(legacyResult.warnings).toEqual([]);
    }

    // web 旧工程的页面补齐为 pc 设备
    const legacyWeb = clone(createTemplateProjectFile('旧网页', 'web')) as unknown as {
      schemaVersion: string;
      project: { pages: Record<string, unknown>[] };
    };
    legacyWeb.schemaVersion = '1.0';
    for (const page of legacyWeb.project.pages) delete page.device;
    const webResult = validateProjectFile(legacyWeb);
    expect(webResult.ok).toBe(true);
    if (webResult.ok) expect(webResult.file.project.pages.every((p) => p.device === 'pc')).toBe(true);
  });

  it('平板模板：页面设备为 pad、画板 768×1024，含两列卡片与四类交互', () => {
    const file = createTemplateProjectFile('平板模板', 'pad');
    expect(file.project.artboardType).toBe('pad');
    const home = file.project.pages.find((p) => p.name === '平板首页')!;
    expect(home.device).toBe('pad');
    expect(home.artboard).toEqual({ width: 768, height: 1024 });
    const cards = home.layers.filter((l) => l.name.startsWith('内容卡片'));
    expect(cards).toHaveLength(4);
    // 两列布局（同一行的卡片 y 相同，左右 x 不同）
    expect(cards[0].x).not.toBe(cards[1].x);
    expect(cards[0].y).toBe(cards[1].y);
    const popup = file.project.pages.find((p) => p.kind === 'popup')!;
    expect(popup.artboard).toEqual({ width: 440, height: 320 });
  });

  it('factory：createLayer 从 catalog 取默认尺寸 / 样式 / 专有属性', () => {
    const button = createLayer('button');
    expect(button.type).toBe('button');
    expect(button.id.startsWith('l_')).toBe(true);
    expect(button.width).toBe(COMPONENT_CATALOG.button.defaultSize.width);
    expect(button.height).toBe(40);
    expect(button.style.fill).toBe('#1677FF');
    expect(button.style.text).toBe('按钮');
    expect(button.name).toBe('按钮 1');
    expect(button.rotation).toBe(0);
    expect(button.visible).toBe(true);
    expect(button.locked).toBe(false);

    const list = createLayer('list', { seq: 2, x: 10, y: 20 });
    expect(list.name).toBe('列表 2');
    expect(list.width).toBe(320);
    expect(list.height).toBe(240);
    expect(list.props).toEqual({ itemCount: 4, itemHeight: 44, showDivider: true });
    expect(list.x).toBe(10);
    expect(list.y).toBe(20);

    const icon = createLayer('icon');
    expect(icon.props.name).toBe('star');
    expect(icon.width).toBe(24);
    expect(icon.height).toBe(24);
    expect(icon.style.color).toBe('#4E5969');

    const image = createLayer('image');
    expect(image.assetId).toBeUndefined();
    expect(image.width).toBe(200);
    expect(image.height).toBe(120);
  });

  it('factory：9 类组件的默认尺寸与 7.1 表必填 style 一致', () => {
    const required: Record<string, (keyof LayerStyle)[]> = {
      rect: ['fill', 'radius', 'opacity'],
      text: ['text', 'fontSize', 'color', 'textAlign'],
      button: ['fill', 'radius', 'text', 'fontSize', 'color', 'textAlign'],
      input: ['fill', 'stroke', 'strokeWidth', 'radius', 'placeholder', 'fontSize'],
      image: ['radius'],
      list: ['fill', 'stroke', 'radius'],
      navbar: ['fill', 'text', 'color', 'fontSize'],
      card: ['fill', 'radius', 'stroke', 'strokeWidth'],
      icon: ['color'],
    };
    const types = ['rect', 'text', 'button', 'input', 'image', 'list', 'navbar', 'card', 'icon'] as const;
    for (const type of types) {
      const meta = COMPONENT_CATALOG[type];
      expect(meta.type).toBe(type);
      expect(meta.label.length).toBeGreaterThan(0);
      const layer = createLayer(type);
      expect(layer.width).toBe(meta.defaultSize.width);
      expect(layer.height).toBe(meta.defaultSize.height);
      for (const key of required[type]) {
        expect(layer.style[key], `${type}.style.${key}`).not.toBeUndefined();
        expect(meta.styleKeys).toContain(key);
      }
      // 专有 props 默认值也与 catalog 一致
      expect(layer.props).toEqual(meta.defaultProps);
    }
  });

  it('factory：createPage 弹窗默认尺寸、设备默认值随画板类型', () => {
    const popup = createPage('popup', 'mobile', { name: '弹窗' });
    expect(popup.kind).toBe('popup');
    expect(popup.artboard).toEqual({ width: 320, height: 240 });
    expect(popup.id.startsWith('p_')).toBe(true);
    expect(popup.device).toBe('phone');
    const web = createPage('page', 'web');
    expect(web.artboard).toEqual({ width: 1440, height: 900 });
    expect(web.device).toBe('pc');
    const pad = createPage('page', 'pad');
    expect(pad.artboard).toEqual({ width: 768, height: 1024 });
    expect(pad.device).toBe('pad');
    expect(createPage('page', 'admin').device).toBe('pc');
  });

  it('factory：空白项目通过校验且只有一页', () => {
    const file = createProjectFile('空白项目', 'admin');
    const result = validateProjectFile(file);
    expect(result.ok).toBe(true);
    expect(file.project.pages).toHaveLength(1);
    expect(file.project.pages[0].artboard).toEqual({ width: 1280, height: 800 });
  });
});
