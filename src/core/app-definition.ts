import type { PrerequisiteId } from './prerequisites.ts';
import type { Channel } from './releases.ts';

/** Where an app's builds are published: `releases.json` in one release, a release per build. */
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

/** How CI builds the app (.github/workflows/build-app.yml). */
export interface BuildSource {
  /** `owner/name` of the app's source repository. */
  repo: string;
  /** Branch built for each channel. */
  branches: Record<Channel, string>;
  /**
   * Actions secret holding this app's token to read `repo` (Contents: Read-only), needed while
   * the repository is private. Each app has its own token.
   */
  sourceTokenSecret: string;
  /**
   * Actions secret holding this app's token to publish in `releases` (Contents: Read and
   * write). Unset: the workflow's own token, which can only publish in this repository.
   */
  publishTokenSecret?: string;
  packaging: PnpmNodeServerPackaging;
}

/**
 * Who may download an app's builds.
 * - `github-token`: the builds are GitHub releases; the installer-wide GitHub token opens them
 *   while the repository is private, and no token is needed once it is public.
 * Planned (docs/licensing.md): `license`, where a license server checks the user's key for this
 * app and hands out a short-lived download link and a signed license the app verifies.
 */
export type AppAccess = { kind: 'github-token' };

/** One app the installer can install, update and run. */
export interface AppDefinition {
  /** Folder and settings key; lowercase letters, digits and dashes. */
  id: string;
  name: string;
  description: string;
  releases: ReleaseLocation;
  build: BuildSource;
  launch: NodeServerLaunch;
  /** Checks shown on the app's Prerequisites page. */
  prerequisites: readonly PrerequisiteId[];
  /** Windows Firewall rule name, when the app is reachable from the network. */
  firewallRule: string;
  access: AppAccess;
}
