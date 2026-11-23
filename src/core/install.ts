import { createHash } from 'node:crypto';
import { createWriteStream } from 'node:fs';
import { mkdir, readdir, readFile, rename, rm, writeFile } from 'node:fs/promises';
import { dirname, join, resolve, sep } from 'node:path';
import { pipeline } from 'node:stream/promises';
import yauzl from 'yauzl';
import { z } from 'zod';
import type { AppBuild } from './releases.ts';
import { installStateSchema, parseStored, type InstallState } from './state.ts';

/**
 * Install layout under an app's `root` (%LOCALAPPDATA%\AppInstaller\apps\<app>):
 *   versions/<version>/   one extracted build each
 *   install.json          the current and previous builds
 */
export const versionsDir = (root: string) => join(root, 'versions');
const statePath = (root: string) => join(root, 'install.json');

export class InstallError extends Error {}

export function buildDir(root: string, build: Pick<AppBuild, 'version'>): string {
  return join(versionsDir(root), build.version);
}

export async function readInstallState(root: string): Promise<InstallState> {
  const raw = await readFile(statePath(root), 'utf8').catch(() => undefined);
  return parseStored(installStateSchema, raw, {});
}

async function writeInstallState(root: string, state: InstallState): Promise<void> {
  await mkdir(root, { recursive: true });
  const target = statePath(root);
  await writeFile(`${target}.tmp`, `${JSON.stringify(state, null, 2)}\n`);
  await rename(`${target}.tmp`, target);
}

const manifestSchema = z.object({ version: z.string() });

/**
 * Verifies `zip` against the build's checksum, extracts it next to the other versions and
 * makes it current. The build it replaces becomes `previous`; older ones are deleted.
 */
export async function installBuild(
  root: string,
  build: AppBuild,
  zip: Buffer,
): Promise<InstallState> {
  const digest = createHash('sha256').update(zip).digest('hex');
  if (digest !== build.sha256)
    throw new InstallError('The download is corrupt (checksum mismatch).');

  const target = buildDir(root, build);
  const partial = `${target}.partial`;
  await rm(partial, { recursive: true, force: true });
  await extractZip(zip, partial);

  const manifest = manifestSchema.safeParse(
    JSON.parse(await readFile(join(partial, 'manifest.json'), 'utf8').catch(() => '{}')),
  );
  if (!manifest.success || manifest.data.version !== build.version) {
    await rm(partial, { recursive: true, force: true });
    throw new InstallError(`The package is not build ${build.version}.`);
  }

  await rm(target, { recursive: true, force: true });
  await rename(partial, target);

  const before = await readInstallState(root);
  const state: InstallState = { current: build };
  const previous = before.current?.version === build.version ? before.previous : before.current;
  if (previous) state.previous = previous;
  await writeInstallState(root, state);
  await prune(root, state);
  return state;
}

/** Makes the previous build current again. */
export async function rollback(root: string): Promise<InstallState> {
  const { current, previous } = await readInstallState(root);
  if (!previous) throw new InstallError('There is no previous version to go back to.');
  const state: InstallState = { current: previous };
  if (current) state.previous = current;
  await writeInstallState(root, state);
  return state;
}

/**
 * Removes the app: every build and install.json, and its data folder unless `keepData`.
 * The data folder (paired devices, caches) survives so a reinstall picks up where it left off.
 */
export async function uninstall(
  root: string,
  dataDir: string,
  { keepData }: { keepData: boolean },
): Promise<InstallState> {
  await rm(versionsDir(root), { recursive: true, force: true });
  await rm(statePath(root), { force: true });
  if (!keepData) await rm(dataDir, { recursive: true, force: true });
  return {};
}

/** Deletes every version folder that is neither current nor previous. */
export async function prune(root: string, state: InstallState): Promise<void> {
  const keep = new Set([state.current?.version, state.previous?.version]);
  const entries = await readdir(versionsDir(root)).catch(() => []);
  for (const name of entries) {
    if (!keep.has(name)) await rm(join(versionsDir(root), name), { recursive: true, force: true });
  }
}

function openZip(zip: Buffer): Promise<yauzl.ZipFile> {
  return new Promise((resolveZip, reject) => {
    yauzl.fromBuffer(zip, { lazyEntries: true }, (error, zipFile) => {
      if (error) reject(new InstallError(`The package is not a valid zip: ${error.message}`));
      else resolveZip(zipFile);
    });
  });
}

export async function extractZip(zip: Buffer, target: string): Promise<void> {
  const root = resolve(target);
  await mkdir(root, { recursive: true });
  const zipFile = await openZip(zip);
  await new Promise<void>((done, reject) => {
    zipFile.on('error', reject);
    zipFile.on('end', () => {
      done();
    });
    zipFile.on('entry', (entry: yauzl.Entry) => {
      const path = resolve(root, entry.fileName);
      if (!path.startsWith(root + sep)) {
        reject(new InstallError(`Unsafe path in package: ${entry.fileName}`));
        zipFile.close();
        return;
      }
      if (entry.fileName.endsWith('/')) {
        mkdir(path, { recursive: true }).then(() => {
          zipFile.readEntry();
        }, reject);
        return;
      }
      zipFile.openReadStream(entry, (error, stream) => {
        if (error) {
          reject(error);
          return;
        }
        mkdir(dirname(path), { recursive: true })
          .then(() => pipeline(stream, createWriteStream(path)))
          .then(() => {
            zipFile.readEntry();
          }, reject);
      });
    });
    zipFile.readEntry();
  });
}
