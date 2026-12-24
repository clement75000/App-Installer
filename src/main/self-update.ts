import { spawn } from 'node:child_process';
import { dirname, join } from 'node:path';
import { app } from 'electron';
import { INSTALLER_EXE } from '../core/apply-update.ts';
import { compareUrl, fetchChangelog } from '../core/changelog.ts';
import { compareVersions } from '../core/releases.ts';
import {
  canWrite,
  fetchLatestInstaller,
  INSTALLER_BRANCHES,
  INSTALLER_REPO,
  installerTag,
  lastUpdateError,
  pruneUpdates,
  stagedUpdate,
  stageUpdate,
  type InstallerRelease,
} from '../core/self-update.ts';
import type { SelfUpdateStatus } from '../shared/ipc.ts';

const CHECK_EVERY_MS = 4 * 60 * 60 * 1000;
const message = (error: unknown) => (error instanceof Error ? error.message : String(error));

export interface SelfUpdaterOptions {
  /** Folder the new versions are unpacked in. */
  root: string;
  installerVersion: string;
  /** Whether the person lets new versions install by themselves. */
  automatic(): boolean;
  changed(): void;
}

/**
 * Keeps the installer itself up to date. It never restarts on its own (an app may be in use in
 * the simulator): a downloaded version is installed when the window closes, or on request.
 */
export class SelfUpdater {
  private status: SelfUpdateStatus;
  private release: InstallerRelease | undefined;
  private staged: string | undefined;
  private relaunch = false;
  private working = false;
  private readonly options: SelfUpdaterOptions;
  private readonly target = dirname(process.execPath);

  constructor(options: SelfUpdaterOptions) {
    this.options = options;
    this.status = {
      // Run from its source code, there is no installed copy to replace.
      state: app.isPackaged ? 'idle' : 'unsupported',
      version: undefined,
      receivedBytes: 0,
      totalBytes: undefined,
      changelog: undefined,
      error: undefined,
    };
  }

  getStatus(): SelfUpdateStatus {
    return this.status;
  }

  /** Checks now, then every few hours: the installer stays open while it runs a server. */
  start(): void {
    if (this.status.state === 'unsupported') return;
    void this.check();
    setInterval(() => void this.check(), CHECK_EVERY_MS).unref();
  }

  async check(): Promise<void> {
    await this.work(async () => {
      const known = this.staged !== undefined;
      if (!known) this.update({ state: 'checking', error: undefined });
      let release: InstallerRelease;
      try {
        release = await fetchLatestInstaller();
      } catch (error) {
        // A version already downloaded can still be installed.
        if (!known) this.update({ state: 'failed', error: message(error) });
        return;
      }
      if (known && release.version === this.release?.version) return;
      const newer = compareVersions(release.version, this.options.installerVersion) > 0;
      await pruneUpdates(this.options.root, newer ? release.version : undefined);
      this.staged = undefined;
      this.release = newer ? release : undefined;
      if (!newer) {
        this.update({ state: 'up-to-date', version: undefined, changelog: undefined });
        return;
      }
      this.update({
        state: 'available',
        version: release.version,
        error: await lastUpdateError(this.options.root, release.version),
      });
      void this.readChangelog(release.version);
      if (this.options.automatic()) await this.download();
    });
  }

  /** Automatic updates were turned on or off. */
  async settingChanged(): Promise<void> {
    if (!this.options.automatic() || this.status.state !== 'available') return;
    await this.work(() => this.download());
  }

  /** Downloads the new version if needed; true when the installer can close to install it. */
  async prepareRestart(): Promise<boolean> {
    await this.work(() => this.download());
    this.relaunch = this.staged !== undefined;
    return this.relaunch;
  }

  /** Call when the installer closes: hands over to the new version's updater. */
  installOnExit(): void {
    if (!this.staged || !this.release || !(this.relaunch || this.options.automatic())) return;
    const updater = join(this.staged, 'resources', 'app', 'dist', 'updater.cjs');
    const mode = this.relaunch ? 'relaunch' : 'quiet';
    spawn(join(this.staged, INSTALLER_EXE), [updater, this.target, this.release.version, mode], {
      // Not the installer's own folder, which would lock it.
      cwd: this.options.root,
      detached: true,
      stdio: 'ignore',
      env: { ...process.env, ELECTRON_RUN_AS_NODE: '1' },
    })
      .on('error', () => undefined)
      .unref();
    this.staged = undefined;
  }

  private async download(): Promise<void> {
    const { release } = this;
    if (!release || this.staged) return;
    try {
      if (!(await canWrite(this.target))) {
        throw new Error(`The installer can't change its own folder (${this.target}).`);
      }
      this.staged = await stagedUpdate(this.options.root, release.version);
      if (!this.staged) {
        this.update({ state: 'downloading', receivedBytes: 0, totalBytes: release.sizeBytes });
        let shownPercent = 0;
        this.staged = await stageUpdate(this.options.root, release, (receivedBytes) => {
          const percent = Math.floor((receivedBytes / release.sizeBytes) * 100);
          if (percent === shownPercent) return;
          shownPercent = percent;
          this.update({ receivedBytes });
        });
      }
      this.update({ state: 'ready' });
    } catch (error) {
      this.update({ state: 'available', error: message(error) });
    }
  }

  private async readChangelog(version: string): Promise<void> {
    const from = installerTag(this.options.installerVersion);
    const to = installerTag(version);
    const url = compareUrl(INSTALLER_REPO, from, to);
    const empty = { pullRequests: [], truncated: false };
    this.update({
      changelog: { ...empty, kind: 'available', state: 'loading', compareUrl: url },
    });
    const result = await fetchChangelog({
      repo: INSTALLER_REPO,
      from,
      to,
      branches: INSTALLER_BRANCHES,
    }).catch(() => undefined);
    const { changelog } = this.status;
    if (changelog?.compareUrl !== url) return;
    this.update({
      changelog: { ...changelog, ...result, state: result ? 'ready' : 'failed' },
    });
  }

  /** One check or download at a time. */
  private async work(task: () => Promise<void>): Promise<void> {
    if (this.working || this.status.state === 'unsupported') return;
    this.working = true;
    try {
      await task();
    } finally {
      this.working = false;
    }
  }

  private update(patch: Partial<SelfUpdateStatus>) {
    this.status = { ...this.status, ...patch };
    this.options.changed();
  }
}
