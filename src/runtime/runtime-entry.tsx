import { createRoot } from 'react-dom/client';
import type { Asset, ProjectFile } from '../domain/types';
import { PreviewApp } from './PreviewApp';

/**
 * 离线演示包入口（vite build --lib 打包为单文件 runtime.js）。
 * 读取顺序：index.html 内联 <script id="lproto-project" type="application/json"> → fetch('./project.json')。
 */
function normalize(raw: unknown): ProjectFile | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  if (obj.project && typeof obj.project === 'object' && obj.project !== null) {
    const assets = obj.assets && typeof obj.assets === 'object' ? (obj.assets as Record<string, Asset>) : {};
    return { schemaVersion: '1.1', project: obj.project as ProjectFile['project'], assets };
  }
  if (Array.isArray(obj.pages)) {
    return { schemaVersion: '1.1', project: obj as unknown as ProjectFile['project'], assets: {} };
  }
  return null;
}

async function readProject(): Promise<ProjectFile | null> {
  const inline = typeof document !== 'undefined' ? document.getElementById('lproto-project') : null;
  if (inline && inline.textContent) {
    try {
      return normalize(JSON.parse(inline.textContent));
    } catch {
      /* 继续尝试 project.json */
    }
  }
  try {
    const res = await fetch('./project.json');
    return normalize(await res.json());
  } catch {
    return null;
  }
}

function mount(file: ProjectFile): void {
  const el = document.getElementById('app') ?? document.getElementById('root') ?? document.body;
  createRoot(el).render(<PreviewApp file={file} />);
}

function showBroken(el: HTMLElement): void {
  el.textContent = '演示包缺少工程数据，无法打开。';
  el.style.cssText = 'padding:48px;text-align:center;font-family:sans-serif;color:#475467';
}

const host = document.getElementById('app') ?? document.getElementById('root') ?? document.body;
void readProject().then((file) => {
  if (file) mount(file);
  else showBroken(host);
});