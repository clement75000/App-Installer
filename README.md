# Remote Cockpit Installer

Installer and updater for [Remote Cockpit](https://github.com/clement75000/Remote-Cockpit), in the style of the FlyByWire installer.

The installer lets you:

- install the **Stable** build (Remote Cockpit `main`) or the **Development** build (`dev`)
- check and fix prerequisites: the MSFS Community folder, the MobiFlight WASM module, SimBridge and the firewall rule
- start and stop Remote Cockpit, and show the address and QR code for the tablet

This repository is private for now.

## How it works

1. [`build-app.yml`](.github/workflows/build-app.yml) checks out Remote Cockpit at `main` or `dev`, builds it, and packages the server, the web app and a portable Node into a zip. It runs only when started by hand, or when Remote Cockpit's optional trigger fires (off by default). Each build becomes a release `app-<channel>-<commit count>-<sha>`; the newest 5 per channel are kept. Locally: `node scripts/package-app.ts --app <built Remote-Cockpit checkout> --channel stable`.
2. The builds are listed in `releases.json`, an asset of the `index` release. Its schema in [src/core/releases.ts](src/core/releases.ts) is the only contract between the build workflow and the installer.
3. The installer (Electron, in `src/`) reads `releases.json`, downloads the build, checks its sha256, installs it under `%LOCALAPPDATA%\RemoteCockpit\versions\<version>` and runs it.

## Setup

- [Set up the app repository token](docs/app-repo-token.md), needed while Remote-Cockpit is private.
- [Give the installer access to the builds](docs/installer-token.md): the token each user saves in the installer while the builds are private.
- [Automatic builds on push](docs/auto-build.md), opt-in and off by default.

## Development

Use Node 24 (see `.nvmrc`) and the pnpm version pinned in `package.json`.

```sh
pnpm install
node node_modules/electron/install.js   # once: downloads the Electron binary
pnpm lint && pnpm typecheck && pnpm test
pnpm start                              # build and open the installer window
pnpm dist                               # setup + portable exe in release/ (or use the Build installer workflow)
```

Layout:

- `src/core/`: pure, tested logic (release index, download source, install/rollback, launch settings, prerequisite checks and the MobiFlight install)
- `src/main/`: Electron main process (controller, server process, settings and encrypted token)
- `src/preload/`: the `window.installer` bridge
- `src/renderer/`: the window (React + Fluent UI). Colours come from Fluent tokens; literals live only in `src/renderer/theme.ts`.

The installer keeps everything in `%LOCALAPPDATA%\RemoteCockpit`: `versions/` (current and previous build), `data/` (the server's data, including pairings), `logs/`, `settings.json` and the encrypted GitHub token.

To release the installer, bump `version` in `package.json` and push a tag `installer-v<version>`.

Commits use Conventional Commits with a scope, for example `feat(core): …`.
