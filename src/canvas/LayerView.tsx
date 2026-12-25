import { memo } from 'react';
import type { CSSProperties, MouseEvent } from 'react';
import { LayerRenderer } from '../components/renderers';
import type { Asset, AssetId, DesignTokens, Layer, StyleMode } from '../domain/types';

export interface RectPreview {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface LayerViewProps {
  layer: Layer;
  styleMode: StyleMode;
  assets?: Record<AssetId, Asset>;
  /** 项目级设计 Token（可选；缺省使用默认 Token） */
  tokens?: DesignTokens;
  /** 拖拽中的位移预览（不写入数据） */
  moveDelta?: { dx: number; dy: number } | null;
  /** 缩放中的几何预览（不写入数据） */
  rectOverride?: RectPreview | null;
  /** 磁吸合并：同类型相邻图层的圆角置 0（只影响渲染） */
  zeroRadius?: boolean;
  onClick?: (e: MouseEvent<HTMLDivElement>) => void;
}

/**
 * 画布上的一个图层：绝对定位 + translate(x, y)，宽高由 layer 决定。
 * 编辑画布与预览运行时共用同一套渲染器，保证「编辑看到的 = 预览效果」。
 */
export const LayerView = memo(function LayerView({ layer, styleMode, assets, tokens, moveDelta, rectOverride, zeroRadius, onClick }: LayerViewProps) {
  const x = rectOverride ? rectOverride.x : layer.x + (moveDelta?.dx ?? 0);
  const y = rectOverride ? rectOverride.y : layer.y + (moveDelta?.dy ?? 0);
  const width = rectOverride ? rectOverride.width : layer.width;
  const height = rectOverride ? rectOverride.height : layer.height;

  const style: CSSProperties = {
    position: 'absolute',
    left: 0,
    top: 0,
    width,
    height,
    transform: `translate(${x}px, ${y}px)`,
    opacity: Math.max(0, Math.min(1, (layer.style.opacity ?? 100) / 100)),
    display: layer.visible ? 'block' : 'none',
    boxSizing: 'border-box',
  };

  const sized: Layer = width === layer.width && height === layer.height ? layer : { ...layer, width, height };
  const content: Layer = zeroRadius && layer.type !== 'group' ? { ...sized, style: { ...sized.style, radius: 0 } } : sized;

  return (
    <div data-layer-id={layer.id} data-layer-type={layer.type} data-layer-name={layer.name} onClick={onClick} style={style}>
      <LayerRenderer layer={content} styleMode={styleMode} assets={assets} tokens={tokens} />
    </div>
  );
});