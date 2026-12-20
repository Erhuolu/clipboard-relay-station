/** 窗口几何计算：对照 V52 的 K() 函数 */
import { screen, Display } from 'electron';
import { AppConfig, Edge } from '../shared/types';

export interface Rect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface Geometry {
  displayId: number;
  displayBounds: Rect;
  edge: Edge;
  /** 展开后的卡片区 */
  card: Rect;
  /** 收起态细条 */
  collapsed: Rect;
  /** 命中区（鼠标进入即触发展开） */
  hit: Rect;
  /** 托盘窗口完整尺寸 */
  window: Rect;
}

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

/** 取当前 Should 使用的显示器 */
export function pickDisplay(config: AppConfig): Display {
  if (config.scope === 'primary') return screen.getPrimaryDisplay();
  return screen.getDisplayNearestPoint(screen.getCursorScreenPoint());
}

/**
 * 计算托盘各矩形。
 * 对照 V52 K()：right/left 贴边时，卡片宽 = config.width，高 = 屏幕高×heightRatio（上限280）。
 */
export function computeGeometry(config: AppConfig, display: Display): Geometry {
  const r = display.workArea;
  const edge: Edge = ['right', 'left', 'top'].includes(config.edge) ? config.edge : 'right';

  const edgeSpan = edge === 'top' ? r.height : r.width; // 贴边方向上的可用跨度
  const crossSpan = edge === 'top' ? r.width : r.height; // 垂直方向跨度

  // 卡片在贴边方向上的厚度（top 用 width 配置，left/right 也用 width 配置）
  const thickness = clamp(Math.round(config.width), 240, Math.min(900, edgeSpan - 8));
  // 卡片在垂直方向上的长度
  const maxLen = Math.max(200, crossSpan - 16 - 24);
  const length = clamp(Math.round(crossSpan * config.heightRatio), Math.min(280, maxLen), maxLen);

  let card: Rect;
  let collapsed: Rect;
  let hit: Rect;
  let windowRect: Rect;

  if (edge === 'top') {
    const x = r.x + Math.round((r.width - length) / 2);
    card = { x, y: r.y, width: length, height: thickness };
    collapsed = { x, y: r.y, width: length, height: 8 };
    windowRect = { x: x - 8, y: r.y, width: length + 16, height: thickness + 8 };
    hit = { ...windowRect };
  } else {
    const y = r.y + Math.round((r.height - length) / 2);
    card = edge === 'right'
      ? { x: r.x + r.width - thickness, y, width: thickness, height: length }
      : { x: r.x, y, width: thickness, height: length };
    collapsed = edge === 'right'
      ? { x: r.x + r.width - 8, y, width: 8, height: length }
      : { x: r.x, y, width: 8, height: length };
    windowRect = edge === 'right'
      ? { x: card.x - 8, y: y - 8, width: thickness + 8, height: length + 16 }
      : { x: card.x, y: y - 8, width: thickness + 8, height: length + 16 };
    hit = { ...windowRect };
  }

  return {
    displayId: display.id,
    displayBounds: { x: display.bounds.x, y: display.bounds.y, width: display.bounds.width, height: display.bounds.height },
    edge,
    card,
    collapsed,
    hit,
    window: windowRect
  };
}

/** 点是否落在矩形内 */
export function pointInRect(x: number, y: number, rect: Rect, pad = 0): boolean {
  return x >= rect.x - pad && x <= rect.x + rect.width + pad &&
         y >= rect.y - pad && y <= rect.y + rect.height + pad;
}

/** 鼠标是否处于全屏（workArea ≈ bounds） */
export function isFullscreen(display: Display): boolean {
  const { bounds, workArea } = display;
  return workArea.width >= bounds.width - 2 &&
         workArea.height >= bounds.height - 2 &&
         workArea.x <= bounds.x + 2 &&
         workArea.y <= bounds.y + 2;
}
