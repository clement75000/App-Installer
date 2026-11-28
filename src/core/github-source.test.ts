import { describe, expect, it, vi } from 'vitest';
import { detectVisibility, GithubReleaseSource, ReleaseSourceError } from './github-source.ts';
import type { AppBuild } from './releases.ts';

const index = { schemaVersion: 1, minInstallerVersion: '0.1.0', channels: { stable: [], dev: [] } };
const build: AppBuild = {
  version: 'stable-1-aaaaaaa',
  channel: 'stable',
  commit: 'aaaaaaa',
  builtAt: '2026-11-23T10:00:00Z',
  url: 'https://github.com/o/r/releases/download/app-stable-1-aaaaaaa/rc.zip',
  sha256: 'a'.repeat(64),
  sizeBytes: 3,
};

const reply = (body: string | Uint8Array<ArrayBuffer>, status = 200) =>
  new Response(body, { status, headers: { 'content-length': String(body.length) } });

function source(token: string | undefined, handler: (url: string, init?: RequestInit) => Response) {
  const fetchMock = vi.fn((input: string | URL | Request, init?: RequestInit) =>
    Promise.resolve(handler(input instanceof Request ? input.url : input.toString(), init)),
  );
  return {
    fetchMock,
    src: new GithubReleaseSource({
      owner: 'o',
      repo: 'r',
      indexTag: 'index',
      tagPrefix: 'app-',
      token,
      fetch: fetchMock,
    }),
  };
}

describe('GithubReleaseSource without a token', () => {
  it('reads the index from the public download URL', async () => {
    const { src, fetchMock } = source(undefined, () => reply(JSON.stringify(index)));
    expect(await src.fetchIndex()).toEqual({ ok: true, index });
    expect(fetchMock).toHaveBeenCalledWith(
      'https://github.com/o/r/releases/download/index/releases.json',
      { headers: {} },
    );
  });

  it('suggests a token when the releases are not found', async () => {
    const { src } = source(undefined, () => reply('', 404));
    await expect(src.fetchIndex()).rejects.toThrow(/add a GitHub token/);
  });

  it('reports an index that is not JSON', async () => {
    const { src } = source(undefined, () => reply('<html>'));
    expect(await src.fetchIndex()).toEqual({ ok: false, error: 'releases.json is not valid JSON' });
  });

  it('downloads a build and reports progress', async () => {
    const { src } = source(undefined, () => reply(new Uint8Array([1, 2, 3])));
    const progress = vi.fn();
    const data = await src.downloadBuild(build, progress);
    expect([...data]).toEqual([1, 2, 3]);
    expect(progress).toHaveBeenLastCalledWith(3, 3);
  });
});

describe('GithubReleaseSource with a token', () => {
  it('finds the asset through the API and downloads it with the token', async () => {
    const { src, fetchMock } = source('secret', (url) => {
      if (url.endsWith('/releases/tags/app-stable-1-aaaaaaa')) {
        return reply(JSON.stringify({ assets: [{ id: 7, name: 'rc.zip' }] }));
      }
      if (url.endsWith('/releases/assets/7')) return reply(new Uint8Array([9]));
      return reply('', 500);
    });
    expect([...(await src.downloadBuild(build))]).toEqual([9]);
    const lastInit = fetchMock.mock.calls.at(-1)?.[1];
    expect(lastInit?.headers).toMatchObject({
      Authorization: 'Bearer secret',
      Accept: 'application/octet-stream',
    });
  });

  it('fails clearly when the asset is missing', async () => {
    const { src } = source('secret', () => reply(JSON.stringify({ assets: [] })));
    await expect(src.downloadBuild(build)).rejects.toThrow(ReleaseSourceError);
  });

  it('explains an invalid or expired token', async () => {
    const { src } = source('bad', () => reply('', 401));
    await expect(src.fetchIndex()).rejects.toThrow(/invalid or has expired/);
  });

  it('explains a token without access to the repository', async () => {
    const { src } = source('other-repo', () => reply('', 404));
    await expect(src.fetchIndex()).rejects.toThrow("The GitHub token can't see o/r.");
  });

  it('explains a token without read permission', async () => {
    const { src } = source('no-contents', () => reply('', 403));
    await expect(src.fetchIndex()).rejects.toThrow(/Contents: Read-only/);
  });

  it('recognises the rate limit', async () => {
    const { src } = source(
      undefined,
      () => new Response('', { status: 403, headers: { 'x-ratelimit-remaining': '0' } }),
    );
    await expect(src.fetchIndex()).rejects.toThrow(/Try again in a few minutes/);
  });

  it('reports other HTTP errors', async () => {
    const { src } = source('ok', () => reply('', 502));
    await expect(src.fetchIndex()).rejects.toThrow('HTTP 502');
  });
});

describe('detectVisibility', () => {
  const detect = (answer: () => Response) =>
    detectVisibility(
      { owner: 'o', repo: 'r' },
      vi.fn(() => Promise.resolve(answer())),
    );

  it('asks the repository endpoint without a token', async () => {
    const fetchMock = vi.fn<typeof fetch>(() => Promise.resolve(reply('{}')));
    await detectVisibility({ owner: 'o', repo: 'r' }, fetchMock);
    const [url, init] = fetchMock.mock.calls[0] ?? [];
    expect(url).toBe('https://api.github.com/repos/o/r');
    expect(init?.headers).not.toHaveProperty('Authorization');
  });

  it('is public when GitHub answers', async () => {
    expect(await detect(() => reply('{}'))).toBe('public');
  });

  it('is private when GitHub hides the repository', async () => {
    expect(await detect(() => reply('', 404))).toBe('private');
  });

  it('is unknown on a rate limit or a network failure', async () => {
    expect(await detect(() => reply('', 403))).toBeUndefined();
    expect(
      await detectVisibility({ owner: 'o', repo: 'r' }, () => Promise.reject(new Error('offline'))),
    ).toBeUndefined();
  });
});
