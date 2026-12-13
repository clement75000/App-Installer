import type { PrerequisiteId } from './prerequisites.ts';
import type { Channel } from './releases.ts';
import type { WorkFolderSpec } from './work-folder.ts';

/**
 * Where an app's builds are published: `releases.json` in one release, a release per build.
 * Always this repository (clement75000/App-Installer): the build workflow publishes with its own
 * token, which can write nowhere else.
 */
export interface ReleaseLocation {
  owner: string;
  repo: string;
  /** Release holding the app's `releases.json`. */
  indexTag: string;
  /** Build releases are tagged `<tagPrefix><version>`. */
  tagPrefix: string;
}

/** What the launcher knows when it starts an app. */
export interface LaunchContext {
  buildDir: string;
  dataDir: string;
  port: number;
  lanAccess: boolean;
}

/** A local web server run with the build's own node.exe. Paths are relative to the build. */
export interface NodeServerLaunch {
  kind: 'node-server';
  node: string;
  entry: string;
  cwd: string;
  args: readonly string[];
  /** Answers 2xx once the server is ready. */
  healthPath: string;
  defaultPort: number;
  env(context: LaunchContext): Record<string, string>;
  /** Reads a pairing code from one line of the server's output, when the app has one. */
  pairingCode?(logLine: string): string | undefined;
}

/**
 * An MSFS add-on: nothing to run. The build holds the package folder `packageFolder`, which the
 * installer copies into the MSFS Community folder in use after each install or rollback, and
 * removes on uninstall.
 */
export interface MsfsCommunityLaunch {
  kind: 'msfs-community';
  /** Folder name inside the build, and in the Community folder (e.g. `shot-director`). */
  packageFolder: string;
  /** A module with a work folder: the window opens it and copies files into its inbox. */
  workFolder?: WorkFolderSpec;
}

export type AppLaunch = NodeServerLaunch | MsfsCommunityLaunch;

/** The port an app's server listens on by default; 0 for apps with no server. */
export function defaultPort(launch: AppLaunch): number {
  return launch.kind === 'node-server' ? launch.defaultPort : 0;
}

/**
 * A pnpm workspace whose server is deployed with its production dependencies. The package
 * has `server/` (the deployed package), `web/` (optional static files) and `node/node.exe`.
 */
export interface PnpmNodeServerPackaging {
  kind: 'pnpm-node-server';
  /** Workspace package of the server, as given to `pnpm --filter`. */
  serverPackage: string;
  /** Built server entry in the repo, checked before packaging. */
  serverBundle: string;
  /** Built static web app in the repo, copied to `web/`. */
  webDist?: string;
  /** File naming the Node major to ship (e.g. `.nvmrc`). */
  nodeVersionFile: string;
  /** Paths removed from the deployed server (bundled sources, maps…). */
  removeFromServer: readonly string[];
}

/**
 * The app's own CI builds it: the build workflow downloads a zip from a release of the app's
 * repository and republishes it. The zip holds `packageFolder/` at its root. Lets the app's
 * repository stay private: only a read token for its releases is needed (`tokenSecret`).
 */
export interface PrebuiltReleasePackaging {
  kind: 'prebuilt-release';
  /** Release asset to download, as a `gh release download --pattern` glob; holds the version. */
  assetPattern: string;
  /** Extracts the app's version from the asset file name. */
  assetVersion: RegExp;
  /** Release tag read for each channel; undefined: the repository's latest release. */
  releaseTags: Record<Channel, string | undefined>;
  /** Folder the zip must hold at its root (checked before publishing). */
  packageFolder: string;
  /**
   * Actions secret of this repository holding a token that can read the app's releases.
   * build-app.yml names it literally; update it there when adding such an app.
   */
  tokenSecret: string;
}

export type AppPackaging = PnpmNodeServerPackaging | PrebuiltReleasePackaging;

/** How CI builds the app (.github/workflows/build-app.yml). */
export interface BuildSource {
  /** `owner/name` of the app's source repository. */
  repo: string;
  /** Branch built for each channel. */
  branches: Record<Channel, string>;
  packaging: AppPackaging;
}

/** One app the installer can install, update and run. */
export interface AppDefinition {
  /** Folder and settings key; lowercase letters, digits and dashes. */
  id: string;
  name: string;
  description: string;
  releases: ReleaseLocation;
  build: BuildSource;
  launch: AppLaunch;
  /** Checks shown on the app's Prerequisites page. */
  prerequisites: readonly PrerequisiteId[];
  /** Windows Firewall rule name, when the app is reachable from the network. */
  firewallRule?: string;
}
