/** 共享类型定义：主进程与渲染进程共用 */

/** 条目种类 */
export type ItemKind = 'text' | 'image' | 'files';

/** 一个中转条目 */
export interface TrayItem {
  id: string;
  kind: ItemKind;
  /** 文本内容（kind=text） */
  text?: string;
  /** 图片文件路径（kind=image，持久化到数据目录） */
  imagePath?: string;
  /** 文件路径列表（kind=files） */
  files?: string[];
  /** 显示标签 */
  label?: string;
  /** 来源：clipboard / vault / drop */
  source: string;
  createdAt: number;
  expiresAt: number;
  /** 去重 hash */
  key: string;
}

/** 贴边方向 */
export type Edge = 'right' | 'left' | 'top';

/** 应用配置 */
export interface AppConfig {
  edge: Edge;
  /** 托盘宽度（px） */
  width: number;
  /** 高度占屏幕比例 0.3~0.9 */
  heightRatio: number;
  /** 鼠标跟随显示器 or 主显示器 */
  scope: 'cursor' | 'primary';
  /** 全屏时暂停（V52 的坑，默认关闭） */
  pauseOnFullscreen: boolean;
  /** 自动采集剪贴板 */
  autoCapture: boolean;
  theme: string;
  /** 透明度 0.25~1 */
  opacity: number;
  /** 展开延迟 ms */
  expandDelay: number;
  /** 收起延迟 ms */
  collapseDelay: number;
  /** 保留小时数 */
  retentionHours: number;
  sortMode: 'added' | 'name';
  listMode: boolean;
}

export const DEFAULT_CONFIG: AppConfig = {
  edge: 'right',
  width: 400,
  heightRatio: 0.6,
  scope: 'cursor',
  pauseOnFullscreen: false,
  autoCapture: true,
  theme: 'azure',
  opacity: 0.72,
  expandDelay: 80,
  collapseDelay: 200,
  retentionHours: 2,
  sortMode: 'added',
  listMode: false
};

/** IPC 通道名 */
export const IPC = {
  // 渲染 → 主
  ENGAGE: 'tray:engage',
  DISENGAGE: 'tray:disengage',
  EXPAND: 'tray:expand',
  COLLAPSE: 'tray:collapse',
  GET_ITEMS: 'tray:get-items',
  COPY_ITEM: 'tray:copy-item',
  OPEN_ITEM: 'tray:open-item',
  DELETE_ITEM: 'tray:delete-item',
  ADD_FILES: 'tray:add-files',
  OPEN_SETTINGS: 'tray:open-settings',
  GET_CONFIG: 'cfg:get',
  SET_CONFIG: 'cfg:set',
  // 主 → 渲染
  STATE: 'tray:state',
  ITEMS_CHANGED: 'tray:items-changed'
} as const;
