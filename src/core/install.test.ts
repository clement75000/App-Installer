import { createHash } from 'node:crypto';
import { existsSync } from 'node:fs';
import { mkdir, mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { ZipFile } from 'yazl';
import {
  buildDir,
  extractZip,
  installBuild,
  InstallError,
  readInstallState,
  rollback,
  uninstall,
  versionsDir,
} from './install.ts';
import type { AppBuild } from './releases.ts';

async function makeZip(files: Record<string, string>): Promise<Buffer> {
  const zip = new ZipFile();
  for (const [name, content] of Object.entries(files)) zip.addBuffer(Buffer.from(content), name);
  zip.end();
  const chunks: Buffer[] = [];
  for await (const chunk of zip.outputStream) {
    chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
  }
  return Buffer.concat(chunks);
}

async function packaged(version: string): Promise<{ build: AppBuild; zip: Buffer }> {
  const zip = await makeZip({
    'manifest.json': JSON.stringify({ version }),
    'server/dist/main.js': 'console.log(1);',
  });
  return {
    zip,
    build: {
      version,
      channel: 'stable',
      commit: 'a058816',
      builtAt: '2026-11-23T10:00:00Z',
      url: `https://example.com/remote-cockpit-${version}-win-x64.zip`,
      sha256: createHash('sha256').update(zip).digest('hex'),
      sizeBytes: zip.length,
    },
  };
}

let root: string;
beforeEach(async () => {
  root = await mkdtemp(join(tmpdir(), 'rc-installer-'));
});
afterEach(async () => {
  await rm(root, { recursive: true, force: true });
});

describe('installBuild', () => {
  it('extracts the build and makes it current', async () => {
    const { build, zip } = await packaged('stable-1-aaaaaaa');
    const state = await installBuild(root, build, zip);
    expect(state.current?.version).toBe('stable-1-aaaaaaa');
    expect(state.previous).toBeUndefined();
    const main = await readFile(join(buildDir(root, build), 'server/dist/main.js'), 'utf8');
    expect(main).toBe('console.log(1);');
    expect(await readInstallState(root)).toEqual(state);
  });

  it('keeps the replaced build as previous and deletes older ones', async () => {
    for (const v of ['v1', 'v2', 'v3']) {
      const { build, zip } = await packaged(v);
      await installBuild(root, build, zip);
    }
    const state = await readInstallState(root);
    expect([state.current?.version, state.previous?.version]).toEqual(['v3', 'v2']);
    expect((await readdir(versionsDir(root))).sort()).toEqual(['v2', 'v3']);
  });

  it('reinstalling the current build keeps the previous one', async () => {
    for (const v of ['v1', 'v2', 'v2']) {
      const { build, zip } = await packaged(v);
      await installBuild(root, build, zip);
    }
    const state = await readInstallState(root);
    expect([state.current?.version, state.previous?.version]).toEqual(['v2', 'v1']);
  });

  it('rejects a download whose checksum does not match', async () => {
    const { build, zip } = await packaged('v1');
    await expect(installBuild(root, { ...build, sha256: '0'.repeat(64) }, zip)).rejects.toThrow(
      InstallError,
    );
    expect(existsSync(buildDir(root, build))).toBe(false);
  });

  it('rejects a package whose manifest names another version', async () => {
    const { build, zip } = await packaged('v1');
    await expect(installBuild(root, { ...build, version: 'v9' }, zip)).rejects.toThrow(
      'not build v9',
    );
    expect(await readdir(versionsDir(root))).toEqual([]);
  });
});

describe('rollback', () => {
  it('swaps current and previous', async () => {
    for (const v of ['v1', 'v2']) {
      const { build, zip } = await packaged(v);
      await installBuild(root, build, zip);
    }
    const state = await rollback(root);
    expect([state.current?.version, state.previous?.version]).toEqual(['v1', 'v2']);
  });

  it('fails without a previous build', async () => {
    await expect(rollback(root)).rejects.toThrow('no previous version');
  });
});

describe('uninstall', () => {
  async function installedWithData() {
    const { build, zip } = await packaged('v1');
    await installBuild(root, build, zip);
    const data = join(root, 'data');
    await mkdir(data, { recursive: true });
    await writeFile(join(data, 'devices.json'), '[]');
    return data;
  }

  it('removes the builds and the install state but keeps the data', async () => {
    const data = await installedWithData();
    expect(await uninstall(root, data, { keepData: true })).toEqual({});
    expect(existsSync(versionsDir(root))).toBe(false);
    expect(await readInstallState(root)).toEqual({});
    expect(existsSync(join(data, 'devices.json'))).toBe(true);
  });

  it('also removes the data when asked', async () => {
    const data = await installedWithData();
    await uninstall(root, data, { keepData: false });
    expect(existsSync(data)).toBe(false);
  });

  it('does nothing when the app is not installed', async () => {
    await expect(uninstall(root, join(root, 'data'), { keepData: false })).resolves.toEqual({});
  });
});

describe('extractZip', () => {
  it('refuses entries that escape the target folder', async () => {
    // yazl won't write `..`, so rename the entry in place (same length, in both headers).
    const safe = await makeZip({ 'ok.txt': 'fine', 'aa/bb/cc/evil.txt': 'bad' });
    const zip = Buffer.from(safe.toString('latin1').replaceAll('aa/bb/cc/', 'aa/../../'), 'latin1');
    await expect(extractZip(zip, join(root, 'out'))).rejects.toThrow();
    expect(existsSync(join(root, 'evil.txt'))).toBe(false);
  });

  it('rejects data that is not a zip', async () => {
    await expect(extractZip(Buffer.from('nope'), join(root, 'out'))).rejects.toThrow(
      'not a valid zip',
    );
  });
});
