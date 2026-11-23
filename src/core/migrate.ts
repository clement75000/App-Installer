import { existsSync } from 'node:fs';
import { mkdir, readdir, rename, rmdir } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { LEGACY_APP_ID } from './state.ts';

/** Folders of the installer under %LOCALAPPDATA%. */
export function installerPaths(root: string) {
  return {
    root,
    settings: join(root, 'settings.json'),
    token: join(root, 'github-token.bin'),
    logs: join(root, 'logs'),
  };
}
export type InstallerPaths = ReturnType<typeof installerPaths>;

/** One app's folders: builds and install.json in `root`, its own data in `data`. */
export function appPaths(paths: InstallerPaths, appId: string) {
  const root = join(paths.root, 'apps', appId);
  return { root, data: join(root, 'data'), log: join(paths.logs, `${appId}.log`) };
}
export type AppPaths = ReturnType<typeof appPaths>;

/**
 * Moves the single-app layout (%LOCALAPPDATA%\RemoteCockpit with versions/, install.json and
 * data/ at the top) into the catalog layout under `paths.root`. Does nothing once moved.
 */
export async function migrateLegacyLayout(legacyRoot: string, paths: InstallerPaths) {
  if (!existsSync(legacyRoot) || existsSync(paths.root)) return false;
  const app = appPaths(paths, LEGACY_APP_ID);
  const moves: [string, string][] = [
    ['versions', join(app.root, 'versions')],
    ['install.json', join(app.root, 'install.json')],
    ['data', app.data],
    ['settings.json', paths.settings],
    ['github-token.bin', paths.token],
    [join('logs', 'server.log'), app.log],
  ];
  for (const [from, to] of moves) {
    const source = join(legacyRoot, from);
    if (!existsSync(source)) continue;
    await mkdir(dirname(to), { recursive: true });
    await rename(source, to);
  }
  // Remove what is left only if it is empty.
  for (const folder of [join(legacyRoot, 'logs'), legacyRoot]) {
    if (existsSync(folder) && (await readdir(folder)).length === 0) await rmdir(folder);
  }
  return true;
}
