import { mkdir, mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { applyUpdate, INSTALLER_EXE } from './apply-update.ts';

let dir: string;
let staged: string;
let target: string;

async function write(root: string, files: Record<string, string>) {
  for (const [name, text] of Object.entries(files)) {
    await mkdir(dirname(join(root, name)), { recursive: true });
    await writeFile(join(root, name), text);
  }
}
const read = (name: string) => readFile(join(target, name), 'utf8');

beforeEach(async () => {
  dir = await mkdtemp(join(tmpdir(), 'apply-update-'));
  staged = join(dir, 'staged');
  target = join(dir, 'My Tools');
  await write(staged, {
    [INSTALLER_EXE]: 'new exe',
    'locales/en.pak': 'new en',
    'new.dll': 'new dll',
    'resources/app/package.json': 'new code',
  });
  await write(target, {
    [INSTALLER_EXE]: 'old exe',
    'locales/en.pak': 'old en',
    'resources/app/package.json': 'old code',
    'resources/app/dist/gone.js': 'old asset',
    'my notes.txt': 'mine',
    'locales/mine.txt': 'mine too',
  });
});
afterEach(() => rm(dir, { recursive: true, force: true }));

describe('applyUpdate', () => {
  it("replaces the installer's files and leaves the person's own", async () => {
    await applyUpdate(staged, target);
    expect(await read(INSTALLER_EXE)).toBe('new exe');
    expect(await read('locales/en.pak')).toBe('new en');
    expect(await read('new.dll')).toBe('new dll');
    expect(await read('my notes.txt')).toBe('mine');
    expect(await read('locales/mine.txt')).toBe('mine too');
    expect(await readdir(join(target, 'resources/app'))).toEqual(['package.json']);
    expect((await readdir(target)).filter((name) => name.startsWith('.'))).toEqual([]);
  });

  it('puts everything back when a file cannot be replaced', async () => {
    // A folder with something in it, where the new version has a file, inside a file's path.
    await write(target, { 'new.dll/x': 'in the way' });
    await write(staged, { 'zzz/file.txt': 'new' });
    await write(target, { zzz: 'a file where a folder must go' });
    await expect(applyUpdate(staged, target)).rejects.toThrow();
    expect(await read(INSTALLER_EXE)).toBe('old exe');
    expect(await read('locales/en.pak')).toBe('old en');
    expect(await read('resources/app/dist/gone.js')).toBe('old asset');
    expect(await read('new.dll/x')).toBe('in the way');
    expect(await read('zzz')).toBe('a file where a folder must go');
  });

  it('waits for the installer to close', async () => {
    let checks = 0;
    await applyUpdate(staged, target, { isFree: () => Promise.resolve(++checks > 2) });
    expect(checks).toBe(3);
    expect(await read(INSTALLER_EXE)).toBe('new exe');
  });

  it('changes nothing while the installer stays open', async () => {
    const options = { isFree: () => Promise.resolve(false), timeoutMs: 0 };
    await expect(applyUpdate(staged, target, options)).rejects.toThrow(/still open/);
    expect(await read(INSTALLER_EXE)).toBe('old exe');
    expect((await readdir(target)).filter((name) => name.startsWith('.'))).toEqual([]);
  });
});
