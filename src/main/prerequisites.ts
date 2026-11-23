import { execFile, spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { promisify } from 'node:util';
import { dialog, shell, type BrowserWindow } from 'electron';
import { installMobiflight, latestMobiflight } from '../core/mobiflight.ts';
import {
  encodePowerShell,
  evaluatePrerequisites,
  FIREWALL_QUERY,
  findSimInstalls,
  firewallScript,
  PACKAGES,
  packageVersion,
  parseFirewallPort,
  SIMBRIDGE_EXE,
  type Prerequisite,
  type PrerequisiteFix,
} from '../core/prerequisites.ts';
import type { Settings } from '../core/state.ts';

const run = promisify(execFile);
const FBW_INSTALLER_URL = 'https://github.com/flybywiresim/installer/releases/latest';
const SIMBRIDGE_URL = 'http://127.0.0.1:8380/health';

/** The Community folder in use: the one chosen in Settings, else the first MSFS found. */
export async function resolveCommunity(
  settings: Settings,
): Promise<{ path: string; source: string } | undefined> {
  if (settings.communityFolder) return { path: settings.communityFolder, source: 'chosen' };
  const installs = await findSimInstalls(process.env);
  const found = installs.find((install) => existsSync(install.community));
  return found ? { path: found.community, source: found.name } : undefined;
}

async function simbridgeRunning(): Promise<boolean> {
  try {
    await fetch(SIMBRIDGE_URL, { signal: AbortSignal.timeout(1500) });
    return true; // any answer means something is listening on SimBridge's port
  } catch {
    return false;
  }
}

async function firewallPort(): Promise<number | undefined> {
  try {
    const { stdout } = await run('powershell.exe', ['-NoProfile', '-Command', FIREWALL_QUERY], {
      windowsHide: true,
    });
    return parseFirewallPort(stdout);
  } catch (error) {
    // No rule: the query prints nothing and exits 1.
    const stdout = error instanceof Error && 'stdout' in error ? String(error.stdout) : '';
    return parseFirewallPort(stdout);
  }
}

export async function checkPrerequisites(settings: Settings): Promise<Prerequisite[]> {
  const community = await resolveCommunity(settings);
  const [mobiflight, simbridgeInstalled, a32nx, running, port, latest] = await Promise.all([
    community ? packageVersion(community.path, PACKAGES.mobiflight) : undefined,
    community ? packageVersion(community.path, PACKAGES.simbridge) : undefined,
    community ? packageVersion(community.path, PACKAGES.a32nx) : undefined,
    simbridgeRunning(),
    firewallPort(),
    latestMobiflight().then(
      (release) => release.version,
      () => undefined, // offline or rate-limited: just don't suggest an update
    ),
  ]);
  return evaluatePrerequisites({
    community,
    mobiflight,
    mobiflightLatest: latest,
    simbridgeInstalled,
    simbridgeRunning: running,
    a32nx,
    lanAccess: settings.lanAccess,
    port: settings.port,
    firewallPort: port,
  });
}

/**
 * Runs one fix. Returns a settings change when the fix picked something (the Community
 * folder); undefined otherwise.
 */
export async function fixPrerequisite(
  kind: PrerequisiteFix,
  settings: Settings,
  window: BrowserWindow | undefined,
): Promise<Partial<Settings> | undefined> {
  switch (kind) {
    case 'choose-community': {
      const options = {
        title: 'Choose the MSFS Community folder',
        properties: ['openDirectory' as const],
      };
      const result = window
        ? await dialog.showOpenDialog(window, options)
        : await dialog.showOpenDialog(options);
      const folder = result.filePaths[0];
      return result.canceled || !folder ? undefined : { communityFolder: folder };
    }
    case 'install-mobiflight': {
      const community = await resolveCommunity(settings);
      if (!community) throw new Error('Choose the Community folder first.');
      const release = await latestMobiflight();
      const response = await fetch(release.zipUrl);
      if (!response.ok)
        throw new Error(`MobiFlight download failed (HTTP ${String(response.status)}).`);
      await installMobiflight(community.path, Buffer.from(await response.arrayBuffer()));
      return undefined;
    }
    case 'start-simbridge': {
      const community = await resolveCommunity(settings);
      const folder = community ? join(community.path, PACKAGES.simbridge) : '';
      const exe = join(folder, SIMBRIDGE_EXE);
      if (!community || !existsSync(exe)) throw new Error('SimBridge is not installed.');
      spawn(exe, [], { cwd: folder, detached: true, stdio: 'ignore' }).unref();
      // Give it a moment to open its port before the next check.
      await new Promise((wait) => setTimeout(wait, 3000));
      return undefined;
    }
    case 'get-fbw-installer':
      await shell.openExternal(FBW_INSTALLER_URL);
      return undefined;
    case 'add-firewall-rule': {
      // One UAC prompt; the elevated PowerShell replaces the rule.
      const elevated = `Start-Process powershell.exe -Verb RunAs -Wait -WindowStyle Hidden -ArgumentList '-NoProfile','-EncodedCommand','${encodePowerShell(firewallScript(settings.port))}'`;
      try {
        await run('powershell.exe', ['-NoProfile', '-Command', elevated], { windowsHide: true });
      } catch {
        throw new Error('The firewall rule was not added (administrator permission refused?).');
      }
      return undefined;
    }
  }
}
