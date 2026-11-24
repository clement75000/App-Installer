import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { isEmptyFolder, moveAppFolder, RelocateError, sameFolder } from './relocate.ts';

let dir: string;
beforeEach(async () => {
  dir = await mkdtemp(join(tmpdir(), 'relocate-'));
});
afterEach(async () => {
  await rm(dir, { recursive: true, force: true });
});

describe('moveAppFolder', () => {
  it('moves builds and data into a missing folder', async () => {
    const from = join(dir, 'a');
    await mkdir(join(from, 'data'), { recursive: true });
    await writeFile(join(from, 'install.json'), '{}');
    await writeFile(join(from, 'data', 'x'), 'kept');
    const to = join(dir, 'new', 'place');
    await moveAppFolder(from, to);
    expect(await readFile(join(to, 'data', 'x'), 'utf8')).toBe('kept');
    expect(await isEmptyFolder(from)).toBe(true);
  });

  it('moves into an existing empty folder', async () => {
    const from = join(dir, 'a');
    const to = join(dir, 'b');
    await mkdir(from);
    await writeFile(join(from, 'install.json'), '{}');
    await mkdir(to);
    await moveAppFolder(from, to);
    expect(await readFile(join(to, 'install.json'), 'utf8')).toBe('{}');
  });

  it('creates the target when nothing is installed yet', async () => {
    const to = join(dir, 'b');
    await moveAppFolder(join(dir, 'missing'), to);
    expect(await isEmptyFolder(to)).toBe(true);
  });

  it('refuses a folder that is not empty', async () => {
    const to = join(dir, 'b');
    await mkdir(to);
    await writeFile(join(to, 'other'), '');
    await expect(moveAppFolder(join(dir, 'a'), to)).rejects.toBeInstanceOf(RelocateError);
  });

  it('refuses nesting either way', async () => {
    const from = join(dir, 'a');
    await expect(moveAppFolder(from, join(from, 'inner'))).rejects.toBeInstanceOf(RelocateError);
    await expect(moveAppFolder(from, dir)).rejects.toBeInstanceOf(RelocateError);
  });
});

describe('sameFolder', () => {
  it('ignores case and trailing separators', () => {
    expect(sameFolder(join(dir, 'Apps', 'X') + '/', join(dir, 'apps', 'x'))).toBe(true);
  });
});
