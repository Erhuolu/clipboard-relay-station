/** 设置窗口 preload：配置读写、目录选择、关闭窗口 */
import { contextBridge, ipcRenderer } from 'electron';
import { IPC, AppConfig } from '../shared/types';

contextBridge.exposeInMainWorld('settingsApi', {
  getConfig: (): Promise<AppConfig> => ipcRenderer.invoke(IPC.GET_CONFIG),
  setConfig: (patch: Partial<AppConfig>): Promise<AppConfig> => ipcRenderer.invoke(IPC.SET_CONFIG, patch),
  pickVaultDir: (): Promise<string | null> => ipcRenderer.invoke(IPC.PICK_VAULT_DIR),
  openVaultDir: (): void => ipcRenderer.send(IPC.OPEN_VAULT_DIR),
  close: () => ipcRenderer.send('settings:close')
});
