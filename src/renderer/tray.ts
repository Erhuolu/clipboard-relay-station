/** 托盘渲染进程逻辑：条目列表 + 单击复制 + 双击打开 */
import { TrayItem } from '../shared/types';

interface TrayConfig {
  theme: string;
  listMode: boolean;
  opacity: number;
}
interface TrayState { config: TrayConfig; expanded: boolean; suspended: boolean }

declare global {
  interface Window {
    api: {
      onState: (cb: (s: TrayState) => void) => void;
      onItems: (cb: (items: TrayItem[]) => void) => void;
      getItems: () => Promise<TrayItem[]>;
      getConfig: () => Promise<unknown>;
      setConfig: (p: Record<string, unknown>) => Promise<unknown>;
      copyItem: (id: string) => void;
      openItem: (id: string) => void;
      deleteItem: (id: string) => void;
      addFiles: (files: string[]) => void;
      getFilePath: (file: File) => string;
      openSettings: () => void;
      collapse: () => void;
    };
  }
}

const listEl = document.getElementById('list')!;
const countEl = document.getElementById('count')!;
const emptyEl = document.getElementById('empty')!;

/** 主题强调色映射（对照设置面板 5 色） */
const THEME_COLORS: Record<string, string> = {
  azure: '#4f8cff', mint: '#34b58a', violet: '#8a6cf0', amber: '#e8973a', rose: '#e2698f'
};
let longNameHover = true;

/** 应用主题色到托盘（改 CSS 变量，不破坏 body 不透明） */
function applyTheme(theme: string): void {
  const color = THEME_COLORS[theme] || THEME_COLORS.violet;
  document.documentElement.style.setProperty('--accent', color);
}

function kindIcon(kind: string): string {
  return kind === 'text' ? '📝' : kind === 'image' ? '🖼️' : '📁';
}

function timeAgo(ts: number): string {
  const d = Date.now() - ts;
  if (d < 60_000) return '刚刚';
  if (d < 3_600_000) return `${Math.floor(d / 60_000)} 分钟前`;
  if (d < 86_400_000) return `${Math.floor(d / 3_600_000)} 小时前`;
  return `${Math.floor(d / 86_400_000)} 天前`;
}

function render(items: TrayItem[]): void {
  countEl.textContent = String(items.length);
  emptyEl.style.display = items.length ? 'none' : 'block';
  listEl.innerHTML = '';

  for (const item of items) {
    const el = document.createElement('div');
    el.className = 'item';
    el.dataset.id = item.id;

    const thumb = document.createElement('div');
    thumb.className = 'thumb';
    if (item.kind === 'image' && item.imagePath) {
      const img = document.createElement('img');
      img.src = `file://${item.imagePath}`;
      thumb.appendChild(img);
    } else {
      thumb.textContent = kindIcon(item.kind);
    }

    const meta = document.createElement('div');
    meta.className = 'meta';
    const label = document.createElement('div');
    label.className = 'label';
    label.textContent = item.label || '(空)';
    if (longNameHover && item.label) label.title = item.label;
    const sub = document.createElement('div');
    sub.className = 'sub';
    sub.textContent = `${item.kind === 'text' ? '文本' : item.kind === 'image' ? '图片' : '文件'} · ${timeAgo(item.createdAt)}`;
    meta.appendChild(label);
    meta.appendChild(sub);

    const del = document.createElement('span');
    del.className = 'del';
    del.textContent = '×';
    del.addEventListener('click', (e) => {
      e.stopPropagation();
      window.api.deleteItem(item.id);
    });

    el.appendChild(thumb);
    el.appendChild(meta);
    el.appendChild(del);

    // 单击复制
    el.addEventListener('click', () => window.api.copyItem(item.id));
    // 双击打开
    el.addEventListener('dblclick', () => window.api.openItem(item.id));

    listEl.appendChild(el);
  }
}

window.api.onState((s) => {
  if (s.config) {
    applyTheme(s.config.theme);
    longNameHover = s.config.listMode !== false;
  }
});
window.api.onItems(render);
window.api.getItems().then(render);
window.api.getConfig().then((c: unknown) => {
  const cfg = c as Partial<TrayConfig>;
  if (cfg.theme) applyTheme(cfg.theme);
  if (typeof cfg.listMode === 'boolean') longNameHover = cfg.listMode;
});

document.getElementById('btn-close')?.addEventListener('click', () => window.api.collapse());
document.getElementById('btn-settings')?.addEventListener('click', () => window.api.openSettings());
document.getElementById('btn-clear')?.addEventListener('click', async () => {
  const items = await window.api.getItems();
  items.forEach(i => window.api.deleteItem(i.id));
});

/** 拖文件进托盘：整体作为投放区，拖入时高亮，松手取真实路径发给主进程 */
let dragDepth = 0;
document.addEventListener('dragenter', (e) => {
  e.preventDefault();
  dragDepth++;
  document.body.classList.add('drag-over');
});
document.addEventListener('dragleave', (e) => {
  e.preventDefault();
  dragDepth = Math.max(0, dragDepth - 1);
  if (dragDepth === 0) document.body.classList.remove('drag-over');
});
document.addEventListener('dragover', (e) => {
  e.preventDefault();
  if (e.dataTransfer) e.dataTransfer.dropEffect = 'copy';
});
document.addEventListener('drop', (e) => {
  e.preventDefault();
  dragDepth = 0;
  document.body.classList.remove('drag-over');
  if (!e.dataTransfer || !e.dataTransfer.files.length) return;
  const paths = Array.from(e.dataTransfer.files)
    .map(f => window.api.getFilePath(f))
    .filter(Boolean);
  if (paths.length) window.api.addFiles(paths);
});
