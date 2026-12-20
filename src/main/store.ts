/** 条目仓库：对照 V52 的 utools.db 数据层，改用 electron-store + 本地图片文件 */
import Store from 'electron-store';
import { app, clipboard, NativeImage } from 'electron';
import * as fs from 'fs';
import * as path from 'path';
import { createHash } from 'crypto';
import { TrayItem, AppConfig, DEFAULT_CONFIG } from '../shared/types';

interface StoreSchema {
  items: TrayItem[];
  config: AppConfig;
  lastKey: string;
}

const store = new Store<StoreSchema>({
  name: 'clipboard-relay',
  defaults: {
    items: [],
    config: DEFAULT_CONFIG,
    lastKey: ''
  }
});

/** 图片持久化目录 */
function imageDir(): string {
  const dir = path.join(app.getPath('userData'), 'images');
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
  return dir;
}

function hash(input: string | Buffer): string {
  return createHash('sha256').update(input).digest('hex').slice(0, 16);
}

export function getConfig(): AppConfig {
  return { ...DEFAULT_CONFIG, ...store.get('config') };
}

export function setConfig(patch: Partial<AppConfig>): AppConfig {
  const next = { ...getConfig(), ...patch };
  store.set('config', next);
  return next;
}

/** 读取所有未过期条目（按排序模式） */
export function getItems(): TrayItem[] {
  const cfg = getConfig();
  const now = Date.now();
  const items = store.get('items').filter(i => !i.expiresAt || i.expiresAt > now);
  if (cfg.sortMode === 'name') {
    return items.sort((a, b) => (a.label || '').localeCompare(b.label || ''));
  }
  return items.sort((a, b) => b.createdAt - a.createdAt);
}

export function deleteItem(id: string): void {
  const items = store.get('items').filter(i => i.id !== id);
  store.set('items', items);
}

export function clearItems(): void {
  store.set('items', []);
}

/** 隐私标记：剪贴板含这些格式时不采集（密码管理器等） */
const PRIVACY_FORMATS = ['org.nspasteboard.ConcealedType', 'ExcludeClipboardContentFromMonitorProcessing'];

export interface Captured {
  kind: 'text' | 'image';
  key: string;
  text?: string;
  imagePath?: string;
  label?: string;
}

/** 读取剪贴板当前内容（对照 V52 的 Me()） */
export function readClipboard(): Captured | null {
  try {
    const formats = clipboard.availableFormats();
    if (formats.some(f => PRIVACY_FORMATS.includes(f))) return null;
  } catch { /* ignore */ }

  // 图片优先
  try {
    const img = clipboard.readImage();
    if (img && !img.isEmpty()) {
      const size = img.getSize();
      const scale = Math.min(1, 32 / Math.max(size.width || 1, size.height || 1));
      const thumb = scale < 1 ? img.resize({ width: Math.max(1, Math.round(size.width * scale)) }) : img;
      const bitmap = thumb.toBitmap();
      const key = 'image:' + hash(bitmap);
      // 存 PNG 到数据目录
      const file = path.join(imageDir(), key.replace(/[^a-zA-Z0-9]/g, '') + '.png');
      if (!fs.existsSync(file)) fs.writeFileSync(file, img.toPNG());
      return { kind: 'image', key, imagePath: file, label: `图片 ${size.width}×${size.height}` };
    }
  } catch { /* ignore */ }

  // 文本
  try {
    const text = clipboard.readText();
    if (text && text.trim()) {
      return { kind: 'text', key: 'text:' + hash(text), text, label: text.trim().slice(0, 40) };
    }
  } catch { /* ignore */ }

  return null;
}

/**
 * 采集剪贴板到托盘（对照 V52 的 Be()+Pe()）。
 * 返回是否新增了条目。
 */
export function captureClipboard(): boolean {
  const cfg = getConfig();
  if (!cfg.autoCapture) return false;
  const captured = readClipboard();
  if (!captured) return false;

  const lastKey = store.get('lastKey');
  if (captured.key === lastKey) return false;

  const now = Date.now();
  const ttl = cfg.retentionHours > 0 ? cfg.retentionHours * 3600_000 : 0;
  const item: TrayItem = {
    id: hash(now + ':' + captured.key + ':' + Math.random()),
    kind: captured.kind,
    text: captured.text,
    imagePath: captured.imagePath,
    label: captured.label,
    source: 'clipboard',
    createdAt: now,
    expiresAt: ttl ? now + ttl : 0,
    key: captured.key
  };

  const items = store.get('items');
  items.unshift(item);
  // 最多保留 300 条
  store.set('items', items.slice(0, 300));
  store.set('lastKey', captured.key);
  return true;
}

/** 供阶段一：写入一条本地文件条目（拖入时调用） */
export function addFileItem(files: string[]): void {
  const cfg = getConfig();
  const now = Date.now();
  const ttl = cfg.retentionHours > 0 ? cfg.retentionHours * 3600_000 : 0;
  const item: TrayItem = {
    id: hash(now + ':' + files.join('|') + ':' + Math.random()),
    kind: 'files',
    files,
    label: path.basename(files[0]) + (files.length > 1 ? ` 等 ${files.length} 项` : ''),
    source: 'drop',
    createdAt: now,
    expiresAt: ttl ? now + ttl : 0,
    key: 'files:' + hash(files.join('\n'))
  };
  const items = store.get('items');
  items.unshift(item);
  store.set('items', items.slice(0, 300));
}
