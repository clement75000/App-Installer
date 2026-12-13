import { existsSync } from 'node:fs';
import { copyFile, mkdir } from 'node:fs/promises';
import { basename, join } from 'node:path';

/**
 * An MSFS add-on's work folder: a WASM module reads and writes files there, and the simulator puts
 * it outside the Community folder, in a place that depends on the edition. The module makes it
 * the first time it runs, so the first candidate that exists is the one in use.
 */
export interface WorkFolderSpec {
  /** Subfolder the add-on imports from (e.g. `Inbox`). */
  inbox: string;
  /** File extensions it imports, without the dot (e.g. `sdtake`). */
  extensions: readonly string[];
  /** What the files are, for buttons and messages (e.g. `takes`). */
  noun: string;
}

/** Where each MSFS edition keeps a package's work folder, named like the detected installs. */
export function workFolderCandidates(
  env: { LOCALAPPDATA?: string; APPDATA?: string },
  packageFolder: string,
): { source: string; path: string }[] {
  const candidates: { source: string; path: string }[] = [];
  const local = env.LOCALAPPDATA;
  const roaming = env.APPDATA;
  if (local) {
    const state = (pkg: string) => join(local, 'Packages', pkg, 'LocalState');
    candidates.push({
      source: 'MSFS 2024 (Microsoft Store)',
      path: join(
        state('Microsoft.Limitless_8wekyb3d8bbwe'),
        'WASM',
        'MSFS2024',
        packageFolder,
        'work',
      ),
    });
  }
  if (roaming) {
    candidates.push({
      source: 'MSFS 2024 (Steam)',
      path: join(
        roaming,
        'Microsoft Flight Simulator 2024',
        'WASM',
        'MSFS2024',
        packageFolder,
        'work',
      ),
    });
  }
  if (local) {
    candidates.push({
      source: 'MSFS 2020 (Microsoft Store)',
      path: join(
        local,
        'Packages',
        'Microsoft.FlightSimulator_8wekyb3d8bbwe',
        'LocalState',
        'packages',
        packageFolder,
        'work',
      ),
    });
  }
  if (roaming) {
    candidates.push({
      source: 'MSFS 2020 (Steam)',
      path: join(roaming, 'Microsoft Flight Simulator', 'Packages', packageFolder, 'work'),
    });
  }
  return candidates;
}

/**
 * The work folder in use: that of the edition whose Community folder is in use (`preferSource`),
 * else the first that exists. Undefined until the add-on has run once.
 */
export function findWorkFolder(
  env: { LOCALAPPDATA?: string; APPDATA?: string },
  packageFolder: string,
  preferSource: string | undefined,
  exists: (path: string) => boolean = existsSync,
): string | undefined {
  const candidates = workFolderCandidates(env, packageFolder).filter((c) => exists(c.path));
  return (candidates.find((c) => c.source === preferSource) ?? candidates[0])?.path;
}

export interface ImportResult {
  copied: string[];
  skipped: string[];
}

/** Copies the files the add-on can import into its Inbox (replacing same-named ones). */
export async function importIntoInbox(
  files: readonly string[],
  workFolder: string,
  spec: WorkFolderSpec,
): Promise<ImportResult> {
  const inbox = join(workFolder, spec.inbox);
  await mkdir(inbox, { recursive: true });
  const result: ImportResult = { copied: [], skipped: [] };
  for (const file of files) {
    const name = basename(file);
    const wanted = spec.extensions.some((ext) => name.toLowerCase().endsWith(`.${ext}`));
    if (!wanted) {
      result.skipped.push(name);
      continue;
    }
    await copyFile(file, join(inbox, name));
    result.copied.push(name);
  }
  return result;
}

/** What the window says after an import. */
export function importMessage(result: ImportResult, spec: WorkFolderSpec, appName: string): string {
  const skipped =
    result.skipped.length === 0
      ? ''
      : ` Skipped ${result.skipped.join(', ')}: only ${spec.extensions.map((e) => `.${e}`).join(' and ')} files.`;
  if (result.copied.length === 0) return `Nothing copied.${skipped}`;
  const what =
    result.copied.length === 1 ? (result.copied[0] ?? '') : `${String(result.copied.length)} files`;
  return `Copied ${what} to the ${spec.inbox} folder. In the simulator, open ${appName} and choose Import ${spec.inbox} files.${skipped}`;
}
