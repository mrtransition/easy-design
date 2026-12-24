import { AlertCircle, AlertTriangle, CheckCircle2, Info, X } from 'lucide-react';
import { create } from 'zustand';
import { errorMessage } from '../domain/errors';
import { cn } from './cn';

export type ToastKind = 'info' | 'success' | 'error' | 'warning';

interface ToastItem {
  id: number;
  kind: ToastKind;
  message: string;
}

interface ToastState {
  toasts: ToastItem[];
  push(kind: ToastKind, message: string): void;
  dismiss(id: number): void;
}

let seq = 0;

export const useToastStore = create<ToastState>((set, get) => ({
  toasts: [],
  push(kind, message) {
    const id = (seq += 1);
    const next = [...get().toasts.slice(-3), { id, kind, message }];
    set({ toasts: next });
    window.setTimeout(() => get().dismiss(id), kind === 'error' || kind === 'warning' ? 5000 : 3000);
  },
  dismiss(id) {
    set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) }));
  },
}));

export function toast(message: string, kind: ToastKind = 'info'): void {
  useToastStore.getState().push(kind, message);
}

export function toastSuccess(message: string): void {
  toast(message, 'success');
}

export function toastWarning(message: string): void {
  toast(message, 'warning');
}

/** 把任意异常翻译为中文错误码提示并弹出 */
export function toastError(err: unknown): void {
  toast(errorMessage(err), 'error');
}

const KIND_CLASS: Record<ToastKind, string> = {
  info: 'bg-zinc-800 text-white',
  success: 'bg-zinc-900 text-white',
  error: 'bg-red-600 text-white',
  warning: 'bg-amber-500 text-white',
};

function KindIcon({ kind }: { kind: ToastKind }) {
  if (kind === 'error') return <AlertCircle size={15} />;
  if (kind === 'warning') return <AlertTriangle size={15} />;
  if (kind === 'success') return <CheckCircle2 size={15} />;
  return <Info size={15} />;
}

export function Toaster() {
  const toasts = useToastStore((s) => s.toasts);
  const dismiss = useToastStore((s) => s.dismiss);
  if (toasts.length === 0) return null;
  return (
    <div className="pointer-events-none fixed left-1/2 top-4 z-[100] flex -translate-x-1/2 flex-col items-center gap-2">
      {toasts.map((t) => (
        <div
          key={t.id}
          role="status"
          data-toast-kind={t.kind}
          className={cn('pointer-events-auto flex max-w-[520px] items-center gap-2 rounded-lg px-3.5 py-2 text-sm shadow-lg', KIND_CLASS[t.kind])}
        >
          <KindIcon kind={t.kind} />
          <span className="break-words">{t.message}</span>
          <button
            type="button"
            aria-label="关闭提示"
            onClick={() => dismiss(t.id)}
            className="ml-1 rounded p-0.5 opacity-70 transition-opacity hover:opacity-100"
          >
            <X size={14} />
          </button>
        </div>
      ))}
    </div>
  );
}