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

/**
 * 图层渲染器入口：按 layer.type 分发。
 * 所有渲染器只接收 (layer, styleMode, assets)，纯展示、不持有交互逻辑。
 */
export function LayerRenderer(props: RendererProps) {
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
    default:
      return null;
  }
}

export type { RendererProps } from './types';
export { ICON_COMPONENTS } from './IconRenderer';
export { resolveStyle, borderOf } from './theme';