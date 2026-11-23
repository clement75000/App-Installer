import type { NetworkInterfaceInfo } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { pairingCodeFromLog, serverEnv, serverPaths, serverUrls } from './launch.ts';
import { defaultSettings, parseStored, settingsSchema } from './state.ts';

const nic = (address: string, internal = false, family: 'IPv4' | 'IPv6' = 'IPv4') => {
  const common = { address, internal, netmask: '', mac: '', cidr: null };
  const info: NetworkInterfaceInfo =
    family === 'IPv4' ? { ...common, family } : { ...common, family, scopeid: 0 };
  return info;
};

describe('serverEnv', () => {
  it('points the server at the build and data folders, on the LAN by default', () => {
    expect(serverEnv('C:/rc/v1', 'C:/rc/data', defaultSettings)).toEqual({
      RC_SIM_PROVIDER: 'simbridge',
      RC_HOST: '0.0.0.0',
      RC_PORT: '4380',
      RC_DATA_DIR: 'C:/rc/data',
      RC_WEB_DIST: join('C:/rc/v1', 'web'),
    });
  });

  it('binds to this PC only when LAN access is off', () => {
    const env = serverEnv('d', 'data', { ...defaultSettings, lanAccess: false, port: 5000 });
    expect(env).toMatchObject({ RC_HOST: '127.0.0.1', RC_PORT: '5000' });
  });

  it('knows where the bundled node and server are', () => {
    expect(serverPaths('d').node).toBe(join('d', 'node', 'node.exe'));
  });
});

describe('serverUrls', () => {
  const interfaces = {
    Ethernet: [nic('192.168.1.20'), nic('fe80::1', false, 'IPv6')],
    Loopback: [nic('127.0.0.1', true)],
  };

  it('lists external IPv4 addresses', () => {
    expect(serverUrls(interfaces, defaultSettings)).toEqual(['http://192.168.1.20:4380']);
  });

  it('falls back to localhost', () => {
    expect(serverUrls({}, defaultSettings)).toEqual(['http://localhost:4380']);
    expect(serverUrls(interfaces, { ...defaultSettings, lanAccess: false })).toEqual([
      'http://localhost:4380',
    ]);
  });
});

describe('pairingCodeFromLog', () => {
  it('reads the code from the server log', () => {
    const line = JSON.stringify({ msg: 'Pairing code: 944 836 (valid until 9:54 PM)' });
    expect(pairingCodeFromLog(line)).toBe('944 836');
  });

  it('ignores other lines', () => {
    expect(pairingCodeFromLog(JSON.stringify({ msg: 'ready' }))).toBeUndefined();
    expect(pairingCodeFromLog('not json')).toBeUndefined();
    expect(pairingCodeFromLog('{}')).toBeUndefined();
  });
});

describe('parseStored', () => {
  it('falls back on missing or invalid data', () => {
    expect(parseStored(settingsSchema, undefined, defaultSettings)).toBe(defaultSettings);
    expect(parseStored(settingsSchema, '{bad', defaultSettings)).toBe(defaultSettings);
    expect(parseStored(settingsSchema, '{"port":1}', defaultSettings)).toBe(defaultSettings);
  });

  it('fills in defaults', () => {
    expect(parseStored(settingsSchema, '{"channel":"dev"}', defaultSettings)).toEqual({
      ...defaultSettings,
      channel: 'dev',
    });
  });
});
