import { z } from 'zod';
import type { ReleaseLocation } from './app-definition.ts';
import { parseReleaseIndex, releaseTag, type AppBuild, type ParseResult } from './releases.ts';

export const INDEX_FILE = 'releases.json';

export interface ReleaseSourceOptions extends ReleaseLocation {
  /** GitHub token; needed while the releases repository is private. */
  token?: string | undefined;
  fetch?: typeof fetch;
}

export type Progress = (receivedBytes: number, totalBytes: number | undefined) => void;

const releaseSchema = z.object({
  assets: z.array(z.object({ id: z.number(), name: z.string() })),
});

export class ReleaseSourceError extends Error {}

export type RepoVisibility = 'public' | 'private';

/**
 * Asks GitHub, without a token, whether a repository is public. A private repository answers
 * 404 to anonymous requests. Undefined when GitHub can't say (offline, rate limit, outage).
 */
export async function detectVisibility(
  location: Pick<ReleaseLocation, 'owner' | 'repo'>,
  fetchFn: typeof fetch = globalThis.fetch,
): Promise<RepoVisibility | undefined> {
  try {
    const response = await fetchFn(
      `https://api.github.com/repos/${location.owner}/${location.repo}`,
      {
        headers: { Accept: 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28' },
        signal: AbortSignal.timeout(10_000),
      },
    );
    if (response.ok) return 'public';
    if (response.status === 404) return 'private';
    return undefined;
  } catch {
    return undefined;
  }
}

/**
 * Reads `releases.json` and build zips from GitHub releases. Without a token it uses the
 * public download URLs; with one it goes through the API, which also works on private repos.
 */
export class GithubReleaseSource {
  private readonly fetch: typeof fetch;
  private readonly options: ReleaseSourceOptions;

  constructor(options: ReleaseSourceOptions) {
    this.options = options;
    this.fetch = options.fetch ?? globalThis.fetch;
  }

  async fetchIndex(): Promise<ParseResult> {
    const { owner, repo, indexTag } = this.options;
    const body = await this.download(
      indexTag,
      INDEX_FILE,
      `https://github.com/${owner}/${repo}/releases/download/${indexTag}/${INDEX_FILE}`,
    );
    try {
      return parseReleaseIndex(JSON.parse(body.toString('utf8')));
    } catch {
      return { ok: false, error: `${INDEX_FILE} is not valid JSON` };
    }
  }

  downloadBuild(build: AppBuild, onProgress?: Progress): Promise<Buffer> {
    const fileName = new URL(build.url).pathname.split('/').at(-1) ?? '';
    return this.download(
      releaseTag(this.options.tagPrefix, build),
      fileName,
      build.url,
      onProgress,
    );
  }

  private async download(
    tag: string,
    fileName: string,
    publicUrl: string,
    onProgress?: Progress,
  ): Promise<Buffer> {
    const { token } = this.options;
    if (!token) return this.get(publicUrl, {}, onProgress);

    const { owner, repo } = this.options;
    const api = `https://api.github.com/repos/${owner}/${repo}`;
    const headers = { Authorization: `Bearer ${token}`, 'X-GitHub-Api-Version': '2022-11-28' };
    const release = releaseSchema.parse(
      JSON.parse(
        (
          await this.get(`${api}/releases/tags/${tag}`, {
            ...headers,
            Accept: 'application/vnd.github+json',
          })
        ).toString('utf8'),
      ),
    );
    const asset = release.assets.find((candidate) => candidate.name === fileName);
    if (!asset) throw new ReleaseSourceError(`${fileName} is missing from release ${tag}`);
    return this.get(
      `${api}/releases/assets/${String(asset.id)}`,
      { ...headers, Accept: 'application/octet-stream' },
      onProgress,
    );
  }

  private async get(
    url: string,
    headers: Record<string, string>,
    onProgress?: Progress,
  ): Promise<Buffer> {
    const response = await this.fetch(url, { headers });
    if (!response.ok) throw new ReleaseSourceError(describeFailure(response, this.options));
    return readBody(response, onProgress);
  }
}

/** A response's whole body, reporting progress as it arrives. */
export async function readBody(response: Response, onProgress?: Progress): Promise<Buffer> {
  const total = Number(response.headers.get('content-length')) || undefined;
  if (!response.body) return Buffer.alloc(0);

  const chunks: Uint8Array[] = [];
  let received = 0;
  for await (const chunk of response.body) {
    chunks.push(chunk);
    received += chunk.byteLength;
    onProgress?.(received, total);
  }
  return Buffer.concat(chunks);
}

export function describeFailure(response: Response, options: ReleaseSourceOptions): string {
  const repo = `${options.owner}/${options.repo}`;
  const { status } = response;
  if (status === 403 && response.headers.get('x-ratelimit-remaining') === '0') {
    return 'GitHub limits how often it can be asked. Try again in a few minutes.';
  }
  if (!options.token) {
    return status === 404
      ? `Builds not found. ${repo} is private: add a GitHub token in Installer settings.`
      : `GitHub answered HTTP ${String(status)}.`;
  }
  switch (status) {
    case 401:
      return 'The GitHub token is invalid or has expired. Create a new one and save it in Installer settings.';
    case 403:
      return `The GitHub token can't read ${repo}. Give it Contents: Read-only on that repository.`;
    case 404:
      return `The GitHub token can't see ${repo}. Give it access to that repository (Contents: Read-only).`;
    default:
      return `GitHub answered HTTP ${String(status)}.`;
  }
}
