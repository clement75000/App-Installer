import { z } from 'zod';
import type { AppBuild } from './releases.ts';
import type { InstallState } from './state.ts';

/** A merged pull request an update brings. */
export interface ChangelogEntry {
  number: number;
  title: string;
  url: string;
}

export interface ChangelogResult {
  /** Newest first. */
  pullRequests: ChangelogEntry[];
  /** GitHub left out the oldest commits: there may be more pull requests. */
  truncated: boolean;
}

export interface ChangelogRequest {
  /** `owner/name` of the app's source repository. */
  repo: string;
  /** Commit of the installed build. */
  from: string;
  /** Commit of the available build. */
  to: string;
  /** The app's channel branches: merging one into another is a release, not a change. */
  branches: readonly string[];
  fetch?: typeof fetch;
}

const compareSchema = z.object({
  total_commits: z.number().int(),
  commits: z.array(
    z.object({
      sha: z.string(),
      commit: z.object({ message: z.string() }),
      parents: z.array(z.object({ sha: z.string() })),
    }),
  ),
});
type Comparison = z.infer<typeof compareSchema>;

const mergeSubject = /^Merge pull request #(\d+) from (\S+)/;

const firstLine = (text: string) => text.trim().split(/\r?\n/)[0] ?? '';

export interface ChangelogRange {
  /** What the available build would change, or what the last update did. */
  kind: 'available' | 'installed';
  from: string;
  to: string;
}

/**
 * The commits to compare: installed to available while there is another build to install, then
 * previous to installed. Undefined when there is nothing to compare.
 */
export function changelogRange(
  { current, previous }: InstallState,
  latest: AppBuild | undefined,
): ChangelogRange | undefined {
  if (!current || !latest) return undefined;
  const range: ChangelogRange | undefined =
    current.version !== latest.version
      ? { kind: 'available', from: current.commit, to: latest.commit }
      : previous && { kind: 'installed', from: previous.commit, to: current.commit };
  return range && range.from !== range.to ? range : undefined;
}

/** GitHub page with every change between two commits. */
export function compareUrl(repo: string, from: string, to: string): string {
  return `https://github.com/${repo}/compare/${from}...${to}`;
}

/** The pull requests whose merge commits are in the comparison, newest first. */
function mergedPullRequests(
  { commits }: Comparison,
  repo: string,
  branches: readonly string[],
): ChangelogEntry[] {
  const owner = repo.split('/')[0] ?? '';
  const releaseHeads = new Set(branches.map((branch) => `${owner}/${branch}`));
  const messages = new Map(commits.map(({ sha, commit }) => [sha, commit.message]));
  const found = new Map<number, ChangelogEntry>();
  // GitHub lists the oldest commit first.
  for (const { commit, parents } of commits.toReversed()) {
    const [, digits, head] = mergeSubject.exec(commit.message) ?? [];
    if (!digits || !head || releaseHeads.has(head)) continue;
    const number = Number(digits);
    if (found.has(number)) continue;
    const body = commit.message.split('\n').slice(1).join('\n');
    // Without a body, the last commit of the merged branch says what it was about.
    const title =
      firstLine(body) ||
      firstLine(messages.get(parents[1]?.sha ?? '') ?? '') ||
      `Pull request #${digits}`;
    found.set(number, { number, title, url: `https://github.com/${repo}/pull/${digits}` });
  }
  return [...found.values()];
}

/**
 * Asks GitHub which pull requests were merged between two builds. Always anonymous: the saved
 * token is for the builds repository, not for the apps' (public) source repositories.
 */
export async function fetchChangelog(request: ChangelogRequest): Promise<ChangelogResult> {
  const { repo, from, to, branches } = request;
  const response = await (request.fetch ?? globalThis.fetch)(
    `https://api.github.com/repos/${repo}/compare/${from}...${to}`,
    {
      headers: { Accept: 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28' },
      signal: AbortSignal.timeout(10_000),
    },
  );
  if (!response.ok) throw new Error(`GitHub answered HTTP ${String(response.status)}.`);
  const comparison = compareSchema.parse(await response.json());
  return {
    pullRequests: mergedPullRequests(comparison, repo, branches),
    truncated: comparison.total_commits > comparison.commits.length,
  };
}
