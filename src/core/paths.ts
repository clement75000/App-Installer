import { join } from 'node:path';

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
