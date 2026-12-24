import { contextBridge, ipcRenderer, type IpcRendererEvent } from 'electron';
import { IPC, type InstallerApi, type InstallerStatus } from '../shared/ipc.ts';

const call = (channel: string, ...args: unknown[]) =>
  ipcRenderer.invoke(channel, ...args) as Promise<void>;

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
  checkSelfUpdate: () => call(IPC.checkSelfUpdate),
  installSelfUpdate: () => call(IPC.installSelfUpdate),
  setAutoUpdate: (enabled) => call(IPC.setAutoUpdate, enabled),
  selectApp: (appId) => call(IPC.selectApp, appId),
  checkForUpdates: (appId) => call(IPC.checkForUpdates, appId),
  install: (appId) => call(IPC.install, appId),
  rollback: (appId) => call(IPC.rollback, appId),
  copyToCommunity: (appId) => call(IPC.copyToCommunity, appId),
  uninstall: (appId, keepData) => call(IPC.uninstall, appId, keepData),
  start: (appId) => call(IPC.start, appId),
  stop: (appId) => call(IPC.stop, appId),
  updateAppSettings: (appId, patch) => call(IPC.updateAppSettings, appId, patch),
  chooseInstallFolder: (appId) => call(IPC.chooseInstallFolder, appId),
  resetInstallFolder: (appId) => call(IPC.resetInstallFolder, appId),
  openInstallFolder: (appId) => call(IPC.openInstallFolder, appId),
  checkPrerequisites: (appId) => call(IPC.checkPrerequisites, appId),
  fixPrerequisite: (appId, kind) => call(IPC.fixPrerequisite, appId, kind),
  openLogs: (appId) => call(IPC.openLogs, appId),
  setToken: (token) => call(IPC.setToken, token),
  chooseCommunityFolder: () => call(IPC.chooseCommunityFolder),
  resetCommunityFolder: () => call(IPC.resetCommunityFolder),
  useDetectedCommunityFolder: (path) => call(IPC.useDetectedCommunityFolder, path),
  openCommunityFolder: () => call(IPC.openCommunityFolder),
  openWorkFolder: (appId) => call(IPC.openWorkFolder, appId),
  importIntoWorkFolder: (appId) => call(IPC.importIntoWorkFolder, appId),
  openUrl: (url) => call(IPC.openUrl, url),
};

contextBridge.exposeInMainWorld('installer', api);
