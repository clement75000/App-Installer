import { describe, expect, it } from 'vitest';
import {
  addBuild,
  buildVersion,
  compareVersions,
  emptyIndex,
  isInstallerSupported,
  latestBuild,
  parseReleaseIndex,
  releaseTag,
  type AppBuild,
} from './releases.js';

const build = (version: string, channel: 'stable' | 'dev'): AppBuild => ({
  version,
  channel,
  commit: 'a058816',
  builtAt: '2026-11-23T10:00:00Z',
  url: `https://example.com/remote-cockpit-${version}-${channel}-win-x64.zip`,
  sha256: 'a'.repeat(64),
  sizeBytes: 1024,
});

const index = (stable: AppBuild[], dev: AppBuild[]) => ({
  schemaVersion: 1,
  minInstallerVersion: '0.1.0',
  channels: { stable, dev },
});

describe('parseReleaseIndex', () => {
  it('accepts a valid index', () => {
    const result = parseReleaseIndex(
      index([build('1.0.0', 'stable')], [build('1.1.0-dev', 'dev')]),
    );
    expect(result.ok).toBe(true);
  });

  it('rejects an unknown schema version', () => {
    const result = parseReleaseIndex({ ...index([], []), schemaVersion: 2 });
    expect(result.ok).toBe(false);
  });

  it('rejects a bad checksum', () => {
    const result = parseReleaseIndex(index([{ ...build('1.0.0', 'stable'), sha256: 'nope' }], []));
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error).toContain('sha256');
  });

  it('rejects a build listed under the wrong channel', () => {
    const result = parseReleaseIndex(index([build('1.0.0', 'dev')], []));
    expect(result).toEqual({ ok: false, error: 'build 1.0.0 is listed under stable' });
  });
});

describe('latestBuild', () => {
  it('returns the first build of the channel, or undefined', () => {
    const parsed = parseReleaseIndex(
      index([build('1.1.0', 'stable'), build('1.0.0', 'stable')], []),
    );
    if (!parsed.ok) throw new Error(parsed.error);
    expect(latestBuild(parsed.index, 'stable')?.version).toBe('1.1.0');
    expect(latestBuild(parsed.index, 'dev')).toBeUndefined();
  });
});

describe('versions', () => {
  it('names a build after its channel, commit count and short sha, for every app', () => {
    expect(buildVersion('dev', 439, 'c982f05aa1b2c3d4e5f60718293a4b5c6d7e8f90')).toBe(
      'dev-439-c982f05',
    );
    expect(buildVersion('stable', 65, 'f0ca9a4')).toBe('stable-65-f0ca9a4');
  });

  it('compares x.y.z numerically', () => {
    expect(compareVersions('1.10.0', '1.9.0')).toBeGreaterThan(0);
    expect(compareVersions('1.0.0', '1.0.0')).toBe(0);
    expect(compareVersions('0.9.9', '1.0.0')).toBeLessThan(0);
  });

  it('checks the minimum installer version', () => {
    const parsed = parseReleaseIndex({ ...index([], []), minInstallerVersion: '0.2.0' });
    if (!parsed.ok) throw new Error(parsed.error);
    expect(isInstallerSupported(parsed.index, '0.1.9')).toBe(false);
    expect(isInstallerSupported(parsed.index, '0.2.0')).toBe(true);
  });
});

describe('addBuild', () => {
  it('puts the new build first and drops the oldest beyond keep', () => {
    let current = emptyIndex('0.1.0');
    for (const v of ['1', '2', '3']) current = addBuild(current, build(v, 'dev'), 2).index;
    const { index: next, dropped } = addBuild(current, build('4', 'dev'), 2);
    expect(next.channels.dev.map((b) => b.version)).toEqual(['4', '3']);
    expect(dropped.map((b) => releaseTag('app-', b))).toEqual(['app-2']);
    expect(next.channels.stable).toEqual([]);
  });

  it('replaces a rebuilt version instead of listing it twice', () => {
    const first = addBuild(emptyIndex('0.1.0'), build('1', 'stable'), 5).index;
    const { index: next, dropped } = addBuild(first, { ...build('1', 'stable'), sizeBytes: 2 }, 5);
    expect(next.channels.stable).toHaveLength(1);
    expect(next.channels.stable[0]?.sizeBytes).toBe(2);
    expect(dropped).toEqual([]);
  });
});
