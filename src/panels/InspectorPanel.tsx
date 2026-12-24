import { AlignCenter, AlignLeft, AlignRight, ImageUp, Palette, RotateCcw } from 'lucide-react';
import type { ChangeEvent } from 'react';
import { COMPONENT_CATALOG } from '../components/catalog';
import {
  createChangePageDeviceCommand,
  createUpdateLayerCommand,
  createUpdateLayersCommand,
  createUpdatePageCommand,
  createUpdateTokensCommand,
} from '../domain/commands/registry';
import type { LayerPatch } from '../domain/commands/registry';
import { createAsset } from '../domain/factory';
import { DEVICE_LABELS, DEVICE_ORDER, deviceOfPage, nextArtboardForDevice } from '../domain/responsive';
import { DEFAULT_TOKENS, tokensOf } from '../domain/tokens';
import type { DesignTokensPatch } from '../domain/types';
import type { DeviceKind, Layer, LayerStyle, Page } from '../domain/types';
import { useEditorStore } from '../store/editorStore';
import { selectCurrentPage, selectSelectedLayers } from '../store/selectors';
import { Button } from '../ui/Button';
import { ColorField } from '../ui/ColorField';
import { cn } from '../ui/cn';
import { Field } from '../ui/Field';
import { IconPicker } from '../ui/IconPicker';
import { NumberField } from '../ui/NumberField';
import { inputCls, panelSectionCls, selectCls } from '../ui/styles';
import { toastError, toastSuccess, toastWarning } from '../ui/Toast';

const ALIGN_OPTIONS = [
  { value: 'left', label: '左对齐', Icon: AlignLeft },
  { value: 'center', label: '居中', Icon: AlignCenter },
  { value: 'right', label: '右对齐', Icon: AlignRight },
] as const;

const WEIGHT_OPTIONS = [
  { value: 400, label: '常规 400' },
  { value: 500, label: '中等 500' },
  { value: 600, label: '半粗 600' },
  { value: 700, label: '粗体 700' },
];

function readAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result ?? ''));
    reader.onerror = () => reject(reader.error ?? new Error('读取图片失败'));
    reader.readAsDataURL(file);
  });
}

function measureImage(src: string, fallbackW: number, fallbackH: number): Promise<{ width: number; height: number }> {
  return new Promise((resolve) => {
    const img = new window.Image();
    img.onload = () =>
      resolve({
        width: img.naturalWidth || Math.round(fallbackW),
        height: img.naturalHeight || Math.round(fallbackH),
      });
    img.onerror = () => resolve({ width: Math.round(fallbackW), height: Math.round(fallbackH) });
    img.src = src;
  });
}

// ---------------------------------------------------------------------------

function PageSection({ page }: { page: Page }) {
  const project = useEditorStore((s) => s.projectFile?.project ?? null);
  const currentDevice = deviceOfPage(page, project);

  const rename = (name: string): void => {
    useEditorStore
      .getState()
      .dispatch(createUpdatePageCommand(page.id, { name }, { coalesceKey: `page:name:${page.id}` }));
  };
  const resize = (width: number, height: number): void => {
    useEditorStore
      .getState()
      .dispatch(
        createUpdatePageCommand(page.id, { artboard: { width, height } }, { coalesceKey: `page:size:${page.id}` }),
      );
  };
  const changeDevice = (device: DeviceKind): void => {
    const state = useEditorStore.getState();
    const proj = state.projectFile?.project;
    if (!proj || device === currentDevice) return;
    const artboard = nextArtboardForDevice(page, proj, device);
    state.dispatch(createChangePageDeviceCommand(page.id, device, artboard));
    toastSuccess(`已切换为${DEVICE_LABELS[device]}设备并适配布局（可撤销）`);
  };

  return (
    <>
      <div className={cn(panelSectionCls, 'space-y-2.5')}>
        <h3 className="text-xs font-semibold text-zinc-500">页面设置</h3>
        <Field label="页面名称">
          <input
            className={inputCls}
            aria-label="页面名称"
            value={page.name}
            onChange={(e) => rename(e.target.value)}
          />
        </Field>
        <Field label="类型">
          <span className="text-xs text-zinc-600">{page.kind === 'popup' ? '弹窗（可在其他页面中打开）' : '普通页面'}</span>
        </Field>

        {page.kind === 'page' ? (
          <div className="space-y-1.5">
            <div className="flex items-center gap-2">
              <span className="w-14 shrink-0 text-xs text-zinc-500">设备</span>
              <div className="flex flex-1 items-center gap-1" role="group" aria-label="页面设备">
                {DEVICE_ORDER.map((d) => {
                  const active = currentDevice === d;
                  return (
                    <button
                      key={d}
                      type="button"
                      data-testid={`page-device-${d}`}
                      aria-pressed={active}
                      title={`切换为${DEVICE_LABELS[d]}设备并按锚点适配布局`}
                      onClick={() => changeDevice(d)}
                      className={cn(
                        'h-7 flex-1 rounded-md border text-xs transition-colors',
                        active
                          ? 'border-blue-400 bg-blue-50 font-medium text-blue-600'
                          : 'border-zinc-200 bg-white text-zinc-600 hover:bg-zinc-50',
                      )}
                    >
                      {DEVICE_LABELS[d]}
                    </button>
                  );
                })}
              </div>
            </div>
            <p className="text-[11px] leading-5 text-zinc-400">
              切换设备时按「通栏拉伸 / 对称列居中 / 贴边锚定 / 比例缩放」重排图层（可撤销）；预览右下角还可临时切换设备查看多端效果。
            </p>
          </div>
        ) : null}

        <div className="grid grid-cols-2 gap-2">
          <Field label="宽" labelWidth={18}>
            <NumberField
              value={page.artboard.width}
              min={1}
              max={10000}
              ariaLabel="画板宽度"
              onChange={(v) => resize(v, page.artboard.height)}
            />
          </Field>
          <Field label="高" labelWidth={18}>
            <NumberField
              value={page.artboard.height}
              min={1}
              max={10000}
              ariaLabel="画板高度"
              onChange={(v) => resize(page.artboard.width, v)}
            />
          </Field>
        </div>
        <p className="text-[11px] leading-5 text-zinc-400">
          图层数量 {page.layers.length} / 300{page.kind === 'page' ? ` · 当前设备：${DEVICE_LABELS[currentDevice]}` : ''}
        </p>
      </div>
      <div className="px-4 py-3 text-xs leading-5 text-zinc-400">
        在画布上点击图层可编辑样式与交互；拖拽移动、拖拽手柄缩放，按住 Shift 可加选 / 锁定单轴。
      </div>
    </>
  );
}

// ---------------------------------------------------------------------------

function StyleControls({ layer }: { layer: Layer }) {
  const meta = COMPONENT_CATALOG[layer.type];
  const s = layer.style;

  const sset = (stylePatch: Partial<LayerStyle>, fieldKey: string): void => {
    useEditorStore
      .getState()
      .dispatch(
        createUpdateLayerCommand(layer.id, { style: stylePatch }, { name: '修改图层样式', coalesceKey: `layer:${layer.id}:style.${fieldKey}` }),
      );
  };

  if (meta.styleKeys.length === 0) return null;

  return (
    <div className={cn(panelSectionCls, 'space-y-2.5')}>
      <h3 className="text-xs font-semibold text-zinc-500">样式</h3>
      {meta.styleKeys.map((key) => {
        switch (key) {
          case 'text':
            return (
              <Field key={key} label="文本">
                <textarea
                  rows={2}
                  aria-label="文本内容"
                  className={cn(inputCls, 'h-auto resize-y py-1 leading-5')}
                  value={s.text ?? ''}
                  onChange={(e) => sset({ text: e.target.value }, 'text')}
                />
              </Field>
            );
          case 'placeholder':
            return (
              <Field key={key} label="占位文字">
                <input
                  className={inputCls}
                  aria-label="占位文字"
                  value={s.placeholder ?? ''}
                  onChange={(e) => sset({ placeholder: e.target.value }, 'placeholder')}
                />
              </Field>
            );
          case 'fill':
            return (
              <Field key={key} label="填充">
                <ColorField value={s.fill} onChange={(v) => sset({ fill: v }, 'fill')} ariaLabel="填充色" />
              </Field>
            );
          case 'stroke':
            return (
              <Field key={key} label="描边">
                <ColorField value={s.stroke} onChange={(v) => sset({ stroke: v }, 'stroke')} ariaLabel="描边色" />
              </Field>
            );
          case 'color':
            return (
              <Field key={key} label="文字颜色">
                <ColorField value={s.color} onChange={(v) => sset({ color: v }, 'color')} ariaLabel="文字颜色" />
              </Field>
            );
          case 'strokeWidth':
            return (
              <Field key={key} label="描边宽度">
                <NumberField
                  value={s.strokeWidth ?? 0}
                  min={0}
                  max={40}
                  step={0.5}
                  ariaLabel="描边宽度"
                  onChange={(v) => sset({ strokeWidth: v }, 'strokeWidth')}
                />
              </Field>
            );
          case 'radius':
            return (
              <Field key={key} label="圆角">
                <NumberField
                  value={s.radius ?? 0}
                  min={0}
                  max={400}
                  ariaLabel="圆角"
                  onChange={(v) => sset({ radius: v }, 'radius')}
                />
              </Field>
            );
          case 'opacity':
            return (
              <Field key={key} label="透明度">
                <NumberField
                  value={s.opacity ?? 100}
                  min={0}
                  max={100}
                  ariaLabel="透明度"
                  onChange={(v) => sset({ opacity: v }, 'opacity')}
                />
              </Field>
            );
          case 'fontSize':
            return (
              <Field key={key} label="字号">
                <NumberField
                  value={s.fontSize ?? 14}
                  min={1}
                  max={400}
                  ariaLabel="字号"
                  onChange={(v) => sset({ fontSize: v }, 'fontSize')}
                />
              </Field>
            );
          case 'fontWeight':
            return (
              <Field key={key} label="字重">
                <select
                  className={selectCls}
                  aria-label="字重"
                  value={String(s.fontWeight ?? 400)}
                  onChange={(e) => sset({ fontWeight: Number(e.target.value) }, 'fontWeight')}
                >
                  {WEIGHT_OPTIONS.map((o) => (
                    <option key={o.value} value={o.value}>
                      {o.label}
                    </option>
                  ))}
                </select>
              </Field>
            );
          case 'textAlign':
            return (
              <Field key={key} label="对齐">
                <div className="flex flex-1 items-center gap-1" role="group" aria-label="对齐方式">
                  {ALIGN_OPTIONS.map(({ value, label, Icon }) => {
                    const active = (s.textAlign ?? 'left') === value;
                    return (
                      <button
                        key={value}
                        type="button"
                        aria-label={label}
                        aria-pressed={active}
                        onClick={() => sset({ textAlign: value }, 'textAlign')}
                        className={cn(
                          'flex h-7 flex-1 items-center justify-center rounded border transition-colors',
                          active
                            ? 'border-blue-400 bg-blue-50 text-blue-600'
                            : 'border-zinc-200 bg-white text-zinc-600 hover:bg-zinc-50',
                        )}
                      >
                        <Icon size={14} />
                      </button>
                    );
                  })}
                </div>
              </Field>
            );
          default:
            return null;
        }
      })}
    </div>
  );
}

function PropControls({ layer }: { layer: Layer }) {
  const meta = COMPONENT_CATALOG[layer.type];
  if (meta.propFields.length === 0) return null;

  const setProp = (key: string, value: unknown): void => {
    useEditorStore
      .getState()
      .dispatch(
        createUpdateLayerCommand(layer.id, { props: { [key]: value } }, { name: '修改组件属性', coalesceKey: `layer:${layer.id}:props.${key}` }),
      );
  };

  return (
    <div className={cn(panelSectionCls, 'space-y-2.5')}>
      <h3 className="text-xs font-semibold text-zinc-500">组件属性</h3>
      {meta.propFields.map((f) => {
        const raw = layer.props[f.key];
        if (f.kind === 'number') {
          const fallback = typeof meta.defaultProps[f.key] === 'number' ? (meta.defaultProps[f.key] as number) : 0;
          const value = typeof raw === 'number' && Number.isFinite(raw) ? raw : fallback;
          return (
            <Field key={f.key} label={f.label}>
              <NumberField
                value={value}
                min={f.min}
                max={f.max}
                step={f.step}
                ariaLabel={f.label}
                onChange={(v) => setProp(f.key, v)}
              />
            </Field>
          );
        }
        if (f.kind === 'boolean') {
          const fallback = Boolean(meta.defaultProps[f.key]);
          const checked = raw === undefined ? fallback : Boolean(raw);
          return (
            <label key={f.key} className="flex items-center gap-1.5 text-xs text-zinc-600">
              <input type="checkbox" checked={checked} onChange={(e) => setProp(f.key, e.target.checked)} />
              {f.label}
            </label>
          );
        }
        const value = typeof raw === 'string' ? raw : String(meta.defaultProps[f.key] ?? '');
        if (f.kind === 'icon') {
          return (
            <Field key={f.key} label={f.label}>
              <IconPicker value={value} onChange={(name) => setProp(f.key, name)} />
            </Field>
          );
        }
        if (f.kind === 'text') {
          return (
            <Field key={f.key} label={f.label}>
              <input
                className={inputCls}
                aria-label={f.label}
                value={value}
                maxLength={120}
                onChange={(e) => setProp(f.key, e.target.value)}
              />
            </Field>
          );
        }
        return (
          <Field key={f.key} label={f.label}>
            <select className={selectCls} aria-label={f.label} value={value} onChange={(e) => setProp(f.key, e.target.value)}>
              {f.options?.map((o) => (
                <option key={o.value} value={o.value}>
                  {o.label}
                </option>
              ))}
            </select>
          </Field>
        );
      })}
    </div>
  );
}

function ImageSection({ layer }: { layer: Layer }) {
  const asset = useEditorStore((s) => (layer.assetId ? s.projectFile?.assets[layer.assetId] : undefined));

  const onFile = async (e: ChangeEvent<HTMLInputElement>): Promise<void> => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!['image/png', 'image/jpeg', 'image/svg+xml'].includes(file.type)) {
      toastWarning('仅支持 PNG / JPEG / SVG 图片');
      return;
    }
    if (file.size > 6 * 1024 * 1024) {
      toastWarning('图片超过 6MB，建议压缩后再上传');
    }
    try {
      const dataUrl = await readAsDataUrl(file);
      const comma = dataUrl.indexOf(',');
      if (comma < 0) throw new Error('图片读取失败');
      const mime = dataUrl.slice(5, comma).split(';')[0] || file.type;
      const dataBase64 = dataUrl.slice(comma + 1);
      const dims = await measureImage(dataUrl, layer.width, layer.height);
      const newAsset = createAsset(mime, dataBase64, dims.width, dims.height);
      const state = useEditorStore.getState();
      state.putAsset(newAsset);
      state.dispatch(createUpdateLayerCommand(layer.id, { assetId: newAsset.id }, { name: '更换图片' }));
      toastSuccess('图片已更新');
    } catch (err) {
      toastError(err);
    }
  };

  return (
    <div className={cn(panelSectionCls, 'space-y-2')}>
      <h3 className="text-xs font-semibold text-zinc-500">图片资源</h3>
      {asset ? (
        <p className="break-all text-xs text-zinc-500">
          {asset.mime} · {asset.width}×{asset.height} · {(asset.bytes / 1024).toFixed(1)} KB
        </p>
      ) : (
        <p className="text-xs text-zinc-400">
          {layer.assetId ? '图片资源丢失，已显示灰底占位。' : '尚未上传图片，画布显示灰底占位。'}
        </p>
      )}
      <div className="flex items-center gap-2">
        <label className="inline-flex h-7 cursor-pointer items-center gap-1.5 rounded-md border border-zinc-300 bg-white px-2.5 text-xs text-zinc-700 transition-colors hover:bg-zinc-50">
          <ImageUp size={13} />
          {asset ? '更换图片' : '上传图片'}
          <input type="file" accept="image/png,image/jpeg,image/svg+xml" className="hidden" onChange={onFile} aria-label="上传图片" />
        </label>
        {layer.assetId ? (
          <Button
            size="sm"
            variant="ghost"
            onClick={() =>
              useEditorStore.getState().dispatch(createUpdateLayerCommand(layer.id, { assetId: undefined }, { name: '移除图片' }))
            }
          >
            移除图片
          </Button>
        ) : null}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------

function SingleLayerSection({ layer }: { layer: Layer }) {
  const meta = COMPONENT_CATALOG[layer.type];
  const patch = (p: LayerPatch, key: string, name = '修改图层属性'): void => {
    useEditorStore
      .getState()
      .dispatch(createUpdateLayerCommand(layer.id, p, { name, coalesceKey: `layer:${layer.id}:${key}` }));
  };

  return (
    <>
      <div className={cn(panelSectionCls, 'space-y-2.5')}>
        <h3 className="text-xs font-semibold text-zinc-500">基础</h3>
        <Field label="名称">
          <input className={inputCls} aria-label="图层名称" value={layer.name} onChange={(e) => patch({ name: e.target.value }, 'name', '重命名图层')} />
        </Field>
        <div className="grid grid-cols-2 gap-x-2 gap-y-2">
          <Field label="X" labelWidth={18}>
            <NumberField value={layer.x} onChange={(v) => patch({ x: v }, 'x')} ariaLabel="X 坐标" />
          </Field>
          <Field label="Y" labelWidth={18}>
            <NumberField value={layer.y} onChange={(v) => patch({ y: v }, 'y')} ariaLabel="Y 坐标" />
          </Field>
          <Field label="宽" labelWidth={18}>
            <NumberField value={layer.width} min={1} onChange={(v) => patch({ width: v }, 'width')} ariaLabel="宽度" />
          </Field>
          <Field label="高" labelWidth={18}>
            <NumberField value={layer.height} min={1} onChange={(v) => patch({ height: v }, 'height')} ariaLabel="高度" />
          </Field>
        </div>
        <div className="flex items-center gap-4 text-xs text-zinc-600">
          <label className="flex items-center gap-1.5">
            <input type="checkbox" checked={layer.visible} onChange={(e) => patch({ visible: e.target.checked }, 'visible')} />
            可见
          </label>
          <label className="flex items-center gap-1.5">
            <input type="checkbox" checked={layer.locked} onChange={(e) => patch({ locked: e.target.checked }, 'locked')} />
            锁定
          </label>
          <span className="ml-auto text-[11px] text-zinc-400">id {layer.id.slice(2, 8)}</span>
        </div>
      </div>

      {layer.type === 'image' ? <ImageSection layer={layer} /> : null}
      <StyleControls layer={layer} />
      <PropControls layer={layer} />

      <div className="px-4 py-3 text-[11px] leading-5 text-zinc-400">组件类型：{meta.label}（{layer.type}）</div>
    </>
  );
}

function MultiSection({ selected }: { selected: Layer[] }) {
  const ids = selected.map((l) => l.id);
  const first = selected[0];
  const allHaveFill = selected.every((l) => COMPONENT_CATALOG[l.type].styleKeys.includes('fill'));

  const setAll = (p: LayerPatch, key: string): void => {
    useEditorStore
      .getState()
      .dispatch(createUpdateLayersCommand(ids, p, { name: '批量修改图层', coalesceKey: `multi:${key}:${ids.join(',')}` }));
  };

  return (
    <div className={cn(panelSectionCls, 'space-y-2.5')}>
      <h3 className="text-xs font-semibold text-zinc-500">多选（{selected.length} 个图层）</h3>
      <div className="grid grid-cols-2 gap-x-2 gap-y-2">
        <Field label="X" labelWidth={18}>
          <NumberField value={first.x} onChange={(v) => setAll({ x: v }, 'x')} ariaLabel="批量 X 坐标" />
        </Field>
        <Field label="Y" labelWidth={18}>
          <NumberField value={first.y} onChange={(v) => setAll({ y: v }, 'y')} ariaLabel="批量 Y 坐标" />
        </Field>
        <Field label="宽" labelWidth={18}>
          <NumberField value={first.width} min={1} onChange={(v) => setAll({ width: v }, 'width')} ariaLabel="批量宽度" />
        </Field>
        <Field label="高" labelWidth={18}>
          <NumberField value={first.height} min={1} onChange={(v) => setAll({ height: v }, 'height')} ariaLabel="批量高度" />
        </Field>
      </div>
      {allHaveFill ? (
        <Field label="填充">
          <ColorField value={first.style.fill} onChange={(v) => setAll({ style: { fill: v } }, 'style.fill')} ariaLabel="批量填充色" />
        </Field>
      ) : null}
      <Field label="透明度">
        <NumberField
          value={first.style.opacity ?? 100}
          min={0}
          max={100}
          ariaLabel="批量透明度"
          onChange={(v) => setAll({ style: { opacity: v } }, 'style.opacity')}
        />
      </Field>
      <p className="text-[11px] leading-5 text-zinc-400">修改将应用到全部选中图层；按钮、列表等组件各自的样式差异不会被覆盖。</p>
    </div>
  );
}

/**
 * 右侧属性面板：无选中显示页面设置；单选按组件类型动态渲染字段；多选只显示共有可编辑字段。
 * 所有修改只经 dispatch(Command) 写入（输入类字段按 500ms 合并为一步撤销）。
 */
const TOKEN_COLORS: { key: keyof ReturnType<typeof tokensOf>['colors']; label: string }[] = [
  { key: 'primary', label: '主色' },
  { key: 'success', label: '成功' },
  { key: 'warning', label: '警告' },
  { key: 'danger', label: '危险' },
  { key: 'text', label: '正文' },
  { key: 'textSecondary', label: '次要文字' },
  { key: 'border', label: '边框' },
  { key: 'surface', label: '表面' },
  { key: 'background', label: '背景' },
];

/** 项目级设计 Token：统一修改后所有引用默认色/圆角/字号的图层即时生效（可撤销）。 */
function TokensSection() {
  const project = useEditorStore((s) => s.projectFile?.project ?? null);
  if (!project) return null;
  const tokens = tokensOf(project);
  const patch = (next: DesignTokensPatch, key: string): void => {
    useEditorStore.getState().dispatch(createUpdateTokensCommand(next, { coalesceKey: `tokens:${key}` }));
  };
  return (
    <details className={cn(panelSectionCls, 'group')} data-testid="token-section">
      <summary className="flex cursor-pointer select-none items-center justify-between text-xs font-semibold text-zinc-500">
        <span className="flex items-center gap-1.5">
          <Palette size={13} />
          设计 Token
        </span>
        <span className="text-[10px] font-normal text-zinc-400">颜色 / 圆角 / 字号</span>
      </summary>
      <div className="mt-3 space-y-2.5">
        <p className="text-[11px] font-medium text-zinc-400">颜色</p>
        {TOKEN_COLORS.map(({ key, label }) => (
          <Field key={key} label={label} labelWidth={56}>
            <ColorField
              ariaLabel={`Token ${label}`}
              value={tokens.colors[key]}
              onChange={(v) => patch({ colors: { [key]: v } }, `color-${key}`)}
            />
          </Field>
        ))}
        <p className="pt-1 text-[11px] font-medium text-zinc-400">圆角</p>
        <Field label="小 / 中 / 大" labelWidth={56}>
          {(['sm', 'md', 'lg'] as const).map((k) => (
            <NumberField
              key={k}
              ariaLabel={`Token 圆角 ${k}`}
              value={tokens.radius[k]}
              min={0}
              max={64}
              step={1}
              onChange={(v) => patch({ radius: { [k]: v } }, `radius-${k}`)}
            />
          ))}
        </Field>
        <p className="pt-1 text-[11px] font-medium text-zinc-400">字号</p>
        <Field label="小 / 中 / 大" labelWidth={56}>
          {(['sm', 'md', 'lg'] as const).map((k) => (
            <NumberField
              key={k}
              ariaLabel={`Token 字号 ${k}`}
              value={tokens.fontSize[k]}
              min={8}
              max={72}
              step={1}
              onChange={(v) => patch({ fontSize: { [k]: v } }, `font-${k}`)}
            />
          ))}
        </Field>
        <button
          type="button"
          className="inline-flex items-center gap-1 text-[11px] text-zinc-500 hover:text-blue-600"
          onClick={() =>
            patch(
              {
                colors: { ...DEFAULT_TOKENS.colors },
                radius: { ...DEFAULT_TOKENS.radius },
                fontSize: { ...DEFAULT_TOKENS.fontSize },
              },
              'reset',
            )
          }
        >
          <RotateCcw size={12} />
          恢复默认 Token
        </button>
      </div>
    </details>
  );
}

export function InspectorPanel() {
  const page = useEditorStore(selectCurrentPage);
  const selected = useEditorStore(selectSelectedLayers);
  const single = selected.length === 1 ? selected[0] : null;

  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-y-auto" data-testid="inspector-panel">
      <header className="sticky top-0 z-10 flex shrink-0 items-center justify-between border-b border-zinc-200 bg-white px-4 py-2.5">
        <h2 className="text-[11px] font-semibold uppercase tracking-wider text-zinc-400">属性</h2>
        {single ? (
          <span className="rounded bg-zinc-100 px-1.5 py-0.5 text-[11px] text-zinc-500">{COMPONENT_CATALOG[single.type].label}</span>
        ) : selected.length > 1 ? (
          <span className="rounded bg-blue-50 px-1.5 py-0.5 text-[11px] text-blue-600">{selected.length} 个图层</span>
        ) : (
          <span className="rounded bg-zinc-100 px-1.5 py-0.5 text-[11px] text-zinc-500">页面</span>
        )}
      </header>

      {selected.length === 0 && page ? <PageSection page={page} /> : null}
      {single ? <SingleLayerSection key={single.id} layer={single} /> : null}
      {selected.length > 1 ? <MultiSection selected={selected} /> : null}
      <TokensSection />
    </div>
  );
}