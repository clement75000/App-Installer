import { existsSync } from 'node:fs';
import { mkdir, mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { deployPackage, removePackage } from './community-package.ts';
import { InstallError } from './install.ts';

let root: string;
let build: string;
let community: string;

async function writeBuild(version: string, extra: Record<string, string> = {}) {
  await rm(build, { recursive: true, force: true });
  const pkg = join(build, 'shot-director');
  await mkdir(join(pkg, 'modules'), { recursive: true });
  await writeFile(join(pkg, 'manifest.json'), JSON.stringify({ package_version: version }));
  await writeFile(join(pkg, 'modules', 'shot-director.wasm'), version);
  for (const [name, content] of Object.entries(extra)) await writeFile(join(pkg, name), content);
}

beforeEach(async () => {
  root = await mkdtemp(join(tmpdir(), 'community-package-'));
  build = join(root, 'versions', 'stable-0.1.0');
  community = join(root, 'Community');
  await mkdir(community);
});

afterEach(async () => {
  await rm(root, { recursive: true, force: true });
});

describe('deployPackage', () => {
  it('copies the package folder into the Community folder', async () => {
    await writeBuild('0.1.0');
    await deployPackage(build, 'shot-director', community);
    const manifest = await readFile(join(community, 'shot-director', 'manifest.json'), 'utf8');
    expect(JSON.parse(manifest)).toEqual({ package_version: '0.1.0' });
    expect(await readdir(community)).toEqual(['shot-director']);
  });

  it('replaces an older copy whole, without leaving files of the old one', async () => {
    await writeBuild('0.1.0', { 'old.txt': 'old' });
    await deployPackage(build, 'shot-director', community);
    await writeBuild('0.2.0');
    await deployPackage(build, 'shot-director', community);
    const pkg = join(community, 'shot-director');
    expect(await readFile(join(pkg, 'modules', 'shot-director.wasm'), 'utf8')).toBe('0.2.0');
    expect(existsSync(join(pkg, 'old.txt'))).toBe(false);
    expect(await readdir(community)).toEqual(['shot-director']);
  });

  it('keeps the installed copy when the build has no package', async () => {
    await writeBuild('0.1.0');
    await deployPackage(build, 'shot-director', community);
    await expect(deployPackage(build, 'other-package', community)).rejects.toThrow(InstallError);
    expect(existsSync(join(community, 'shot-director', 'manifest.json'))).toBe(true);
  });

  it('refuses a Community folder that does not exist', async () => {
    await writeBuild('0.1.0');
    await expect(deployPackage(build, 'shot-director', join(root, 'nope'))).rejects.toThrow(
      'does not exist',
    );
  });
});

describe('removePackage', () => {
  it('removes the package and nothing else', async () => {
    await writeBuild('0.1.0');
    await deployPackage(build, 'shot-director', community);
    await mkdir(join(community, 'someone-else'));
    await removePackage('shot-director', community);
    expect(await readdir(community)).toEqual(['someone-else']);
    await removePackage('shot-director', community); // already gone: fine
  });

  it('refuses names that would reach outside the package', async () => {
    for (const bad of ['', '.', '..', 'a/b', 'a\\b']) {
      await expect(removePackage(bad, community)).rejects.toThrow(InstallError);
    }
    expect(existsSync(community)).toBe(true);
  });
});
