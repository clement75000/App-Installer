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
3. The installer (Electron, planned) reads `releases.json`, downloads the build, checks its sha256, installs it under `%LOCALAPPDATA%\RemoteCockpit\versions\<version>` and runs it.

## Setup

- [Set up the app repository token](docs/app-repo-token.md), needed while Remote-Cockpit is private.
- [Automatic builds on push](docs/auto-build.md), opt-in and off by default.

## Development

Use Node 24 (see `.nvmrc`) and the pnpm version pinned in `package.json`.

```sh
pnpm install
pnpm lint && pnpm typecheck && pnpm test
```

Commits use Conventional Commits with a scope, for example `feat(core): …`.
