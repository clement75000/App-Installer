import { execFile, spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { promisify } from 'node:util';
import { dialog, shell, type BrowserWindow } from 'electron';
import type { AppDefinition } from '../core/app-definition.ts';
import { installMobiflight, latestMobiflight } from '../core/mobiflight.ts';
import {
  encodePowerShell,
  evaluatePrerequisites,
  findSimInstalls,
  firewallQuery,
  firewallRemoveScript,
  firewallScript,
  PACKAGES,
  packageVersion,
  parseFirewallPort,
  SIMBRIDGE_EXE,
  COHERENT_DEBUGGER_URL,
  type Prerequisite,
  type PrerequisiteFix,
} from '../core/prerequisites.ts';
import type { AppSettings, Settings } from '../core/state.ts';

const run = promisify(execFile);
const FBW_INSTALLER_URL = 'https://github.com/flybywiresim/installer/releases/latest';
const SIMBRIDGE_URL = 'http://127.0.0.1:8380/health';

/** The Community folder in use: the one chosen by hand, else the first MSFS found. */
export async function resolveCommunity(
  settings: Settings,
): Promise<{ path: string; source: string } | undefined> {
  if (settings.communityFolder) return { path: settings.communityFolder, source: 'chosen' };
  return (await detectCommunities())[0];
}

/** The Community folder of every MSFS 2024 and 2020 install found, newest first. */
export async function detectCommunities(): Promise<{ path: string; source: string }[]> {
  const installs = await findSimInstalls(process.env);
  return installs
    .filter((install) => existsSync(install.community))
    .map((install) => ({ path: install.community, source: install.name }));
}

/** Asks for the Community folder; undefined when cancelled. */
export async function pickCommunityFolder(
  window: BrowserWindow | undefined,
  current: string | undefined,
): Promise<string | undefined> {
  const options: Electron.OpenDialogOptions = {
    title: 'Choose the MSFS Community folder',
    properties: ['openDirectory'],
    ...(current ? { defaultPath: current } : {}),
  };
  const result = window
    ? await dialog.showOpenDialog(window, options)
    : await dialog.showOpenDialog(options);
  const folder = result.filePaths[0];
  return result.canceled ? undefined : folder;
}

async function simbridgeRunning(): Promise<boolean> {
  try {
    await fetch(SIMBRIDGE_URL, { signal: AbortSignal.timeout(1500) });
    return true; // any answer means something is listening on SimBridge's port
  } catch {
    return false;
  }
}

/** Any answer on port 19999 means the sim's Coherent GT debugger is up. */
async function coherentDebuggerUp(): Promise<boolean> {
  try {
    await fetch(COHERENT_DEBUGGER_URL, { signal: AbortSignal.timeout(1500) });
    return true;
  } catch {
    return false;
  }
}

async function firewallPort(rule: string): Promise<number | undefined> {
  try {
    const { stdout } = await run(
      'powershell.exe',
      ['-NoProfile', '-Command', firewallQuery(rule)],
      {
        windowsHide: true,
      },
    );
    return parseFirewallPort(stdout);
  } catch (error) {
    // No rule: the query prints nothing and exits 1.
    const stdout = error instanceof Error && 'stdout' in error ? String(error.stdout) : '';
    return parseFirewallPort(stdout);
  }
}

/** Runs `script` in an elevated PowerShell (one UAC prompt); throws `failure` if refused. */
async function runElevated(script: string, failure: string): Promise<void> {
  const encoded = encodePowerShell(script);
  const elevated = `Start-Process powershell.exe -Verb RunAs -Wait -WindowStyle Hidden -ArgumentList '-NoProfile','-EncodedCommand','${encoded}'`;
  try {
    await run('powershell.exe', ['-NoProfile', '-Command', elevated], { windowsHide: true });
  } catch {
    throw new Error(failure);
  }
}

/** Deletes the app's firewall rule, asking for administrator only when the rule exists. */
export async function removeFirewallRule(app: AppDefinition): Promise<void> {
  const rule = app.firewallRule;
  if (!app.prerequisites.includes('firewall') || rule === undefined) return;
  if ((await firewallPort(rule)) === undefined) return;
  await runElevated(
    firewallRemoveScript(rule),
    'The app was removed, but not its firewall rule (administrator permission refused?).',
  );
}

export async function checkPrerequisites(
  app: AppDefinition,
  settings: Settings,
  appSettings: AppSettings,
): Promise<Prerequisite[]> {
  const wants = (id: string) => app.prerequisites.some((check) => check === id);
  const community = await resolveCommunity(settings);
  const inCommunity = (pkg: string) =>
    community ? packageVersion(community.path, pkg) : Promise.resolve(undefined);
  const [mobiflight, simbridgeInstalled, a32nx, running, coherent, port, latest] =
    await Promise.all([
      inCommunity(PACKAGES.mobiflight),
      inCommunity(PACKAGES.simbridge),
      inCommunity(PACKAGES.a32nx),
      wants('simbridge') ? simbridgeRunning() : false,
      wants('coherent') ? coherentDebuggerUp() : false,
      wants('firewall') && app.firewallRule !== undefined
        ? firewallPort(app.firewallRule)
        : undefined,
      wants('mobiflight')
        ? latestMobiflight().then(
            (release) => release.version,
            () => undefined, // offline or rate-limited: just don't suggest an update
          )
        : undefined,
    ]);
  return evaluatePrerequisites(
    {
      community,
      mobiflight,
      mobiflightLatest: latest,
      simbridgeInstalled,
      simbridgeRunning: running,
      coherentDebugger: coherent,
      a32nx,
      lanAccess: appSettings.lanAccess,
      port: appSettings.port,
      firewallPort: port,
    },
    app.prerequisites,
  );
}

/** Runs one fix. Returns the Community folder when the fix picked one. */
export async function fixPrerequisite(
  kind: PrerequisiteFix,
  app: AppDefinition,
  settings: Settings,
  appSettings: AppSettings,
  window: BrowserWindow | undefined,
): Promise<{ communityFolder: string } | undefined> {
  switch (kind) {
    case 'choose-community': {
      const folder = await pickCommunityFolder(window, settings.communityFolder);
      return folder ? { communityFolder: folder } : undefined;
    }
    case 'install-mobiflight': {
      const community = await resolveCommunity(settings);
      if (!community) throw new Error('Choose the Community folder first.');
      const release = await latestMobiflight();
      const response = await fetch(release.zipUrl);
      if (!response.ok) {
        throw new Error(`MobiFlight download failed (HTTP ${String(response.status)}).`);
      }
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
      if (app.firewallRule === undefined) return undefined;
      // One UAC prompt; the elevated PowerShell replaces the rule.
      await runElevated(
        firewallScript(app.firewallRule, appSettings.port),
        'The firewall rule was not added (administrator permission refused?).',
      );
      return undefined;
    }
  }
}
