/** 设置窗口渲染：读写配置，改动即时生效 */
import type { AppConfig } from '../shared/types';

// 默认值内联（渲染进程浏览器无 require，不能用 import 运行时值）
const DEFAULT_CONFIG: AppConfig = {
  edge: 'right', width: 400, heightRatio: 0.6, scope: 'cursor',
  pauseOnFullscreen: false, autoCapture: true, theme: 'azure',
  opacity: 0.72, expandDelay: 80, collapseDelay: 200,
  retentionHours: 2, sortMode: 'added', listMode: false
};

declare global {
  interface Window {
    settingsApi: {
      getConfig: () => Promise<AppConfig>;
      setConfig: (p: Partial<AppConfig>) => Promise<AppConfig>;
      close: () => void;
    };
  }
}

let cfg: AppConfig;

function el(id: string): HTMLElement { return document.getElementById(id)!; }
function input(id: string): HTMLInputElement { return document.getElementById(id) as HTMLInputElement; }
function select(id: string): HTMLSelectElement { return document.getElementById(id) as HTMLSelectElement; }

/** 分段按钮组：回填选中态 + 绑定点击 */
function bindSeg(id: string, key: 'edge' | 'scope' | 'sortMode'): void {
  const group = el(id);
  group.querySelectorAll('button').forEach(btn => {
    btn.addEventListener('click', async () => {
      const v = (btn as HTMLElement).dataset.value!;
      group.querySelectorAll('button').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      cfg = await window.settingsApi.setConfig({ [key]: v } as Partial<AppConfig>);
    });
  });
}

/** 滑块：回填值 + 绑定 input 事件。scale: 显示值→实际值的除数 */
function bindRange(id: string, valueId: string, key: 'width' | 'heightRatio' | 'expandDelay' | 'collapseDelay', scale = 1): void {
  const node = input(id);
  node.addEventListener('input', async () => {
    const raw = Number(node.value);
    el(valueId).textContent = String(raw);
    cfg = await window.settingsApi.setConfig({ [key]: raw / scale } as Partial<AppConfig>);
  });
}

/** 开关 */
function bindCheck(id: string, key: 'autoCapture' | 'pauseOnFullscreen'): void {
  const node = input(id);
  node.addEventListener('change', async () => {
    cfg = await window.settingsApi.setConfig({ [key]: node.checked } as Partial<AppConfig>);
  });
}

function fill(): void {
  const segFill = (id: string, value: string) => {
    el(id).querySelectorAll('button').forEach(b => {
      b.classList.toggle('active', (b as HTMLElement).dataset.value === value);
    });
  };
  segFill('seg-edge', cfg.edge);
  segFill('seg-scope', cfg.scope);
  segFill('seg-sort', cfg.sortMode);

  input('width').value = String(cfg.width);
  el('v-width').textContent = String(cfg.width);
  input('heightRatio').value = String(Math.round(cfg.heightRatio * 100));
  el('v-height').textContent = String(Math.round(cfg.heightRatio * 100));
  input('expandDelay').value = String(cfg.expandDelay);
  el('v-expand').textContent = String(cfg.expandDelay);
  input('collapseDelay').value = String(cfg.collapseDelay);
  el('v-collapse').textContent = String(cfg.collapseDelay);

  input('autoCapture').checked = cfg.autoCapture;
  input('pauseOnFullscreen').checked = cfg.pauseOnFullscreen;
  select('retentionHours').value = String(cfg.retentionHours);
}

window.settingsApi.getConfig().then(c => {
  cfg = c;
  fill();
});

bindSeg('seg-edge', 'edge');
bindSeg('seg-scope', 'scope');
bindSeg('seg-sort', 'sortMode');

bindRange('width', 'v-width', 'width');
bindRange('heightRatio', 'v-height', 'heightRatio', 100);
bindRange('expandDelay', 'v-expand', 'expandDelay');
bindRange('collapseDelay', 'v-collapse', 'collapseDelay');

bindCheck('autoCapture', 'autoCapture');
bindCheck('pauseOnFullscreen', 'pauseOnFullscreen');

select('retentionHours').addEventListener('change', async (e) => {
  const value = Number((e.target as HTMLSelectElement).value);
  cfg = await window.settingsApi.setConfig({ retentionHours: value });
});

el('btn-reset').addEventListener('click', async () => {
  cfg = await window.settingsApi.setConfig(DEFAULT_CONFIG);
  fill();
});

el('btn-close').addEventListener('click', () => window.settingsApi.close());
