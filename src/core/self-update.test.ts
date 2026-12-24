import { createHash } from 'node:crypto';
import { mkdir, mkdtemp, readdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ZipFile } from 'yazl';
import { INSTALLER_EXE } from './apply-update.ts';
import {
  canWrite,
  fetchLatestInstaller,
  installerReleaseUrl,
  lastUpdateError,
  nextInstallerVersion,
  pruneUpdates,
  stagedUpdate,
  stageUpdate,
  updateResultPath,
  versionOfTag,
} from './self-update.ts';

let root: string;
beforeEach(async () => {
  root = await mkdtemp(join(tmpdir(), 'self-update-'));
});
afterEach(() => rm(root, { recursive: true, force: true }));

describe('nextInstallerVersion', () => {
  const tags = ['installer-v0.5.1', 'installer-v0.5.0', 'app-stable-452-590e225', ''];

  it('publishes the version of package.json when it is new', () => {
    expect(nextInstallerVersion('0.6.0', tags)).toBe('0.6.0');
    expect(nextInstallerVersion('0.1.0', [])).toBe('0.1.0');
  });

  it('raises the newest release otherwise', () => {
    expect(nextInstallerVersion('0.5.1', tags)).toBe('0.5.2');
    expect(nextInstallerVersion('0.5.0', [...tags, 'installer-v0.5.10'])).toBe('0.5.11');
  });

  it('refuses a version that is not x.y.z', () => {
    expect(() => nextInstallerVersion('0.6.0-beta', tags)).toThrow('Not x.y.z');
  });
});

describe('versionOfTag', () => {
  it('reads installer tags only', () => {
    expect(versionOfTag('installer-v1.2.3')).toBe('1.2.3');
    expect(versionOfTag('installer-v1.2.3/../x')).toBeUndefined();
    expect(versionOfTag('v1.2.3')).toBeUndefined();
  });
});

const zipUrl = (version: string) =>
  `https://github.com/clement75000/App-Installer/releases/download/installer-v${version}/app-installer-${version}-win-x64.zip`;

describe('fetchLatestInstaller', () => {
  const asset = {
    name: 'app-installer-0.6.1-win-x64.zip',
    browser_download_url: zipUrl('0.6.1'),
    size: 5,
    digest: `sha256:${'a'.repeat(64)}`,
  };
  const latest = (body: unknown, status = 200) => {
    const fetchMock = vi.fn<typeof fetch>(() => Promise.resolve(Response.json(body, { status })));
    return { fetchMock, result: fetchLatestInstaller(fetchMock) };
  };

  it('reads the latest release, without a token', async () => {
    const { fetchMock, result } = latest({ tag_name: 'installer-v0.6.1', assets: [asset] });
    expect(await result).toEqual({
      version: '0.6.1',
      url: zipUrl('0.6.1'),
      sha256: 'a'.repeat(64),
      sizeBytes: 5,
    });
    expect(fetchMock.mock.calls[0]?.[1]?.headers).not.toHaveProperty('Authorization');
  });

  it('refuses a release without a checksum, from elsewhere, or of an app', async () => {
    const tag_name = 'installer-v0.6.1';
    await expect(latest({ tag_name, assets: [{ ...asset, digest: null }] }).result).rejects.toThrow(
      'no usable zip',
    );
    await expect(
      latest({ tag_name, assets: [{ ...asset, browser_download_url: 'https://x.test/a.zip' }] })
        .result,
    ).rejects.toThrow('no usable zip');
    await expect(latest({ tag_name: 'app-stable-1-a', assets: [] }).result).rejects.toThrow(
      'not an installer release',
    );
    await expect(latest({}, 403).result).rejects.toThrow('HTTP 403');
  });
});

async function installerZip(version: string): Promise<Buffer> {
  const zip = new ZipFile();
  zip.addBuffer(Buffer.from('exe'), INSTALLER_EXE);
  zip.addBuffer(Buffer.from(JSON.stringify({ version })), 'resources/app/package.json');
  zip.end();
  const chunks: Buffer[] = [];
  for await (const chunk of zip.outputStream) chunks.push(Buffer.from(chunk));
  return Buffer.concat(chunks);
}

describe('stageUpdate', () => {
  const stage = (zip: Buffer, version: string, sha256?: string) =>
    stageUpdate(
      root,
      {
        version,
        url: zipUrl(version),
        sha256: sha256 ?? createHash('sha256').update(zip).digest('hex'),
        sizeBytes: zip.length,
      },
      undefined,
      () => Promise.resolve(new Response(new Uint8Array(zip))),
    );

  it('unpacks a checked download, found again later', async () => {
    const folder = await stage(await installerZip('0.6.1'), '0.6.1');
    expect(folder).toBe(join(root, '0.6.1'));
    expect(await stagedUpdate(root, '0.6.1')).toBe(folder);
    expect(await stagedUpdate(root, '0.6.2')).toBeUndefined();
  });

  it('keeps nothing of a corrupt or mislabelled download', async () => {
    const zip = await installerZip('0.6.1');
    await expect(stage(zip, '0.6.1', 'b'.repeat(64))).rejects.toThrow('checksum mismatch');
    await expect(stage(zip, '0.6.2')).rejects.toThrow('not App Installer 0.6.2');
    expect(await readdir(root)).toEqual([]);
  });

  it('deletes the versions no longer needed', async () => {
    await mkdir(join(root, '0.6.0'));
    await mkdir(join(root, '0.6.1'));
    await writeFile(updateResultPath(root), '{}');
    await pruneUpdates(root, '0.6.1');
    expect(await readdir(root)).toEqual(['0.6.1', 'result.json']);
    await pruneUpdates(join(root, 'missing'));
  });
});

describe('lastUpdateError', () => {
  it('reports the failure of that version only', async () => {
    expect(await lastUpdateError(root, '0.6.1')).toBeUndefined();
    await writeFile(updateResultPath(root), JSON.stringify({ version: '0.6.1', error: 'Busy' }));
    expect(await lastUpdateError(root, '0.6.1')).toBe('Busy');
    expect(await lastUpdateError(root, '0.6.2')).toBeUndefined();
  });
});

describe('canWrite', () => {
  it('tries the folder', async () => {
    expect(await canWrite(root)).toBe(true);
    expect(await readdir(root)).toEqual([]);
    expect(await canWrite(join(root, 'missing'))).toBe(false);
  });
});

it('links to the release page', () => {
  expect(installerReleaseUrl('0.6.1')).toBe(
    'https://github.com/clement75000/App-Installer/releases/tag/installer-v0.6.1',
  );
});
