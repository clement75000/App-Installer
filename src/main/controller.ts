import { APPS } from '../catalog/index.ts';
import type { ReleaseLocation } from '../core/app-definition.ts';
import { detectVisibility, type RepoVisibility } from '../core/github-source.ts';
import type { InstallerPaths } from '../core/paths.ts';
import { appSettingsSchema, settingsSchema, type Settings } from '../core/state.ts';
import type { BrowserWindow } from 'electron';
import type { AppSettingsPatch, CommunityStatus, InstallerStatus } from '../shared/ipc.ts';
import { AppController, type SharedContext } from './app-controller.ts';
import { detectCommunities, pickCommunityFolder } from './prerequisites.ts';
import { PRODUCT } from './product.ts';
import { SelfUpdater } from './self-update.ts';
import { loadSettings, loadToken, saveSettings, saveToken } from './store.ts';

const message = (error: unknown) => (error instanceof Error ? error.message : String(error));

/** Owns the installer-wide state (settings, token) and one AppController per catalog app. */
export class InstallerController {
  private settings: Settings;
  private token: string | undefined;
  /** Last answer GitHub gave for each releases repository (`owner/repo`); missing: not known yet. */
  private readonly visibility = new Map<string, RepoVisibility>();
  private error: string | undefined;
  private community: CommunityStatus | undefined;
  private readonly apps = new Map<string, AppController>();
  private readonly paths: InstallerPaths;
  private readonly installerVersion: string;
  /** New versions of the installer itself. */
  readonly selfUpdater: SelfUpdater;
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
    this.selfUpdater = new SelfUpdater({
      root: paths.updates,
      installerVersion,
      automatic: () => this.settings.autoUpdate,
      changed: () => {
        this.changed();
      },
    });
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
      paths,
      setInstallFolder: (appId, installFolder) => {
        const stored = appSettingsSchema.parse({
          ...controller.settings.apps[appId],
          installFolder,
        });
        return controller.saveSettings({
          ...controller.settings,
          apps: { ...controller.settings.apps, [appId]: stored },
        });
      },
      releaseToken: (location) => controller.releaseToken(location),
      setCommunityFolder: (communityFolder) => controller.setCommunityFolder(communityFolder),
      changed: () => {
        controller.changed();
      },
    };
    for (const app of APPS) {
      controller.apps.set(app.id, await AppController.create(app, shared));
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
      selfUpdate: this.selfUpdater.getStatus(),
      autoUpdate: this.settings.autoUpdate,
      apps,
      selectedApp: selected?.id ?? '',
      hasToken: this.token !== undefined,
      tokenNeeded: this.tokenNeeded(),
      releaseRepos: this.releaseRepos(),
      community: this.community,
      error: this.error,
    };
  }

  async selectApp(appId: string): Promise<void> {
    this.app(appId);
    await this.saveSettings({ ...this.settings, selectedApp: appId });
  }

  async setAutoUpdate(autoUpdate: boolean): Promise<void> {
    await this.saveSettings({ ...this.settings, autoUpdate });
    await this.selfUpdater.settingChanged();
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

  /**
   * Checks again whether the repository is public, then picks the token: none for a public
   * repository, so an expired token can't break downloads anyone could make. When GitHub can't
   * say, the last answer stands, and with none the saved token is used.
   */
  private async releaseToken(location: ReleaseLocation): Promise<string | undefined> {
    const key = `${location.owner}/${location.repo}`;
    const detected = await detectVisibility(location);
    if (detected && detected !== this.visibility.get(key)) {
      this.visibility.set(key, detected);
      this.changed();
    }
    return this.visibility.get(key) === 'public' ? undefined : this.token;
  }

  /** A token may be needed unless every app's releases repository is known to be public. */
  private tokenNeeded(): boolean {
    return APPS.some(
      ({ releases }) => this.visibility.get(`${releases.owner}/${releases.repo}`) !== 'public',
    );
  }

  private releaseRepos(): InstallerStatus['releaseRepos'] {
    const keys = new Set(APPS.map(({ releases }) => `${releases.owner}/${releases.repo}`));
    return [...keys].map((key) => ({
      url: `https://github.com/${key}`,
      visibility: this.visibility.get(key),
    }));
  }

  /** Looks up the detected Community folder again and publishes the one in use. */
  async refreshCommunity(): Promise<void> {
    const detected = await detectCommunities().catch(() => []);
    const chosen = this.settings.communityFolder;
    this.community = { path: chosen ?? detected[0]?.path, chosen: chosen !== undefined, detected };
    this.changed();
  }

  async chooseCommunityFolder(window: BrowserWindow | undefined): Promise<void> {
    const folder = await pickCommunityFolder(window, this.community?.path);
    if (folder) await this.setCommunityFolder(folder);
  }

  /** Uses a detected install's folder; refuses any path that is not one of them. */
  async useDetectedCommunityFolder(path: string): Promise<void> {
    const detected = this.community?.detected ?? [];
    const install = detected.find((candidate) => candidate.path === path);
    if (!install) throw new Error('That folder is not a detected simulator install.');
    // The newest install is the default: picking it is the same as letting detection decide.
    await this.setCommunityFolder(install === detected[0] ? undefined : install.path);
  }

  /** Saves the Community folder (undefined: use the detected one) and checks every app again. */
  async setCommunityFolder(folder: string | undefined): Promise<void> {
    // An undefined folder is dropped when the settings are written: detection takes over again.
    await this.saveSettings({ ...this.settings, communityFolder: folder });
    await this.refreshCommunity();
    for (const controller of this.all()) void controller.checkPrerequisites();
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
