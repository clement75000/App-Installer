import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ZipFile } from 'yazl';
import { installMobiflight, latestMobiflight } from './mobiflight.ts';
import {
  encodePowerShell,
  evaluatePrerequisites,
  findSimInstalls,
  firewallQuery,
  firewallRemoveScript,
  firewallScript,
  packageBuild,
  packageVersion,
  parseFirewallPort,
  parseInstalledPackagesPath,
  type PrerequisiteFacts,
} from './prerequisites.ts';

const facts: PrerequisiteFacts = {
  community: { path: 'F:/MSFS/Community', source: 'MSFS 2020 (Steam)' },
  mobiflight: '1.0.1',
  mobiflightLatest: '1.0.1',
  simbridgeInstalled: '0.6.0',
  simbridgeRunning: true,
  coherentDebugger: true,
  a32nx: '0.12.0',
  lanAccess: true,
  port: 4380,
  firewallPort: 4380,
};

const byId = (items: ReturnType<typeof evaluatePrerequisites>, id: string) =>
  items.find((item) => item.id === id);

describe('evaluatePrerequisites', () => {
  it('is all green when everything is in place', () => {
    const items = evaluatePrerequisites(facts);
    expect(items.map((item) => item.state)).toEqual(['ok', 'ok', 'ok', 'ok', 'ok']);
  });

  it('asks for the Community folder and skips the package checks without it', () => {
    const items = evaluatePrerequisites({ ...facts, community: undefined });
    expect(items.map((item) => item.id)).toEqual(['community', 'firewall']);
    expect(items[0]?.fix?.kind).toBe('choose-community');
  });

  it('offers to install or update MobiFlight', () => {
    expect(
      byId(evaluatePrerequisites({ ...facts, mobiflight: undefined }), 'mobiflight'),
    ).toMatchObject({
      state: 'missing',
      fix: { kind: 'install-mobiflight', label: 'Install' },
    });
    expect(
      byId(evaluatePrerequisites({ ...facts, mobiflight: '1.0.0' }), 'mobiflight'),
    ).toMatchObject({ state: 'warning', fix: { label: 'Update' } });
  });

  it('offers to start an installed SimBridge, or to get it', () => {
    const notRunning = evaluatePrerequisites({ ...facts, simbridgeRunning: false });
    expect(byId(notRunning, 'simbridge')?.fix?.kind).toBe('start-simbridge');
    const missing = evaluatePrerequisites({
      ...facts,
      simbridgeRunning: false,
      simbridgeInstalled: undefined,
    });
    expect(byId(missing, 'simbridge')).toMatchObject({
      state: 'missing',
      fix: { kind: 'get-fbw-installer' },
    });
  });

  it('shows only the checks the app asks for', () => {
    expect(evaluatePrerequisites(facts, ['firewall']).map((item) => item.id)).toEqual(['firewall']);
    expect(evaluatePrerequisites(facts, ['mobiflight']).map((item) => item.id)).toEqual([
      'community',
      'mobiflight',
    ]);
  });

  it('only informs about a missing A32NX', () => {
    expect(byId(evaluatePrerequisites({ ...facts, a32nx: undefined }), 'a32nx')?.state).toBe(
      'info',
    );
  });

  it('checks the firewall rule only for LAN access', () => {
    const noRule = { ...facts, firewallPort: undefined };
    expect(byId(evaluatePrerequisites(noRule), 'firewall')?.fix?.kind).toBe('add-firewall-rule');
    expect(byId(evaluatePrerequisites({ ...noRule, lanAccess: false }), 'firewall')?.state).toBe(
      'ok',
    );
    const otherPort = evaluatePrerequisites({ ...facts, firewallPort: 5000 });
    expect(byId(otherPort, 'firewall')?.detail).toMatch(/allows port 5000/);
  });

  it('reports the Coherent GT debugger only when asked', () => {
    expect(byId(evaluatePrerequisites(facts), 'coherent')).toBeUndefined();
    expect(byId(evaluatePrerequisites(facts, ['coherent']), 'coherent')?.state).toBe('ok');
    const down = evaluatePrerequisites({ ...facts, coherentDebugger: false }, ['coherent']);
    expect(byId(down, 'coherent')).toMatchObject({ state: 'info' });
  });
});

describe('MSFS detection', () => {
  it('reads InstalledPackagesPath', () => {
    const cfg = 'Version 1\nInstalledPackagesPath "F:\\Games\\FS2020\\Packages"\n';
    expect(parseInstalledPackagesPath(cfg)).toBe('F:\\Games\\FS2020\\Packages');
    expect(parseInstalledPackagesPath('nothing')).toBeUndefined();
  });

  it('finds every installed edition', async () => {
    const files: Record<string, string> = {
      [join('A', 'Microsoft Flight Simulator', 'UserCfg.opt')]: 'InstalledPackagesPath "D:\\P20"',
      [join('L', 'Packages', 'Microsoft.Limitless_8wekyb3d8bbwe', 'LocalCache', 'UserCfg.opt')]:
        'InstalledPackagesPath "E:\\P24"',
    };
    const installs = await findSimInstalls({ APPDATA: 'A', LOCALAPPDATA: 'L' }, (path) =>
      Promise.resolve(files[path]),
    );
    expect(installs).toEqual([
      { name: 'MSFS 2024 (Microsoft Store)', community: join('E:\\P24', 'Community') },
      { name: 'MSFS 2020 (Steam)', community: join('D:\\P20', 'Community') },
    ]);
  });

  it('returns nothing without the environment', async () => {
    expect(await findSimInstalls({})).toEqual([]);
  });
});

describe('firewall helpers', () => {
  it('parses the port and builds the script', () => {
    expect(parseFirewallPort('4380\r\n')).toBe(4380);
    expect(parseFirewallPort('')).toBeUndefined();
    expect(firewallScript('Remote Cockpit', 4380)).toContain(
      '-LocalPort 4380 -Profile Private,Domain',
    );
    expect(firewallRemoveScript("It's")).toBe(
      "Remove-NetFirewallRule -DisplayName 'It''s' -ErrorAction SilentlyContinue",
    );
    expect(firewallQuery("It's")).toContain("-DisplayName 'It''s'");
    expect(Buffer.from(encodePowerShell('Get-Date'), 'base64').toString('utf16le')).toBe(
      'Get-Date',
    );
  });
});

async function zipOf(files: Record<string, string>): Promise<Buffer> {
  const zip = new ZipFile();
  for (const [name, content] of Object.entries(files)) zip.addBuffer(Buffer.from(content), name);
  zip.end();
  const chunks: Buffer[] = [];
  for await (const chunk of zip.outputStream) {
    chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
  }
  return Buffer.concat(chunks);
}

describe('community packages', () => {
  let community: string;
  beforeEach(async () => {
    community = await mkdtemp(join(tmpdir(), 'rc-community-'));
  });
  afterEach(async () => {
    await rm(community, { recursive: true, force: true });
  });

  it('reads a package version', async () => {
    await mkdir(join(community, 'pkg'));
    await writeFile(join(community, 'pkg', 'manifest.json'), '{"package_version":"1.2.3"}');
    expect(await packageVersion(community, 'pkg')).toBe('1.2.3');
    expect(await packageVersion(community, 'absent')).toBeUndefined();
    await writeFile(join(community, 'pkg', 'manifest.json'), 'not json');
    expect(await packageVersion(community, 'pkg')).toBe('unknown version');
  });

  it('names the add-on build in the folder like the installer does', async () => {
    const manifest = (lastUpdate: string) =>
      JSON.stringify({
        package_version: '0.1.0',
        release_notes: { neutral: { LastUpdate: lastUpdate, OlderHistory: '' } },
      });
    await mkdir(join(community, 'pkg'));
    await writeFile(join(community, 'pkg', 'manifest.json'), manifest('0.1.0-dev.161.ac0048f'));
    expect(await packageBuild(community, 'pkg')).toBe('dev-161-ac0048f');
    await writeFile(
      join(community, 'pkg', 'manifest.json'),
      manifest('0.1.0-stable.164.8cc141eb216b9f6853fa52f066c61a38bf28fe1d'),
    );
    expect(await packageBuild(community, 'pkg')).toBe('stable-164-8cc141e');
    // A release copied in by hand names no build: its package_version is all there is.
    await writeFile(join(community, 'pkg', 'manifest.json'), manifest('0.1.0'));
    expect(await packageBuild(community, 'pkg')).toBe('0.1.0');
    await writeFile(join(community, 'pkg', 'manifest.json'), '{"package_version":"1.2.3"}');
    expect(await packageBuild(community, 'pkg')).toBe('1.2.3');
    await writeFile(join(community, 'pkg', 'manifest.json'), 'not json');
    expect(await packageBuild(community, 'pkg')).toBe('unknown version');
    expect(await packageBuild(community, 'absent')).toBeUndefined();
  });

  it('installs MobiFlight over an older copy', async () => {
    await mkdir(join(community, 'mobiflight-event-module'));
    await writeFile(join(community, 'mobiflight-event-module', 'old.txt'), 'old');
    const zip = await zipOf({
      'mobiflight-event-module/manifest.json': '{"package_version":"1.0.1"}',
    });
    await installMobiflight(community, zip);
    expect(await packageVersion(community, 'mobiflight-event-module')).toBe('1.0.1');
    await expect(readFile(join(community, 'mobiflight-event-module', 'old.txt'))).rejects.toThrow();
  });

  it('refuses a zip without the module and keeps the old copy', async () => {
    await mkdir(join(community, 'mobiflight-event-module'));
    await writeFile(join(community, 'mobiflight-event-module', 'manifest.json'), '{}');
    await expect(installMobiflight(community, await zipOf({ 'other/x': '1' }))).rejects.toThrow(
      'does not contain',
    );
    expect(await packageVersion(community, 'mobiflight-event-module')).toBe('unknown version');
  });

  it('refuses a missing Community folder', async () => {
    await expect(installMobiflight(join(community, 'nope'), Buffer.alloc(0))).rejects.toThrow(
      'does not exist',
    );
  });
});

describe('latestMobiflight', () => {
  it('finds the module zip of the latest release', async () => {
    const release = {
      tag_name: '1.0.1',
      assets: [
        { name: 'mobiflight-event-module.1.0.1.zip', browser_download_url: 'https://x/m.zip' },
      ],
    };
    const fetcher = vi.fn(() => Promise.resolve(Response.json(release)));
    expect(await latestMobiflight(fetcher)).toEqual({
      version: '1.0.1',
      zipUrl: 'https://x/m.zip',
    });
  });

  it('reports a failed lookup', async () => {
    const fetcher = vi.fn(() => Promise.resolve(new Response('', { status: 500 })));
    await expect(latestMobiflight(fetcher)).rejects.toThrow('HTTP 500');
  });

  it('reports a release without the zip', async () => {
    const fetcher = vi.fn(() => Promise.resolve(Response.json({ tag_name: '2', assets: [] })));
    await expect(latestMobiflight(fetcher)).rejects.toThrow('no module zip');
  });
});
