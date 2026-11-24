import { join } from 'node:path';
import { z } from 'zod';
import type { AppDefinition } from '../core/app-definition.ts';

const logLineSchema = z.object({ msg: z.string() });

/** The pairing code from a server log line (`Pairing code: 944 836 (valid until …)`). */
export function pairingCodeFromLog(line: string): string | undefined {
  try {
    const parsed = logLineSchema.safeParse(JSON.parse(line));
    if (!parsed.success) return undefined;
    return /^Pairing code: (\d{3} \d{3})/.exec(parsed.data.msg)?.[1];
  } catch {
    return undefined;
  }
}

/** Remote Cockpit (github.com/clement75000/Remote-Cockpit). Env: apps/api/src/config.ts there. */
export const remoteCockpit: AppDefinition = {
  id: 'remote-cockpit',
  name: 'Remote Cockpit',
  description:
    'Tablet companion for MSFS: moving map, airport diagrams and taxi assistant for the FlyByWire A32NX.',
  // The first app: its builds keep the original tags in this repository.
  releases: { owner: 'clement75000', repo: 'App-Installer', indexTag: 'index', tagPrefix: 'app-' },
  build: {
    repo: 'clement75000/Remote-Cockpit',
    branches: { stable: 'main', dev: 'dev' },
    sourceTokenSecret: 'APP_REPO_TOKEN',
    packaging: {
      kind: 'pnpm-node-server',
      serverPackage: '@remote-cockpit/api',
      serverBundle: 'apps/api/dist/main.js',
      webDist: 'apps/web/dist',
      nodeVersionFile: '.nvmrc',
      // Workspace packages are bundled into dist/main.js; sources are not shipped.
      removeFromServer: [
        'node_modules/@remote-cockpit',
        'src',
        'build.mjs',
        'tsconfig.json',
        'pnpm-lock.yaml',
        'pnpm-workspace.yaml',
        'dist/main.js.map',
      ],
    },
  },
  launch: {
    kind: 'node-server',
    node: 'node/node.exe',
    entry: 'server/dist/main.js',
    cwd: 'server',
    args: [],
    healthPath: '/api/v1/health',
    defaultPort: 4380,
    env: ({ buildDir, dataDir, port, lanAccess }) => ({
      RC_SIM_PROVIDER: 'simbridge',
      RC_HOST: lanAccess ? '0.0.0.0' : '127.0.0.1',
      RC_PORT: String(port),
      RC_DATA_DIR: dataDir,
      RC_WEB_DIST: join(buildDir, 'web'),
    }),
    pairingCode: pairingCodeFromLog,
  },
  prerequisites: ['community', 'mobiflight', 'simbridge', 'a32nx', 'coherent', 'firewall'],
  firewallRule: 'Remote Cockpit',
  access: { kind: 'github-token' },
};
