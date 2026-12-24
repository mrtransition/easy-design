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
import type { RendererProps } from './types';
import { DEFAULT_TOKENS } from '../../domain/tokens';
import { resolveLayerTokens } from '../../domain/tokens';

/**
 * 图层渲染器入口：按 layer.type 分发。
 * 所有渲染器只接收 (layer, styleMode, assets, tokens)，纯展示、不持有交互逻辑。
 * Token 在渲染前解析（只影响展示，不改写图层数据）。
 */
export function LayerRenderer(props: RendererProps) {
  const tokens = props.tokens ?? DEFAULT_TOKENS;
  const resolvedLayer = resolveLayerTokens(props.layer, tokens);
  const nextProps: RendererProps = resolvedLayer === props.layer ? { ...props, tokens } : { ...props, layer: resolvedLayer, tokens };
  switch (nextProps.layer.type) {
    case 'rect':
      return <RectRenderer {...nextProps} />;
    case 'text':
      return <TextRenderer {...nextProps} />;
    case 'button':
      return <ButtonRenderer {...nextProps} />;
    case 'input':
      return <InputRenderer {...nextProps} />;
    case 'image':
      return <ImageRenderer {...nextProps} />;
    case 'list':
      return <ListRenderer {...nextProps} />;
    case 'navbar':
      return <NavbarRenderer {...nextProps} />;
    case 'card':
      return <CardRenderer {...nextProps} />;
    case 'icon':
      return <IconRenderer {...nextProps} />;
    case 'select':
      return <SelectRenderer {...nextProps} />;
    case 'textarea':
      return <TextareaRenderer {...nextProps} />;
    case 'switch':
      return <SwitchRenderer {...nextProps} />;
    case 'checkbox':
      return <CheckboxRenderer {...nextProps} />;
    case 'radio':
      return <RadioRenderer {...nextProps} />;
    case 'date':
      return <DateRenderer {...nextProps} />;
    case 'number':
      return <NumberRenderer {...nextProps} />;
    case 'search':
      return <SearchRenderer {...nextProps} />;
    case 'table':
      return <TableRenderer {...nextProps} />;
    case 'tabs':
      return <TabsRenderer {...nextProps} />;
    case 'tag':
      return <TagRenderer {...nextProps} />;
    case 'avatar':
      return <AvatarRenderer {...nextProps} />;
    case 'badge':
      return <BadgeRenderer {...nextProps} />;
    case 'stats':
      return <StatsRenderer {...nextProps} />;
    case 'progress':
      return <ProgressRenderer {...nextProps} />;
    case 'rate':
      return <RateRenderer {...nextProps} />;
    case 'slider':
      return <SliderRenderer {...nextProps} />;
    case 'breadcrumb':
      return <BreadcrumbRenderer {...nextProps} />;
    case 'pagination':
      return <PaginationRenderer {...nextProps} />;
    case 'steps':
      return <StepsRenderer {...nextProps} />;
    case 'timeline':
      return <TimelineRenderer {...nextProps} />;
    case 'bottomTab':
      return <BottomTabRenderer {...nextProps} />;
    case 'sidebar':
      return <SidebarRenderer {...nextProps} />;
    case 'collapse':
      return <CollapseRenderer {...nextProps} />;
    case 'modal':
      return <ModalRenderer {...nextProps} />;
    case 'empty':
      return <EmptyRenderer {...nextProps} />;
    case 'skeleton':
      return <SkeletonRenderer {...nextProps} />;
    case 'alert':
      return <AlertRenderer {...nextProps} />;
    case 'divider':
      return <DividerRenderer {...nextProps} />;
    case 'carousel':
      return <CarouselRenderer {...nextProps} />;
    case 'upload':
      return <UploadRenderer {...nextProps} />;
    case 'tree':
      return <TreeRenderer {...nextProps} />;
    case 'tooltip':
      return <TooltipRenderer {...nextProps} />;
    default:
      return null;
  }
}

export type { RendererProps } from './types';
export { ICON_COMPONENTS } from './IconRenderer';
export { resolveStyle, borderOf } from './theme';
export { Spinner } from './state';