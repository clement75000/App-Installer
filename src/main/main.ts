import { join } from 'node:path';
import { app, BrowserWindow, ipcMain, shell } from 'electron';
import { z } from 'zod';
import { channelSchema } from '../core/releases.ts';
import type { PrerequisiteFix } from '../core/prerequisites.ts';
import { IPC, type InstallerStatus } from '../shared/ipc.ts';
import { InstallerController } from './controller.ts';
import { installerPaths } from './paths.ts';

const paths = installerPaths(process.env.LOCALAPPDATA ?? app.getPath('userData'));
let window: BrowserWindow | undefined;
let controller: InstallerController | undefined;

const settingsPatchSchema = z
  .object({
    channel: channelSchema,
    port: z.number().int(),
    lanAccess: z.boolean(),
  })
  .partial();

const prerequisiteFixSchema = z.enum([
  'choose-community',
  'install-mobiflight',
  'start-simbridge',
  'get-fbw-installer',
  'add-firewall-rule',
] satisfies PrerequisiteFix[]);

function publish(status: InstallerStatus) {
  window?.webContents.send(IPC.status, status);
}

function createWindow() {
  window = new BrowserWindow({
    width: 960,
    height: 720,
    minWidth: 640,
    minHeight: 560,
    title: 'Remote Cockpit Installer',
    autoHideMenuBar: true,
    webPreferences: {
      preload: join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      sandbox: true,
    },
  });
  // Links open in the default browser, never inside the installer.
  window.webContents.setWindowOpenHandler(({ url }) => {
    void shell.openExternal(url);
    return { action: 'deny' };
  });
  const devServer = process.env.ELECTRON_RENDERER_URL;
  if (devServer) void window.loadURL(devServer);
  else void window.loadFile(join(__dirname, 'renderer', 'index.html'));
  window.on('closed', () => {
    window = undefined;
  });
}

function registerIpc(c: InstallerController) {
  ipcMain.handle(IPC.getStatus, () => c.getStatus());
  ipcMain.handle(IPC.checkForUpdates, () => c.checkForUpdates());
  ipcMain.handle(IPC.install, () => c.install());
  ipcMain.handle(IPC.rollback, () => c.rollback());
  ipcMain.handle(IPC.start, () => c.start());
  ipcMain.handle(IPC.stop, () => c.stop());
  ipcMain.handle(IPC.updateSettings, (_event, patch: unknown) =>
    c.updateSettings(settingsPatchSchema.parse(patch)),
  );
  ipcMain.handle(IPC.setToken, (_event, token: unknown) =>
    c.setToken(z.string().nullable().parse(token)),
  );
  ipcMain.handle(IPC.openUrl, async (_event, url: unknown) => {
    const parsed = new URL(z.string().parse(url));
    if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
      await shell.openExternal(parsed.href);
    }
  });
  ipcMain.handle(IPC.checkPrerequisites, () => c.checkPrerequisites());
  ipcMain.handle(IPC.fixPrerequisite, (_event, kind: unknown) =>
    c.fixPrerequisite(prerequisiteFixSchema.parse(kind), window),
  );
  ipcMain.handle(IPC.openLogs, async () => {
    await shell.openPath(paths.logs);
  });
}

if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (window?.isMinimized()) window.restore();
    window?.focus();
  });

  void app.whenReady().then(async () => {
    controller = await InstallerController.create(paths, app.getVersion(), publish);
    registerIpc(controller);
    createWindow();
    void controller.checkForUpdates();
    void controller.checkPrerequisites();
  });

  // The server belongs to the installer: closing the window stops it.
  app.on('window-all-closed', () => {
    void (controller?.stop() ?? Promise.resolve()).finally(() => {
      app.quit();
    });
  });
}
