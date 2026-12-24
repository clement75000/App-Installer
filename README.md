# App Installer

A Windows installer and updater for apps published on GitHub, in the style of the FlyByWire installer. It offers every app in its built-in [catalog](src/catalog/index.ts): [Remote Cockpit](https://github.com/clement75000/Remote-Cockpit), a local server, and Shot Director, an MSFS add-on it copies into the Community folder.

For each app, the installer lets you:

- install the **Stable** or the **Development** build, update it (with the list of pull requests the update brings, still there once it is installed), and go back to the previous version
- check and fix the app's prerequisites (for Remote Cockpit: the MSFS Community folder, the MobiFlight WASM module, SimBridge, the A32NX and the firewall rule)
- start and stop the app, and show its address, a QR code and the pairing code for a tablet
- for an MSFS add-on, copy it into the MSFS Community folder, and show which version is there
- uninstall it: its builds, its firewall rule and, if you choose, its data (paired devices, caches); an add-on is removed from the Community folder

The installer also keeps itself up to date: new versions install when you close it. You can turn that off in **Installer settings**.

## How it works

1. **Catalog.** [`src/catalog/`](src/catalog/) describes each app ([`AppDefinition`](src/core/app-definition.ts)): its source repository and branches, how CI packages it, where its builds are published, how to launch it and which prerequisites apply. The installer and CI both read it.
2. **Build.** [`build-app.yml`](.github/workflows/build-app.yml) checks out an app's repository at the channel's branch, builds it, and packages it into a zip with a portable Node ([`scripts/package-app.ts`](scripts/package-app.ts)). For an MSFS add-on built by its own CI, it downloads the zip of the add-on's release instead, checks it and republishes it. It runs only when started by hand (pick an app, or `all`, and a channel), or when an app repository's opt-in trigger fires. Each build becomes a release `<tagPrefix><channel>-<commit count>-<sha>`; only the newest per channel is kept.
3. **Index.** Each app's builds are listed in its `releases.json`, an asset of its index release. The schema in [src/core/releases.ts](src/core/releases.ts) is the contract between the build workflow and the installer.
4. **Install.** The installer reads `releases.json`, downloads the build, checks its sha256, installs it under `%LOCALAPPDATA%\AppInstaller\apps\<app>\versions\<version>` and runs it.

To add an app, see [docs/adding-an-app.md](docs/adding-an-app.md).

## Setup

- [Secrets, variables and tokens](docs/secrets-and-tokens.md): what each repository needs, and how tokens are named.
- [Give the installer access to the builds](docs/installer-token.md): only needed if an app's builds are published in a private repository.
- [Build an app by hand](docs/manual-build.md): the inputs of **Build app** and what a run publishes.
- [Automatic builds on push](docs/auto-build.md), opt-in and off by default.

## Contributing

Issues and pull requests are welcome. Before you open a pull request:

- Branch from `dev` and set the PR's base to **`dev`**, not `main` (GitHub suggests `main`). `main` only receives releases from `dev`.
- Write commit messages as [Conventional Commits](https://www.conventionalcommits.org) with a scope, for example `fix(catalog): …`.
- Make sure `pnpm lint`, `pnpm typecheck` and `pnpm test` pass (see [Development](#development)). CI runs them, and a PR can't be merged until they pass.
- Update the docs if behaviour changes.
- Give any new dependency a GPL-3.0-compatible licence (`pnpm licenses:check`). Never bundle FlyByWire software, logos or liveries.

The licence rules for contributions are in [CONTRIBUTING.md](CONTRIBUTING.md).

**Found a security problem?** Don't open an issue: report it privately as described in [SECURITY.md](SECURITY.md).

## Support

App Installer is free, with no paid version. If you'd like to support it, there's a Ko-fi link on the About page.

## License

App Installer is free software under the [GNU GPL v3.0](LICENSE). Third-party components and credits are listed in [THIRD-PARTY-NOTICES.md](THIRD-PARTY-NOTICES.md).

## Development

Use Node 24 (see `.nvmrc`) and the pnpm version pinned in `package.json`.

```sh
pnpm install
node node_modules/electron/install.js   # once: downloads the Electron binary
pnpm lint && pnpm typecheck && pnpm test
pnpm start                              # build and open the installer window
pnpm dist                               # release/app-installer-<version>-win-x64.zip (or use the Build installer workflow)
node scripts/package-app.ts --app remote-cockpit --source <built checkout> --channel stable
```

On Windows, `.\start.ps1` does the install and Electron download steps when they are missing, then runs `pnpm start`.

Layout:

- `src/catalog/`: the apps the installer offers
- `src/core/`: pure, tested logic (app definition, release index, download source, install/rollback, launch, settings and paths, prerequisite checks, the MobiFlight install)
- `src/main/`: Electron main process (one controller per app, server process, settings and the encrypted GitHub token)
- `src/preload/`: the `window.installer` bridge
- `src/renderer/`: the window (React + Fluent UI). Colours come from Fluent tokens; literals live only in `src/renderer/theme.ts`.
- `scripts/`: packaging, the CI plan and the index update

The installer keeps everything in `%LOCALAPPDATA%\AppInstaller`:

- `apps/<app>/versions/` (current and previous build) and `apps/<app>/install.json`
- `apps/<app>/data/` (the app's own data; for Remote Cockpit, the pairings)
- `updates/` (a new version of the installer, waiting to be installed)
- `logs/<app>.log`, `settings.json` and the encrypted GitHub token (`github-token.bin`)

The installer's name and data folder are set in [src/main/product.ts](src/main/product.ts), `package.json` (`productName`) and `electron-builder.yml`.

The installer ships as a zip, not a setup. It is not code-signed, and Smart App Control only lets it run because `App Installer.exe` is Electron's own `electron.exe`, unmodified (see `electron-builder.yml`; the release workflow checks it). Users unzip it anywhere and run `App Installer.exe`, which adds itself to the Start menu on first launch.

Every push to `main` publishes a new installer version, and installed copies update to it. See [docs/installer-release.md](docs/installer-release.md) for why it is a zip, how versions are numbered and how the installer updates itself.

Commits use Conventional Commits with a scope, for example `feat(core): …`.
