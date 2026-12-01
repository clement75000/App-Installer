/**
 * Packages a built checkout of a catalog app into a self-contained Windows zip, following the
 * app's `build.packaging` (src/catalog). For `pnpm-node-server`:
 *   server/  the server package + its production node_modules (pnpm deploy, hoisted)
 *   web/     the built web app, when the app has one
 *   node/    portable node.exe, checksum-verified against nodejs.org, and Node's LICENSE
 *   LICENSE, THIRD-PARTY-NOTICES.md  the app's licence files, when it has them
 *   manifest.json
 * and writes `build-info.json` next to the zip for the publish step.
 *
 * Usage: node scripts/package-app.ts --app <id> --source <checkout> --channel stable|dev --out <dir>
 */
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { createWriteStream, existsSync } from 'node:fs';
import { cp, mkdir, readdir, readFile, rm, stat, writeFile } from 'node:fs/promises';
import { join, relative, resolve, sep } from 'node:path';
import { parseArgs } from 'node:util';
import { ZipFile } from 'yazl';
import { z } from 'zod';
import { findApp } from '../src/catalog/index.ts';
import { cmdSafeArgs } from '../src/core/cmd-args.ts';
import { channelSchema } from '../src/core/releases.ts';

/** The app's own licence files, copied to the package root when the app has them. */
const LICENCE_FILES = ['LICENSE', 'THIRD-PARTY-NOTICES.md'];

const { values } = parseArgs({
  options: {
    app: { type: 'string' },
    source: { type: 'string' },
    channel: { type: 'string' },
    out: { type: 'string', default: 'out' },
  },
});
const appId = z.string().min(1).parse(values.app);
const definition = findApp(appId);
if (!definition) throw new Error(`${appId} is not in the catalog (src/catalog/index.ts)`);
const packaging = definition.build.packaging;
const source = resolve(z.string().min(1).parse(values.source));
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
async function resolveNodeVersion(): Promise<string> {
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

const webDist = packaging.webDist === undefined ? undefined : join(source, packaging.webDist);
if (!existsSync(join(source, packaging.serverBundle))) {
  throw new Error(`${source} is not built (${packaging.serverBundle} is missing)`);
}
if (webDist && !existsSync(join(webDist, 'index.html'))) {
  throw new Error(`${source} is not built (${packaging.webDist ?? ''}/index.html is missing)`);
}

const commit = run('git', ['rev-parse', 'HEAD'], source);
const count = run('git', ['rev-list', '--count', 'HEAD'], source);
const version = `${channel}-${count}-${commit.slice(0, 7)}`;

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

const nodeVersion = await resolveNodeVersion();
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

const builtAt = new Date().toISOString();
const manifest = { app: appId, version, channel, commit, builtAt, nodeVersion };
await writeFile(join(staging, 'manifest.json'), `${JSON.stringify(manifest, null, 2)}\n`);

const fileName = `${appId}-${version}-win-x64.zip`;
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
console.log(`Packaged ${fileName} (${(info.sizeBytes / 1e6).toFixed(1)} MB, Node ${nodeVersion})`);
