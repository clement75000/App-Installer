/**
 * Packages a catalog app into the zip the installer downloads, following the app's
 * `build.packaging` (src/catalog), and writes `build-info.json` next to it for the publish step.
 *
 * `pnpm-node-server`: a built checkout becomes a self-contained Windows zip:
 *   server/  the server package + its production node_modules (pnpm deploy, hoisted)
 *   web/     the built web app, when the app has one
 *   node/    portable node.exe, checksum-verified against nodejs.org, and Node's LICENSE
 *   LICENSE, THIRD-PARTY-NOTICES.md  the app's licence files, when it has them
 *   manifest.json
 *
 * `prebuilt-release`: a zip downloaded from a release of the app's repository (holding
 * `<packageFolder>/` at its root) is checked and republished with the installer's manifest.json
 * next to that folder.
 *
 * Usage: node scripts/package-app.ts --app <id> --channel stable|dev --out <dir>
 *          --source <checkout>                    (pnpm-node-server)
 *          --asset <zip> --commit <sha> --count <n>    (prebuilt-release: n = commits up to sha)
 */
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { createWriteStream, existsSync } from 'node:fs';
import { cp, mkdir, readdir, readFile, rm, stat, writeFile } from 'node:fs/promises';
import { basename, join, relative, resolve, sep } from 'node:path';
import { parseArgs } from 'node:util';
import { ZipFile } from 'yazl';
import { z } from 'zod';
import { findApp } from '../src/catalog/index.ts';
import type {
  PnpmNodeServerPackaging,
  PrebuiltReleasePackaging,
} from '../src/core/app-definition.ts';
import { cmdSafeArgs } from '../src/core/cmd-args.ts';
import { extractZip } from '../src/core/install.ts';
import { buildVersion, channelSchema } from '../src/core/releases.ts';

/** The app's own licence files, copied to the package root when the app has them. */
const LICENCE_FILES = ['LICENSE', 'THIRD-PARTY-NOTICES.md'];

const { values } = parseArgs({
  options: {
    app: { type: 'string' },
    source: { type: 'string' },
    asset: { type: 'string' },
    commit: { type: 'string' },
    count: { type: 'string' },
    channel: { type: 'string' },
    out: { type: 'string', default: 'out' },
  },
});
const appId = z.string().min(1).parse(values.app);
const definition = findApp(appId);
if (!definition) throw new Error(`${appId} is not in the catalog (src/catalog/index.ts)`);
const channel = channelSchema.parse(values.channel);
const out = resolve(values.out);
const staging = join(out, 'staging');
const isWindows = process.platform === 'win32';

function run(command: string, args: string[], cwd: string): string {
  // pnpm is a .cmd shim on Windows, which only cmd.exe can run: its arguments must not hold
  // anything cmd.exe would read as syntax.
  const [file, fileArgs] =
    isWindows && command === 'pnpm'
      ? ['cmd.exe', ['/d', '/c', command, ...cmdSafeArgs(args)]]
      : [command, args];
  return execFileSync(file, fileArgs, { cwd, encoding: 'utf8' }).trim();
}

/** Zips the contents of `dir` with forward-slash entry names, as the zip format expects. */
async function writeZip(dir: string, target: string): Promise<void> {
  const zipFile = new ZipFile();
  const done = new Promise<void>((resolveDone, reject) => {
    const stream = createWriteStream(target);
    stream.on('close', resolveDone).on('error', reject);
    zipFile.outputStream.pipe(stream);
  });
  const entries = await readdir(dir, { recursive: true, withFileTypes: true });
  for (const entry of entries) {
    if (!entry.isFile()) continue;
    const path = join(entry.parentPath, entry.name);
    zipFile.addFile(path, relative(dir, path).split(sep).join('/'));
  }
  zipFile.end();
  await done;
}

const sha256 = (data: Buffer) => createHash('sha256').update(data).digest('hex');

async function download(url: string): Promise<Buffer> {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`GET ${url}: ${String(response.status)}`);
  return Buffer.from(await response.arrayBuffer());
}

/** Latest Node release of the major pinned in the app's version file. */
async function resolveNodeVersion(
  source: string,
  packaging: PnpmNodeServerPackaging,
): Promise<string> {
  const pinned = await readFile(join(source, packaging.nodeVersionFile), 'utf8');
  const major = pinned.trim().replace(/^v/, '').split('.')[0] ?? '';
  const releases = z
    .array(z.object({ version: z.string() }))
    .parse(JSON.parse((await download('https://nodejs.org/dist/index.json')).toString('utf8')));
  const match = releases.find((release) => release.version.startsWith(`v${major}.`));
  if (!match) throw new Error(`no Node release for major ${major}`);
  return match.version;
}

async function fetchNodeExe(version: string): Promise<Buffer> {
  const base = `https://nodejs.org/dist/${version}`;
  const sums = (await download(`${base}/SHASUMS256.txt`)).toString('utf8');
  const expected = /^([0-9a-f]{64})\s+win-x64\/node\.exe$/m.exec(sums)?.[1];
  if (!expected) throw new Error(`no checksum for win-x64/node.exe in ${version}`);
  const exe = await download(`${base}/win-x64/node.exe`);
  if (sha256(exe) !== expected) throw new Error('node.exe checksum mismatch');
  return exe;
}

interface Packaged {
  version: string;
  commit: string;
  /** Extra fields for the package's manifest.json. */
  manifest: Record<string, string>;
  fileName: string;
}

/** pnpm-node-server: deploys the server, adds the web app and a portable Node. */
async function packagePnpm(packaging: PnpmNodeServerPackaging): Promise<Packaged> {
  const source = resolve(z.string().min(1).parse(values.source));
  const webDist = packaging.webDist === undefined ? undefined : join(source, packaging.webDist);
  if (!existsSync(join(source, packaging.serverBundle))) {
    throw new Error(`${source} is not built (${packaging.serverBundle} is missing)`);
  }
  if (webDist && !existsSync(join(webDist, 'index.html'))) {
    throw new Error(`${source} is not built (${packaging.webDist ?? ''}/index.html is missing)`);
  }

  const commit = run('git', ['rev-parse', 'HEAD'], source);
  const count = Number(run('git', ['rev-list', '--count', 'HEAD'], source));
  const version = buildVersion(channel, count, commit);

  await rm(out, { recursive: true, force: true });
  await mkdir(staging, { recursive: true });

  // Server: production dependencies only, flat (no symlinks) so the zip is portable.
  const server = join(staging, 'server');
  const deploy = ['--filter', packaging.serverPackage, 'deploy', '--prod'];
  run('pnpm', [...deploy, '--config.node-linker=hoisted', server], source);
  for (const extra of packaging.removeFromServer) {
    await rm(join(server, extra), { recursive: true, force: true });
  }

  if (webDist) await cp(webDist, join(staging, 'web'), { recursive: true });

  const nodeVersion = await resolveNodeVersion(source, packaging);
  await mkdir(join(staging, 'node'));
  await writeFile(join(staging, 'node/node.exe'), await fetchNodeExe(nodeVersion));
  // Node is MIT and bundles other components; its LICENSE lists them all and must ship with it.
  await writeFile(
    join(staging, 'node/LICENSE'),
    await download(`https://raw.githubusercontent.com/nodejs/node/${nodeVersion}/LICENSE`),
  );
  for (const file of LICENCE_FILES) {
    if (existsSync(join(source, file))) await cp(join(source, file), join(staging, file));
  }
  return {
    version,
    commit,
    manifest: { nodeVersion },
    fileName: `${appId}-${version}-win-x64.zip`,
  };
}

/** prebuilt-release: checks the app's own zip and adds the installer's manifest.json. */
async function packagePrebuilt(packaging: PrebuiltReleasePackaging): Promise<Packaged> {
  const asset = resolve(z.string().min(1).parse(values.asset));
  const commit = z
    .string()
    .regex(/^[0-9a-f]{40}$/, 'expected a full commit SHA')
    .parse(values.commit);
  const count = z.coerce.number().int().positive().parse(values.count);
  // The app's own version (e.g. 0.2.0) stays in manifest.json; the build is named like any other.
  const appVersion = packaging.assetVersion.exec(basename(asset))?.[1];
  if (!appVersion) throw new Error(`${basename(asset)} does not name a version`);
  const version = buildVersion(channel, count, commit);

  await rm(out, { recursive: true, force: true });
  await mkdir(staging, { recursive: true });
  await extractZip(await readFile(asset), staging);
  if (!existsSync(join(staging, packaging.packageFolder, 'manifest.json'))) {
    throw new Error(
      `${basename(asset)} has no ${packaging.packageFolder}/manifest.json at its root`,
    );
  }
  const extra = (await readdir(staging)).filter((name) => name !== packaging.packageFolder);
  if (extra.length > 0)
    throw new Error(`${basename(asset)} holds more than its package: ${extra.join(', ')}`);
  return { version, commit, manifest: { appVersion }, fileName: `${appId}-${version}.zip` };
}

const packaging = definition.build.packaging;
const packaged =
  packaging.kind === 'pnpm-node-server'
    ? await packagePnpm(packaging)
    : await packagePrebuilt(packaging);
const { version, commit, fileName } = packaged;

const builtAt = new Date().toISOString();
const manifest = { app: appId, version, channel, commit, builtAt, ...packaged.manifest };
await writeFile(join(staging, 'manifest.json'), `${JSON.stringify(manifest, null, 2)}\n`);

const zip = join(out, fileName);
await writeZip(staging, zip);

const info = {
  version,
  channel,
  commit,
  builtAt,
  fileName,
  sha256: sha256(await readFile(zip)),
  sizeBytes: (await stat(zip)).size,
};
await writeFile(join(out, 'build-info.json'), `${JSON.stringify(info, null, 2)}\n`);
console.log(`Packaged ${fileName} (${(info.sizeBytes / 1e6).toFixed(1)} MB)`);
