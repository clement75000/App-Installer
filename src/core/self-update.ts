import { createHash } from 'node:crypto';
import { mkdtemp, readdir, readFile, rename, rm, rmdir } from 'node:fs/promises';
import { join } from 'node:path';
import { z } from 'zod';
import { INSTALLER_EXE } from './apply-update.ts';
import { readBody, type Progress } from './github-source.ts';
import { extractZip } from './install.ts';
import { compareVersions } from './releases.ts';

/** The installer's own releases, published by .github/workflows/installer.yml from main. */
export const INSTALLER_REPO = 'clement75000/App-Installer';
export const INSTALLER_BRANCHES = ['main', 'dev'] as const;
export const INSTALLER_TAG_PREFIX = 'installer-v';

const versionPattern = /^\d+\.\d+\.\d+$/;

export const installerTag = (version: string) => `${INSTALLER_TAG_PREFIX}${version}`;
export const installerReleaseUrl = (version: string) =>
  `https://github.com/${INSTALLER_REPO}/releases/tag/${installerTag(version)}`;

/** The version in an installer release's tag; undefined for any other tag. */
export function versionOfTag(tag: string): string | undefined {
  const version = tag.startsWith(INSTALLER_TAG_PREFIX)
    ? tag.slice(INSTALLER_TAG_PREFIX.length)
    : '';
  return versionPattern.test(version) ? version : undefined;
}

/**
 * The version to publish for a commit on main: the one in package.json when it is newer than
 * every release, else the newest release's with its last number raised.
 */
export function nextInstallerVersion(packageVersion: string, tags: readonly string[]): string {
  if (!versionPattern.test(packageVersion)) throw new Error(`Not x.y.z: ${packageVersion}`);
  const newest = tags
    .map(versionOfTag)
    .filter((version) => version !== undefined)
    .sort(compareVersions)
    .at(-1);
  if (!newest || compareVersions(packageVersion, newest) > 0) return packageVersion;
  const [major, minor, patch] = newest.split('.').map(Number);
  return `${String(major)}.${String(minor)}.${String((patch ?? 0) + 1)}`;
}

export interface InstallerRelease {
  version: string;
  url: string;
  sha256: string;
  sizeBytes: number;
}

const releaseSchema = z.object({
  tag_name: z.string(),
  assets: z.array(
    z.object({
      name: z.string(),
      browser_download_url: z.string(),
      size: z.number().int().positive(),
      digest: z.string().nullish(),
    }),
  ),
});

/** The newest published installer. Anonymous: the installer's repository is public. */
export async function fetchLatestInstaller(
  fetchFn: typeof fetch = globalThis.fetch,
): Promise<InstallerRelease> {
  const response = await fetchFn(`https://api.github.com/repos/${INSTALLER_REPO}/releases/latest`, {
    headers: { Accept: 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28' },
    signal: AbortSignal.timeout(10_000),
  });
  if (!response.ok) throw new Error(`GitHub answered HTTP ${String(response.status)}.`);
  const release = releaseSchema.parse(await response.json());
  const version = versionOfTag(release.tag_name);
  if (!version) throw new Error(`${release.tag_name} is not an installer release.`);
  const name = `app-installer-${version}-win-x64.zip`;
  const asset = release.assets.find((candidate) => candidate.name === name);
  const sha256 = /^sha256:([0-9a-f]{64})$/.exec(asset?.digest ?? '')?.[1];
  const url = `https://github.com/${INSTALLER_REPO}/releases/download/${release.tag_name}/${name}`;
  if (!asset || !sha256 || asset.browser_download_url !== url) {
    throw new Error(`Release ${release.tag_name} has no usable zip.`);
  }
  return { version, url, sha256, sizeBytes: asset.size };
}

const packageSchema = z.object({ version: z.string() });

/** The version of the installer unpacked in `folder`; undefined when it isn't a whole one. */
async function versionIn(folder: string): Promise<string | undefined> {
  try {
    const raw = await readFile(join(folder, 'resources', 'app', 'package.json'), 'utf8');
    if (!(await readdir(folder)).includes(INSTALLER_EXE)) return undefined;
    return packageSchema.parse(JSON.parse(raw)).version;
  } catch {
    return undefined;
  }
}

/** Where a downloaded version waits, once checked and unpacked; undefined when it isn't there. */
export async function stagedUpdate(root: string, version: string): Promise<string | undefined> {
  const folder = join(root, version);
  return (await versionIn(folder)) === version ? folder : undefined;
}

/** Downloads a release, checks its sha256 and unpacks it under `root`. */
export async function stageUpdate(
  root: string,
  release: InstallerRelease,
  onProgress?: Progress,
  fetchFn: typeof fetch = globalThis.fetch,
): Promise<string> {
  const response = await fetchFn(release.url);
  if (!response.ok) throw new Error(`GitHub answered HTTP ${String(response.status)}.`);
  const zip = await readBody(response, onProgress);
  if (createHash('sha256').update(zip).digest('hex') !== release.sha256) {
    throw new Error('The download is corrupt (checksum mismatch).');
  }
  const folder = join(root, release.version);
  const partial = `${folder}.partial`;
  await rm(partial, { recursive: true, force: true });
  await extractZip(zip, partial);
  if ((await versionIn(partial)) !== release.version) {
    await rm(partial, { recursive: true, force: true });
    throw new Error(`The package is not App Installer ${release.version}.`);
  }
  await rm(folder, { recursive: true, force: true });
  // Only a whole, checked version ever gets the final name.
  await rename(partial, folder);
  return folder;
}

/** Deletes the downloaded versions but `keep`. One still in use stays until the next time. */
export async function pruneUpdates(root: string, keep?: string): Promise<void> {
  const entries = await readdir(root, { withFileTypes: true }).catch(() => []);
  for (const entry of entries) {
    if (!entry.isDirectory() || entry.name === keep) continue;
    await rm(join(root, entry.name), { recursive: true, force: true }).catch(() => undefined);
  }
}

/** Whether the installer may replace its own files (not in Program Files, for example). */
export async function canWrite(folder: string): Promise<boolean> {
  try {
    await rmdir(await mkdtemp(join(folder, '.app-installer-')));
    return true;
  } catch {
    return false;
  }
}

/** What the last attempt to replace the installer did, written by src/updater/updater.ts. */
export const updateResultSchema = z.object({
  version: z.string(),
  error: z.string().optional(),
});
export type UpdateResult = z.infer<typeof updateResultSchema>;
export const updateResultPath = (root: string) => join(root, 'result.json');

/** Why installing `version` failed the last time; undefined when it wasn't tried or worked. */
export async function lastUpdateError(root: string, version: string): Promise<string | undefined> {
  try {
    const result = updateResultSchema.parse(
      JSON.parse(await readFile(updateResultPath(root), 'utf8')),
    );
    return result.version === version ? result.error : undefined;
  } catch {
    return undefined;
  }
}
