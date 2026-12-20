/** 主进程入口：托盘窗口管理 + 边缘悬停轮询 + IPC */
import { app, BrowserWindow, clipboard, ipcMain, screen, nativeImage, shell, globalShortcut, dialog } from 'electron';
import * as path from 'path';
import { computeGeometry, pickDisplay, pointInRect, isFullscreen, Geometry } from './geometry';
import * as store from './store';
import { IPC, TrayItem } from '../shared/types';

let trayWindow: BrowserWindow | null = null;
let settingsWindow: BrowserWindow | null = null;
let expanded = false;
let suspended = false;
let geometry: Geometry | null = null;
let pollTimer: NodeJS.Timeout | null = null;
let collapseTimer: NodeJS.Timeout | null = null;
let captureTimer: NodeJS.Timeout | null = null;

// 编译后 __dirname = dist/main/main，html 被复制到 dist/renderer/renderer
const TRAY_HTML = `file://${path.join(__dirname, '../../renderer/renderer/tray.html')}`;
const SETTINGS_HTML = `file://${path.join(__dirname, '../../renderer/renderer/settings.html')}`;

function createTrayWindow(): void {
  const cfg = store.getConfig();
  const display = pickDisplay(cfg);
  geometry = computeGeometry(cfg, display);
  const w = geometry.window;

  trayWindow = new BrowserWindow({
    show: false,
    x: w.x, y: w.y, width: w.width, height: w.height,
    transparent: true,
    frame: false,
    resizable: false,
    movable: false,
    minimizable: false,
    maximizable: false,
    fullscreenable: false,
    alwaysOnTop: true,
    skipTaskbar: true,
    hasShadow: false,
    focusable: true,
    backgroundColor: '#00000000',
    webPreferences: {
      preload: path.join(__dirname, 'trayPreload.js'),
      contextIsolation: true,
      nodeIntegration: false
    }
  });

  trayWindow.loadURL(TRAY_HTML);
  trayWindow.setAlwaysOnTop(true, 'screen-saver');
  trayWindow.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: false });
  // 初始穿透：鼠标事件穿过窗口，不挡底下应用
  trayWindow.setIgnoreMouseEvents(true, { forward: true });
  // 应用不透明度（1 = 完全不透明，避免透光）
  try { trayWindow.setOpacity(cfg.opacity); } catch { /* ignore */ }
  trayWindow.showInactive();

  trayWindow.on('closed', () => { trayWindow = null; });
  pushState();
}

/** 打开设置窗口（普通不透明窗口） */
function openSettings(): void {
  if (settingsWindow && !settingsWindow.isDestroyed()) {
    settingsWindow.focus();
    return;
  }
  if (expanded) collapse();
  settingsWindow = new BrowserWindow({
    width: 560, height: 860,
    title: '复制中转站 · 托盘设置',
    resizable: false,
    minimizable: false,
    autoHideMenuBar: true,
    backgroundColor: '#f6f5fc',
    webPreferences: {
      preload: path.join(__dirname, 'settingsPreload.js'),
      contextIsolation: true,
      nodeIntegration: false
    }
  });
  settingsWindow.loadURL(SETTINGS_HTML);
  settingsWindow.on('closed', () => { settingsWindow = null; });
}

/** 向渲染进程推送状态 + 条目 */
function pushState(): void {
  if (!trayWindow || trayWindow.isDestroyed()) return;
  trayWindow.webContents.send(IPC.STATE, {
    expanded, suspended, geometry, config: store.getConfig()
  });
  trayWindow.webContents.send(IPC.ITEMS_CHANGED, store.getItems());
}

/** 展开托盘 */
function expand(): void {
  if (!trayWindow || expanded) return;
  expanded = true;
  const cfg = store.getConfig();
  const display = pickDisplay(cfg);
  geometry = computeGeometry(cfg, display);
  const c = geometry.card;
  trayWindow.setBounds({ x: c.x, y: c.y, width: c.width, height: c.height });
  trayWindow.setIgnoreMouseEvents(false);
  pushState();
}

/** 收起托盘 */
function collapse(instant = false): void {
  if (!trayWindow || !expanded) return;
  expanded = false;
  if (collapseTimer) { clearTimeout(collapseTimer); collapseTimer = null; }
  trayWindow.setIgnoreMouseEvents(true, { forward: true });
  if (geometry) {
    const c = geometry.collapsed;
    trayWindow.setBounds({ x: c.x, y: c.y, width: c.width, height: c.height });
  }
  pushState();
  // 采集改由独立轮询 startCapturePolling() 负责，避免"不碰边缘就永不采集"的缺陷
}

/**
 * 独立剪贴板采集轮询（修复阶段一的关键缺陷）。
 * 阶段一只在 collapse() 后采集一次，用户复制后不碰边缘就永远不进托盘。
 * 这里改为常驻轮询：每 500ms 读一次剪贴板，hash 去重由 store.captureClipboard 负责。
 * 展开时暂停采集，避免把托盘自身"单击复制"写回的内容又收进去。
 */
function startCapturePolling(): void {
  if (captureTimer) clearInterval(captureTimer);
  captureTimer = setInterval(() => {
    if (!trayWindow || trayWindow.isDestroyed()) return;
    if (expanded) return;             // 展开时不采集，避免自复制循环
    if (store.captureClipboard()) pushState();
  }, 500);
}

/**
 * 边缘悬停轮询（对照 V52 的 40ms In() 定时器）。
 * 用透明窗口 + setIgnoreMouseEvents 穿透，无需系统鼠标钩子。
 */
function startPolling(): void {
  if (pollTimer) clearInterval(pollTimer);
  pollTimer = setInterval(() => {
    if (!trayWindow || trayWindow.isDestroyed() || suspended) return;
    const cfg = store.getConfig();
    if (!geometry) return;

    // 全屏判定（V52 的坑：这里默认关闭，避免误判）
    if (cfg.pauseOnFullscreen && isFullscreen(pickDisplay(cfg))) {
      if (expanded) collapse();
      return;
    }

    const pt = screen.getCursorScreenPoint();
    const inHit = pointInRect(pt.x, pt.y, geometry.hit, 0);

    if (!expanded && inHit) {
      expand();
    } else if (expanded) {
      const inCard = pointInRect(pt.x, pt.y, geometry.card, 40);
      if (!inCard) {
        if (!collapseTimer) {
          collapseTimer = setTimeout(() => {
            collapseTimer = null;
            if (expanded) collapse();
          }, cfg.collapseDelay);
        }
      } else if (collapseTimer) {
        clearTimeout(collapseTimer);
        collapseTimer = null;
      }
    }
  }, 40);
}

/** 注册 IPC */
function registerIPC(): void {
  ipcMain.on(IPC.ENGAGE, () => { expand(); });
  ipcMain.on(IPC.DISENGAGE, () => { if (!expanded) collapse(); });
  ipcMain.on(IPC.EXPAND, () => { expand(); });
  ipcMain.on(IPC.COLLAPSE, () => { collapse(); });

  ipcMain.handle(IPC.GET_ITEMS, () => store.getItems());
  ipcMain.handle(IPC.GET_CONFIG, () => store.getConfig());
  ipcMain.handle(IPC.SET_CONFIG, (_e, patch) => {
    const cfg = store.setConfig(patch);
    applyConfigEffects(patch);
    // 影响几何/位置的字段变化 → 重建托盘窗口（贴边、宽度、高度、跟随显示器）
    if ('edge' in patch || 'width' in patch || 'heightRatio' in patch || 'scope' in patch) {
      expanded = false;
      if (collapseTimer) { clearTimeout(collapseTimer); collapseTimer = null; }
      if (trayWindow && !trayWindow.isDestroyed()) trayWindow.close();
      createTrayWindow();
    } else if (geometry) {
      const display = pickDisplay(cfg);
      geometry = computeGeometry(cfg, display);
      if (!expanded && trayWindow) {
        const c = geometry.collapsed;
        trayWindow.setBounds({ x: c.x, y: c.y, width: c.width, height: c.height });
      }
    }
    pushState();
    return cfg;
  });

  // 选择托管目录
  ipcMain.handle(IPC.PICK_VAULT_DIR, async () => {
    const res = await dialog.showOpenDialog({
      title: '选择专属托管目录',
      properties: ['openDirectory', 'createDirectory']
    });
    if (res.canceled || !res.filePaths.length) return null;
    return res.filePaths[0];
  });

  // 打开托管目录
  ipcMain.on(IPC.OPEN_VAULT_DIR, () => {
    const dir = store.getConfig().vaultDir;
    if (dir) shell.openPath(dir);
  });

  ipcMain.on(IPC.COPY_ITEM, (_e, id: string) => {
    const item = store.getItems().find(i => i.id === id);
    if (!item) return;
    if (item.kind === 'text' && item.text) {
      clipboard.writeText(item.text);
    } else if (item.kind === 'image' && item.imagePath) {
      clipboard.writeImage(nativeImage.createFromPath(item.imagePath));
    } else if (item.kind === 'files' && item.files) {
      clipboard.writeBuffer('FileNameW', bufferFromPaths(item.files));
    }
  });

  ipcMain.on(IPC.OPEN_ITEM, (_e, id: string) => {
    const item = store.getItems().find(i => i.id === id);
    if (!item) return;
    if (item.kind === 'files' && item.files?.length) shell.openPath(item.files[0]);
    else if (item.kind === 'image' && item.imagePath) shell.openPath(item.imagePath);
    else if (item.kind === 'text' && item.text) {
      // 文本用系统默认文本编辑器打开（写临时文件）
      const fs = require('fs');
      const os = require('os');
      const p = path.join(os.tmpdir(), `clipboard-relay-${id.slice(0, 8)}.txt`);
      fs.writeFileSync(p, item.text, 'utf-8');
      shell.openPath(p);
    }
  });

  ipcMain.on(IPC.DELETE_ITEM, (_e, id: string) => {
    store.deleteItem(id);
    pushState();
  });

  ipcMain.on(IPC.ADD_FILES, (_e, files: string[]) => {
    if (!Array.isArray(files) || files.length === 0) return;
    store.addFileItem(files);
    pushState();
  });

  ipcMain.on(IPC.OPEN_SETTINGS, () => { openSettings(); });
  ipcMain.on('settings:close', () => {
    if (settingsWindow && !settingsWindow.isDestroyed()) settingsWindow.close();
  });
}

/** Windows 剪贴板 CF_HDROP 格式（简化版，供复制文件用） */
function bufferFromPaths(files: string[]): Buffer {
  const paths = files.map(f => f + '\0').join('') + '\0';
  const buf = Buffer.alloc(20 + paths.length * 2);
  let off = 0;
  buf.writeUInt32LE(20, off); off += 4;      // header size
  buf.writeUInt32LE(0, off); off += 4;       // flags
  buf.writeUInt32LE(0, off); off += 4;       // wDragImage
  buf.writeUInt32LE(0, off); off += 4;       // iDragImage
  buf.writeUInt32LE(files.length, off); off += 4; // file count
  // 简化：直接写宽字符路径（真实 CF_HDROP 需 DROPFILES 结构，阶段二完善）
  for (const f of files) {
    buf.write(f + '\0', off, 'utf16le');
    off += (f.length + 1) * 2;
  }
  return buf;
}

/** 全局快捷键：读配置值，支持设置面板修改 */
function registerHotkey(): void {
  globalShortcut.unregisterAll();
  const cfg = store.getConfig();
  try {
    const ok = globalShortcut.register(cfg.hotkey, () => {
      if (expanded) collapse(); else expand();
    });
    if (!ok) console.warn('快捷键注册失败（可能被占用）:', cfg.hotkey);
  } catch (e) {
    console.warn('快捷键注册失败', e);
  }
}

/** 配置变化带来的副作用：开机自启、快捷键、透明度、几何 */
function applyConfigEffects(patch: Partial<import('../shared/types').AppConfig>): void {
  const cfg = store.getConfig();
  if ('autoLaunch' in patch) {
    try { app.setLoginItemSettings({ openAtLogin: cfg.autoLaunch }); } catch { /* ignore */ }
  }
  if ('hotkey' in patch) registerHotkey();
  if ('opacity' in patch && trayWindow && !trayWindow.isDestroyed()) {
    try { trayWindow.setOpacity(cfg.opacity); } catch { /* ignore */ }
  }
}

app.whenReady().then(() => {
  // 单实例
  const gotLock = app.requestSingleInstanceLock();
  if (!gotLock) { app.quit(); return; }

  app.on('second-instance', () => { if (trayWindow) expand(); });

  createTrayWindow();
  registerIPC();
  startPolling();
  startCapturePolling();
  registerHotkey();

  // 启动时先采集一次剪贴板
  setTimeout(() => { if (store.captureClipboard()) pushState(); }, 300);

  app.on('activate', () => { if (!trayWindow) createTrayWindow(); });
});

app.on('window-all-closed', () => { /* 常驻后台，不退出 */ });
app.on('before-quit', () => {
  if (pollTimer) clearInterval(pollTimer);
  if (captureTimer) clearInterval(captureTimer);
  globalShortcut.unregisterAll();
});
