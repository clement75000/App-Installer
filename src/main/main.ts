import { mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import { addStartMenuShortcut } from './shortcut.ts';
import { app, BrowserWindow, dialog, ipcMain, screen, shell } from 'electron';
import { z } from 'zod';
import { installerPaths } from '../core/paths.ts';
import type { PrerequisiteFix } from '../core/prerequisites.ts';
import { channelSchema } from '../core/releases.ts';
import { IPC, type InstallerStatus } from '../shared/ipc.ts';
import { webUrl } from '../shared/links.ts';
import { InstallerController } from './controller.ts';
import { PRODUCT } from './product.ts';

const localAppData = process.env.LOCALAPPDATA ?? app.getPath('userData');
const paths = installerPaths(join(localAppData, PRODUCT.dataFolder));
let window: BrowserWindow | undefined;
let controller: InstallerController | undefined;

const appIdSchema = z.string().min(1);
const settingsPatchSchema = z
  .object({
    channel: channelSchema,
    port: z.number().int().min(1024).max(65_535),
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
  // Tall enough for the tallest page (Installer settings with GitHub access) not to scroll, but
  // never taller than the screen.
  const workArea = screen.getPrimaryDisplay().workAreaSize;
  window = new BrowserWindow({
    // Wide enough for the Home page's two columns of cards.
    width: Math.min(1180, workArea.width),
    height: Math.min(860, workArea.height),
    minWidth: 720,
    minHeight: 560,
    title: PRODUCT.name,
    autoHideMenuBar: true,
    webPreferences: {
      preload: join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      sandbox: true,
    },
  });
  // Web links open in the default browser, never inside the installer; other protocols are dropped.
  window.webContents.setWindowOpenHandler(({ url }) => {
    const link = webUrl(url);
    if (link) void shell.openExternal(link);
    return { action: 'deny' };
  });
  const devServer = process.env.ELECTRON_RENDERER_URL;
  if (devServer) void window.loadURL(devServer);
  else void window.loadFile(join(__dirname, 'renderer', 'index.html'));
  window.on('closed', () => {
    window = undefined;
  });
}

/** Registers a handler whose first argument is an app id from the catalog. */
function forApp(
  channel: string,
  c: InstallerController,
  handle: (appId: string, ...args: unknown[]) => Promise<void>,
) {
  ipcMain.handle(channel, (_event, appId: unknown, ...args: unknown[]) => {
    const id = appIdSchema.parse(appId);
    c.app(id); // rejects ids outside the catalog
    return handle(id, ...args);
  });
}

function registerIpc(c: InstallerController) {
  ipcMain.handle(IPC.getStatus, () => c.getStatus());
  ipcMain.handle(IPC.checkSelfUpdate, () => c.selfUpdater.check());
  ipcMain.handle(IPC.installSelfUpdate, async () => {
    // Closing the window stops the apps, then installs the new version.
    if (await c.selfUpdater.prepareRestart()) window?.close();
  });
  ipcMain.handle(IPC.setAutoUpdate, (_event, enabled: unknown) =>
    c.setAutoUpdate(z.boolean().parse(enabled)),
  );
  forApp(IPC.selectApp, c, (id) => c.selectApp(id));
  forApp(IPC.checkForUpdates, c, (id) => c.app(id).checkForUpdates());
  forApp(IPC.install, c, (id) => c.app(id).install());
  forApp(IPC.rollback, c, (id) => c.app(id).rollback());
  forApp(IPC.copyToCommunity, c, (id) => c.app(id).copyToCommunity());
  forApp(IPC.uninstall, c, (id, keepData) => c.app(id).uninstall(keepData === true));
  forApp(IPC.start, c, (id) => c.app(id).start());
  forApp(IPC.stop, c, (id) => c.app(id).stop());
  forApp(IPC.updateAppSettings, c, (id, patch) =>
    c.updateAppSettings(id, settingsPatchSchema.parse(patch)),
  );
  forApp(IPC.chooseInstallFolder, c, async (id) => {
    const controller = c.app(id);
    const options: Electron.OpenDialogOptions = {
      title: `Choose where to install ${controller.app.name}`,
      defaultPath: controller.installFolder,
      properties: ['openDirectory', 'createDirectory'],
    };
    const result = window
      ? await dialog.showOpenDialog(window, options)
      : await dialog.showOpenDialog(options);
    const folder = result.filePaths[0];
    if (!result.canceled && folder) await controller.moveTo(folder);
  });
  forApp(IPC.resetInstallFolder, c, (id) => c.app(id).moveTo(undefined));
  forApp(IPC.openInstallFolder, c, async (id) => {
    const folder = c.app(id).installFolder;
    await mkdir(folder, { recursive: true });
    await shell.openPath(folder);
  });
  forApp(IPC.checkPrerequisites, c, (id) => c.app(id).checkPrerequisites());
  forApp(IPC.fixPrerequisite, c, (id, kind) =>
    c.app(id).fixPrerequisite(prerequisiteFixSchema.parse(kind), window),
  );
  forApp(IPC.openLogs, c, async () => {
    await shell.openPath(paths.logs);
  });
  ipcMain.handle(IPC.setToken, (_event, token: unknown) =>
    c.setToken(z.string().nullable().parse(token)),
  );
  ipcMain.handle(IPC.chooseCommunityFolder, () => c.chooseCommunityFolder(window));
  ipcMain.handle(IPC.resetCommunityFolder, () => c.setCommunityFolder(undefined));
  ipcMain.handle(IPC.useDetectedCommunityFolder, (_event, path: unknown) =>
    c.useDetectedCommunityFolder(z.string().parse(path)),
  );
  ipcMain.handle(IPC.openCommunityFolder, async () => {
    const folder = c.getStatus().community?.path;
    if (folder) await shell.openPath(folder);
  });
  forApp(IPC.openWorkFolder, c, async (id) => {
    const folder = await c.app(id).workFolderPath();
    if (folder) await shell.openPath(folder);
  });
  forApp(IPC.importIntoWorkFolder, c, async (id) => {
    const controller = c.app(id);
    const spec = controller.getStatus().workFolder;
    if (!spec) return;
    const options: Electron.OpenDialogOptions = {
      title: `Import ${spec.noun} into ${controller.app.name}`,
      properties: ['openFile', 'multiSelections'],
      filters: [{ name: `${controller.app.name} ${spec.noun}`, extensions: spec.extensions }],
    };
    const result = window
      ? await dialog.showOpenDialog(window, options)
      : await dialog.showOpenDialog(options);
    if (!result.canceled && result.filePaths.length > 0) {
      await controller.importIntoWorkFolder(result.filePaths);
    }
  });
  ipcMain.handle(IPC.openUrl, async (_event, url: unknown) => {
    const link = webUrl(z.string().parse(url));
    if (link) await shell.openExternal(link);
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
    void controller.refreshCommunity();
    controller.selfUpdater.start();
    createWindow();
    addStartMenuShortcut();
    for (const appController of controller.all()) {
      void appController.checkForUpdates();
      void appController.checkPrerequisites();
      void appController.refreshCommunity();
    }
  });

  // The apps' servers belong to the installer: closing the window stops them. Then a downloaded
  // version of the installer can take its place.
  app.on('window-all-closed', () => {
    void (controller?.stopAll() ?? Promise.resolve()).finally(() => {
      controller?.selfUpdater.installOnExit();
      app.quit();
    });
  });
}
