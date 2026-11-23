/**
 * Packages a built Remote-Cockpit checkout into a self-contained Windows zip:
 *   server/  API bundle + its production node_modules (pnpm deploy, hoisted)
 *   web/     the built web app, served by the API
 *   node/    portable node.exe, checksum-verified against nodejs.org
 *   manifest.json
 * and writes `build-info.json` next to the zip for the publish step.
 *
 * Usage: node scripts/package-app.ts --app <checkout> --channel stable|dev --out <dir>
 */
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { createWriteStream, existsSync } from 'node:fs';
import { cp, mkdir, readdir, readFile, rm, stat, writeFile } from 'node:fs/promises';
import { join, relative, resolve, sep } from 'node:path';
import { parseArgs } from 'node:util';
import { ZipFile } from 'yazl';
import { z } from 'zod';
import { channelSchema } from '../src/core/releases.ts';

const { values } = parseArgs({
  options: {
    app: { type: 'string' },
    channel: { type: 'string' },
    out: { type: 'string', default: 'out' },
  },
});
const app = resolve(z.string().min(1).parse(values.app));
const channel = channelSchema.parse(values.channel);
const out = resolve(values.out);
const staging = join(out, 'staging');
const isWindows = process.platform === 'win32';

function run(command: string, args: string[], cwd: string): string {
  // pnpm is a .cmd shim on Windows, which only cmd.exe can run.
  const [file, fileArgs] =
    isWindows && command === 'pnpm' ? ['cmd.exe', ['/d', '/c', command, ...args]] : [command, args];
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

/** Latest Node release of the major pinned in the app's .nvmrc. */
async function resolveNodeVersion(): Promise<string> {
  const major = (await readFile(join(app, '.nvmrc'), 'utf8')).trim().replace(/^v/, '');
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

const webDist = join(app, 'apps/web/dist');
const apiBundle = join(app, 'apps/api/dist/main.js');
if (!existsSync(join(webDist, 'index.html')) || !existsSync(apiBundle)) {
  throw new Error(`${app} is not built: run pnpm build there first`);
}

const commit = run('git', ['rev-parse', 'HEAD'], app);
const count = run('git', ['rev-list', '--count', 'HEAD'], app);
const version = `${channel}-${count}-${commit.slice(0, 7)}`;

await rm(out, { recursive: true, force: true });
await mkdir(staging, { recursive: true });

// Server: production dependencies only, flat (no symlinks) so the zip is portable.
const server = join(staging, 'server');
run(
  'pnpm',
  ['--filter', '@remote-cockpit/api', 'deploy', '--prod', '--config.node-linker=hoisted', server],
  app,
);
// Workspace packages are already bundled into dist/main.js; sources are not shipped.
for (const extra of [
  'node_modules/@remote-cockpit',
  'src',
  'build.mjs',
  'tsconfig.json',
  'pnpm-lock.yaml',
  'pnpm-workspace.yaml',
  'dist/main.js.map',
]) {
  await rm(join(server, extra), { recursive: true, force: true });
}

await cp(webDist, join(staging, 'web'), { recursive: true });

const nodeVersion = await resolveNodeVersion();
await mkdir(join(staging, 'node'));
await writeFile(join(staging, 'node/node.exe'), await fetchNodeExe(nodeVersion));

const builtAt = new Date().toISOString();
await writeFile(
  join(staging, 'manifest.json'),
  `${JSON.stringify({ version, channel, commit, builtAt, nodeVersion }, null, 2)}\n`,
);

const fileName = `remote-cockpit-${version}-win-x64.zip`;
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
