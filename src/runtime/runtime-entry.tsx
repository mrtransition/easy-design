import { createRoot } from 'react-dom/client';
import { CURRENT_SCHEMA_VERSION, migrateToCurrent } from '../domain/migration';
import type { Asset, ProjectFile } from '../domain/types';
import { PreviewApp } from './PreviewApp';

/**
 * 离线演示包入口（vite build --lib 打包为单文件 runtime.js）。
 * 读取顺序：index.html 内联 <script id="lproto-project" type="application/json"> → fetch('./project.json')。
 */
function normalize(raw: unknown): ProjectFile | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  const version = typeof obj.schemaVersion === 'string' ? obj.schemaVersion : CURRENT_SCHEMA_VERSION;
  let file: ProjectFile | null = null;
  if (obj.project && typeof obj.project === 'object' && obj.project !== null) {
    const assets = obj.assets && typeof obj.assets === 'object' ? (obj.assets as Record<string, Asset>) : {};
    file = { schemaVersion: version, project: obj.project as ProjectFile['project'], assets } as unknown as ProjectFile;
  } else if (Array.isArray(obj.pages)) {
    file = {
      schemaVersion: version,
      project: obj as unknown as ProjectFile['project'],
      assets: {},
    } as unknown as ProjectFile;
  }
  if (!file) return null;
  if (version !== CURRENT_SCHEMA_VERSION) {
    try {
      return migrateToCurrent(file) as ProjectFile;
    } catch {
      return null;
    }
  }
  return file;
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