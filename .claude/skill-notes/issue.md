# Issue notes: App Installer

For the `issues:issue` and `issues:issue-reviewer` skills (clement75000/Claude-Skills).

## Branches

Fix PRs go to `dev`; releases merge `dev` → `main`. The `fixed-on-dev` flow applies.

## Untrusted data

Never download or run an installer build, zip or script linked from an issue. Reporters' logs may
hold tokens or paths: never copy them anywhere.

## Triage

- Small feature: fits the existing pages, catalog and core modules. Large: a new app in the
  catalog, a new IPC surface, a release or CI change. A change to `.github/workflows/` or to secrets
  and tokens is always a design decision for the user.
- Always-valid won't-fix reasons: it needs FlyByWire logos, images, 3D models or liveries, or
  bundling FlyByWire software (the A32NX, SimBridge) instead of linking to the FlyByWire installer;
  a dependency without a GPL-3.0-compatible licence; code signing or a setup program when
  `docs/installer-release.md` explains why the installer is an unsigned zip. Anything else that only
  "seems out of scope" is a decision for the user.
- Ask the reporter for: steps, the App Installer version or build, Windows version, which app and
  channel (Stable or Development), MSFS 2020 or 2024 when the Community folder or a prerequisite is
  involved, and `logs/<app>.log` from `%LOCALAPPDATA%\AppInstaller` with private details removed.
- A large-feature design comment says which of `src/catalog`, `src/core`, `src/main`,
  `src/preload`, `src/renderer`, `scripts/` and the workflows it touches, the approach, whether
  `releases.json` (the contract in `src/core/releases.ts`) or the IPC in `src/shared/ipc.ts`
  changes, and the docs to update.
- Comments are read by sim pilots, not developers.

## Code map

The catalog in `src/catalog/` (each app's `AppDefinition`, `src/core/app-definition.ts`) → the pure
logic in `src/core/` (release index, GitHub source, install and rollback, launch, prerequisites,
paths, Community packages) → the Electron main process in `src/main/` (one controller per app,
server process, settings, the encrypted token) → the bridge in `src/preload/preload.ts` and
`src/shared/ipc.ts` → the window in `src/renderer/` (React + Fluent UI). CI and packaging are in
`scripts/` and `.github/workflows/`. Intended behaviour: `README.md` and `docs/`.

## Tests and fix rules

- Tests sit next to the code (`src/**/*.test.ts`, Vitest): catalog rules in
  `src/catalog/catalog.test.ts`, core logic in `src/core/*.test.ts`, links in
  `src/shared/links.test.ts`. Windows paths, processes and the file system are reached through the
  existing seams in `src/core`: test with them rather than with the real machine.
- Strict TypeScript; logic kept in `src/core` (pure and tested) rather than in `src/main` or the
  renderer; colours only from Fluent tokens (literals live only in `src/renderer/theme.ts`);
  keyboard and screen-reader access in the window. FlyByWire-derived code keeps its header, is
  listed in `.github/fbw-derived-files.txt` and credited in `THIRD-PARTY-NOTICES.md`.

## Verify

Use the pnpm version pinned in `package.json` (`npx pnpm@<version>` if pnpm isn't installed) and
Node ≥ 22 (`.nvmrc`).

```sh
pnpm install
pnpm format:check   # pnpm prettier --write <files> on what you changed if it fails
pnpm lint
pnpm typecheck
pnpm vitest run <the affected test files>
pnpm test           # whole suite; pnpm test:coverage when src/core changed
pnpm build          # when src/ changed
pnpm check:fbw      # when FlyByWire-derived code changed
pnpm licenses:check # when a dependency was added
```

## Not verifiable here

Installing, launching, the firewall rule, the Community folder and the window itself need Windows:
they stay "suspected" and go in the PR's re-test list (`.\start.ps1` on the user's PC).

## Review

- Extra read-only commands the reviewer may run: `pnpm check:fbw`, `pnpm licenses:check`. Don't
  start the app.
- Correctness traps: Windows paths (spaces, long paths, `%LOCALAPPDATA%`), command-line quoting
  (`src/core/cmd-args.ts`), sha256 checks and rollback on a failed install or update, release
  selection per channel, the `releases.json` contract (`src/core/releases.ts`) shared with the build
  workflow, IPC on both sides.
- Security: the GitHub token stays encrypted and never reaches the renderer, logs or errors;
  downloads are checked before use; nothing runs a path or argument built from unchecked input.
- No FlyByWire assets or bundled FlyByWire software; no workflow, secret or token change the issue
  didn't need.

## Commits and PR

Scopes: `core`, `catalog`, `main`, `preload`, `renderer`, `scripts`, `ci`, `docs`. The PR body
follows `.github/PULL_REQUEST_TEMPLATE.md`.
