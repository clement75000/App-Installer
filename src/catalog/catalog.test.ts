import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { APPS, findApp } from './index.ts';
import { pairingCodeFromLog, remoteCockpit } from './remote-cockpit.ts';
import { shotDirector } from './shot-director.ts';

describe('catalog', () => {
  it('has valid, unique ids and ports', () => {
    const ids = APPS.map((app) => app.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const id of ids) expect(id).toMatch(/^[a-z0-9]+(-[a-z0-9]+)*$/);
    const ports = APPS.flatMap((app) =>
      app.launch.kind === 'node-server' ? [app.launch.defaultPort] : [],
    );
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

  it('names the read token of every prebuilt app literally in the build workflow', () => {
    const workflow = readFileSync(join('.github', 'workflows', 'build-app.yml'), 'utf8');
    for (const app of APPS) {
      if (app.build.packaging.kind !== 'prebuilt-release') continue;
      expect(workflow).toContain(
        `matrix.app == '${app.id}' && secrets.${app.build.packaging.tokenSecret}`,
      );
    }
  });

  it('installs MSFS add-ons into a folder of their own name', () => {
    for (const app of APPS) {
      if (app.launch.kind !== 'msfs-community') continue;
      expect(app.launch.packageFolder).toMatch(/^[a-z0-9]+(-[a-z0-9]+)*$/);
      expect(app.prerequisites).toContain('community');
      if (app.build.packaging.kind === 'prebuilt-release') {
        expect(app.build.packaging.packageFolder).toBe(app.launch.packageFolder);
      }
    }
  });

  it('finds apps by id', () => {
    expect(findApp('shot-director')).toBe(shotDirector);
    expect(findApp('remote-cockpit')).toBe(remoteCockpit);
    expect(findApp('nope')).toBeUndefined();
  });
});

describe('Remote Cockpit', () => {
  const context = { buildDir: 'B', dataDir: 'D', port: 4380, lanAccess: true };

  it('points the server at the build and data folders, on the LAN by default', () => {
    const launch = remoteCockpit.launch;
    if (launch.kind !== 'node-server') throw new Error('Remote Cockpit runs a server');
    expect(launch.env(context)).toEqual({
      RC_SIM_PROVIDER: 'simbridge',
      RC_HOST: '0.0.0.0',
      RC_PORT: '4380',
      RC_DATA_DIR: 'D',
      RC_WEB_DIST: join('B', 'web'),
    });
    expect(launch.env({ ...context, lanAccess: false }).RC_HOST).toBe('127.0.0.1');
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

describe('Shot Director', () => {
  const packaging = shotDirector.build.packaging;

  it('reads the version from the release asset name', () => {
    if (packaging.kind !== 'prebuilt-release') throw new Error('Shot Director is prebuilt');
    expect(packaging.assetVersion.exec('shot-director-0.1.0.zip')?.[1]).toBe('0.1.0');
    expect(packaging.assetVersion.exec('shot-director-0.2.0-dev.17.zip')?.[1]).toBe('0.2.0-dev.17');
    expect(packaging.assetVersion.exec('flightsim-to-0.1.0.zip')).toBeNull();
  });

  it('mirrors the latest release for Stable and the rolling dev build for Dev', () => {
    if (packaging.kind !== 'prebuilt-release') throw new Error('Shot Director is prebuilt');
    expect(packaging.releaseTags).toEqual({ stable: undefined, dev: 'dev-build' });
  });
});
