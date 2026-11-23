import type { NetworkInterfaceInfo } from 'node:os';
import { join } from 'node:path';
import { z } from 'zod';
import type { Settings } from './state.ts';

/** Files of an installed build that the launcher needs. */
export function serverPaths(dir: string) {
  return {
    node: join(dir, 'node', 'node.exe'),
    entry: join(dir, 'server', 'dist', 'main.js'),
    cwd: join(dir, 'server'),
    web: join(dir, 'web'),
  };
}

/** Environment for the Remote Cockpit server (see Remote-Cockpit apps/api/src/config.ts). */
export function serverEnv(
  buildDirectory: string,
  dataDir: string,
  settings: Settings,
): Record<string, string> {
  return {
    RC_SIM_PROVIDER: 'simbridge',
    RC_HOST: settings.lanAccess ? '0.0.0.0' : '127.0.0.1',
    RC_PORT: String(settings.port),
    RC_DATA_DIR: dataDir,
    RC_WEB_DIST: serverPaths(buildDirectory).web,
  };
}

/** Addresses a tablet can use: this PC's IPv4 LAN addresses, or localhost only. */
export function serverUrls(
  interfaces: NodeJS.Dict<NetworkInterfaceInfo[]>,
  settings: Settings,
): string[] {
  const port = String(settings.port);
  if (!settings.lanAccess) return [`http://localhost:${port}`];
  const addresses = Object.values(interfaces)
    .flat()
    .filter((info) => info !== undefined && info.family === 'IPv4' && !info.internal)
    .map((info) => `http://${info?.address ?? ''}:${port}`);
  return addresses.length > 0 ? addresses : [`http://localhost:${port}`];
}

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
