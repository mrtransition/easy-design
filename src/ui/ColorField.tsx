import { cn } from './cn';
import { inputCls } from './styles';

export interface ColorFieldProps {
  value: string | undefined;
  onChange: (value: string) => void;
  ariaLabel?: string;
  className?: string;
}

function toPickerValue(value: string | undefined): string {
  if (value && /^#[0-9a-fA-F]{6}/.test(value)) return value.slice(0, 7).toLowerCase();
  return '#ffffff';
}

/** 颜色输入：色块选择器 + 十六进制文本（支持 #RRGGBB / #RRGGBBAA）。 */
export function ColorField({ value, onChange, ariaLabel = '颜色', className }: ColorFieldProps) {
  const text = value ?? '';
  return (
    <div className={cn('flex min-w-0 flex-1 items-center gap-1.5', className)}>
      <input
        type="color"
        aria-label={`${ariaLabel}选择器`}
        value={toPickerValue(value)}
        onChange={(e) => onChange(e.target.value.toUpperCase())}
        className="h-7 w-7 shrink-0 cursor-pointer rounded border border-zinc-200 bg-white p-0.5"
      />
      <input
        type="text"
        aria-label={`${ariaLabel}十六进制值`}
        value={text}
        spellCheck={false}
        placeholder="#RRGGBB"
        onChange={(e) => onChange(e.target.value)}
        className={cn(inputCls, 'font-mono uppercase')}
      />
    </div>
  );
}