import type { InstallerApi } from '../shared/ipc.ts';

declare global {
  interface Window {
    /** Exposed by src/preload/preload.ts. */
    installer: InstallerApi;
  }
}
