import { useEffect, useRef, useState } from 'react';
import { cn } from './cn';
import { inputCls } from './styles';

export interface NumberFieldProps {
  value: number | null;
  onChange: (value: number) => void;
  min?: number;
  max?: number;
  step?: number;
  placeholder?: string;
  ariaLabel?: string;
  className?: string;
  disabled?: boolean;
}

function format(value: number | null): string {
  if (value === null || !Number.isFinite(value)) return '';
  return String(Math.round(value * 100) / 100);
}

/** 数字输入：输入合法即提交（即时反映画布），失焦时规范化并夹取范围。 */
export function NumberField({ value, onChange, min, max, step, placeholder, ariaLabel, className, disabled }: NumberFieldProps) {
  const [text, setText] = useState(() => format(value));
  const focused = useRef(false);

  useEffect(() => {
    if (!focused.current) setText(format(value));
  }, [value]);

  const inRange = (n: number): boolean => (min === undefined || n >= min) && (max === undefined || n <= max);
  const clamp = (n: number): number => {
    let out = n;
    if (min !== undefined) out = Math.max(min, out);
    if (max !== undefined) out = Math.min(max, out);
    return Math.round(out * 100) / 100;
  };

  return (
    <input
      type="number"
      inputMode="decimal"
      aria-label={ariaLabel}
      value={text}
      min={min}
      max={max}
      step={step ?? 1}
      disabled={disabled}
      placeholder={placeholder}
      onFocus={() => {
        focused.current = true;
      }}
      onChange={(e) => {
        const raw = e.target.value;
        setText(raw);
        if (raw.trim() === '') return;
        const n = Number(raw);
        if (Number.isFinite(n) && inRange(n)) onChange(n);
      }}
      onBlur={() => {
        focused.current = false;
        const raw = text.trim();
        if (raw === '') {
          setText(format(value));
          return;
        }
        const n = Number(raw);
        if (!Number.isFinite(n)) {
          setText(format(value));
          return;
        }
        const next = clamp(n);
        if (next !== value) onChange(next);
        setText(format(next));
      }}
      className={cn(inputCls, 'tabular-nums', className)}
    />
  );
}