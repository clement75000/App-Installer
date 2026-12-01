import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { APPS, findApp } from './index.ts';
import { pairingCodeFromLog, remoteCockpit } from './remote-cockpit.ts';

describe('catalog', () => {
  it('has valid, unique ids and ports', () => {
    const ids = APPS.map((app) => app.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const id of ids) expect(id).toMatch(/^[a-z0-9]+(-[a-z0-9]+)*$/);
    const ports = APPS.map((app) => app.launch.defaultPort);
    expect(new Set(ports).size).toBe(ports.length);
  });

  it('gives every app its own release tags', () => {
    const indexes = APPS.map(
      (app) => `${app.releases.owner}/${app.releases.repo}#${app.releases.indexTag}`,
    );
    expect(new Set(indexes).size).toBe(indexes.length);
    for (const a of APPS) {
      for (const b of APPS) {
        if (a === b || a.releases.repo !== b.releases.repo) continue;
        expect(a.releases.tagPrefix.startsWith(b.releases.tagPrefix)).toBe(false);
      }
    }
  });

  it('publishes every app in this repository, where the build workflow can write', () => {
    for (const app of APPS) {
      expect(`${app.releases.owner}/${app.releases.repo}`).toBe('clement75000/App-Installer');
    }
  });

  it('gives every app its own CI secrets', () => {
    const secrets = APPS.flatMap((app) => app.build.sourceTokenSecret ?? []);
    expect(new Set(secrets).size).toBe(secrets.length);
    for (const secret of secrets) expect(secret).toMatch(/^[A-Z][A-Z0-9_]*$/);
  });

  it('finds apps by id', () => {
    expect(findApp('remote-cockpit')).toBe(remoteCockpit);
    expect(findApp('nope')).toBeUndefined();
  });
});

describe('Remote Cockpit', () => {
  const context = { buildDir: 'B', dataDir: 'D', port: 4380, lanAccess: true };

  it('points the server at the build and data folders, on the LAN by default', () => {
    expect(remoteCockpit.launch.env(context)).toEqual({
      RC_SIM_PROVIDER: 'simbridge',
      RC_HOST: '0.0.0.0',
      RC_PORT: '4380',
      RC_DATA_DIR: 'D',
      RC_WEB_DIST: join('B', 'web'),
    });
    expect(remoteCockpit.launch.env({ ...context, lanAccess: false }).RC_HOST).toBe('127.0.0.1');
  });

  it('reads the pairing code from the server log', () => {
    expect(pairingCodeFromLog(JSON.stringify({ msg: 'Pairing code: 944 836 (until 9 PM)' }))).toBe(
      '944 836',
    );
    expect(pairingCodeFromLog(JSON.stringify({ msg: 'ready' }))).toBeUndefined();
    expect(pairingCodeFromLog('not json')).toBeUndefined();
    expect(pairingCodeFromLog('{}')).toBeUndefined();
  });
});
