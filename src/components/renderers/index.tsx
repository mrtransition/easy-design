import { CheckboxRenderer, DateRenderer, NumberRenderer, RadioRenderer, SearchRenderer, SelectRenderer, SwitchRenderer, TextareaRenderer } from './FormRenderers';
import { AvatarRenderer, BadgeRenderer, ProgressRenderer, RateRenderer, SliderRenderer, StatsRenderer, TableRenderer, TabsRenderer, TagRenderer } from './DataRenderers';
import { BottomTabRenderer, BreadcrumbRenderer, PaginationRenderer, SidebarRenderer, StepsRenderer, TimelineRenderer } from './NavRenderers';
import { AlertRenderer, CarouselRenderer, CollapseRenderer, DividerRenderer, EmptyRenderer, ModalRenderer, SkeletonRenderer, TooltipRenderer, TreeRenderer, UploadRenderer } from './LayoutRenderers';
import { ButtonRenderer } from './ButtonRenderer';
import { CardRenderer } from './CardRenderer';
import { IconRenderer } from './IconRenderer';
import { ImageRenderer } from './ImageRenderer';
import { InputRenderer } from './InputRenderer';
import { ListRenderer } from './ListRenderer';
import { NavbarRenderer } from './NavbarRenderer';
import { RectRenderer } from './RectRenderer';
import { TextRenderer } from './TextRenderer';
import { MorphLoadingRenderer, WaveProgressRenderer } from './MotionRenderers';
import { ChartRenderer } from './ChartRenderer';
import { DiagramRenderer } from './DiagramRenderer';
import type { RendererProps } from './types';
import { DEFAULT_TOKENS, resolveLayerTokens } from '../../domain/tokens';
import { applyInteractionState, LoadingOverlay } from './state';

function renderByType(props: RendererProps) {
  switch (props.layer.type) {
    case 'rect':
      return <RectRenderer {...props} />;
    case 'text':
      return <TextRenderer {...props} />;
    case 'button':
      return <ButtonRenderer {...props} />;
    case 'input':
      return <InputRenderer {...props} />;
    case 'image':
      return <ImageRenderer {...props} />;
    case 'list':
      return <ListRenderer {...props} />;
    case 'navbar':
      return <NavbarRenderer {...props} />;
    case 'card':
      return <CardRenderer {...props} />;
    case 'icon':
      return <IconRenderer {...props} />;
    case 'select':
      return <SelectRenderer {...props} />;
    case 'textarea':
      return <TextareaRenderer {...props} />;
    case 'switch':
      return <SwitchRenderer {...props} />;
    case 'checkbox':
      return <CheckboxRenderer {...props} />;
    case 'radio':
      return <RadioRenderer {...props} />;
    case 'date':
      return <DateRenderer {...props} />;
    case 'number':
      return <NumberRenderer {...props} />;
    case 'search':
      return <SearchRenderer {...props} />;
    case 'table':
      return <TableRenderer {...props} />;
    case 'tabs':
      return <TabsRenderer {...props} />;
    case 'tag':
      return <TagRenderer {...props} />;
    case 'avatar':
      return <AvatarRenderer {...props} />;
    case 'badge':
      return <BadgeRenderer {...props} />;
    case 'stats':
      return <StatsRenderer {...props} />;
    case 'progress':
      return <ProgressRenderer {...props} />;
    case 'rate':
      return <RateRenderer {...props} />;
    case 'slider':
      return <SliderRenderer {...props} />;
    case 'chart':
      return <ChartRenderer {...props} />;
    case 'mindmap':
    case 'flowchart':
    case 'swimlane':
      return <DiagramRenderer {...props} />;
    case 'breadcrumb':
      return <BreadcrumbRenderer {...props} />;
    case 'pagination':
      return <PaginationRenderer {...props} />;
    case 'steps':
      return <StepsRenderer {...props} />;
    case 'timeline':
      return <TimelineRenderer {...props} />;
    case 'bottomTab':
      return <BottomTabRenderer {...props} />;
    case 'sidebar':
      return <SidebarRenderer {...props} />;
    case 'collapse':
      return <CollapseRenderer {...props} />;
    case 'modal':
      return <ModalRenderer {...props} />;
    case 'empty':
      return <EmptyRenderer {...props} />;
    case 'skeleton':
      return <SkeletonRenderer {...props} />;
    case 'alert':
      return <AlertRenderer {...props} />;
    case 'divider':
      return <DividerRenderer {...props} />;
    case 'carousel':
      return <CarouselRenderer {...props} />;
    case 'upload':
      return <UploadRenderer {...props} />;
    case 'tree':
      return <TreeRenderer {...props} />;
    case 'tooltip':
      return <TooltipRenderer {...props} />;
    case 'morphLoading':
      return <MorphLoadingRenderer {...props} />;
    case 'waveProgress':
      return <WaveProgressRenderer {...props} />;
    case 'group':
      return null;
    default:
      return null;
  }
}

/**
 * 图层渲染器入口：按 layer.type 分发。
 * 所有渲染器只接收 (layer, styleMode, assets, tokens, state)，纯展示、不持有交互逻辑。
 * 渲染前依次合并交互状态预设与设计 Token（只影响展示，不改写图层数据）。
 */
export function LayerRenderer(props: RendererProps) {
  const tokens = props.tokens ?? DEFAULT_TOKENS;
  const stated = applyInteractionState(props.layer, props.state);
  const resolvedLayer = resolveLayerTokens(stated, tokens);
  const nextProps: RendererProps = resolvedLayer === props.layer ? { ...props, tokens } : { ...props, layer: resolvedLayer, tokens };
  const content = renderByType(nextProps);
  if (nextProps.layer.states?.loading) {
    return (
      <div style={{ position: 'relative', width: '100%', height: '100%' }}>
        {content}
        <LoadingOverlay color={tokens.colors.primary} />
      </div>
    );
  }
  return content;
}

export type { RendererProps } from './types';
export type { InteractionState } from './types';
export { ICON_COMPONENTS } from './IconRenderer';
export { resolveStyle, borderOf } from './theme';
export { Spinner } from './state';
export { MorphLoadingRenderer, WaveProgressRenderer } from './MotionRenderers';
