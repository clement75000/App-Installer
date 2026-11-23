import type { NetworkInterfaceInfo } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import type { NodeServerLaunch } from './app-definition.ts';
import { resolveLaunch, serverUrls } from './launch.ts';

const nic = (address: string, internal = false, family: 'IPv4' | 'IPv6' = 'IPv4') => {
  const common = { address, internal, netmask: '', mac: '', cidr: null };
  const info: NetworkInterfaceInfo =
    family === 'IPv4' ? { ...common, family } : { ...common, family, scopeid: 0 };
  return info;
};

describe('resolveLaunch', () => {
  it('makes the build paths absolute and builds the health URL', () => {
    const launch: NodeServerLaunch = {
      kind: 'node-server',
      node: 'node/node.exe',
      entry: 'server/main.js',
      cwd: 'server',
      args: ['--flag'],
      healthPath: '/health',
      defaultPort: 1,
      env: ({ port }) => ({ PORT: String(port) }),
    };
    const context = { buildDir: 'B', dataDir: 'D', port: 5000, lanAccess: true };
    expect(resolveLaunch(launch, context)).toEqual({
      command: join('B', 'node/node.exe'),
      args: ['--flag', join('B', 'server/main.js')],
      cwd: join('B', 'server'),
      env: { PORT: '5000' },
      healthUrl: 'http://127.0.0.1:5000/health',
    });
  });
});

describe('serverUrls', () => {
  const interfaces = {
    Ethernet: [nic('192.168.1.20'), nic('fe80::1', false, 'IPv6')],
    Loopback: [nic('127.0.0.1', true)],
  };
  const lan = { port: 4380, lanAccess: true };

  it('lists external IPv4 addresses', () => {
    expect(serverUrls(interfaces, lan)).toEqual(['http://192.168.1.20:4380']);
  });

  it('falls back to localhost', () => {
    expect(serverUrls({}, lan)).toEqual(['http://localhost:4380']);
    expect(serverUrls(interfaces, { ...lan, lanAccess: false })).toEqual(['http://localhost:4380']);
  });
});
