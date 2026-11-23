import type { Prerequisite, PrerequisiteFix } from '../core/prerequisites.ts';
import type { AppBuild } from '../core/releases.ts';
import type { AppSettings, InstallState } from '../core/state.ts';

/** What the installer is doing with an app's builds right now. */
export type Task =
  | { kind: 'idle' }
  | { kind: 'checking' }
  | { kind: 'downloading'; receivedBytes: number; totalBytes: number | undefined }
  | { kind: 'installing' };

export type ServerState = 'stopped' | 'starting' | 'running' | 'stopping' | 'failed';

export interface ServerStatus {
  state: ServerState;
  urls: string[];
  pairingCode: string | undefined;
  error: string | undefined;
}

export interface PrerequisitesStatus {
  /** Undefined until the first check finishes. */
  items: Prerequisite[] | undefined;
  checking: boolean;
  /** The fix being run. */
  fixing: PrerequisiteFix | undefined;
}

/** One app of the catalog, as the window shows it. */
export interface AppStatus {
  id: string;
  name: string;
  description: string;
  /** Whether the app shows a pairing code (has a `pairingCode` reader). */
  pairs: boolean;
  settings: AppSettings;
  installed: InstallState;
  /** Newest build of the selected channel, once the index has been read. */
  latest: AppBuild | undefined;
  installerTooOld: boolean;
  task: Task;
  server: ServerStatus;
  prerequisites: PrerequisitesStatus;
  /** Whether a GitHub token is saved for this app. */
  hasToken: boolean;
  error: string | undefined;
}

/** Everything the window shows; the main process pushes a new one on every change. */
export interface InstallerStatus {
  productName: string;
  installerVersion: string;
  apps: AppStatus[];
  selectedApp: string;
}

/** Settings to change; missing or undefined fields keep their value. */
export type AppSettingsPatch = { [K in keyof AppSettings]?: AppSettings[K] | undefined };

/** The API the preload script exposes on `window.installer`. */
export interface InstallerApi {
  getStatus(): Promise<InstallerStatus>;
  onStatus(listener: (status: InstallerStatus) => void): () => void;
  selectApp(appId: string): Promise<void>;
  checkForUpdates(appId: string): Promise<void>;
  install(appId: string): Promise<void>;
  rollback(appId: string): Promise<void>;
  start(appId: string): Promise<void>;
  stop(appId: string): Promise<void>;
  updateAppSettings(appId: string, patch: AppSettingsPatch): Promise<void>;
  checkPrerequisites(appId: string): Promise<void>;
  fixPrerequisite(appId: string, kind: PrerequisiteFix): Promise<void>;
  openLogs(appId: string): Promise<void>;
  /**
   * Saves (or with null, removes) the GitHub token used to download this app's builds,
   * encrypted with the Windows user account.
   */
  setToken(appId: string, token: string | null): Promise<void>;
  openUrl(url: string): Promise<void>;
}

export const IPC = {
  getStatus: 'installer:get-status',
  status: 'installer:status',
  selectApp: 'installer:select-app',
  checkForUpdates: 'installer:check',
  install: 'installer:install',
  rollback: 'installer:rollback',
  start: 'installer:start',
  stop: 'installer:stop',
  updateAppSettings: 'installer:update-app-settings',
  checkPrerequisites: 'installer:check-prerequisites',
  fixPrerequisite: 'installer:fix-prerequisite',
  openLogs: 'installer:open-logs',
  setToken: 'installer:set-token',
  openUrl: 'installer:open-url',
} as const;
