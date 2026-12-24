import { useCallback, useEffect, useRef, useState } from 'react';
import type { KeyboardEvent, PointerEvent as ReactPointerEvent } from 'react';
import { cn } from './cn';

export interface SplitterProps {
  /** 当前分隔条位置（px） */
  size: number;
  min: number;
  max: number;
  /** direction='x'：拖动改变左侧宽度；direction='y'：拖动改变上方高度 */
  direction: 'x' | 'y';
  onChange: (next: number) => void;
  label: string;
  className?: string;
}

/** 可键盘访问的分隔条：支持指针拖拽与方向键微调（每次 16px，Shift 为 48px）。 */
export function Splitter({ size, min, max, direction, onChange, label, className }: SplitterProps) {
  const [dragging, setDragging] = useState(false);
  const startRef = useRef<{ coord: number; size: number } | null>(null);
  const vertical = direction === 'y';

  const clamp = useCallback((v: number) => Math.max(min, Math.min(max, v)), [min, max]);

  useEffect(() => {
    if (!dragging) return undefined;
    const onMove = (e: PointerEvent): void => {
      const start = startRef.current;
      if (!start) return;
      const coord = vertical ? e.clientY : e.clientX;
      const delta = vertical ? start.size - (coord - start.coord) : start.size + (coord - start.coord);
      onChange(clamp(Math.round(delta)));
    };
    const onUp = (): void => {
      startRef.current = null;
      setDragging(false);
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);
    return () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp);
    };
  }, [dragging, vertical, onChange, clamp]);

  const onPointerDown = (e: ReactPointerEvent<HTMLDivElement>): void => {
    if (e.button !== 0) return;
    e.preventDefault();
    startRef.current = { coord: vertical ? e.clientY : e.clientX, size };
    setDragging(true);
  };

  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>): void => {
    const step = e.shiftKey ? 48 : 16;
    const dec = vertical ? 'ArrowUp' : 'ArrowLeft';
    const inc = vertical ? 'ArrowDown' : 'ArrowRight';
    if (e.key === dec || e.key === inc) {
      e.preventDefault();
      onChange(clamp(size + (e.key === inc ? step : -step)));
    }
  };

  return (
    <div
      role="separator"
      aria-label={label}
      aria-orientation={vertical ? 'horizontal' : 'vertical'}
      aria-valuemin={min}
      aria-valuemax={max}
      aria-valuenow={size}
      tabIndex={0}
      data-testid={vertical ? 'splitter-vertical' : 'splitter-horizontal'}
      onPointerDown={onPointerDown}
      onKeyDown={onKeyDown}
      className={cn(
        'group relative z-10 shrink-0 touch-none select-none bg-zinc-200/70 transition-colors hover:bg-blue-400 focus-visible:bg-blue-500 focus-visible:outline-none',
        vertical ? 'h-[3px] w-full cursor-row-resize' : 'h-full w-[3px] cursor-col-resize',
        dragging && 'bg-blue-500',
        className,
      )}
    >
      <span
        aria-hidden="true"
        className={cn(
          'pointer-events-none absolute rounded-full bg-zinc-400/70 opacity-0 transition-opacity group-hover:opacity-100',
          vertical ? 'left-1/2 top-1/2 h-1 w-8 -translate-x-1/2 -translate-y-1/2' : 'left-1/2 top-1/2 h-8 w-1 -translate-x-1/2 -translate-y-1/2',
        )}
      />
    </div>
  );
}
