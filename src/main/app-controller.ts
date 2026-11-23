import { networkInterfaces } from 'node:os';
import type { BrowserWindow } from 'electron';
import type { AppDefinition } from '../core/app-definition.ts';
import { GithubReleaseSource } from '../core/github-source.ts';
import { buildDir, installBuild, readInstallState, rollback, uninstall } from '../core/install.ts';
import { resolveLaunch, serverUrls } from '../core/launch.ts';
import type { AppPaths } from '../core/paths.ts';
import type { PrerequisiteFix } from '../core/prerequisites.ts';
import { isInstallerSupported, latestBuild, type ReleaseIndex } from '../core/releases.ts';
import { resolveAppSettings, type AppSettings, type Settings } from '../core/state.ts';
import type { AppStatus, PrerequisitesStatus, ServerStatus } from '../shared/ipc.ts';
import { checkPrerequisites, fixPrerequisite, removeFirewallRule } from './prerequisites.ts';
import { ServerProcess } from './server-process.ts';

const message = (error: unknown) => (error instanceof Error ? error.message : String(error));

/** What every app shares, owned by the InstallerController. */
export interface SharedContext {
  installerVersion: string;
  settings(): Settings;
  token(): string | undefined;
  setCommunityFolder(folder: string): Promise<void>;
  changed(): void;
}

/** Installs, updates and runs one app of the catalog. */
export class AppController {
  readonly app: AppDefinition;
  private status: AppStatus;
  private index: ReleaseIndex | undefined;
  private readonly server: ServerProcess;
  private readonly paths: AppPaths;
  private readonly shared: SharedContext;

  private constructor(
    app: AppDefinition,
    paths: AppPaths,
    shared: SharedContext,
    status: AppStatus,
  ) {
    this.app = app;
    this.paths = paths;
    this.shared = shared;
    this.status = status;
    this.server = new ServerProcess({
      onLine: (line) => {
        const pairingCode = app.launch.pairingCode?.(line);
        if (pairingCode) this.setServer({ pairingCode });
      },
      onReady: () => {
        this.setServer({ state: 'running' });
      },
      onExit: (error) => {
        this.setServer({ state: error ? 'failed' : 'stopped', error, pairingCode: undefined });
      },
    });
  }

  static async create(app: AppDefinition, paths: AppPaths, shared: SharedContext) {
    return new AppController(app, paths, shared, {
      id: app.id,
      name: app.name,
      description: app.description,
      pairs: app.launch.pairingCode !== undefined,
      settings: resolveAppSettings(shared.settings(), app.id, app.launch.defaultPort),
      installed: await readInstallState(paths.root),
      latest: undefined,
      installerTooOld: false,
      task: { kind: 'idle' },
      server: { state: 'stopped', urls: [], pairingCode: undefined, error: undefined },
      prerequisites: { items: undefined, checking: false, fixing: undefined },
      error: undefined,
    });
  }

  getStatus(): AppStatus {
    return this.status;
  }

  get running(): boolean {
    return this.server.running;
  }

  /** Call after the shared settings changed. */
  settingsChanged() {
    const settings = this.appSettings();
    const channelChanged = settings.channel !== this.status.settings.channel;
    this.update({ settings });
    if (channelChanged) this.refreshLatest();
  }

  async checkForUpdates(): Promise<void> {
    await this.runTask(async () => {
      this.update({ task: { kind: 'checking' } });
      const result = await this.source().fetchIndex();
      if (!result.ok) throw new Error(`The build list is invalid: ${result.error}`);
      this.index = result.index;
      this.refreshLatest();
    });
  }

  async install(): Promise<void> {
    await this.runTask(async () => {
      const build = this.status.latest;
      if (!build) throw new Error('No build to install. Check for updates first.');
      if (this.status.installerTooOld)
        throw new Error('This installer is too old: update it first.');
      const zip = await this.source().downloadBuild(build, (receivedBytes, totalBytes) => {
        this.update({ task: { kind: 'downloading', receivedBytes, totalBytes } });
      });
      this.update({ task: { kind: 'installing' } });
      await this.whileStopped(async () => {
        this.update({ installed: await installBuild(this.paths.root, build, zip) });
      });
    });
  }

  async rollback(): Promise<void> {
    await this.runTask(() =>
      this.whileStopped(async () => {
        this.update({ installed: await rollback(this.paths.root) });
      }),
    );
  }

  /** Stops the app, deletes its builds (and data unless `keepData`) and its firewall rule. */
  async uninstall(keepData: boolean): Promise<void> {
    await this.runTask(async () => {
      this.update({ task: { kind: 'uninstalling' } });
      await this.stop();
      const installed = await uninstall(this.paths.root, this.paths.data, { keepData });
      this.update({ installed });
      await removeFirewallRule(this.app);
    });
    void this.checkPrerequisites();
  }

  async start(): Promise<void> {
    const build = this.status.installed.current;
    if (!build || this.server.running) return;
    const settings = this.appSettings();
    const launch = resolveLaunch(this.app.launch, {
      buildDir: buildDir(this.paths.root, build),
      dataDir: this.paths.data,
      port: settings.port,
      lanAccess: settings.lanAccess,
    });
    this.setServer({
      state: 'starting',
      error: undefined,
      urls: serverUrls(networkInterfaces(), settings),
    });
    try {
      await this.server.start(launch, this.paths.log, this.paths.data);
    } catch (error) {
      this.setServer({ state: 'failed', error: message(error) });
    }
  }

  async stop(): Promise<void> {
    if (!this.server.running) return;
    this.setServer({ state: 'stopping' });
    await this.server.stop();
  }

  async checkPrerequisites(): Promise<void> {
    if (this.status.prerequisites.checking) return;
    this.setPrerequisites({ checking: true });
    try {
      const items = await checkPrerequisites(this.app, this.shared.settings(), this.appSettings());
      this.setPrerequisites({ items });
    } catch (error) {
      this.update({ error: message(error) });
    } finally {
      this.setPrerequisites({ checking: false });
    }
  }

  async fixPrerequisite(kind: PrerequisiteFix, window: BrowserWindow | undefined): Promise<void> {
    if (this.status.prerequisites.fixing) return;
    this.update({ error: undefined });
    this.setPrerequisites({ fixing: kind });
    try {
      const settings = this.shared.settings();
      const change = await fixPrerequisite(kind, this.app, settings, this.appSettings(), window);
      if (change) await this.shared.setCommunityFolder(change.communityFolder);
    } catch (error) {
      this.update({ error: message(error) });
    } finally {
      this.setPrerequisites({ fixing: undefined });
    }
    await this.checkPrerequisites();
  }

  private appSettings(): AppSettings {
    return resolveAppSettings(this.shared.settings(), this.app.id, this.app.launch.defaultPort);
  }

  /**
   * Where this app's builds come from. Every app is `access.kind === 'github-token'` today; a
   * `license` kind will add its own source here (docs/licensing.md).
   */
  private source(): GithubReleaseSource {
    return new GithubReleaseSource({ ...this.app.releases, token: this.shared.token() });
  }

  /** Stops the server around `work` and starts it again if it was running. */
  private async whileStopped(work: () => Promise<void>) {
    const restart = this.server.running;
    await this.server.stop();
    await work();
    if (restart) await this.start();
  }

  private refreshLatest() {
    if (!this.index) return;
    this.update({
      latest: latestBuild(this.index, this.status.settings.channel),
      installerTooOld: !isInstallerSupported(this.index, this.shared.installerVersion),
    });
  }

  private async runTask(work: () => Promise<void>): Promise<void> {
    if (this.status.task.kind !== 'idle') return;
    this.update({ error: undefined });
    try {
      await work();
    } catch (error) {
      this.update({ error: message(error) });
    } finally {
      this.update({ task: { kind: 'idle' } });
    }
  }

  private setServer(patch: Partial<ServerStatus>) {
    this.update({ server: { ...this.status.server, ...patch } });
  }

  private setPrerequisites(patch: Partial<PrerequisitesStatus>) {
    this.update({ prerequisites: { ...this.status.prerequisites, ...patch } });
  }

  private update(patch: Partial<AppStatus>) {
    this.status = { ...this.status, ...patch };
    this.shared.changed();
  }
}
