import type { AppBuild } from '../core/releases.ts';
import type { Prerequisite, PrerequisiteFix } from '../core/prerequisites.ts';
import type { InstallState, Settings } from '../core/state.ts';

/** What the installer is doing with builds right now. */
export type Task =
  | { kind: 'idle' }
  | { kind: 'checking' }
  | { kind: 'downloading'; receivedBytes: number; totalBytes: number | undefined }
  | { kind: 'installing' };

export type ServerState = 'stopped' | 'starting' | 'running' | 'stopping' | 'failed';

export interface PrerequisitesStatus {
  /** Undefined until the first check finishes. */
  items: Prerequisite[] | undefined;
  checking: boolean;
  /** The fix being run. */
  fixing: PrerequisiteFix | undefined;
}

export interface ServerStatus {
  state: ServerState;
  urls: string[];
  pairingCode: string | undefined;
  error: string | undefined;
}

/** Everything the window shows; the main process pushes a new one on every change. */
export interface InstallerStatus {
  installerVersion: string;
  settings: Settings;
  hasToken: boolean;
  installed: InstallState;
  /** Newest build of the selected channel, once the index has been read. */
  latest: AppBuild | undefined;
  installerTooOld: boolean;
  task: Task;
  server: ServerStatus;
  prerequisites: PrerequisitesStatus;
  error: string | undefined;
}

/** Settings to change; missing or undefined fields keep their value. */
export type SettingsPatch = { [K in keyof Settings]?: Settings[K] | undefined };

/** The API the preload script exposes on `window.installer`. */
export interface InstallerApi {
  getStatus(): Promise<InstallerStatus>;
  onStatus(listener: (status: InstallerStatus) => void): () => void;
  checkForUpdates(): Promise<void>;
  install(): Promise<void>;
  rollback(): Promise<void>;
  start(): Promise<void>;
  stop(): Promise<void>;
  updateSettings(patch: SettingsPatch): Promise<void>;
  /** Saves (or with null, removes) the GitHub token, encrypted with the Windows user account. */
  setToken(token: string | null): Promise<void>;
  openUrl(url: string): Promise<void>;
  openLogs(): Promise<void>;
  checkPrerequisites(): Promise<void>;
  fixPrerequisite(kind: PrerequisiteFix): Promise<void>;
}

export const IPC = {
  getStatus: 'installer:get-status',
  status: 'installer:status',
  checkForUpdates: 'installer:check',
  install: 'installer:install',
  rollback: 'installer:rollback',
  start: 'installer:start',
  stop: 'installer:stop',
  updateSettings: 'installer:update-settings',
  setToken: 'installer:set-token',
  openUrl: 'installer:open-url',
  openLogs: 'installer:open-logs',
  checkPrerequisites: 'installer:check-prerequisites',
  fixPrerequisite: 'installer:fix-prerequisite',
} as const;
