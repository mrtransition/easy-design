import { beforeEach, describe, expect, it } from 'vitest';
import { createChangePageDeviceCommand } from '../src/domain/commands/registry';
import { createLayer, createPage, createProjectFile, createTemplateProjectFile } from '../src/domain/factory';
import {
  ANCHOR_MARGIN,
  DEVICE_ARTBOARD,
  DEVICE_OF_ARTBOARD,
  DEVICE_ORDER,
  adaptLayer,
  adaptLayers,
  adaptPageToDevice,
  adaptProjectForDevice,
  deviceOfPage,
  nextArtboardForDevice,
} from '../src/domain/responsive';
import { validateProjectFile } from '../src/domain/schema';
import type { ArtboardSize } from '../src/domain/responsive';
import type { Layer, Page, ProjectFile } from '../src/domain/types';
import { useEditorStore } from '../src/store/editorStore';

const PHONE: ArtboardSize = { width: 375, height: 812 };
const PAD: ArtboardSize = { width: 768, height: 1024 };
const PC: ArtboardSize = { width: 1440, height: 900 };

function rect(x: number, y: number, width: number, height: number, extra: Partial<Layer> = {}): Layer {
  return { ...createLayer('rect'), x, y, width, height, ...extra };
}

describe('多端升级：设备体系与响应式适配（纯函数）', () => {
  it('设备常量：顺序 phone/pad/pc，默认画板 375×812 / 768×1024 / 1440×900', () => {
    expect(DEVICE_ORDER).toEqual(['phone', 'pad', 'pc']);
    expect(DEVICE_ARTBOARD).toEqual({
      phone: { width: 375, height: 812 },
      pad: { width: 768, height: 1024 },
      pc: { width: 1440, height: 900 },
    });
    expect(DEVICE_OF_ARTBOARD).toEqual({ mobile: 'phone', pad: 'pad', web: 'pc', admin: 'pc' });
    expect(ANCHOR_MARGIN).toBe(32);
  });

  it('deviceOfPage：优先页面自身 device，否则按项目画板类型 / 画板宽度推断', () => {
    const page = createPage('page', 'mobile');
    expect(deviceOfPage(page)).toBe('phone');
    expect(deviceOfPage(page, { artboardType: 'mobile' })).toBe('phone');
    expect(deviceOfPage({ ...page, device: 'pad' }, { artboardType: 'mobile' })).toBe('pad');
    expect(deviceOfPage({ ...page, device: undefined }, { artboardType: 'pad' })).toBe('pad');
    expect(deviceOfPage({ ...page, device: undefined }, { artboardType: 'web' })).toBe('pc');
    expect(deviceOfPage({ ...page, device: undefined }, { artboardType: 'admin' })).toBe('pc');
    // 无项目上下文时按画板宽度退化为推断
    expect(deviceOfPage({ ...page, device: undefined, artboard: PAD })).toBe('pad');
    expect(deviceOfPage({ ...page, device: undefined, artboard: PC })).toBe('pc');
  });

  it('nextArtboardForDevice：PC 页面保持既有尺寸，其余用目标设备默认画板', () => {
    const adminPage: Page = { ...createPage('page', 'admin'), device: 'pc', artboard: { width: 1280, height: 800 } };
    expect(nextArtboardForDevice(adminPage, { artboardType: 'admin' }, 'pc')).toEqual({ width: 1280, height: 800 });
    expect(nextArtboardForDevice(adminPage, { artboardType: 'admin' }, 'pad')).toEqual(PAD);
    const phonePage = createPage('page', 'mobile');
    expect(nextArtboardForDevice(phonePage, { artboardType: 'mobile' }, 'pc')).toEqual(PC);
    expect(nextArtboardForDevice(phonePage, { artboardType: 'mobile' }, 'pad')).toEqual(PAD);
  });

  it('横向规则 1：通栏图层（左右边距 ≤ 0.5）随新画板拉伸', () => {
    const bg = rect(0, 0, 375, 812);
    expect(adaptLayer(bg, PHONE, PAD)).toMatchObject({ x: 0, y: 0, width: 768, height: 1024 });
    expect(adaptLayer(bg, PHONE, PC)).toMatchObject({ x: 0, y: 0, width: 1440, height: 900 });

    const nav = rect(0, 0, 375, 44);
    expect(adaptLayer(nav, PHONE, PAD)).toMatchObject({ x: 0, y: 0, width: 768, height: 44 });

    // 带有轻微溢出的通栏：保留原有内缩/溢出差（395 + (768 - 375) = 788）
    const bleed = rect(-10, 0, 395, 40);
    expect(adaptLayer(bleed, PHONE, PAD)).toMatchObject({ x: -10, width: 788 });
  });

  it('横向规则 2：对称内容列保持宽度，在新画板中居中', () => {
    const button = rect(24, 368, 327, 46);
    expect(adaptLayer(button, PHONE, PAD)).toMatchObject({ x: Math.round((768 - 327) / 2), y: 368, width: 327, height: 46 });
    expect(adaptLayer(button, PHONE, PC)).toMatchObject({ x: Math.round((1440 - 327) / 2), width: 327 });
    // 反向（平板 → 手机）同样居中
    expect(adaptLayer({ ...button, x: Math.round((768 - 327) / 2) }, PAD, PHONE)).toMatchObject({ x: 24, width: 327 });
  });

  it('横向规则 3：右锚定图层保持右边距', () => {
    const fab = rect(315, 720, 44, 44); // 右边距 375 - 359 = 16
    const out = adaptLayer(fab, PHONE, PAD);
    expect(out.width).toBe(44);
    expect(PAD.width - (out.x + out.width)).toBe(16);
    expect(out.x).toBe(768 - 16 - 44);
  });

  it('横向规则 4：左锚定图层保持左边距与宽度', () => {
    const icon = rect(24, 100, 100, 24);
    expect(adaptLayer(icon, PHONE, PAD)).toMatchObject({ x: 24, width: 100 });
    expect(adaptLayer(icon, PHONE, PC)).toMatchObject({ x: 24, width: 100 });
  });

  it('横向规则 6：其余图层按新/旧宽度比例缩放位置与宽度', () => {
    const card = rect(60, 300, 100, 80); // 左边距 60，右边距 215 → 不贴边、不对称
    const toPad = adaptLayer(card, PHONE, PAD);
    expect(toPad.x).toBe(Math.round(60 * (768 / 375)));
    expect(toPad.width).toBe(Math.round(100 * (768 / 375)));
    expect(toPad.y).toBe(300);
    expect(toPad.height).toBe(80);
  });

  it('纵向规则：通高拉伸 / 底锚定保持底边距 / 超出底部时贴底上移', () => {
    // 通高侧栏：上下边距均为 0 → 高度随画板拉伸
    const rail = rect(0, 0, 60, 812);
    expect(adaptLayer(rail, PHONE, PAD)).toMatchObject({ x: 0, width: 60, y: 0, height: 1024 });

    // 底锚定：底边距 12
    const footer = rect(40, 770, 200, 30);
    const out = adaptLayer(footer, PHONE, PAD);
    expect(PAD.height - (out.y + out.height)).toBe(12);
    expect(out.y).toBe(1024 - 12 - 30);
    expect(out.height).toBe(30);

    // 其余：从平板（1024）缩到 PC（900），y 超出底部时贴底上移
    const low = rect(40, 930, 200, 30); // 底边距 64 > 32 → 不触发底锚定
    const toPc = adaptLayer(low, PAD, PC);
    expect(toPc.y).toBe(900 - 30);
    expect(toPc.height).toBe(30);

    // 底边距 ≤ 32 时优先按底锚定处理（保持底边距 24）
    const anchored = rect(40, 960, 200, 40);
    expect(adaptLayer(anchored, PAD, PC).y).toBe(900 - 24 - 40);
  });

  it('adaptLayers 不修改原对象；尺寸未变化时返回浅拷贝', () => {
    const layers = [rect(24, 368, 327, 46)];
    const snapshot = JSON.stringify(layers);
    const adapted = adaptLayers(layers, PHONE, PAD);
    expect(JSON.stringify(layers)).toBe(snapshot);
    expect(adapted[0]).not.toBe(layers[0]);
    expect(adapted[0].id).toBe(layers[0].id);

    const same = adaptLayers(layers, PHONE, PHONE);
    expect(same[0]).not.toBe(layers[0]);
    expect(same[0]).toEqual(layers[0]);
  });

  it('adaptPageToDevice：同设备原样（浅拷贝）；跨设备更新 device、artboard 与图层，原页面不变', () => {
    const page: Page = { ...createPage('page', 'mobile', { name: '登录页' }), layers: [rect(0, 0, 375, 812), rect(24, 368, 327, 46)] };
    const snapshot = JSON.stringify(page);

    const same = adaptPageToDevice(page, 'phone', { artboardType: 'mobile' });
    expect(same.device).toBe('phone');
    expect(same.artboard).toEqual(PHONE);
    expect(same.layers).toEqual(page.layers);
    expect(same.layers[0]).not.toBe(page.layers[0]);

    const pad = adaptPageToDevice(page, 'pad', { artboardType: 'mobile' });
    expect(pad.device).toBe('pad');
    expect(pad.artboard).toEqual(PAD);
    expect(pad.layers[0]).toMatchObject({ width: 768, height: 1024 });
    expect(pad.layers[1]).toMatchObject({ x: Math.round((768 - 327) / 2), width: 327 });
    expect(JSON.stringify(page)).toBe(snapshot);
  });

  it('adaptProjectForDevice：普通页面按目标设备重排，弹窗保持自身画板；原工程不变', () => {
    const file = createTemplateProjectFile('多端预览', 'mobile');
    const snapshot = JSON.stringify(file);
    const pad = adaptProjectForDevice(file, 'pad');
    for (const page of pad.project.pages) {
      expect(page.device).toBe('pad');
      if (page.kind === 'page') expect(page.artboard).toEqual(PAD);
    }
    const popup = pad.project.pages.find((p) => p.kind === 'popup')!;
    expect(popup.artboard).toEqual({ width: 320, height: 240 });
    expect(pad.project.pages.find((p) => p.kind === 'page')!.layers.find((l) => l.name === '页面背景')).toMatchObject({
      x: 0,
      width: 768,
      height: 1024,
    });
    expect(JSON.stringify(file)).toBe(snapshot);
    // 适配后的预览工程依然通过结构校验
    expect(validateProjectFile(pad).ok).toBe(true);
  });
});

describe('多端升级：页面设备切换命令（可一步撤销）', () => {
  let file: ProjectFile;

  beforeEach(() => {
    file = createTemplateProjectFile('设备切换', 'mobile');
    useEditorStore.getState().loadProject(file);
  });

  it('手机页面切换为平板：设备 / 画板 / 图层同步更新，一步撤销完整还原', () => {
    const page = useEditorStore.getState().projectFile!.project.pages[0];
    expect(page.device).toBe('phone');
    expect(page.artboard).toEqual(PHONE);

    useEditorStore.getState().dispatch(createChangePageDeviceCommand(page.id, 'pad', PAD));
    const after = useEditorStore.getState().projectFile!.project.pages[0];
    expect(after.device).toBe('pad');
    expect(after.artboard).toEqual(PAD);
    expect(after.layers.find((l) => l.name === '页面背景')).toMatchObject({ width: 768, height: 1024 });
    expect(after.layers.find((l) => l.name === '登录按钮')).toMatchObject({ width: 327, x: Math.round((768 - 327) / 2) });
    expect(after.layers.find((l) => l.name === '登录按钮')?.id).toBe(page.layers.find((l) => l.name === '登录按钮')?.id);
    expect(useEditorStore.getState().dirty).toBe(true);

    useEditorStore.getState().undo();
    const restored = useEditorStore.getState().projectFile!.project.pages[0];
    expect(restored.device).toBe('phone');
    expect(restored.artboard).toEqual(PHONE);
    expect(restored.layers).toEqual(page.layers);

    useEditorStore.getState().redo();
    expect(useEditorStore.getState().projectFile!.project.pages[0].device).toBe('pad');
  });

  it('页面设备切换只影响目标页面', () => {
    const pages = useEditorStore.getState().projectFile!.project.pages;
    useEditorStore.getState().dispatch(createChangePageDeviceCommand(pages[0].id, 'pc', PC));
    const next = useEditorStore.getState().projectFile!.project.pages;
    expect(next[0].device).toBe('pc');
    expect(next[0].artboard).toEqual(PC);
    expect(next[1].device).toBe('phone');
    expect(next[1].artboard).toEqual(PHONE);
  });

  it('PC 后台页面切换为 PC 时保持 1280×800，不触发重排', () => {
    const admin = createTemplateProjectFile('后台', 'admin');
    useEditorStore.getState().loadProject(admin);
    const page = useEditorStore.getState().projectFile!.project.pages[0];
    useEditorStore.getState().dispatch(createChangePageDeviceCommand(page.id, 'pc', { width: 1280, height: 800 }));
    const after = useEditorStore.getState().projectFile!.project.pages[0];
    expect(after.artboard).toEqual({ width: 1280, height: 800 });
    expect(after.layers).toEqual(page.layers);
  });

  it('新建空白项目（平板）可直接切到 PC 再预览适配', () => {
    const padFile = createProjectFile('平板空白', 'pad');
    expect(padFile.project.pages[0].device).toBe('pad');
    expect(padFile.project.pages[0].artboard).toEqual(PAD);
    expect(validateProjectFile(adaptProjectForDevice(padFile, 'pc')).ok).toBe(true);
  });
});