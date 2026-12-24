/**
 * Replaces the installer once it has closed. A program can't overwrite itself while it runs, so
 * the installer starts this script with the *new* version's exe (as plain Node), from the folder
 * the new version was unpacked in. That exe is Electron's own, which Smart App Control knows; a
 * separate updater program or script would be blocked.
 *
 * Arguments: <folder to update> <new version> <relaunch|quiet>
 */
import { spawn } from 'node:child_process';
import { readFile, rm, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { applyUpdate, INSTALLER_EXE } from '../core/apply-update.ts';
import { updateResultPath, type UpdateResult } from '../core/self-update.ts';

const [target = '', version = '', mode] = process.argv.slice(2);
const staged = dirname(process.execPath);
const root = dirname(staged);
const lock = join(root, 'updater.lock');

/** One updater at a time; the lock of one that was killed is taken over. */
async function takeLock(): Promise<boolean> {
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      await writeFile(lock, String(process.pid), { flag: 'wx' });
      return true;
    } catch {
      if (await lockIsHeld()) return false;
      await rm(lock, { force: true });
    }
  }
  return false;
}

async function lockIsHeld(): Promise<boolean> {
  const pid = Number(await readFile(lock, 'utf8').catch(() => ''));
  try {
    return pid > 0 && process.kill(pid, 0);
  } catch {
    return false;
  }
}

async function main() {
  if (!target || !version || !(await takeLock())) return;
  const result: UpdateResult = { version };
  try {
    await applyUpdate(staged, target);
  } catch (error) {
    result.error = error instanceof Error ? error.message : String(error);
  }
  await writeFile(updateResultPath(root), JSON.stringify(result));
  await rm(lock, { force: true });
  if (mode !== 'relaunch') return;
  // Updated or not, the person asked for a restart.
  const env = { ...process.env };
  delete env.ELECTRON_RUN_AS_NODE;
  spawn(join(target, INSTALLER_EXE), [], {
    cwd: target,
    detached: true,
    stdio: 'ignore',
    env,
  }).unref();
}

void main();
