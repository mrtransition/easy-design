import type { ReactNode } from 'react';

export interface FieldProps {
  label: string;
  children: ReactNode;
  labelWidth?: number;
}

/** 属性面板的一行：左标签 + 右控件。 */
export function Field({ label, children, labelWidth = 56 }: FieldProps) {
  return (
    <div className="flex items-center gap-2">
      <span className="shrink-0 text-xs text-zinc-500" style={{ width: labelWidth }}>
        {label}
      </span>
      <div className="flex min-w-0 flex-1 items-center gap-1.5">{children}</div>
    </div>
  );
}