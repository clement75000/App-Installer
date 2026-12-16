import { mkdir, mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  findWorkFolder,
  importIntoInbox,
  importMessage,
  workFolderCandidates,
  type WorkFolderSpec,
} from './work-folder.ts';

const env = { LOCALAPPDATA: 'C:\\L', APPDATA: 'C:\\R' };
const spec: WorkFolderSpec = { inbox: 'Inbox', extensions: ['sdtake', 'sdpack'], noun: 'takes' };

describe('work folder', () => {
  it('lists where each edition keeps it, named like the detected installs', () => {
    expect(workFolderCandidates(env, 'shot-director')).toEqual([
      {
        source: 'MSFS 2024 (Microsoft Store)',
        path: join(
          'C:\\L',
          'Packages',
          'Microsoft.Limitless_8wekyb3d8bbwe',
          'LocalState',
          'WASM',
          'MSFS2024',
          'shot-director',
          'work',
        ),
      },
      {
        source: 'MSFS 2024 (Steam)',
        path: join(
          'C:\\R',
          'Microsoft Flight Simulator 2024',
          'WASM',
          'MSFS2024',
          'shot-director',
          'work',
        ),
      },
      {
        source: 'MSFS 2020 (Microsoft Store)',
        path: join(
          'C:\\L',
          'Packages',
          'Microsoft.FlightSimulator_8wekyb3d8bbwe',
          'LocalState',
          'packages',
          'shot-director',
          'work',
        ),
      },
      {
        source: 'MSFS 2020 (Steam)',
        path: join('C:\\R', 'Microsoft Flight Simulator', 'Packages', 'shot-director', 'work'),
      },
    ]);
    expect(workFolderCandidates({}, 'x')).toEqual([]);
  });

  it('uses the one of the Community folder in use, else the first that exists', () => {
    const [store2024, , store2020, steam2020] = workFolderCandidates(env, 'p').map((c) => c.path);
    const exists = (path: string) => path === steam2020 || path === store2024 || path === store2020;
    expect(findWorkFolder(env, 'p', 'MSFS 2020 (Steam)', exists)).toBe(steam2020);
    expect(findWorkFolder(env, 'p', 'chosen', exists)).toBe(store2024);
    expect(findWorkFolder(env, 'p', 'MSFS 2024 (Steam)', exists)).toBe(store2024);
    expect(findWorkFolder(env, 'p', undefined, () => false)).toBeUndefined();
  });
});

describe('import into the Inbox', () => {
  let root: string;
  beforeEach(async () => {
    root = await mkdtemp(join(tmpdir(), 'work-folder-'));
    await mkdir(join(root, 'downloads'));
  });
  afterEach(async () => {
    await rm(root, { recursive: true, force: true });
  });

  it('copies take files into Inbox, replacing same names, and skips the rest', async () => {
    const file = (name: string, text: string) => {
      const path = join(root, 'downloads', name);
      return writeFile(path, text).then(() => path);
    };
    const work = join(root, 'work');
    const files = [
      await file('Orbit.SDTAKE', 'new'),
      await file('pack.sdpack', 'p'),
      await file('notes.txt', 'n'),
    ];
    await mkdir(join(work, 'Inbox'), { recursive: true });
    await writeFile(join(work, 'Inbox', 'Orbit.SDTAKE'), 'old');

    const result = await importIntoInbox(files, work, spec);
    expect(result).toEqual({ copied: ['Orbit.SDTAKE', 'pack.sdpack'], skipped: ['notes.txt'] });
    expect((await readdir(join(work, 'Inbox'))).sort()).toEqual(['Orbit.SDTAKE', 'pack.sdpack']);
    expect(await readFile(join(work, 'Inbox', 'Orbit.SDTAKE'), 'utf8')).toBe('new');
    expect(importMessage(result, spec, 'Shot Director')).toBe(
      'Copied 2 files to the Inbox folder. In the simulator, open Shot Director and choose Import Inbox files. Skipped notes.txt: only .sdtake and .sdpack files.',
    );
  });

  it('makes the Inbox, and says when nothing was copied', async () => {
    const work = join(root, 'fresh');
    const result = await importIntoInbox([], work, spec);
    expect(await readdir(join(work, 'Inbox'))).toEqual([]);
    expect(importMessage(result, spec, 'Shot Director')).toBe('Nothing copied.');
    expect(importMessage({ copied: ['a.sdtake'], skipped: [] }, spec, 'Shot Director')).toBe(
      'Copied a.sdtake to the Inbox folder. In the simulator, open Shot Director and choose Import Inbox files.',
    );
  });
});
