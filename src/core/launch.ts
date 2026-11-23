import type { NetworkInterfaceInfo } from 'node:os';
import { join } from 'node:path';
import type { LaunchContext, NodeServerLaunch } from './app-definition.ts';

export interface ResolvedLaunch {
  command: string;
  args: string[];
  cwd: string;
  env: Record<string, string>;
  healthUrl: string;
}

/** Absolute command, arguments and environment to start an installed build. */
export function resolveLaunch(launch: NodeServerLaunch, context: LaunchContext): ResolvedLaunch {
  const { buildDir, port } = context;
  return {
    command: join(buildDir, launch.node),
    args: [...launch.args, join(buildDir, launch.entry)],
    cwd: join(buildDir, launch.cwd),
    env: launch.env(context),
    healthUrl: `http://127.0.0.1:${String(port)}${launch.healthPath}`,
  };
}

/** Addresses another device can use: this PC's IPv4 LAN addresses, or localhost only. */
export function serverUrls(
  interfaces: NodeJS.Dict<NetworkInterfaceInfo[]>,
  settings: { port: number; lanAccess: boolean },
): string[] {
  const port = String(settings.port);
  if (!settings.lanAccess) return [`http://localhost:${port}`];
  const addresses = Object.values(interfaces)
    .flat()
    .filter((info) => info !== undefined && info.family === 'IPv4' && !info.internal)
    .map((info) => `http://${info?.address ?? ''}:${port}`);
  return addresses.length > 0 ? addresses : [`http://localhost:${port}`];
}
