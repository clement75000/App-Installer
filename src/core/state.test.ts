import { existsSync } from 'node:fs';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { appPaths, installerPaths, migrateLegacyLayout } from './migrate.ts';
import {
  defaultSettings,
  migrateSettings,
  parseStored,
  resolveAppSettings,
  settingsSchema,
} from './state.ts';

describe('settings', () => {
  it('moves the old flat settings under remote-cockpit', () => {
    const parsed = parseStored(
      settingsSchema,
      '{"channel":"dev","port":5000,"lanAccess":false,"communityFolder":"C:/Community"}',
      defaultSettings,
    );
    expect(parsed).toEqual({
      communityFolder: 'C:/Community',
      apps: { 'remote-cockpit': { channel: 'dev', port: 5000, lanAccess: false } },
    });
  });

  it('leaves new and unrelated data alone', () => {
    expect(migrateSettings({ apps: {} })).toEqual({ apps: {} });
    expect(migrateSettings({ selectedApp: 'x' })).toEqual({ selectedApp: 'x' });
    expect(migrateSettings('nope')).toBe('nope');
  });

  it('fills in per-app defaults', () => {
    expect(resolveAppSettings(defaultSettings, 'any', 4380)).toEqual({
      channel: 'stable',
      port: 4380,
      lanAccess: true,
    });
    const settings = settingsSchema.parse({ apps: { a: { channel: 'dev' } } });
    expect(resolveAppSettings(settings, 'a', 1234)).toEqual({
      channel: 'dev',
      port: 1234,
      lanAccess: true,
    });
  });

  it('falls back on missing or invalid data', () => {
    expect(parseStored(settingsSchema, undefined, defaultSettings)).toBe(defaultSettings);
    expect(parseStored(settingsSchema, '{bad', defaultSettings)).toBe(defaultSettings);
    expect(parseStored(settingsSchema, '{"apps":{"a":{"port":1}}}', defaultSettings)).toBe(
      defaultSettings,
    );
  });
});

describe('migrateLegacyLayout', () => {
  let base: string;
  beforeEach(async () => {
    base = await mkdtemp(join(tmpdir(), 'rc-migrate-'));
  });
  afterEach(async () => {
    await rm(base, { recursive: true, force: true });
  });

  it('moves the single-app folders into the catalog layout', async () => {
    const legacy = join(base, 'RemoteCockpit');
    await mkdir(join(legacy, 'versions', 'v1'), { recursive: true });
    await mkdir(join(legacy, 'data'), { recursive: true });
    await mkdir(join(legacy, 'logs'), { recursive: true });
    await writeFile(join(legacy, 'install.json'), '{}');
    await writeFile(join(legacy, 'data', 'pairings.json'), 'p');
    await writeFile(join(legacy, 'settings.json'), '{}');
    await writeFile(join(legacy, 'logs', 'server.log'), 'log');

    const paths = installerPaths(join(base, 'AppInstaller'));
    expect(await migrateLegacyLayout(legacy, paths)).toBe(true);

    const app = appPaths(paths, 'remote-cockpit');
    expect(existsSync(join(app.root, 'versions', 'v1'))).toBe(true);
    expect(existsSync(join(app.root, 'install.json'))).toBe(true);
    expect(await readFile(join(app.data, 'pairings.json'), 'utf8')).toBe('p');
    expect(existsSync(paths.settings)).toBe(true);
    expect(await readFile(app.log, 'utf8')).toBe('log');
    expect(existsSync(legacy)).toBe(false);
  });

  it('does nothing without a legacy folder or once migrated', async () => {
    const paths = installerPaths(join(base, 'AppInstaller'));
    expect(await migrateLegacyLayout(join(base, 'RemoteCockpit'), paths)).toBe(false);
    await mkdir(join(base, 'RemoteCockpit'));
    await mkdir(paths.root);
    expect(await migrateLegacyLayout(join(base, 'RemoteCockpit'), paths)).toBe(false);
  });
});
