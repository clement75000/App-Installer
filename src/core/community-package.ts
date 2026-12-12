import { existsSync } from 'node:fs';
import { cp, rename, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { InstallError } from './install.ts';

/** Where a deploy is prepared, inside the Community folder so the final rename stays on one drive. */
const STAGING = '.app-installer-staging';

/** Never let a bad catalog entry write or delete anything but its own package folder. */
function assertPackageFolder(packageFolder: string): void {
  if (!packageFolder || /[\\/]|^\.\.?$/.test(packageFolder)) {
    throw new InstallError(`Not a package folder name: "${packageFolder}".`);
  }
}

/**
 * Copies the package folder `packageFolder` of an installed build into the Community folder,
 * replacing an older copy only once the new one is complete (copied to a staging folder first,
 * then renamed into place).
 */
export async function deployPackage(
  build: string,
  packageFolder: string,
  community: string,
): Promise<void> {
  assertPackageFolder(packageFolder);
  if (!existsSync(community)) throw new InstallError(`${community} does not exist.`);
  const source = join(build, packageFolder);
  if (!existsSync(join(source, 'manifest.json'))) {
    throw new InstallError(`The installed build has no ${packageFolder} package.`);
  }
  const staging = join(community, STAGING);
  await rm(staging, { recursive: true, force: true });
  try {
    const staged = join(staging, packageFolder);
    await cp(source, staged, { recursive: true });
    const target = join(community, packageFolder);
    await rm(target, { recursive: true, force: true });
    await rename(staged, target);
  } finally {
    await rm(staging, { recursive: true, force: true });
  }
}

/** Removes the package from the Community folder; nothing to do when it isn't there. */
export async function removePackage(packageFolder: string, community: string): Promise<void> {
  assertPackageFolder(packageFolder);
  await rm(join(community, packageFolder), { recursive: true, force: true });
}
