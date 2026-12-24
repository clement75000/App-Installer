import { join } from 'node:path';

/** Folders of the installer under %LOCALAPPDATA%. */
export function installerPaths(root: string) {
  return {
    root,
    settings: join(root, 'settings.json'),
    token: join(root, 'github-token.bin'),
    logs: join(root, 'logs'),
    /** New versions of the installer, unpacked and waiting to replace it. */
    updates: join(root, 'updates'),
  };
}
export type InstallerPaths = ReturnType<typeof installerPaths>;

/** Where an app lives unless the person chose another folder. */
export const defaultAppRoot = (paths: InstallerPaths, appId: string) =>
  join(paths.root, 'apps', appId);

/**
 * One app's folders: builds and install.json in `root` (the chosen `installFolder`, or the
 * default), its own data in `data`. The log stays with the installer's logs.
 */
export function appPaths(paths: InstallerPaths, appId: string, installFolder?: string) {
  const root = installFolder ?? defaultAppRoot(paths, appId);
  return { root, data: join(root, 'data'), log: join(paths.logs, `${appId}.log`) };
}
export type AppPaths = ReturnType<typeof appPaths>;
