import { existsSync } from 'node:fs';
import { rename, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { z } from 'zod';
import { extractZip, InstallError } from './install.ts';
import { PACKAGES } from './prerequisites.ts';

const LATEST_RELEASE =
  'https://api.github.com/repos/MobiFlight/MobiFlight-WASM-Module/releases/latest';

const releaseSchema = z.object({
  tag_name: z.string(),
  assets: z.array(z.object({ name: z.string(), browser_download_url: z.url() })),
});

export interface MobiflightRelease {
  version: string;
  zipUrl: string;
}

/** The latest public MobiFlight WASM module release. */
export async function latestMobiflight(fetcher: typeof fetch = fetch): Promise<MobiflightRelease> {
  const response = await fetcher(LATEST_RELEASE, {
    headers: { Accept: 'application/vnd.github+json' },
  });
  if (!response.ok) {
    throw new InstallError(`Could not look up MobiFlight (HTTP ${String(response.status)}).`);
  }
  const release = releaseSchema.parse(await response.json());
  const zip = release.assets.find((asset) => /^mobiflight-event-module.*\.zip$/.test(asset.name));
  if (!zip) throw new InstallError('The MobiFlight release has no module zip.');
  return { version: release.tag_name, zipUrl: zip.browser_download_url };
}

/**
 * Installs the module zip (a `mobiflight-event-module/` folder) into the Community folder,
 * replacing an older copy only once the new one has been extracted and checked.
 */
export async function installMobiflight(community: string, zip: Buffer): Promise<void> {
  if (!existsSync(community)) throw new InstallError(`${community} does not exist.`);
  const staging = join(community, '.remote-cockpit-staging');
  await rm(staging, { recursive: true, force: true });
  try {
    await extractZip(zip, staging);
    const extracted = join(staging, PACKAGES.mobiflight);
    if (!existsSync(join(extracted, 'manifest.json'))) {
      throw new InstallError('The MobiFlight zip does not contain the event module.');
    }
    const target = join(community, PACKAGES.mobiflight);
    await rm(target, { recursive: true, force: true });
    await rename(extracted, target);
  } finally {
    await rm(staging, { recursive: true, force: true });
  }
}
