import type { Asset, AssetId, DesignTokens, Layer, StyleMode } from '../../domain/types';

/** 预览态交互状态：由运行时的 hover / focus / pressed 指针状态驱动 */
export type InteractionState = 'hover' | 'focus' | 'pressed';

export interface RendererProps {
  layer: Layer;
  styleMode: StyleMode;
  assets?: Record<AssetId, Asset>;
  /** 项目级 Token（可选，用于新组件的强调色与状态色） */
  tokens?: DesignTokens;
  /** 当前交互状态（仅预览运行时传入，编辑画布不传） */
  state?: InteractionState;
  /** 静态导出模式（HTML 草图）：渲染零脚本静态内容而非真实 ECharts Canvas */
  staticSketch?: boolean;
}
