import { cp, mkdir, readdir, rename, rm, rmdir } from 'node:fs/promises';
import { dirname, relative, resolve, isAbsolute } from 'node:path';

export class RelocateError extends Error {}

/** Same folder, ignoring case and trailing separators (Windows paths). */
export const sameFolder = (a: string, b: string) =>
  resolve(a).toLowerCase() === resolve(b).toLowerCase();

const isInside = (parent: string, child: string) => {
  const path = relative(resolve(parent).toLowerCase(), resolve(child).toLowerCase());
  return path !== '' && !path.startsWith('..') && !isAbsolute(path);
};

const entries = (folder: string) => readdir(folder).catch(() => undefined);

/** Whether `folder` is missing or holds nothing. */
export async function isEmptyFolder(folder: string): Promise<boolean> {
  const names = await entries(folder);
  return names === undefined || names.length === 0;
}

/**
 * Moves an app's folder (builds, install.json, data) from `from` to `to`.
 * `to` must be missing or empty, and neither folder may contain the other.
 * A rename when both are on one drive, a copy then delete across drives.
 */
export async function moveAppFolder(from: string, to: string): Promise<void> {
  if (sameFolder(from, to)) return;
  if (isInside(from, to) || isInside(to, from)) {
    throw new RelocateError('The new folder cannot be inside the current one, or contain it.');
  }
  if (!(await isEmptyFolder(to))) {
    throw new RelocateError(`${to} is not empty. Choose an empty folder.`);
  }
  await mkdir(dirname(resolve(to)), { recursive: true });
  // Windows cannot rename onto an existing folder, even an empty one.
  await rmdir(to).catch(() => undefined);

  if ((await entries(from)) === undefined) {
    await mkdir(to, { recursive: true });
    return;
  }
  try {
    await rename(from, to);
  } catch (error) {
    if (!(error instanceof Error && 'code' in error && error.code === 'EXDEV')) throw error;
    await cp(from, to, { recursive: true, errorOnExist: true, force: false });
    await rm(from, { recursive: true, force: true });
  }
}
