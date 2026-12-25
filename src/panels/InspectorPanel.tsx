import {
  AlignCenter,
  AlignCenterHorizontal,
  AlignCenterVertical,
  AlignEndHorizontal,
  AlignEndVertical,
  AlignHorizontalDistributeCenter,
  AlignLeft,
  AlignRight,
  AlignStartHorizontal,
  AlignStartVertical,
  AlignVerticalDistributeCenter,
  Equal,
  ImageUp,
  StretchHorizontal,
  StretchVertical,
} from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import type { ChangeEvent } from 'react';
import { COMPONENT_CATALOG } from '../components/catalog';
import { parseOptionJson } from '../components/renderers/chartOption';
import {
  createAlignLayersCommand,
  createChangePageDeviceCommand,
  createSetSwipeInteractionCommand,
  createUpdateLayerCommand,
  createUpdateLayersCommand,
  createUpdatePageCommand,
} from '../domain/commands/registry';
import type { AlignMode, LayerPatch } from '../domain/commands/registry';
import { createAsset } from '../domain/factory';
import { expandGroupSelection } from '../domain/queries';
import { pageLabelWithFolder } from '../domain/folderTree';
import { DEVICE_LABELS, DEVICE_ORDER, deviceOfPage, nextArtboardForDevice } from '../domain/responsive';
import type { DeviceKind, Layer, LayerStyle, Page, SwipeDirection } from '../domain/types';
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
        {page.kind === 'page' ? <SwipeSection page={page} /> : null}
      </div>
      <div className="px-4 py-3 text-xs leading-5 text-zinc-400">
        在画布上点击图层可编辑样式与交互；拖拽移动、拖拽手柄缩放，按住 Shift 可加选 / 锁定单轴。
      </div>
    </>
  );
}

const SWIPE_DIRECTIONS: { dir: SwipeDirection; label: string }[] = [
  { dir: 'left', label: '左滑' },
  { dir: 'right', label: '右滑' },
  { dir: 'up', label: '上滑' },
  { dir: 'down', label: '下滑' },
];

/** 页面级滑动交互：四个方向分别指定跳转目标（预览时拖拽 / 触屏滑动触发）。 */
function SwipeSection({ page }: { page: Page }) {
  const project = useEditorStore((s) => s.projectFile?.project ?? null);
  if (!project) return null;
  const normalPages = project.pages.filter((p) => p.kind === 'page');
  const setSwipe = (direction: SwipeDirection, targetId: string): void => {
    useEditorStore
      .getState()
      .dispatch(createSetSwipeInteractionCommand(page.id, direction, targetId || null));
  };
  return (
    <div className="space-y-1.5 border-t border-zinc-100 pt-2.5" data-testid="page-swipe-section">
      <span className="text-xs text-zinc-500">滑动交互</span>
      {SWIPE_DIRECTIONS.map(({ dir, label }) => (
        <label key={dir} className="flex items-center gap-2">
          <span className="w-10 shrink-0 text-[11px] text-zinc-400">{label}</span>
          <select
            className={selectCls}
            aria-label={`${label}目标页面`}
            value={page.swipeInteractions?.[dir] ?? ''}
            onChange={(e) => setSwipe(dir, e.target.value)}
          >
            <option value="">无</option>
            {normalPages.map((p) => (
              <option key={p.id} value={p.id}>
                {pageLabelWithFolder(project, p.id, p.name)}
              </option>
            ))}
          </select>
        </label>
      ))}
      <p className="text-[11px] leading-5 text-zinc-400">预览中左右 / 上下拖拽超过 60px 即触发跳转，页面内容会跟随手指移动。</p>
    </div>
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
        if (f.kind === 'textarea') {
          return (
            <Field key={f.key} label={f.label}>
              <textarea
                rows={5}
                aria-label={f.label}
                className={cn(inputCls, 'h-auto resize-y py-1.5 font-mono text-[11px] leading-4')}
                value={value}
                spellCheck={false}
                data-testid={`prop-textarea-${f.key}`}
                onChange={(e) => setProp(f.key, e.target.value)}
                onBlur={
                  f.validate === 'json'
                    ? () => {
                        if (value.trim() && parseOptionJson(value) === null) {
                          toastWarning('自定义 option JSON 格式有误，渲染时将回退默认演示数据');
                        }
                      }
                    : undefined
                }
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

const STATE_LABELS: { key: 'hover' | 'focus' | 'pressed'; label: string }[] = [
  { key: 'hover', label: '悬停' },
  { key: 'focus', label: '聚焦' },
  { key: 'pressed', label: '按下' },
];

/** 图层状态预设：预览中真实触发 hover / focus / pressed 样式与 loading 覆盖层。 */
function StateSection({ layer }: { layer: Layer }) {
  const patch = (states: LayerPatch['states'], key: string): void => {
    useEditorStore
      .getState()
      .dispatch(createUpdateLayerCommand(layer.id, { states }, { name: '修改状态预设', coalesceKey: `layer:${layer.id}:states.${key}` }));
  };
  return (
    <div className={cn(panelSectionCls, 'space-y-2.5')} data-testid="layer-state-section">
      <h3 className="text-xs font-semibold text-zinc-500">状态预设</h3>
      <div className="flex flex-wrap gap-3 text-xs text-zinc-600">
        {STATE_LABELS.map(({ key, label }) => (
          <label key={key} className="flex items-center gap-1.5">
            <input type="checkbox" checked={!!layer.states?.[key]} onChange={(e) => patch({ [key]: e.target.checked ? {} : null }, key)} />
            {label}
          </label>
        ))}
        <label className="flex items-center gap-1.5">
          <input type="checkbox" checked={!!layer.states?.loading} onChange={(e) => patch({ loading: e.target.checked }, 'loading')} />
          加载中
        </label>
      </div>
      {STATE_LABELS.map(({ key, label }) => {
        const state = layer.states?.[key];
        if (!state) return null;
        return (
          <div key={key} className="grid grid-cols-2 gap-2 rounded-md bg-zinc-50 p-2">
            <Field label={`${label}填充`} labelWidth={48}>
              <ColorField
                ariaLabel={`${label}填充色`}
                value={state.fill ?? layer.style.fill}
                onChange={(v) => patch({ [key]: { ...state, fill: v } }, `${key}-fill`)}
              />
            </Field>
            <Field label={`${label}文字`} labelWidth={48}>
              <ColorField
                ariaLabel={`${label}文字色`}
                value={state.color ?? layer.style.color}
                onChange={(v) => patch({ [key]: { ...state, color: v } }, `${key}-color`)}
              />
            </Field>
          </div>
        );
      })}
      <p className="text-[11px] leading-5 text-zinc-400">状态只影响预览与导出效果，不改变图层基础样式；编组选中时按成员分别设置。</p>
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
      <StateSection layer={layer} />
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

  const align = (mode: AlignMode): void => {
    const state = useEditorStore.getState();
    const page = selectCurrentPage(state);
    if (!page) return;
    // 编组选中时对齐其全部成员；普通多选直接对齐选中图层
    const targetIds = expandGroupSelection(page, ids);
    state.dispatch(createAlignLayersCommand(page.id, targetIds, mode));
  };

  /** 对齐按钮：图标直观示意对齐方向/分布方式，悬停显示中文名 */
  const ALIGN_BUTTONS: Record<AlignMode, { Icon: LucideIcon; label: string }> = {
    left: { Icon: AlignStartVertical, label: '左对齐' },
    hcenter: { Icon: AlignCenterVertical, label: '水平居中' },
    right: { Icon: AlignEndVertical, label: '右对齐' },
    top: { Icon: AlignStartHorizontal, label: '顶对齐' },
    vcenter: { Icon: AlignCenterHorizontal, label: '垂直居中' },
    bottom: { Icon: AlignEndHorizontal, label: '底对齐' },
    'same-width': { Icon: StretchHorizontal, label: '等宽' },
    'same-height': { Icon: StretchVertical, label: '等高' },
    'same-size': { Icon: Equal, label: '等尺寸' },
    'h-dist': { Icon: AlignHorizontalDistributeCenter, label: '水平等距分布' },
    'v-dist': { Icon: AlignVerticalDistributeCenter, label: '垂直等距分布' },
  };

  const ALIGN_GROUPS: { title: string; modes: AlignMode[] }[] = [
    { title: '对齐', modes: ['left', 'hcenter', 'right', 'top', 'vcenter', 'bottom'] },
    { title: '等分', modes: ['same-width', 'same-height', 'same-size', 'h-dist', 'v-dist'] },
  ];

  return (
    <div className={cn(panelSectionCls, 'space-y-2.5')}>
      <h3 className="text-xs font-semibold text-zinc-500">多选（{selected.length} 个图层）</h3>

      {ALIGN_GROUPS.map((group) => (
        <div key={group.title} className="space-y-1">
          <span className="text-[11px] text-zinc-400">{group.title}</span>
          <div className="flex flex-wrap items-center gap-1" role="group" aria-label={group.title}>
            {group.modes.map((mode) => {
              const { Icon, label } = ALIGN_BUTTONS[mode];
              return (
                <button
                  key={mode}
                  type="button"
                  data-testid={`align-${mode}`}
                  aria-label={label}
                  title={label}
                  onClick={() => align(mode)}
                  className="flex h-8 w-8 items-center justify-center rounded-md border border-zinc-200 bg-white text-zinc-500 transition-colors hover:border-blue-300 hover:bg-blue-50 hover:text-blue-600"
                >
                  <Icon size={15} strokeWidth={1.9} />
                </button>
              );
            })}
          </div>
        </div>
      ))}
      <p className="text-[11px] leading-5 text-zinc-400">
        以选中集合的包围盒为基准；等距分布需至少 3 个图层且不重叠。编组选中时按其全部成员对齐。
      </p>

      <div className="grid grid-cols-2 gap-x-2 gap-y-2 border-t border-zinc-100 pt-2.5">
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
    </div>
  );
}