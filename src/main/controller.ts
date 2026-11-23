import { networkInterfaces } from 'node:os';
import type { BrowserWindow } from 'electron';
import { GithubReleaseSource } from '../core/github-source.ts';
import { buildDir, installBuild, readInstallState, rollback } from '../core/install.ts';
import { serverUrls } from '../core/launch.ts';
import { isInstallerSupported, latestBuild, type ReleaseIndex } from '../core/releases.ts';
import type { PrerequisiteFix } from '../core/prerequisites.ts';
import { settingsSchema } from '../core/state.ts';
import type {
  InstallerStatus,
  PrerequisitesStatus,
  ServerStatus,
  SettingsPatch,
} from '../shared/ipc.ts';
import { RELEASES, type InstallerPaths } from './paths.ts';
import { checkPrerequisites, fixPrerequisite } from './prerequisites.ts';
import { ServerProcess } from './server-process.ts';
import { loadSettings, loadToken, saveSettings, saveToken } from './store.ts';

const message = (error: unknown) => (error instanceof Error ? error.message : String(error));

/** Owns the installer's state; every change is pushed to the window through `publish`. */
export class InstallerController {
  private token: string | undefined;
  private index: ReleaseIndex | undefined;
  private readonly server: ServerProcess;

  private readonly paths: InstallerPaths;
  private status: InstallerStatus;
  private readonly publish: (status: InstallerStatus) => void;

  private constructor(
    paths: InstallerPaths,
    status: InstallerStatus,
    publish: (status: InstallerStatus) => void,
  ) {
    this.paths = paths;
    this.status = status;
    this.publish = publish;
    this.server = new ServerProcess({
      onPairingCode: (pairingCode) => {
        this.setServer({ pairingCode });
      },
      onReady: () => {
        this.setServer({ state: 'running' });
      },
      onExit: (error) => {
        this.setServer({ state: error ? 'failed' : 'stopped', error, pairingCode: undefined });
      },
    });
  }

  static async create(
    paths: InstallerPaths,
    installerVersion: string,
    publish: (status: InstallerStatus) => void,
  ): Promise<InstallerController> {
    const settings = await loadSettings(paths);
    const controller = new InstallerController(
      paths,
      {
        installerVersion,
        settings,
        hasToken: false,
        installed: await readInstallState(paths.root),
        latest: undefined,
        installerTooOld: false,
        task: { kind: 'idle' },
        server: { state: 'stopped', urls: [], pairingCode: undefined, error: undefined },
        prerequisites: { items: undefined, checking: false, fixing: undefined },
        error: undefined,
      },
      publish,
    );
    controller.token = await loadToken(paths);
    controller.update({ hasToken: controller.token !== undefined });
    return controller;
  }

  getStatus(): InstallerStatus {
    return this.status;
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
      const restart = this.server.running;
      await this.server.stop();
      this.update({ installed: await installBuild(this.paths.root, build, zip) });
      if (restart) await this.start();
    });
  }

  async rollback(): Promise<void> {
    await this.runTask(async () => {
      const restart = this.server.running;
      await this.server.stop();
      this.update({ installed: await rollback(this.paths.root) });
      if (restart) await this.start();
    });
  }

  async start(): Promise<void> {
    const build = this.status.installed.current;
    if (!build || this.server.running) return;
    const { settings } = this.status;
    this.setServer({
      state: 'starting',
      error: undefined,
      urls: serverUrls(networkInterfaces(), settings),
    });
    try {
      await this.server.start(
        buildDir(this.paths.root, build),
        this.paths.data,
        this.paths.logs,
        settings,
      );
    } catch (error) {
      this.setServer({ state: 'failed', error: message(error) });
    }
  }

  async stop(): Promise<void> {
    if (!this.server.running) return;
    this.setServer({ state: 'stopping' });
    await this.server.stop();
  }

  async updateSettings(patch: SettingsPatch): Promise<void> {
    const defined = Object.entries(patch).filter(([, value]) => value !== undefined);
    const settings = settingsSchema.parse({
      ...this.status.settings,
      ...Object.fromEntries(defined),
    });
    await saveSettings(this.paths, settings);
    this.update({ settings });
    if (patch.channel !== undefined) this.refreshLatest();
    if (patch.port !== undefined || patch.lanAccess !== undefined) void this.checkPrerequisites();
  }

  async setToken(token: string | null): Promise<void> {
    const trimmed = token?.trim() || null;
    await saveToken(this.paths, trimmed);
    this.token = trimmed ?? undefined;
    this.update({ hasToken: trimmed !== null, error: undefined });
  }

  async checkPrerequisites(): Promise<void> {
    if (this.status.prerequisites.checking) return;
    this.setPrerequisites({ checking: true });
    try {
      this.setPrerequisites({ items: await checkPrerequisites(this.status.settings) });
    } catch (error) {
      this.update({ error: message(error) });
    } finally {
      this.setPrerequisites({ checking: false });
    }
  }

  /** Runs a fix, then checks everything again. `chooseWindow` parents the folder picker. */
  async fixPrerequisite(kind: PrerequisiteFix, chooseWindow?: BrowserWindow): Promise<void> {
    if (this.status.prerequisites.fixing) return;
    this.update({ error: undefined });
    this.setPrerequisites({ fixing: kind });
    try {
      const change = await fixPrerequisite(kind, this.status.settings, chooseWindow);
      if (change) await this.updateSettings(change);
    } catch (error) {
      this.update({ error: message(error) });
    } finally {
      this.setPrerequisites({ fixing: undefined });
    }
    await this.checkPrerequisites();
  }

  private setPrerequisites(patch: Partial<PrerequisitesStatus>) {
    this.update({ prerequisites: { ...this.status.prerequisites, ...patch } });
  }

  private source(): GithubReleaseSource {
    return new GithubReleaseSource({ ...RELEASES, token: this.token });
  }

  private refreshLatest() {
    if (!this.index) return;
    this.update({
      latest: latestBuild(this.index, this.status.settings.channel),
      installerTooOld: !isInstallerSupported(this.index, this.status.installerVersion),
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

  private update(patch: Partial<InstallerStatus>) {
    this.status = { ...this.status, ...patch };
    this.publish(this.status);
  }
}
