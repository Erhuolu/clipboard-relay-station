/** 托盘窗口 preload：安全桥接 IPC 给渲染进程 */
import { contextBridge, ipcRenderer, webUtils } from 'electron';
import { IPC, TrayItem, AppConfig } from '../shared/types';

contextBridge.exposeInMainWorld('api', {
  onState: (cb: (s: unknown) => void) => ipcRenderer.on(IPC.STATE, (_e, s) => cb(s)),
  onItems: (cb: (items: TrayItem[]) => void) => ipcRenderer.on(IPC.ITEMS_CHANGED, (_e, items) => cb(items)),
  getItems: (): Promise<TrayItem[]> => ipcRenderer.invoke(IPC.GET_ITEMS),
  getConfig: (): Promise<AppConfig> => ipcRenderer.invoke(IPC.GET_CONFIG),
  setConfig: (patch: Partial<AppConfig>): Promise<AppConfig> => ipcRenderer.invoke(IPC.SET_CONFIG, patch),
  copyItem: (id: string) => ipcRenderer.send(IPC.COPY_ITEM, id),
  openItem: (id: string) => ipcRenderer.send(IPC.OPEN_ITEM, id),
  deleteItem: (id: string) => ipcRenderer.send(IPC.DELETE_ITEM, id),
  addFiles: (files: string[]) => ipcRenderer.send(IPC.ADD_FILES, files),
  /** Electron 33+ 取拖入文件的真实路径（File.path 已废弃） */
  getFilePath: (file: File) => webUtils.getPathForFile(file),
  openSettings: () => ipcRenderer.send(IPC.OPEN_SETTINGS),
  collapse: () => ipcRenderer.send(IPC.COLLAPSE)
});
