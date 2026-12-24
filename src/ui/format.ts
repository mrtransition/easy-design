function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

/** ISO 时间 → 本地可读格式 yyyy-MM-dd HH:mm */
export function formatDateTime(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())} ${pad2(d.getHours())}:${pad2(d.getMinutes())}`;
}

export function formatNumber(value: number, digits = 2): string {
  if (!Number.isFinite(value)) return '';
  const factor = 10 ** digits;
  return String(Math.round(value * factor) / factor);
}

export function clampText(text: string, max = 14): string {
  return text.length > max ? `${text.slice(0, max - 1)}…` : text;
}