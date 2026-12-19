import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { z } from 'zod';
import { buildVersion } from './releases.ts';

export const PACKAGES = {
  mobiflight: 'mobiflight-event-module',
  a32nx: 'flybywire-aircraft-a320-neo',
  simbridge: 'flybywire-externaltools-simbridge',
} as const;
export const SIMBRIDGE_EXE = 'fbw-simbridge.exe';
/** The sim's Coherent GT debugger, served while MSFS 2020 or 2024 is running. */
export const COHERENT_DEBUGGER_URL = 'http://127.0.0.1:19999/';

export interface SimInstall {
  /** e.g. "MSFS 2020 (Steam)" */
  name: string;
  community: string;
}

interface UserCfgLocation {
  name: string;
  path: string;
}

/** Where each MSFS edition keeps UserCfg.opt, which names its packages folder. */
export function userCfgLocations(env: { LOCALAPPDATA?: string; APPDATA?: string }) {
  const locations: UserCfgLocation[] = [];
  const store = (pkg: string) =>
    env.LOCALAPPDATA ? join(env.LOCALAPPDATA, 'Packages', pkg, 'LocalCache', 'UserCfg.opt') : '';
  const steam = (folder: string) => (env.APPDATA ? join(env.APPDATA, folder, 'UserCfg.opt') : '');
  locations.push(
    { name: 'MSFS 2024 (Microsoft Store)', path: store('Microsoft.Limitless_8wekyb3d8bbwe') },
    { name: 'MSFS 2024 (Steam)', path: steam('Microsoft Flight Simulator 2024') },
    { name: 'MSFS 2020 (Microsoft Store)', path: store('Microsoft.FlightSimulator_8wekyb3d8bbwe') },
    { name: 'MSFS 2020 (Steam)', path: steam('Microsoft Flight Simulator') },
  );
  return locations.filter((location) => location.path !== '');
}

/** `InstalledPackagesPath "F:\Games\FS2020\Packages"` → `F:\Games\FS2020\Packages`. */
export function parseInstalledPackagesPath(userCfg: string): string | undefined {
  return /^\s*InstalledPackagesPath\s+"([^"]+)"/m.exec(userCfg)?.[1];
}

type ReadText = (path: string) => Promise<string | undefined>;
const readText: ReadText = (path) => readFile(path, 'utf8').catch(() => undefined);

export async function findSimInstalls(
  env: { LOCALAPPDATA?: string; APPDATA?: string },
  read: ReadText = readText,
): Promise<SimInstall[]> {
  const installs: SimInstall[] = [];
  for (const location of userCfgLocations(env)) {
    const text = await read(location.path);
    const packages = text === undefined ? undefined : parseInstalledPackagesPath(text);
    if (packages) installs.push({ name: location.name, community: join(packages, 'Community') });
  }
  return installs;
}

const manifestSchema = z.object({ package_version: z.string() });
const lastUpdateSchema = z.object({
  release_notes: z.object({ neutral: z.object({ LastUpdate: z.string() }) }),
});
/** `<x.y.z>-<channel>.<commit count>.<sha>`, as the installer's add-on builds record it. */
const buildNote = /^\d+\.\d+\.\d+-(stable|dev)\.(\d+)\.([0-9a-f]{7,40})$/;

/** Version of a package in the Community folder, or undefined when it isn't there. */
export async function packageVersion(
  community: string,
  pkg: string,
  read: ReadText = readText,
): Promise<string | undefined> {
  const text = await read(join(community, pkg, 'manifest.json'));
  if (text === undefined) return undefined;
  try {
    const parsed = manifestSchema.safeParse(JSON.parse(text));
    return parsed.success ? parsed.data.package_version : 'unknown version';
  } catch {
    return 'unknown version';
  }
}

/**
 * Which build of an add-on is in the Community folder, named like the installer's builds
 * (`dev-161-ac0048f`). MSFS needs a plain `x.y.z` in `package_version`, the same for every build
 * of a release, so the build is read from `release_notes.neutral.LastUpdate`. Falls back to
 * `package_version` when that note names no build; undefined when the package isn't there.
 */
export async function packageBuild(
  community: string,
  pkg: string,
  read: ReadText = readText,
): Promise<string | undefined> {
  const text = await read(join(community, pkg, 'manifest.json'));
  if (text === undefined) return undefined;
  try {
    const notes = lastUpdateSchema.safeParse(JSON.parse(text));
    const match = notes.success
      ? buildNote.exec(notes.data.release_notes.neutral.LastUpdate)
      : null;
    if (match?.[1] === 'stable' || match?.[1] === 'dev') {
      return buildVersion(match[1], Number(match[2]), match[3] ?? '');
    }
  } catch {
    // Not JSON: packageVersion says so.
  }
  return packageVersion(community, pkg, () => Promise.resolve(text));
}

export type PrerequisiteId =
  'community' | 'mobiflight' | 'simbridge' | 'a32nx' | 'coherent' | 'firewall';
export type PrerequisiteState = 'ok' | 'missing' | 'warning' | 'info';
export type PrerequisiteFix =
  | 'choose-community'
  | 'install-mobiflight'
  | 'start-simbridge'
  | 'get-fbw-installer'
  | 'add-firewall-rule';

export interface Prerequisite {
  id: PrerequisiteId;
  title: string;
  state: PrerequisiteState;
  detail: string;
  fix?: { kind: PrerequisiteFix; label: string };
}

/** Everything the checks found; gathered by the main process. */
export interface PrerequisiteFacts {
  community: { path: string; source: string } | undefined;
  mobiflight: string | undefined;
  mobiflightLatest: string | undefined;
  simbridgeInstalled: string | undefined;
  simbridgeRunning: boolean;
  /** Whether the Coherent GT debugger answered on port 19999. */
  coherentDebugger: boolean;
  a32nx: string | undefined;
  lanAccess: boolean;
  port: number;
  /** Port of the existing firewall rule, or undefined when there is none. */
  firewallPort: number | undefined;
}

const fbwFix = { kind: 'get-fbw-installer', label: 'Get the FlyByWire installer' } as const;

/** The checks an app asked for, in a fixed order. Package checks bring in the Community folder. */
export function evaluatePrerequisites(
  facts: PrerequisiteFacts,
  checks: readonly PrerequisiteId[] = ['community', 'mobiflight', 'simbridge', 'a32nx', 'firewall'],
): Prerequisite[] {
  const wanted = new Set<PrerequisiteId>(checks);
  if (['mobiflight', 'simbridge', 'a32nx'].some((id) => checks.some((check) => check === id))) {
    wanted.add('community');
  }
  return allPrerequisites(facts).filter((item) => wanted.has(item.id));
}

function allPrerequisites(facts: PrerequisiteFacts): Prerequisite[] {
  const items: Prerequisite[] = [];
  const { community } = facts;

  items.push(
    community
      ? {
          id: 'community',
          title: 'MSFS Community folder',
          state: 'ok',
          detail: `${community.path} (${community.source})`,
          fix: { kind: 'choose-community', label: 'Change' },
        }
      : {
          id: 'community',
          title: 'MSFS Community folder',
          state: 'missing',
          detail: 'Microsoft Flight Simulator was not found. Choose its Community folder.',
          fix: { kind: 'choose-community', label: 'Choose folder' },
        },
  );
  if (!community) return [...items, coherentItem(facts), firewallItem(facts)];

  const installMobiflight = { kind: 'install-mobiflight', label: 'Install' } as const;
  if (!facts.mobiflight) {
    items.push({
      id: 'mobiflight',
      title: 'MobiFlight WASM module',
      state: 'missing',
      detail: 'Needed to read and set the A32NX switches and lights.',
      fix: installMobiflight,
    });
  } else {
    const outdated =
      facts.mobiflightLatest !== undefined && facts.mobiflightLatest !== facts.mobiflight;
    items.push({
      id: 'mobiflight',
      title: 'MobiFlight WASM module',
      state: outdated ? 'warning' : 'ok',
      detail: outdated
        ? `Version ${facts.mobiflight} is installed; ${facts.mobiflightLatest ?? ''} is available.`
        : `Version ${facts.mobiflight}.`,
      ...(outdated ? { fix: { kind: 'install-mobiflight', label: 'Update' } } : {}),
    });
  }

  if (facts.simbridgeRunning) {
    items.push({ id: 'simbridge', title: 'FlyByWire SimBridge', state: 'ok', detail: 'Running.' });
  } else if (facts.simbridgeInstalled) {
    items.push({
      id: 'simbridge',
      title: 'FlyByWire SimBridge',
      state: 'warning',
      detail: `Version ${facts.simbridgeInstalled} is installed but not running. Needed for the MCDU, the flight plan and terrain.`,
      fix: { kind: 'start-simbridge', label: 'Start SimBridge' },
    });
  } else {
    items.push({
      id: 'simbridge',
      title: 'FlyByWire SimBridge',
      state: 'missing',
      detail:
        'Install it with the FlyByWire installer. Needed for the MCDU, the flight plan and terrain.',
      fix: fbwFix,
    });
  }

  items.push(
    facts.a32nx
      ? { id: 'a32nx', title: 'FlyByWire A32NX', state: 'ok', detail: `Version ${facts.a32nx}.` }
      : {
          id: 'a32nx',
          title: 'FlyByWire A32NX',
          state: 'info',
          detail:
            'Not found in this Community folder. Remote Cockpit currently supports the A32NX.',
          fix: fbwFix,
        },
  );

  return [...items, coherentItem(facts), firewallItem(facts)];
}

function coherentItem(facts: PrerequisiteFacts): Prerequisite {
  const title = 'Coherent GT debugger';
  return facts.coherentDebugger
    ? { id: 'coherent', title, state: 'ok', detail: 'Reachable on port 19999.' }
    : {
        id: 'coherent',
        title,
        state: 'info',
        detail:
          'Not reachable on port 19999. It only answers while the sim is running; start MSFS and check again.',
      };
}

function firewallItem(facts: PrerequisiteFacts): Prerequisite {
  const title = 'Windows Firewall';
  if (!facts.lanAccess) {
    return {
      id: 'firewall',
      title,
      state: 'ok',
      detail: 'Not needed: Remote Cockpit only accepts connections from this PC.',
    };
  }
  const fix = { kind: 'add-firewall-rule', label: 'Allow (asks for administrator)' } as const;
  if (facts.firewallPort === undefined) {
    return {
      id: 'firewall',
      title,
      state: 'warning',
      detail: `No rule lets the tablet reach port ${String(facts.port)}. Windows may block it.`,
      fix,
    };
  }
  if (facts.firewallPort !== facts.port) {
    return {
      id: 'firewall',
      title,
      state: 'warning',
      detail: `The rule allows port ${String(facts.firewallPort)}, but Remote Cockpit uses ${String(facts.port)}.`,
      fix,
    };
  }
  return {
    id: 'firewall',
    title,
    state: 'ok',
    detail: `Port ${String(facts.port)} is allowed on private networks.`,
  };
}

/** Single-quoted PowerShell string. */
const psQuote = (value: string) => `'${value.replaceAll("'", "''")}'`;

/** PowerShell that prints the rule's port, or nothing when there is no rule. */
export function firewallQuery(rule: string): string {
  return `Get-NetFirewallRule -DisplayName ${psQuote(rule)} -ErrorAction SilentlyContinue | Get-NetFirewallPortFilter | Select-Object -ExpandProperty LocalPort`;
}

/** PowerShell (run elevated) that replaces the rule with one for `port`. */
export function firewallScript(rule: string, port: number): string {
  return [
    `Remove-NetFirewallRule -DisplayName ${psQuote(rule)} -ErrorAction SilentlyContinue`,
    `New-NetFirewallRule -DisplayName ${psQuote(rule)} -Direction Inbound -Action Allow -Protocol TCP -LocalPort ${String(port)} -Profile Private,Domain`,
  ].join('; ');
}

/** PowerShell (run elevated) that deletes the rule. */
export function firewallRemoveScript(rule: string): string {
  return `Remove-NetFirewallRule -DisplayName ${psQuote(rule)} -ErrorAction SilentlyContinue`;
}

/** The first port printed by firewallQuery. */
export function parseFirewallPort(output: string): number | undefined {
  const match = /^\s*(\d+)\s*$/m.exec(output);
  return match?.[1] === undefined ? undefined : Number(match[1]);
}

/** `-EncodedCommand` form: UTF-16LE base64, so nothing needs quoting. */
export function encodePowerShell(script: string): string {
  return Buffer.from(script, 'utf16le').toString('base64');
}
