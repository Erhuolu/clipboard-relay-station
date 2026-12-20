/** 设置窗口渲染：读写配置，改动即时生效 */
import type { AppConfig } from '../shared/types';

// 默认值内联（渲染进程浏览器无 require，不能用 import 运行时值）
const DEFAULT_CONFIG: AppConfig = {
  edge: 'right', width: 400, heightRatio: 0.75, scope: 'cursor',
  pauseOnFullscreen: false, autoCapture: true, theme: 'violet',
  opacity: 1, expandDelay: 80, collapseDelay: 400,
  retentionHours: 1, sortMode: 'added', listMode: true,
  vaultDir: '', vaultEnabled: false, realtimeArchive: false,
  autoLaunch: false, hotkey: 'Alt+Shift+V'
};

declare global {
  interface Window {
    settingsApi: {
      getConfig: () => Promise<AppConfig>;
      setConfig: (p: Partial<AppConfig>) => Promise<AppConfig>;
      pickVaultDir: () => Promise<string | null>;
      openVaultDir: () => void;
      close: () => void;
    };
  }
}

let cfg: AppConfig;

function el(id: string): HTMLElement { return document.getElementById(id)!; }
function inp(id: string): HTMLInputElement { return document.getElementById(id) as HTMLInputElement; }

/** 分段按钮组：回填 + 绑定。key 用字符串避免类型体操 */
function bindSeg(id: string, key: keyof AppConfig, cast: (v: string) => string | number = v => v): void {
  const group = el(id);
  group.querySelectorAll('button').forEach(btn => {
    btn.addEventListener('click', async () => {
      const v = (btn as HTMLElement).dataset.value!;
      group.querySelectorAll('button').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      cfg = await window.settingsApi.setConfig({ [key]: cast(v) } as Partial<AppConfig>);
    });
  });
}

function segFill(id: string, value: string | number): void {
  el(id).querySelectorAll('button').forEach(b => {
    b.classList.toggle('active', (b as HTMLElement).dataset.value === String(value));
  });
}

/** 滑块：显示值格式化 + 绑定。getter 把显示值转成真实配置值 */
function bindRange(
  id: string, valueId: string, key: keyof AppConfig,
  fmt: (raw: number) => string, toCfg: (raw: number) => number
): void {
  const node = inp(id);
  node.addEventListener('input', async () => {
    const raw = Number(node.value);
    el(valueId).textContent = fmt(raw);
    cfg = await window.settingsApi.setConfig({ [key]: toCfg(raw) } as Partial<AppConfig>);
  });
}

function bindCheck(id: string, key: keyof AppConfig): void {
  const node = inp(id);
  node.addEventListener('change', async () => {
    cfg = await window.settingsApi.setConfig({ [key]: node.checked } as Partial<AppConfig>);
  });
}

/** 快捷键显示格式化：Alt+Shift+V → Alt + Shift + V */
function fmtHotkey(hk: string): string {
  return hk.replace(/\+/g, ' + ');
}

/** 填充所有控件状态 */
function fill(): void {
  segFill('seg-edge', cfg.edge);
  segFill('seg-scope', cfg.scope);
  segFill('seg-retention', cfg.retentionHours);
  segFill('seg-sort', cfg.sortMode);

  // 主题色
  el('themes').querySelectorAll('.theme').forEach(b => {
    b.classList.toggle('active', (b as HTMLElement).dataset.value === cfg.theme);
  });

  inp('opacity').value = String(Math.round(cfg.opacity * 100));
  el('v-opacity').textContent = String(Math.round(cfg.opacity * 100));
  inp('width').value = String(cfg.width);
  el('v-width').textContent = String(cfg.width);
  inp('heightRatio').value = String(Math.round(cfg.heightRatio * 100));
  el('v-height').textContent = String(Math.round(cfg.heightRatio * 100));

  inp('expandDelay').value = String(cfg.expandDelay);
  el('v-expand').textContent = cfg.expandDelay === 0 ? '立即弹出' : `${(cfg.expandDelay / 1000).toFixed(2)} 秒`;
  inp('collapseDelay').value = String(cfg.collapseDelay);
  el('v-collapse').textContent = `${(cfg.collapseDelay / 1000).toFixed(2)} 秒`;

  inp('autoCapture').checked = cfg.autoCapture;
  inp('pauseOnFullscreen').checked = cfg.pauseOnFullscreen;
  inp('listMode').checked = cfg.listMode;
  inp('autoLaunch').checked = cfg.autoLaunch;
  inp('realtimeArchive').checked = cfg.realtimeArchive;

  el('hotkey-display').textContent = fmtHotkey(cfg.hotkey);

  // 托管目录
  const hasVault = !!cfg.vaultDir;
  el('vault-name').textContent = hasVault ? (cfg.vaultDir.split(/[\\/]/).pop() || cfg.vaultDir) : '尚未选择目录';
  el('vault-path').textContent = cfg.vaultDir || '选择一个文件夹作为专属托管目录';
  const pill = el('vault-pill');
  pill.textContent = hasVault ? '已选择' : '未启用';
  pill.classList.toggle('on', hasVault);
}

// —— 绑定 ——
bindSeg('seg-edge', 'edge');
bindSeg('seg-scope', 'scope');
bindSeg('seg-retention', 'retentionHours', Number);
bindSeg('seg-sort', 'sortMode');

el('themes').querySelectorAll('.theme').forEach(btn => {
  btn.addEventListener('click', async () => {
    const v = (btn as HTMLElement).dataset.value!;
    el('themes').querySelectorAll('.theme').forEach(b => b.classList.remove('active'));
    btn.classList.add('active');
    cfg = await window.settingsApi.setConfig({ theme: v } as Partial<AppConfig>);
  });
});

bindRange('opacity', 'v-opacity', 'opacity', raw => String(raw), raw => raw / 100);
bindRange('width', 'v-width', 'width', raw => String(raw), raw => raw);
bindRange('heightRatio', 'v-height', 'heightRatio', raw => String(raw), raw => raw / 100);
bindRange('expandDelay', 'v-expand', 'expandDelay', raw => raw === 0 ? '立即弹出' : `${(raw / 1000).toFixed(2)} 秒`, raw => raw);
bindRange('collapseDelay', 'v-collapse', 'collapseDelay', raw => `${(raw / 1000).toFixed(2)} 秒`, raw => raw);

bindCheck('autoCapture', 'autoCapture');
bindCheck('pauseOnFullscreen', 'pauseOnFullscreen');
bindCheck('listMode', 'listMode');
bindCheck('autoLaunch', 'autoLaunch');

// 托管目录：选择 / 打开
el('btn-vault-change').addEventListener('click', async () => {
  const dir = await window.settingsApi.pickVaultDir();
  if (dir) {
    cfg = await window.settingsApi.setConfig({ vaultDir: dir, vaultEnabled: true });
    fill();
  }
});
el('btn-vault-open').addEventListener('click', () => {
  if (cfg.vaultDir) window.settingsApi.openVaultDir();
});

// 快捷键录制：点击后按下组合键
let recording = false;
el('btn-hotkey').addEventListener('click', () => {
  recording = true;
  const d = el('hotkey-display');
  d.textContent = '请按下组合键…';
  d.classList.add('recording');
});
document.addEventListener('keydown', async (e) => {
  if (!recording) return;
  e.preventDefault();
  // 忽略纯修饰键
  if (['Control', 'Alt', 'Shift', 'Meta'].includes(e.key)) return;
  const parts: string[] = [];
  if (e.ctrlKey) parts.push('Ctrl');
  if (e.altKey) parts.push('Alt');
  if (e.shiftKey) parts.push('Shift');
  let key = e.key;
  if (key === ' ') key = 'Space';
  else if (/^[a-z]$/i.test(key)) key = key.toUpperCase();
  parts.push(key);
  if (parts.length < 2) {
    el('hotkey-display').textContent = '请带修饰键（Alt/Ctrl/Shift）';
    return;
  }
  const hk = parts.join('+');
  recording = false;
  el('hotkey-display').classList.remove('recording');
  el('hotkey-display').textContent = fmtHotkey(hk);
  try {
    cfg = await window.settingsApi.setConfig({ hotkey: hk });
  } catch {
    el('hotkey-display').textContent = '快捷键冲突，请换一个';
  }
});

// 恢复默认
el('btn-reset').addEventListener('click', async () => {
  cfg = await window.settingsApi.setConfig(DEFAULT_CONFIG);
  fill();
});

el('btn-close').addEventListener('click', () => window.settingsApi.close());

// 初始化
window.settingsApi.getConfig().then(c => { cfg = c; fill(); });
