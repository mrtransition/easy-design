import { fireEvent, render } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { LayerView } from '../src/canvas/LayerView';
import { createAsset, createLayer, createTemplateProjectFile } from '../src/domain/factory';
import type { Layer, LayerType } from '../src/domain/types';
import { PreviewApp } from '../src/runtime/PreviewApp';
import { PreviewOverlay } from '../src/runtime/PreviewOverlay';

const PNG_1X1_BASE64 =
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==';

const ALL_TYPES: LayerType[] = ['rect', 'text', 'button', 'input', 'image', 'list', 'navbar', 'card', 'icon'];

describe('T05 组件渲染（LayerView + 9 类渲染器）', () => {
  it('9 类组件全部可正确渲染', () => {
    for (const type of ALL_TYPES) {
      const layer = createLayer(type);
      const { container, unmount } = render(<LayerView layer={layer} styleMode="hifi" assets={{}} />);
      const root = container.querySelector('[data-layer-id]') as HTMLElement;
      expect(root, `type=${type}`).not.toBeNull();
      expect(root.dataset.layerType).toBe(type);
      const inner = root.firstElementChild as HTMLElement;

      switch (type) {
        case 'rect':
          expect(inner.style.backgroundColor).toBe('rgb(217, 217, 217)');
          break;
        case 'text':
          expect(root.textContent).toBe('文本');
          break;
        case 'button':
          expect(root.textContent).toBe('按钮');
          expect(inner.style.backgroundColor).toBe('rgb(22, 119, 255)');
          expect(inner.style.borderRadius).toBe('6px');
          break;
        case 'input':
          expect(root.textContent).toBe('请输入内容');
          break;
        case 'image':
          expect(root.textContent).toContain('图片占位');
          break;
        case 'list':
          // 默认 itemCount = 4：根容器 4 个列表项
          expect(inner.children.length).toBe(4);
          break;
        case 'navbar':
          expect(root.textContent).toContain('标题');
          expect(root.querySelector('svg')).not.toBeNull();
          break;
        case 'card':
          expect(inner.style.boxShadow).not.toBe('none');
          break;
        case 'icon':
          expect(root.querySelector('svg')).not.toBeNull();
          expect(root.querySelectorAll('path').length).toBeGreaterThan(0);
          break;
      }
      unmount();
    }
  });

  it('图层为绝对定位 + translate(x, y)，宽高由 layer 决定，透明度应用到外层', () => {
    const layer = createLayer('rect', { x: 12, y: 34, width: 100, height: 50, style: { opacity: 50 } });
    const { container } = render(<LayerView layer={layer} styleMode="hifi" />);
    const root = container.querySelector('[data-layer-id]') as HTMLElement;
    expect(root.style.position).toBe('absolute');
    expect(root.style.transform).toBe('translate(12px, 34px)');
    expect(root.style.width).toBe('100px');
    expect(root.style.height).toBe('50px');
    expect(root.style.opacity).toBe('0.5');
  });

  it('列表 props：itemCount 生效并夹取到 3–10', () => {
    const six = createLayer('list', { props: { itemCount: 6 } });
    const r1 = render(<LayerView layer={six} styleMode="hifi" />);
    expect(((r1.container.querySelector('[data-layer-id]') as HTMLElement).firstElementChild as HTMLElement).children.length).toBe(6);
    r1.unmount();

    const tooMany = createLayer('list', { props: { itemCount: 99 } });
    const r2 = render(<LayerView layer={tooMany} styleMode="hifi" />);
    expect(((r2.container.querySelector('[data-layer-id]') as HTMLElement).firstElementChild as HTMLElement).children.length).toBe(10);
  });

  it('图片：有资源时渲染 dataURL（object-fit: cover），资源缺失时渲染灰底占位', () => {
    const asset = createAsset('image/png', PNG_1X1_BASE64, 1, 1);
    const layer = createLayer('image', { assetId: asset.id });
    const r1 = render(<LayerView layer={layer} styleMode="hifi" assets={{ [asset.id]: asset }} />);
    const img = r1.container.querySelector('img') as HTMLImageElement;
    expect(img).not.toBeNull();
    expect(img.getAttribute('src')).toBe(`data:image/png;base64,${PNG_1X1_BASE64}`);
    expect(img.style.objectFit).toBe('cover');
    r1.unmount();

    const r2 = render(<LayerView layer={layer} styleMode="hifi" assets={{}} />);
    expect(r2.container.querySelector('img')).toBeNull();
    expect(r2.container.querySelector('[data-layer-id]')?.textContent).toContain('图片占位');
  });

  it('lofi 切换只改渲染不改数据：JSON 前后一致，样式变手绘线框', () => {
    const button = createLayer('button', { seq: 1 });
    const before = JSON.stringify(button);
    const { container, rerender } = render(<LayerView layer={button} styleMode="hifi" />);
    const hifi = (container.querySelector('[data-layer-id]') as HTMLElement).firstElementChild as HTMLElement;
    expect(hifi.style.backgroundColor).toBe('rgb(22, 119, 255)');
    expect(hifi.style.borderRadius).toBe('6px');
    expect(hifi.style.fontFamily).not.toContain('Comic Sans MS');

    rerender(<LayerView layer={button} styleMode="lofi" />);
    const lofi = (container.querySelector('[data-layer-id]') as HTMLElement).firstElementChild as HTMLElement;
    // 填充 → #FFFFFF、圆角归零、描边 1.5px #333、字体 Comic Sans MS
    expect(lofi.style.backgroundColor).toBe('rgb(255, 255, 255)');
    expect(parseFloat(lofi.style.borderRadius || '0')).toBe(0);
    expect(lofi.style.border).toContain('solid');
    expect(lofi.style.border).toContain('1.5px');
    expect(lofi.style.fontFamily).toContain('Comic Sans MS');
    expect(lofi.style.fontFamily).toContain('cursive');
    // 数据未被修改
    expect(JSON.stringify(button)).toBe(before);

    // 高保真 → 线框 → 高保真 往返，数据仍一致
    rerender(<LayerView layer={button} styleMode="hifi" />);
    expect(JSON.stringify(button)).toBe(before);
    expect((container.querySelector('[data-layer-id]') as HTMLElement).firstElementChild?.getAttribute('style')).toContain(
      'rgb(22, 119, 255)',
    );
  });

  it('lofi 文本使用手绘字体与墨色', () => {
    const text = createLayer('text');
    const { container } = render(<LayerView layer={text} styleMode="lofi" />);
    const inner = (container.querySelector('[data-layer-id]') as HTMLElement).firstElementChild as HTMLElement;
    expect(inner.style.fontFamily).toContain('Comic Sans MS');
    expect(inner.style.color).toBe('rgb(51, 51, 51)');
  });
});

// ---------------------------------------------------------------------------

function clickLayer(container: HTMLElement, layer: Layer): void {
  const el = container.querySelector(`[data-layer-id="${layer.id}"]`);
  if (!el) throw new Error(`图层未渲染：${layer.name}`);
  fireEvent.click(el, { clientX: layer.x + layer.width / 2, clientY: layer.y + layer.height / 2 });
}

function byName(layers: Layer[], name: string): Layer {
  const layer = layers.find((l) => l.name === name);
  if (!layer) throw new Error(`找不到图层：${name}`);
  return layer;
}

function pageId(container: HTMLElement): string | null {
  return container.querySelector('[data-testid="lp-page"]')?.getAttribute('data-page-id') ?? null;
}

describe('T09 预览运行时（PreviewApp）', () => {
  const file = createTemplateProjectFile('预览测试', 'mobile');
  const login = file.project.pages.find((p) => p.name === '登录页')!;
  const home = file.project.pages.find((p) => p.name === '首页')!;
  const tip = file.project.pages.find((p) => p.name === '提示弹窗')!;

  it('首屏渲染登录页，mobile 显示手机外壳（375×812 画板）', () => {
    const { container } = render(<PreviewApp file={file} />);
    expect(pageId(container)).toBe(login.id);
    const frame = container.querySelector('[data-testid="lp-frame"]') as HTMLElement;
    expect(frame.className).toContain('lp-device');
    expect(frame.style.width).toBe(`${375 + 24}px`);
    expect(frame.style.height).toBe(`${812 + 24}px`);
    expect(container.querySelector('.lp-notch')).not.toBeNull();
    // 只渲染当前页图层
    expect(container.querySelector(`[data-layer-id="${byName(home.layers, '打开弹窗按钮').id}"]`)).toBeNull();
  });

  it('点击登录按钮 → 跳转到首页；首页点返回按钮 → goBack 回到登录页', () => {
    const { container } = render(<PreviewApp file={file} />);
    clickLayer(container, byName(login.layers, '登录按钮'));
    expect(pageId(container)).toBe(home.id);

    // 首页的返回按钮（goBack）
    clickLayer(container, byName(home.layers, '返回按钮'));
    expect(pageId(container)).toBe(login.id);

    // 再次登录后点导航栏（goBack）也能返回
    clickLayer(container, byName(login.layers, '登录按钮'));
    clickLayer(container, byName(home.layers, '导航栏'));
    expect(pageId(container)).toBe(login.id);
  });

  it('点击非交互区域 / 非交互图层不触发任何动作', () => {
    const { container } = render(<PreviewApp file={file} />);
    const page = container.querySelector('[data-testid="lp-page"]') as HTMLElement;
    fireEvent.click(page, { clientX: 2, clientY: 2 });
    expect(pageId(container)).toBe(login.id);
    // 标题文字无交互
    clickLayer(container, byName(login.layers, '标题'));
    expect(pageId(container)).toBe(login.id);
    expect(container.querySelector('[data-testid="lp-popup-root"]')).toBeNull();
  });

  it('打开弹窗 → 点击遮罩关闭；再打开 → 点弹窗内按钮关闭', () => {
    const { container } = render(<PreviewApp file={file} />);
    clickLayer(container, byName(login.layers, '登录按钮'));
    expect(pageId(container)).toBe(home.id);

    // 打开提示弹窗
    clickLayer(container, byName(home.layers, '打开弹窗按钮'));
    const popupRoot = container.querySelector('[data-testid="lp-popup-root"]') as HTMLElement;
    expect(popupRoot).not.toBeNull();
    expect(popupRoot.getAttribute('data-popup-id')).toBe(tip.id);
    // 弹窗画板尺寸生效
    const popupBox = container.querySelector('[data-testid="lp-popup"]') as HTMLElement;
    expect(popupBox.style.width).toBe('320px');
    expect(popupBox.style.height).toBe('200px');
    // 页面仍在首页（弹窗叠加在页面之上）
    expect(pageId(container)).toBe(home.id);

    // 点遮罩 → 关闭弹窗（不跳转页面）
    fireEvent.click(container.querySelector('[data-testid="popup-overlay"]') as HTMLElement);
    expect(container.querySelector('[data-testid="lp-popup-root"]')).toBeNull();
    expect(pageId(container)).toBe(home.id);

    // 再打开 → 点弹窗内的「确定」按钮（closePopup）
    clickLayer(container, byName(home.layers, '打开弹窗按钮'));
    expect(container.querySelector('[data-testid="lp-popup-root"]')).not.toBeNull();
    clickLayer(container, byName(tip.layers, '确定按钮'));
    expect(container.querySelector('[data-testid="lp-popup-root"]')).toBeNull();
    expect(pageId(container)).toBe(home.id);

    // 点弹窗内容空白处不关闭
    clickLayer(container, byName(home.layers, '打开弹窗按钮'));
    const popupBox2 = container.querySelector('[data-testid="lp-popup"]') as HTMLElement;
    fireEvent.click(popupBox2, { clientX: 4, clientY: 4 });
    expect(container.querySelector('[data-testid="lp-popup-root"]')).not.toBeNull();
  });

  it('弹窗上的文字不阻挡下层可交互按钮（冒泡链上第一个绑定交互的元素生效）', () => {
    const custom = createTemplateProjectFile('遮挡测试', 'mobile');
    const page = custom.project.pages[0];
    // 在「登录按钮」上方叠一个无交互文本
    page.layers.push({
      id: 'l_overlay_text',
      type: 'text',
      name: '覆盖文字',
      x: 0,
      y: 300,
      width: 375,
      height: 300,
      rotation: 0,
      visible: true,
      locked: false,
      style: { text: '覆盖整屏的文字层', fontSize: 14, color: '#333333', textAlign: 'left' },
      props: {},
    });
    const { container } = render(<PreviewApp file={custom} />);
    const loginButton = byName(page.layers, '登录按钮');
    const nextPage = custom.project.pages.find((p) => p.name === '首页')!;
    clickLayer(container, loginButton);
    expect(pageId(container)).toBe(nextPage.id);
  });

  it('web 项目使用 PC 浏览器外壳（1440×900 画板 + 64px 标签与地址栏）', () => {
    const web = createTemplateProjectFile('Web 预览', 'web');
    const { container } = render(<PreviewApp file={web} />);
    const frame = container.querySelector('[data-testid="lp-frame"]') as HTMLElement;
    expect(frame.className).toContain('lp-pc');
    expect(frame.className).not.toContain('lp-device');
    expect(frame.getAttribute('data-frame-device')).toBe('pc');
    expect(frame.style.width).toBe('1440px');
    expect(frame.style.height).toBe('964px');
    expect(container.querySelector('[data-testid="lp-pc-bar"]')).not.toBeNull();
    // 首页 → 立即体验 → 产品详情 → 返回首页
    const homePage = web.project.pages.find((p) => p.name === '官网首页')!;
    const detail = web.project.pages.find((p) => p.name === '产品详情')!;
    clickLayer(container, byName(homePage.layers, '主按钮'));
    expect(pageId(container)).toBe(detail.id);
    clickLayer(container, byName(detail.layers, '返回按钮'));
    expect(pageId(container)).toBe(homePage.id);
  });

  it('平板模板：显示平板外壳（768×1024 画板 + 16px 边框），弹窗可打开并由遮罩关闭', () => {
    const pad = createTemplateProjectFile('平板预览', 'pad');
    const home = pad.project.pages.find((p) => p.name === '平板首页')!;
    const popup = pad.project.pages.find((p) => p.kind === 'popup')!;
    const { container } = render(<PreviewApp file={pad} />);
    expect(pageId(container)).toBe(home.id);
    const frame = container.querySelector('[data-testid="lp-frame"]') as HTMLElement;
    expect(frame.className).toContain('lp-device--pad');
    expect(frame.getAttribute('data-frame-device')).toBe('pad');
    expect(frame.style.width).toBe(`${768 + 32}px`);
    expect(frame.style.height).toBe(`${1024 + 32}px`);
    // 打开弹窗 → 点遮罩关闭
    clickLayer(container, byName(home.layers, '新建文档按钮'));
    const root = container.querySelector('[data-testid="lp-popup-root"]') as HTMLElement;
    expect(root).not.toBeNull();
    expect(root.getAttribute('data-popup-id')).toBe(popup.id);
    expect((container.querySelector('[data-testid="lp-popup"]') as HTMLElement).style.width).toBe('440px');
    fireEvent.click(container.querySelector('[data-testid="popup-overlay"]') as HTMLElement);
    expect(container.querySelector('[data-testid="lp-popup-root"]')).toBeNull();
    // 跳转到文档详情 → 返回
    clickLayer(container, byName(home.layers, '查看示例按钮'));
    const detail = pad.project.pages.find((p) => p.name === '文档详情')!;
    expect(pageId(container)).toBe(detail.id);
    clickLayer(container, byName(detail.layers, '返回按钮'));
    expect(pageId(container)).toBe(home.id);
  });

  it('预览设备覆盖：手机工程切到平板 / PC 预览时自动适配布局（不改原数据）', () => {
    const file = createTemplateProjectFile('多端预览', 'mobile');
    const { container, rerender } = render(<PreviewApp file={file} previewDevice="pad" />);
    const padFrame = container.querySelector('[data-testid="lp-frame"]') as HTMLElement;
    expect(padFrame.getAttribute('data-frame-device')).toBe('pad');
    expect(padFrame.style.width).toBe('800px');
    expect(padFrame.style.height).toBe('1056px');
    // 背景通栏拉伸到 768 宽；登录按钮作为对称内容列保持 327 宽并居中在 768 内
    const bg = container.querySelector(`[data-testid="lp-page"] [data-layer-name="页面背景"]`) as HTMLElement;
    expect(bg.style.width).toBe('768px');
    const btn = container.querySelector(`[data-testid="lp-page"] [data-layer-name="登录按钮"]`) as HTMLElement;
    expect(btn.style.width).toBe('327px');
    expect(btn.style.transform).toBe(`translate(${Math.round((768 - 327) / 2)}px, 368px)`);

    rerender(<PreviewApp file={file} previewDevice="pc" />);
    const pcFrame = container.querySelector('[data-testid="lp-frame"]') as HTMLElement;
    expect(pcFrame.className).toContain('lp-pc');
    expect(pcFrame.style.width).toBe('1440px');
    expect(pcFrame.style.height).toBe('964px');
    const bgPc = container.querySelector(`[data-testid="lp-page"] [data-layer-name="页面背景"]`) as HTMLElement;
    expect(bgPc.style.width).toBe('1440px');
    // 预览点击仍可跳转（登录按钮已按 PC 适配居中，按适配后的坐标点击 → 首页）
    const btnPc = container.querySelector(`[data-testid="lp-page"] [data-layer-name="登录按钮"]`) as HTMLElement;
    fireEvent.click(btnPc, {
      clientX: Math.round((1440 - 327) / 2) + 327 / 2,
      clientY: 368 + 46 / 2,
    });
    expect(pageId(container)).toBe(file.project.pages.find((p) => p.name === '首页')!.id);
    // 原工程数据未被预览适配改动
    expect(file.schemaVersion).toBe('1.2');
    expect(file.project.pages[0].artboard).toEqual({ width: 375, height: 812 });
    expect(file.project.pages[0].device).toBe('phone');
  });

  it('PreviewOverlay：可切换预览设备（跟随页面 / 手机 / 平板 / PC），Esc 退出预览', () => {
    const onExit = vi.fn();
    const file = createTemplateProjectFile('预览设备切换', 'mobile');
    const { container, unmount } = render(<PreviewOverlay file={file} onExit={onExit} />);
    expect((container.querySelector('[data-testid="lp-frame"]') as HTMLElement).getAttribute('data-frame-device')).toBe('phone');
    fireEvent.click(container.querySelector('[data-testid="preview-device-pad"]') as HTMLElement);
    expect((container.querySelector('[data-testid="lp-frame"]') as HTMLElement).getAttribute('data-frame-device')).toBe('pad');
    fireEvent.click(container.querySelector('[data-testid="preview-device-pc"]') as HTMLElement);
    expect((container.querySelector('[data-testid="lp-frame"]') as HTMLElement).className).toContain('lp-pc');
    fireEvent.click(container.querySelector('[data-testid="preview-device-auto"]') as HTMLElement);
    expect((container.querySelector('[data-testid="lp-frame"]') as HTMLElement).getAttribute('data-frame-device')).toBe('phone');
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(onExit).toHaveBeenCalledTimes(1);
    unmount();
  });

  it('表格支持自定义列标题、列宽权重与末列操作按钮', () => {
    const layer = createLayer('table', {
      props: {
        columns: 4,
        rows: 3,
        rowHeight: 40,
        headers: '订单号,客户,状态,操作',
        actions: '编辑,删除',
        columnWidths: '2,2,1,1.4',
      },
    });
    const { container, unmount } = render(<LayerView layer={layer} styleMode="hifi" assets={{}} />);
    const heads = Array.from(container.querySelectorAll('[data-table-header]')).map((el) => el.textContent);
    expect(heads).toEqual(['订单号', '客户', '状态', '操作']);
    expect(container.querySelectorAll('[data-row-index]')).toHaveLength(3);
    const actions = container.querySelectorAll('[data-action-index]');
    expect(actions).toHaveLength(6); // 3 行 × 2 个操作
    expect(actions[0].textContent).toBe('编辑');
    expect(actions[1].textContent).toBe('删除');
    const firstCell = container.querySelector('[data-row-index="0"] > div') as HTMLElement;
    expect(firstCell.style.height).toBe('40px');
    expect(firstCell.style.flexGrow).toBe('2');
    unmount();
  });

  it('操作列缺省标题为「操作」，未设置 actions 时保持占位内容', () => {
    const layer = createLayer('table', { props: { columns: 3, rows: 2, actions: '查看' } });
    const { container } = render(<LayerView layer={layer} styleMode="lofi" assets={{}} />);
    const heads = Array.from(container.querySelectorAll('[data-table-header]')).map((el) => el.textContent);
    expect(heads).toEqual(['列 1', '列 2', '操作']);
    expect(container.querySelectorAll('[data-action-index]')).toHaveLength(2);

    const plain = createLayer('table');
    const r2 = render(<LayerView layer={plain} styleMode="hifi" assets={{}} />);
    expect(r2.container.textContent).toContain('1');
    expect(r2.container.querySelectorAll('[data-action-index]')).toHaveLength(0);
    r2.unmount();
  });

  it('统一 labels 内容模型：11 类列表型组件可配置文案，缺省保持占位', () => {
    const cases: { type: LayerType; props: Record<string, unknown>; labels: string[] }[] = [
      { type: 'list', props: { itemCount: 2 }, labels: ['订单 A', '订单 B'] },
      { type: 'tabs', props: { items: 2 }, labels: ['待付款', '待发货'] },
      { type: 'bottomTab', props: { items: 2 }, labels: ['首页', '我的'] },
      { type: 'sidebar', props: { items: 2 }, labels: ['仪表盘', '订单管理'] },
      { type: 'breadcrumb', props: { items: 2 }, labels: ['首页', '订单详情'] },
      { type: 'steps', props: { steps: 2 }, labels: ['提交', '审核'] },
      { type: 'timeline', props: { items: 2 }, labels: ['创建工单', '分配处理人'] },
      { type: 'select', props: { selectedIndex: 1 }, labels: ['上海'] },
      { type: 'carousel', props: { slides: 2 }, labels: ['活动一'] },
      { type: 'tree', props: { depth: 1 }, labels: ['根目录', '子节点', '叶子'] },
      { type: 'table', props: { columns: 2, rows: 2 }, labels: ['名称', '状态'] },
    ];
    for (const c of cases) {
      const layer = createLayer(c.type, { props: { ...c.props, labels: c.labels.join(',') } });
      const { container, unmount } = render(<LayerView layer={layer} styleMode="hifi" assets={{}} />);
      for (const label of c.labels.slice(0, c.type === 'tree' ? 3 : c.labels.length)) {
        expect(container.textContent, `type=${c.type} label=${label}`).toContain(label);
      }
      unmount();
    }
    // 未配置 labels 时仍保持原有占位与默认文案
    const defaultBottomTab = createLayer('bottomTab');
    const { container, unmount } = render(<LayerView layer={defaultBottomTab} styleMode="hifi" assets={{}} />);
    expect(container.textContent).toContain('首页');
    unmount();
  });
});
