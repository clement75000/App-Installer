/**
 * Builds the installer into dist/: main.cjs, preload.cjs and updater.cjs (esbuild), renderer/ (Vite), and
 * THIRD-PARTY-LICENSES.txt.
 * `--watch-main` rebuilds main and preload on change, for `pnpm dev`.
 */
import { execFileSync } from 'node:child_process';
import { build, context, type BuildOptions } from 'esbuild';
import { build as viteBuild } from 'vite';

const watch = process.argv.includes('--watch-main');

const common: BuildOptions = {
  bundle: true,
  platform: 'node',
  target: 'node22',
  format: 'cjs',
  external: ['electron'],
  sourcemap: true,
  logLevel: 'info',
};
const entries: BuildOptions[] = [
  { ...common, entryPoints: ['src/main/main.ts'], outfile: 'dist/main.cjs' },
  { ...common, entryPoints: ['src/preload/preload.ts'], outfile: 'dist/preload.cjs' },
  { ...common, entryPoints: ['src/updater/updater.ts'], outfile: 'dist/updater.cjs' },
];

if (watch) {
  for (const options of entries) await (await context(options)).watch();
} else {
  await viteBuild({ configFile: 'vite.config.ts' });
  for (const options of entries) await build(options);
  // Licence texts of the bundled packages, shipped next to the exe (electron-builder.yml).
  execFileSync(
    process.execPath,
    ['scripts/compliance.mjs', 'report', 'dist/THIRD-PARTY-LICENSES.txt'],
    { stdio: 'inherit' },
  );
}
