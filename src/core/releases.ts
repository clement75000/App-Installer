import { z } from 'zod';

/**
 * The release index (`releases.json`): the only contract between the build workflow and the
 * installer. Bump `RELEASE_INDEX_SCHEMA_VERSION` on any breaking change.
 */
export const RELEASE_INDEX_SCHEMA_VERSION = 1;

export const channelSchema = z.enum(['stable', 'dev']);
export type Channel = z.infer<typeof channelSchema>;

const sha256Schema = z.string().regex(/^[0-9a-f]{64}$/, 'must be a lowercase sha256 hex digest');

export const appBuildSchema = z.object({
  version: z.string().min(1),
  channel: channelSchema,
  /** Remote-Cockpit commit the build was made from. */
  commit: z.string().regex(/^[0-9a-f]{7,40}$/),
  builtAt: z.iso.datetime(),
  url: z.url(),
  sha256: sha256Schema,
  sizeBytes: z.number().int().positive(),
});
export type AppBuild = z.infer<typeof appBuildSchema>;

export const releaseIndexSchema = z.object({
  schemaVersion: z.literal(RELEASE_INDEX_SCHEMA_VERSION),
  /** Oldest installer that understands these builds. */
  minInstallerVersion: z.string().regex(/^\d+\.\d+\.\d+$/),
  /** Newest build first, per channel. */
  channels: z.object({
    stable: z.array(appBuildSchema),
    dev: z.array(appBuildSchema),
  }),
});
export type ReleaseIndex = z.infer<typeof releaseIndexSchema>;

export type ParseResult = { ok: true; index: ReleaseIndex } | { ok: false; error: string };

export function parseReleaseIndex(raw: unknown): ParseResult {
  const result = releaseIndexSchema.safeParse(raw);
  if (!result.success) return { ok: false, error: z.prettifyError(result.error) };
  for (const channel of channelSchema.options) {
    const wrong = result.data.channels[channel].find((build) => build.channel !== channel);
    if (wrong) {
      return { ok: false, error: `build ${wrong.version} is listed under ${channel}` };
    }
  }
  return { ok: true, index: result.data };
}

/**
 * A build's version, for every app: `<channel>-<commit count>-<short sha>` of the commit it was
 * built from (e.g. `dev-439-c982f05`). The count grows with every commit, the sha names it.
 */
export function buildVersion(channel: Channel, commitCount: number, commit: string): string {
  return `${channel}-${String(commitCount)}-${commit.slice(0, 7)}`;
}

export function latestBuild(index: ReleaseIndex, channel: Channel): AppBuild | undefined {
  return index.channels[channel][0];
}

/** Compares two `x.y.z` versions; returns a negative, zero or positive number. */
export function compareVersions(a: string, b: string): number {
  const pa = a.split('.').map(Number);
  const pb = b.split('.').map(Number);
  for (let i = 0; i < 3; i++) {
    const diff = (pa[i] ?? 0) - (pb[i] ?? 0);
    if (diff !== 0) return diff;
  }
  return 0;
}

export function isInstallerSupported(index: ReleaseIndex, installerVersion: string): boolean {
  return compareVersions(installerVersion, index.minInstallerVersion) >= 0;
}

export function emptyIndex(minInstallerVersion: string): ReleaseIndex {
  return {
    schemaVersion: RELEASE_INDEX_SCHEMA_VERSION,
    minInstallerVersion,
    channels: { stable: [], dev: [] },
  };
}

/** GitHub release tag holding a build's zip: `<tagPrefix><version>`. */
export function releaseTag(tagPrefix: string, build: Pick<AppBuild, 'version'>): string {
  return `${tagPrefix}${build.version}`;
}

/**
 * Puts `build` first in its channel, replacing a build of the same version, and keeps the
 * newest `keep` builds. Returns the builds that no longer fit.
 */
export function addBuild(
  index: ReleaseIndex,
  build: AppBuild,
  keep: number,
): { index: ReleaseIndex; dropped: AppBuild[] } {
  const others = index.channels[build.channel].filter((b) => b.version !== build.version);
  const builds = [build, ...others];
  return {
    index: { ...index, channels: { ...index.channels, [build.channel]: builds.slice(0, keep) } },
    dropped: builds.slice(keep),
  };
}
