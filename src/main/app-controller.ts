import { networkInterfaces } from 'node:os';
import { join } from 'node:path';
import type { BrowserWindow } from 'electron';
import { defaultPort, type AppDefinition, type ReleaseLocation } from '../core/app-definition.ts';
import {
  changelogRange,
  compareUrl,
  fetchChangelog,
  type ChangelogResult,
} from '../core/changelog.ts';
import { deployPackage, removePackage } from '../core/community-package.ts';
import { GithubReleaseSource } from '../core/github-source.ts';
import { buildDir, installBuild, readInstallState, rollback, uninstall } from '../core/install.ts';
import { resolveLaunch, serverUrls } from '../core/launch.ts';
import { appPaths, defaultAppRoot, type AppPaths, type InstallerPaths } from '../core/paths.ts';
import { packageBuild, type PrerequisiteFix } from '../core/prerequisites.ts';
import { isEmptyFolder, moveAppFolder, sameFolder } from '../core/relocate.ts';
import { isInstallerSupported, latestBuild, type ReleaseIndex } from '../core/releases.ts';
import { resolveAppSettings, type AppSettings, type Settings } from '../core/state.ts';
import type {
  AppStatus,
  Changelog,
  CommunityPackageStatus,
  PrerequisitesStatus,
  ServerStatus,
} from '../shared/ipc.ts';
import {
  checkPrerequisites,
  fixPrerequisite,
  removeFirewallRule,
  resolveCommunity,
} from './prerequisites.ts';
import { ServerProcess } from './server-process.ts';
import { findWorkFolder, importIntoInbox, importMessage } from '../core/work-folder.ts';

function folderStatus(paths: InstallerPaths, appId: string, root: string) {
  const defaultPath = defaultAppRoot(paths, appId);
  return { path: root, defaultPath, isDefault: sameFolder(root, defaultPath) };
}

const message = (error: unknown) => (error instanceof Error ? error.message : String(error));

/** What every app shares, owned by the InstallerController. */
export interface SharedContext {
  installerVersion: string;
  settings(): Settings;
  paths: InstallerPaths;
  /** Saves the app's chosen folder; undefined goes back to the default. */
  setInstallFolder(appId: string, folder: string | undefined): Promise<void>;
  /** The token to read `location` with; undefined when it is public or no token is saved. */
  releaseToken(location: ReleaseLocation): Promise<string | undefined>;
  setCommunityFolder(folder: string): Promise<void>;
  changed(): void;
}

/** Installs, updates and runs one app of the catalog. */
export class AppController {
  readonly app: AppDefinition;
  private status: AppStatus;
  private index: ReleaseIndex | undefined;
  /** Changelogs already read, by GitHub comparison page. */
  private readonly changelogs = new Map<string, ChangelogResult>();
  private readonly server: ServerProcess;
  private paths: AppPaths;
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
        const pairingCode =
          app.launch.kind === 'node-server' ? app.launch.pairingCode?.(line) : undefined;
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

  static async create(app: AppDefinition, shared: SharedContext) {
    const folder = shared.settings().apps[app.id]?.installFolder;
    const paths = appPaths(shared.paths, app.id, folder);
    return new AppController(app, paths, shared, {
      id: app.id,
      name: app.name,
      description: app.description,
      kind: app.launch.kind,
      pairs: app.launch.kind === 'node-server' && app.launch.pairingCode !== undefined,
      sourceUrl: `https://github.com/${app.build.repo}`,
      settings: resolveAppSettings(shared.settings(), app.id, defaultPort(app.launch)),
      folder: folderStatus(shared.paths, app.id, paths.root),
      installed: await readInstallState(paths.root),
      latest: undefined,
      changelog: undefined,
      installerTooOld: false,
      task: { kind: 'idle' },
      server: { state: 'stopped', urls: [], pairingCode: undefined, error: undefined },
      prerequisites: { items: undefined, checking: false, fixing: undefined },
      community: undefined,
      workFolder:
        app.launch.kind === 'msfs-community' && app.launch.workFolder
          ? {
              path: undefined,
              noun: app.launch.workFolder.noun,
              inbox: app.launch.workFolder.inbox,
              extensions: [...app.launch.workFolder.extensions],
              message: undefined,
            }
          : undefined,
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
    void this.refreshCommunity();
  }

  /**
   * MSFS add-ons: reads which version of the package is in the Community folder in use. Also
   * called at startup and after every change of the Community folder.
   */
  async refreshCommunity(): Promise<void> {
    if (this.app.launch.kind !== 'msfs-community') return;
    const community = await resolveCommunity(this.shared.settings());
    const status: CommunityPackageStatus = {
      folder: community?.path,
      version: community
        ? await packageBuild(community.path, this.app.launch.packageFolder)
        : undefined,
    };
    this.update({ community: status });
    this.refreshWorkFolder(community?.source);
  }

  /** The work folder of the edition whose Community folder is in use, once the add-on made it. */
  private refreshWorkFolder(source: string | undefined): void {
    const current = this.status.workFolder;
    if (!current || this.app.launch.kind !== 'msfs-community') return;
    const path = findWorkFolder(process.env, this.app.launch.packageFolder, source);
    if (path !== current.path) this.update({ workFolder: { ...current, path } });
  }

  /** The work folder, read again (it appears once the add-on has run in the simulator). */
  async workFolderPath(): Promise<string | undefined> {
    await this.refreshCommunity();
    return this.status.workFolder?.path;
  }

  /** Copies `files` into the work folder's inbox and says how it went. */
  async importIntoWorkFolder(files: readonly string[]): Promise<void> {
    const current = this.status.workFolder;
    const spec = this.app.launch.kind === 'msfs-community' ? this.app.launch.workFolder : undefined;
    if (!current || !spec) return;
    const folder = await this.workFolderPath();
    const set = (text: string, ok: boolean) => {
      const latest = this.status.workFolder;
      if (latest) this.update({ workFolder: { ...latest, message: { text, ok } } });
    };
    if (!folder) {
      set(`Start the simulator once with ${this.app.name} installed: it makes its folder.`, false);
      return;
    }
    try {
      const result = await importIntoInbox(files, folder, spec);
      set(importMessage(result, spec, this.app.name), result.copied.length > 0);
    } catch (error) {
      set(`Could not copy: ${message(error)}`, false);
    }
  }

  async checkForUpdates(): Promise<void> {
    await this.runTask(async () => {
      this.update({ task: { kind: 'checking' } });
      const result = await (await this.source()).fetchIndex();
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
      const zip = await (
        await this.source()
      ).downloadBuild(build, (receivedBytes, totalBytes) => {
        this.update({ task: { kind: 'downloading', receivedBytes, totalBytes } });
      });
      this.update({ task: { kind: 'installing' } });
      await this.whileStopped(async () => {
        this.update({ installed: await installBuild(this.paths.root, build, zip) });
        void this.refreshChangelog();
      });
      await this.deployToCommunity();
    });
  }

  async rollback(): Promise<void> {
    await this.runTask(() =>
      this.whileStopped(async () => {
        this.update({ installed: await rollback(this.paths.root) });
        void this.refreshChangelog();
      }).then(() => this.deployToCommunity()),
    );
  }

  /** MSFS add-ons: copies the installed package into the Community folder in use (again). */
  async copyToCommunity(): Promise<void> {
    await this.runTask(async () => {
      this.update({ task: { kind: 'installing' } });
      await this.deployToCommunity();
    });
  }

  /** Stops the app, deletes its builds (and data unless `keepData`) and its firewall rule. */
  async uninstall(keepData: boolean): Promise<void> {
    await this.runTask(async () => {
      this.update({ task: { kind: 'uninstalling' } });
      await this.stop();
      await this.removeFromCommunity();
      const installed = await uninstall(this.paths.root, this.paths.data, { keepData });
      this.update({ installed });
      void this.refreshChangelog();
      await removeFirewallRule(this.app);
    });
    void this.checkPrerequisites();
  }

  /**
   * Moves the app's builds and data to `chosen` (undefined: the default folder). An empty folder
   * is used as is; any other gets a subfolder named after the app, so uninstalling never touches
   * the person's own files.
   */
  async moveTo(chosen: string | undefined): Promise<void> {
    await this.runTask(async () => {
      const defaultRoot = defaultAppRoot(this.shared.paths, this.app.id);
      let target = chosen ?? defaultRoot;
      if (chosen && !sameFolder(chosen, this.paths.root) && !(await isEmptyFolder(chosen))) {
        target = join(chosen, this.app.id);
      }
      if (sameFolder(target, this.paths.root)) return;
      this.update({ task: { kind: 'moving' } });
      await this.whileStopped(async () => {
        await moveAppFolder(this.paths.root, target);
        const custom = sameFolder(target, defaultRoot) ? undefined : target;
        this.paths = appPaths(this.shared.paths, this.app.id, custom);
        await this.shared.setInstallFolder(this.app.id, custom);
        this.update({ folder: folderStatus(this.shared.paths, this.app.id, this.paths.root) });
      });
    });
  }

  get installFolder(): string {
    return this.paths.root;
  }

  async start(): Promise<void> {
    const build = this.status.installed.current;
    if (this.app.launch.kind !== 'node-server' || !build || this.server.running) return;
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
    return resolveAppSettings(this.shared.settings(), this.app.id, defaultPort(this.app.launch));
  }

  /** MSFS add-ons: copies the current build's package into the Community folder in use. */
  private async deployToCommunity(): Promise<void> {
    const build = this.status.installed.current;
    if (this.app.launch.kind !== 'msfs-community' || !build) return;
    const community = await resolveCommunity(this.shared.settings());
    if (!community) {
      throw new Error(
        `${this.app.name} is downloaded, but no MSFS Community folder was found: choose it on the Prerequisites page, then install again.`,
      );
    }
    try {
      await deployPackage(
        buildDir(this.paths.root, build),
        this.app.launch.packageFolder,
        community.path,
      );
    } finally {
      await this.refreshCommunity();
    }
  }

  /** MSFS add-ons: removes the package from the Community folder in use. */
  private async removeFromCommunity(): Promise<void> {
    if (this.app.launch.kind !== 'msfs-community') return;
    const community = await resolveCommunity(this.shared.settings());
    if (community) await removePackage(this.app.launch.packageFolder, community.path);
    await this.refreshCommunity();
  }

  /**
   * Where this app's builds come from: GitHub releases, opened with the installer-wide token
   * while the repository is private.
   */
  private async source(): Promise<GithubReleaseSource> {
    const token = await this.shared.releaseToken(this.app.releases);
    return new GithubReleaseSource({ ...this.app.releases, token });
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
    void this.refreshChangelog();
  }

  /**
   * Reads what the available build changes or, once up to date, what the last update did. Runs
   * beside the tasks and never fails them: without the list, the update can still be installed.
   */
  private async refreshChangelog(): Promise<void> {
    const range = changelogRange(this.status.installed, this.status.latest);
    if (!range) {
      this.update({ changelog: undefined });
      return;
    }
    const { kind, from, to } = range;
    const { repo, branches } = this.app.build;
    const url = compareUrl(repo, from, to);
    const known = this.changelogs.get(url);
    const shown = known ?? { pullRequests: [], truncated: false };
    this.update({
      changelog: { ...shown, kind, state: known ? 'ready' : 'loading', compareUrl: url },
    });
    if (known) return;
    // Another build may be installed or picked meanwhile; installing the available one keeps the
    // same comparison and only changes its kind.
    const finish = (patch: Partial<Changelog>) => {
      const { changelog } = this.status;
      if (changelog?.compareUrl === url) this.update({ changelog: { ...changelog, ...patch } });
    };
    try {
      const result = await fetchChangelog({ repo, from, to, branches: Object.values(branches) });
      this.changelogs.set(url, result);
      finish({ ...result, state: 'ready' });
    } catch {
      finish({ state: 'failed' });
    }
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
