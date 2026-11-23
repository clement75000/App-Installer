import { APPS } from '../catalog/index.ts';
import { appPaths, type InstallerPaths } from '../core/migrate.ts';
import { appSettingsSchema, settingsSchema, type Settings } from '../core/state.ts';
import type { AppSettingsPatch, InstallerStatus } from '../shared/ipc.ts';
import { AppController, type SharedContext } from './app-controller.ts';
import { PRODUCT } from './product.ts';
import { loadSettings, loadToken, saveSettings, saveToken } from './store.ts';

const message = (error: unknown) => (error instanceof Error ? error.message : String(error));

/** Owns the installer-wide state (settings, token) and one AppController per catalog app. */
export class InstallerController {
  private settings: Settings;
  private token: string | undefined;
  private error: string | undefined;
  private readonly apps = new Map<string, AppController>();
  private readonly paths: InstallerPaths;
  private readonly installerVersion: string;
  private readonly publish: (status: InstallerStatus) => void;

  private constructor(
    paths: InstallerPaths,
    installerVersion: string,
    settings: Settings,
    publish: (status: InstallerStatus) => void,
  ) {
    this.paths = paths;
    this.installerVersion = installerVersion;
    this.settings = settings;
    this.publish = publish;
  }

  static async create(
    paths: InstallerPaths,
    installerVersion: string,
    publish: (status: InstallerStatus) => void,
  ): Promise<InstallerController> {
    const controller = new InstallerController(
      paths,
      installerVersion,
      await loadSettings(paths),
      publish,
    );
    controller.token = await loadToken(paths);
    const shared: SharedContext = {
      installerVersion,
      settings: () => controller.settings,
      token: () => controller.token,
      setCommunityFolder: (communityFolder) =>
        controller.saveSettings({ ...controller.settings, communityFolder }),
      changed: () => {
        controller.changed();
      },
    };
    for (const app of APPS) {
      controller.apps.set(app.id, await AppController.create(app, appPaths(paths, app.id), shared));
    }
    return controller;
  }

  /** The app to act on; throws for an id outside the catalog. */
  app(appId: string): AppController {
    const controller = this.apps.get(appId);
    if (!controller) throw new Error(`Unknown app ${appId}`);
    return controller;
  }

  all(): AppController[] {
    return [...this.apps.values()];
  }

  getStatus(): InstallerStatus {
    const apps = this.all().map((controller) => controller.getStatus());
    const selected = apps.find((app) => app.id === this.settings.selectedApp) ?? apps[0];
    return {
      productName: PRODUCT.name,
      installerVersion: this.installerVersion,
      apps,
      selectedApp: selected?.id ?? '',
      hasToken: this.token !== undefined,
      error: this.error,
    };
  }

  async selectApp(appId: string): Promise<void> {
    this.app(appId);
    await this.saveSettings({ ...this.settings, selectedApp: appId });
  }

  async updateAppSettings(appId: string, patch: AppSettingsPatch): Promise<void> {
    const app = this.app(appId);
    const defined = Object.fromEntries(
      Object.entries(patch).filter(([, value]) => value !== undefined),
    );
    const appSettings = appSettingsSchema.parse({ ...this.settings.apps[appId], ...defined });
    await this.saveSettings({
      ...this.settings,
      apps: { ...this.settings.apps, [appId]: appSettings },
    });
    if (patch.port !== undefined || patch.lanAccess !== undefined) void app.checkPrerequisites();
  }

  async setToken(token: string | null): Promise<void> {
    try {
      const trimmed = token?.trim() || null;
      await saveToken(this.paths, trimmed);
      this.token = trimmed ?? undefined;
      this.error = undefined;
    } catch (error) {
      this.error = message(error);
    }
    this.changed();
  }

  async stopAll(): Promise<void> {
    await Promise.all(this.all().map((controller) => controller.stop()));
  }

  private async saveSettings(next: Settings): Promise<void> {
    this.settings = settingsSchema.parse(next);
    await saveSettings(this.paths, this.settings);
    for (const controller of this.all()) controller.settingsChanged();
    this.changed();
  }

  private changed() {
    this.publish(this.getStatus());
  }
}
