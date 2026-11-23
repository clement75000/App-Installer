import { z } from 'zod';
import { parseReleaseIndex, releaseTag, type AppBuild, type ParseResult } from './releases.ts';

export const INDEX_TAG = 'index';
export const INDEX_FILE = 'releases.json';

export interface ReleaseSourceOptions {
  owner: string;
  repo: string;
  /** GitHub token; needed while the releases repository is private. */
  token?: string | undefined;
  fetch?: typeof fetch;
}

export type Progress = (receivedBytes: number, totalBytes: number | undefined) => void;

const releaseSchema = z.object({
  assets: z.array(z.object({ id: z.number(), name: z.string() })),
});

export class ReleaseSourceError extends Error {}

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
    const { owner, repo } = this.options;
    const body = await this.download(
      INDEX_TAG,
      INDEX_FILE,
      `https://github.com/${owner}/${repo}/releases/download/${INDEX_TAG}/${INDEX_FILE}`,
    );
    try {
      return parseReleaseIndex(JSON.parse(body.toString('utf8')));
    } catch {
      return { ok: false, error: `${INDEX_FILE} is not valid JSON` };
    }
  }

  downloadBuild(build: AppBuild, onProgress?: Progress): Promise<Buffer> {
    const fileName = new URL(build.url).pathname.split('/').at(-1) ?? '';
    return this.download(releaseTag(build), fileName, build.url, onProgress);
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
    if (!response.ok) throw new ReleaseSourceError(describeFailure(response.status, this.options));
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
}

function describeFailure(status: number, options: ReleaseSourceOptions): string {
  if (status === 404 && !options.token) {
    return 'Builds not found. The repository may be private: add a GitHub token in Settings.';
  }
  if (status === 401 || status === 403 || (status === 404 && options.token)) {
    return 'GitHub refused the token. Check that it is valid and can read the releases.';
  }
  return `GitHub answered HTTP ${String(status)}.`;
}
