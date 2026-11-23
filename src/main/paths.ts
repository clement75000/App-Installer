import { join } from 'node:path';

/** %LOCALAPPDATA%\RemoteCockpit: builds, settings, the server's data and logs. */
export function installerPaths(localAppData: string) {
  const root = join(localAppData, 'RemoteCockpit');
  return {
    root,
    data: join(root, 'data'),
    logs: join(root, 'logs'),
    settings: join(root, 'settings.json'),
    token: join(root, 'github-token.bin'),
  };
}
export type InstallerPaths = ReturnType<typeof installerPaths>;

/** Where builds are published (see .github/workflows/build-app.yml). */
export const RELEASES = { owner: 'clement75000', repo: 'Remote-Cockpit-Installer' } as const;
