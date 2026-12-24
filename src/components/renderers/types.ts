import type { Asset, AssetId, Layer, StyleMode } from '../../domain/types';

export interface RendererProps {
  layer: Layer;
  styleMode: StyleMode;
  assets?: Record<AssetId, Asset>;
}