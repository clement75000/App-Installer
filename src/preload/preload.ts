import { contextBridge, ipcRenderer, type IpcRendererEvent } from 'electron';
import { IPC, type InstallerApi, type InstallerStatus } from '../shared/ipc.ts';

const api: InstallerApi = {
  getStatus: () => ipcRenderer.invoke(IPC.getStatus) as Promise<InstallerStatus>,
  onStatus: (listener) => {
    const handler = (_event: IpcRendererEvent, status: InstallerStatus) => {
      listener(status);
    };
    ipcRenderer.on(IPC.status, handler);
    return () => {
      ipcRenderer.off(IPC.status, handler);
    };
  },
  checkForUpdates: () => ipcRenderer.invoke(IPC.checkForUpdates) as Promise<void>,
  install: () => ipcRenderer.invoke(IPC.install) as Promise<void>,
  rollback: () => ipcRenderer.invoke(IPC.rollback) as Promise<void>,
  start: () => ipcRenderer.invoke(IPC.start) as Promise<void>,
  stop: () => ipcRenderer.invoke(IPC.stop) as Promise<void>,
  updateSettings: (patch) => ipcRenderer.invoke(IPC.updateSettings, patch) as Promise<void>,
  setToken: (token) => ipcRenderer.invoke(IPC.setToken, token) as Promise<void>,
  openUrl: (url) => ipcRenderer.invoke(IPC.openUrl, url) as Promise<void>,
  openLogs: () => ipcRenderer.invoke(IPC.openLogs) as Promise<void>,
  checkPrerequisites: () => ipcRenderer.invoke(IPC.checkPrerequisites) as Promise<void>,
  fixPrerequisite: (kind) => ipcRenderer.invoke(IPC.fixPrerequisite, kind) as Promise<void>,
};

contextBridge.exposeInMainWorld('installer', api);
