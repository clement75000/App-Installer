import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { appPaths, installerPaths } from './paths.ts';
import { defaultSettings, parseStored, resolveAppSettings, settingsSchema } from './state.ts';

describe('settings', () => {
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

describe('paths', () => {
  it('keeps each app in its own folder', () => {
    const paths = installerPaths('L');
    expect(appPaths(paths, 'a')).toEqual({
      root: join('L', 'apps', 'a'),
      data: join('L', 'apps', 'a', 'data'),
      token: join('L', 'apps', 'a', 'github-token.bin'),
      log: join('L', 'logs', 'a.log'),
    });
  });
});
