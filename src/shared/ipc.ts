import type { ChangelogRange, ChangelogResult } from '../core/changelog.ts';
import type { Prerequisite, PrerequisiteFix } from '../core/prerequisites.ts';
import type { AppBuild } from '../core/releases.ts';
import type { RepoVisibility } from '../core/github-source.ts';
import type { AppSettings, InstallState } from '../core/state.ts';

/** What the installer is doing with an app's builds right now. */
export type Task =
  | { kind: 'idle' }
  | { kind: 'checking' }
  | { kind: 'downloading'; receivedBytes: number; totalBytes: number | undefined }
  | { kind: 'installing' }
  | { kind: 'uninstalling' }
  | { kind: 'moving' };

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

/** An MSFS add-on's package in the Community folder in use. */
export interface CommunityPackageStatus {
  /** The Community folder in use; undefined when none is chosen or found. */
  folder: string | undefined;
  /**
   * Build of the copy there, named like the installer's builds (`dev-161-ac0048f`), or its
   * `package_version` when its manifest names no build; undefined when it isn't there.
   */
  version: string | undefined;
}

/** The changes the available build brings or, once up to date, those of the last update. */
export interface Changelog extends ChangelogResult {
  kind: ChangelogRange['kind'];
  state: 'loading' | 'ready' | 'failed';
  /** GitHub page with every change between the two builds. */
  compareUrl: string;
}

/** One app of the catalog, as the window shows it. */
export interface AppStatus {
  id: string;
  name: string;
  description: string;
  /** A server the installer runs, or an MSFS add-on copied into the Community folder. */
  kind: 'node-server' | 'msfs-community';
  /** Whether the app shows a pairing code (has a `pairingCode` reader). */
  pairs: boolean;
  /** GitHub URL of the app's source repository. */
  sourceUrl: string;
  settings: AppSettings;
  /** Where the app's builds and data are. */
  folder: { path: string; defaultPath: string; isDefault: boolean };
  installed: InstallState;
  /** Newest build of the selected channel, once the index has been read. */
  latest: AppBuild | undefined;
  /** Undefined when there are no two builds to compare (nothing installed, or never updated). */
  changelog: Changelog | undefined;
  installerTooOld: boolean;
  task: Task;
  server: ServerStatus;
  prerequisites: PrerequisitesStatus;
  /** MSFS add-ons only; undefined until read, and for servers. */
  community: CommunityPackageStatus | undefined;
  /** MSFS add-ons with a work folder only. */
  workFolder: WorkFolderStatus | undefined;
  error: string | undefined;
}

/** An MSFS add-on's work folder (where its module reads files). */
export interface WorkFolderStatus {
  /** Undefined until the add-on has run once in the simulator (its module makes the folder). */
  path: string | undefined;
  /** What the files are (e.g. `takes`), the inbox's name and the extensions it imports. */
  noun: string;
  inbox: string;
  extensions: string[];
  /** What the last import did. */
  message: { text: string; ok: boolean } | undefined;
}

export interface CommunityStatus {
  /** The folder in use: the chosen one, else the detected one. */
  path: string | undefined;
  /** Chosen by hand rather than detected. */
  chosen: boolean;
  /**
   * Every MSFS 2020 and 2024 install found (Microsoft Store and Steam), newest first. The first
   * is used unless a folder was chosen.
   */
  detected: { path: string; source: string }[];
}

/** A new version of the installer itself. */
export interface SelfUpdateStatus {
  /** `unsupported` when run from its source code; `ready` once downloaded and unpacked. */
  state:
    | 'unsupported'
    | 'idle'
    | 'checking'
    | 'up-to-date'
    | 'available'
    | 'downloading'
    | 'ready'
    | 'failed';
  /** The newer version, once one is found. */
  version: string | undefined;
  receivedBytes: number;
  totalBytes: number | undefined;
  changelog: Changelog | undefined;
  error: string | undefined;
}

/** Everything the window shows; the main process pushes a new one on every change. */
export interface InstallerStatus {
  productName: string;
  installerVersion: string;
  selfUpdate: SelfUpdateStatus;
  /** New versions of the installer install by themselves when it closes. */
  autoUpdate: boolean;
  apps: AppStatus[];
  selectedApp: string;
  hasToken: boolean;
  /**
   * Whether the GitHub access settings are shown: false once every releases repository is known
   * to be public, and the token is then not used.
   */
  tokenNeeded: boolean;
  /** Where the builds are published, one entry per repository; visibility undefined until known. */
  releaseRepos: { url: string; visibility: RepoVisibility | undefined }[];
  /** The MSFS Community folder in use, undefined while it is being looked up or when none is found. */
  community: CommunityStatus | undefined;
  /** For installer-wide actions (token…); app actions report on their app. */
  error: string | undefined;
}

/** Settings to change; missing or undefined fields keep their value. */
export type AppSettingsPatch = { [K in keyof AppSettings]?: AppSettings[K] | undefined };

/** The API the preload script exposes on `window.installer`. */
export interface InstallerApi {
  getStatus(): Promise<InstallerStatus>;
  onStatus(listener: (status: InstallerStatus) => void): () => void;
  selectApp(appId: string): Promise<void>;
  checkSelfUpdate(): Promise<void>;
  /** Downloads the new version of the installer if needed, then restarts into it. */
  installSelfUpdate(): Promise<void>;
  setAutoUpdate(enabled: boolean): Promise<void>;
  checkForUpdates(appId: string): Promise<void>;
  install(appId: string): Promise<void>;
  rollback(appId: string): Promise<void>;
  /** MSFS add-ons: copies the installed package into the Community folder in use again. */
  copyToCommunity(appId: string): Promise<void>;
  /** Stops and removes the app, and its firewall rule; `keepData` keeps paired devices and caches. */
  uninstall(appId: string, keepData: boolean): Promise<void>;
  start(appId: string): Promise<void>;
  stop(appId: string): Promise<void>;
  updateAppSettings(appId: string, patch: AppSettingsPatch): Promise<void>;
  /** Asks for a folder, then moves the app (builds and data) there. */
  chooseInstallFolder(appId: string): Promise<void>;
  /** Moves the app back to its default folder. */
  resetInstallFolder(appId: string): Promise<void>;
  openInstallFolder(appId: string): Promise<void>;
  checkPrerequisites(appId: string): Promise<void>;
  fixPrerequisite(appId: string, kind: PrerequisiteFix): Promise<void>;
  openLogs(appId: string): Promise<void>;
  /** Saves (or with null, removes) the GitHub token, encrypted with the Windows user account. */
  setToken(token: string | null): Promise<void>;
  /** Asks for the MSFS Community folder and uses it for every app. */
  chooseCommunityFolder(): Promise<void>;
  /** Forgets the chosen Community folder and goes back to the detected one. */
  resetCommunityFolder(): Promise<void>;
  /** Uses the Community folder of one of the `detected` installs. */
  useDetectedCommunityFolder(path: string): Promise<void>;
  openCommunityFolder(): Promise<void>;
  openWorkFolder(appId: string): Promise<void>;
  importIntoWorkFolder(appId: string): Promise<void>;
  openUrl(url: string): Promise<void>;
}

export const IPC = {
  getStatus: 'installer:get-status',
  status: 'installer:status',
  selectApp: 'installer:select-app',
  checkSelfUpdate: 'installer:check-self-update',
  installSelfUpdate: 'installer:install-self-update',
  setAutoUpdate: 'installer:set-auto-update',
  checkForUpdates: 'installer:check',
  install: 'installer:install',
  rollback: 'installer:rollback',
  copyToCommunity: 'installer:copy-to-community',
  uninstall: 'installer:uninstall',
  start: 'installer:start',
  stop: 'installer:stop',
  updateAppSettings: 'installer:update-app-settings',
  chooseInstallFolder: 'installer:choose-install-folder',
  resetInstallFolder: 'installer:reset-install-folder',
  openInstallFolder: 'installer:open-install-folder',
  checkPrerequisites: 'installer:check-prerequisites',
  fixPrerequisite: 'installer:fix-prerequisite',
  openLogs: 'installer:open-logs',
  setToken: 'installer:set-token',
  chooseCommunityFolder: 'installer:choose-community-folder',
  resetCommunityFolder: 'installer:reset-community-folder',
  useDetectedCommunityFolder: 'installer:use-detected-community-folder',
  openCommunityFolder: 'installer:open-community-folder',
  openWorkFolder: 'installer:open-work-folder',
  importIntoWorkFolder: 'installer:import-into-work-folder',
  openUrl: 'installer:open-url',
} as const;
