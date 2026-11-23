import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { dirname } from 'node:path';
import { safeStorage } from 'electron';
import type { InstallerPaths } from '../core/paths.ts';
import { defaultSettings, parseStored, settingsSchema, type Settings } from '../core/state.ts';

export async function loadSettings(paths: InstallerPaths): Promise<Settings> {
  const raw = await readFile(paths.settings, 'utf8').catch(() => undefined);
  return parseStored(settingsSchema, raw, defaultSettings);
}

export async function saveSettings(paths: InstallerPaths, settings: Settings): Promise<void> {
  await mkdir(dirname(paths.settings), { recursive: true });
  await writeFile(paths.settings, `${JSON.stringify(settings, null, 2)}\n`);
}

/** An app's GitHub token, encrypted with the Windows user account (DPAPI via safeStorage). */
export async function loadToken(file: string): Promise<string | undefined> {
  const data = await readFile(file).catch(() => undefined);
  if (!data || !(await safeStorage.isAsyncEncryptionAvailable())) return undefined;
  try {
    const { result, shouldReEncrypt } = await safeStorage.decryptStringAsync(data);
    if (shouldReEncrypt) await saveToken(file, result);
    return result;
  } catch {
    return undefined;
  }
}

export async function saveToken(file: string, token: string | null): Promise<void> {
  if (!token) {
    await rm(file, { force: true });
    return;
  }
  if (!(await safeStorage.isAsyncEncryptionAvailable())) {
    throw new Error('Windows cannot encrypt the token.');
  }
  await mkdir(dirname(file), { recursive: true });
  await writeFile(file, await safeStorage.encryptStringAsync(token));
}
