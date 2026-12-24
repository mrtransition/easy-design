import { Image as ImageIcon } from 'lucide-react';
import type { CSSProperties } from 'react';
import { LOFI_FONT, LOFI_INK, resolveStyle } from './theme';
import type { RendererProps } from './types';

export function ImageRenderer({ layer, styleMode, assets }: RendererProps) {
  const s = resolveStyle(layer.style, styleMode);
  const asset = layer.assetId ? assets?.[layer.assetId] : undefined;

  if (asset && asset.dataBase64) {
    const src = `data:${asset.mime};base64,${asset.dataBase64}`;
    return (
      <img
        src={src}
        alt={layer.name}
        draggable={false}
        style={{
          width: '100%',
          height: '100%',
          objectFit: 'cover',
          borderRadius: s.radius,
          display: 'block',
          border: s.lofi ? `1.5px solid ${LOFI_INK}` : 'none',
          boxSizing: 'border-box',
        }}
      />
    );
  }

  // 资源缺失或未上传：灰底占位
  const placeholder: CSSProperties = {
    width: '100%',
    height: '100%',
    background: s.lofi ? '#FFFFFF' : '#E5E7EB',
    border: s.lofi ? `1.5px solid ${LOFI_INK}` : '1px dashed #B8BEC9',
    borderRadius: s.radius,
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    color: s.lofi ? LOFI_INK : '#86909C',
    fontFamily: s.lofi ? LOFI_FONT : undefined,
    fontSize: 12,
    boxSizing: 'border-box',
    overflow: 'hidden',
    whiteSpace: 'nowrap',
  };
  return (
    <div style={placeholder}>
      <ImageIcon size={18} strokeWidth={2} />
      <span>图片占位</span>
    </div>
  );
}