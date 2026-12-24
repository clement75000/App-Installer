import { cp, mkdir, open, readdir, rename, rm } from 'node:fs/promises';
import { dirname, join, relative } from 'node:path';

/**
 * Puts a new version of the installer in place of the old one. The folder is wherever the person
 * unzipped it, maybe next to files of their own: only files the new version ships are replaced,
 * and only the installer's own code folder is replaced as a whole.
 */
export const INSTALLER_EXE = 'App Installer.exe';
const CODE_FOLDER = join('resources', 'app');

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
const errorCode = (error: unknown) =>
  error instanceof Error && 'code' in error ? error.code : undefined;

/** Whether no process runs `exe`: Windows refuses to open a running program for writing. */
async function isFree(exe: string): Promise<boolean> {
  try {
    await (await open(exe, 'r+')).close();
    return true;
  } catch (error) {
    if (errorCode(error) === 'ENOENT') return true;
    return false;
  }
}

/** Renames, trying again while an antivirus or the indexer holds the file. */
async function move(from: string, to: string): Promise<void> {
  await mkdir(dirname(to), { recursive: true });
  for (let attempt = 1; ; attempt++) {
    try {
      await rename(from, to);
      return;
    } catch (error) {
      const busy = ['EBUSY', 'EPERM', 'EACCES'].includes(String(errorCode(error)));
      if (!busy || attempt === 10) throw error;
      await wait(200);
    }
  }
}

/** Every file of the new version, relative to its folder, with the code folder as one entry. */
async function entriesOf(folder: string): Promise<string[]> {
  const entries = await readdir(folder, { recursive: true, withFileTypes: true });
  const files = entries
    .filter((entry) => entry.isFile())
    .map((entry) => relative(folder, join(entry.parentPath, entry.name)))
    .filter((file) => !file.startsWith(CODE_FOLDER));
  return [CODE_FOLDER, ...files];
}

export interface ApplyOptions {
  /** How long to wait for the old version to close. */
  timeoutMs?: number;
  /** Replaced in tests. */
  isFree?: (exe: string) => Promise<boolean>;
}

/**
 * Replaces the installer in `target` with the version in `staged`. The slow copy happens next to
 * the old files first; the swap itself is only renames, and is undone if one of them fails.
 */
export async function applyUpdate(
  staged: string,
  target: string,
  options: ApplyOptions = {},
): Promise<void> {
  const free = options.isFree ?? isFree;
  const incoming = join(target, '.app-installer-update');
  const backup = join(target, '.app-installer-backup');
  const swapped: { entry: string; replaced: boolean }[] = [];
  await rm(incoming, { recursive: true, force: true });
  await rm(backup, { recursive: true, force: true });
  try {
    await cp(staged, incoming, { recursive: true });
    const entries = await entriesOf(incoming);
    const deadline = Date.now() + (options.timeoutMs ?? 60_000);
    while (!(await free(join(target, INSTALLER_EXE)))) {
      if (Date.now() > deadline) throw new Error('The installer is still open.');
      await wait(200);
    }
    for (const entry of entries) {
      let replaced = true;
      try {
        await move(join(target, entry), join(backup, entry));
      } catch (error) {
        if (errorCode(error) !== 'ENOENT') throw error;
        replaced = false;
      }
      swapped.push({ entry, replaced });
      await move(join(incoming, entry), join(target, entry));
    }
  } catch (error) {
    for (const { entry, replaced } of swapped.reverse()) {
      await rm(join(target, entry), { recursive: true, force: true });
      if (replaced) await move(join(backup, entry), join(target, entry));
    }
    throw error;
  } finally {
    await rm(incoming, { recursive: true, force: true }).catch(() => undefined);
  }
  await rm(backup, { recursive: true, force: true }).catch(() => undefined);
}
