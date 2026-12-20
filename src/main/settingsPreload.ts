/** 设置窗口 preload：只暴露配置读写与关闭窗口 */
import { contextBridge, ipcRenderer } from 'electron';
import { IPC, AppConfig } from '../shared/types';

contextBridge.exposeInMainWorld('settingsApi', {
  getConfig: (): Promise<AppConfig> => ipcRenderer.invoke(IPC.GET_CONFIG),
  setConfig: (patch: Partial<AppConfig>): Promise<AppConfig> => ipcRenderer.invoke(IPC.SET_CONFIG, patch),
  close: () => ipcRenderer.send('settings:close')
});
