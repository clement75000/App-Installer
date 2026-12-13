# Adding an app

The installer offers the apps listed in [src/catalog/index.ts](../src/catalog/index.ts). Each one is an [`AppDefinition`](../src/core/app-definition.ts). Both the installer and the build workflow read it, so an app is defined in one place.

## What an app needs today

The installer supports two kinds of app:

- **A local web server run with Node** (`launch.kind: 'node-server'`), packaged from a pnpm workspace (`packaging.kind: 'pnpm-node-server'`). Example: [remote-cockpit.ts](../src/catalog/remote-cockpit.ts).
- **An MSFS add-on** (`launch.kind: 'msfs-community'`), built by its own CI and mirrored from its releases (`packaging.kind: 'prebuilt-release'`). Example: [shot-director.ts](../src/catalog/shot-director.ts). See [MSFS add-ons](#msfs-add-ons-prebuilt-release).

### Node servers (`pnpm-node-server`)

The app's repository must:

- build with `pnpm install --frozen-lockfile` then `pnpm build` at its root
- have a workspace package for the server, deployable with `pnpm --filter <package> deploy --prod`
- produce a server entry file (its `serverBundle`, for example `apps/api/dist/main.js`) and, optionally, a static web app folder with an `index.html` (`webDist`)
- pin a Node major in a file (`nodeVersionFile`, usually `.nvmrc`)
- take its settings from environment variables (port, host, data folder…), and answer `2xx` on a health URL once it is ready

### MSFS add-ons (`prebuilt-release`)

The add-on's own CI builds the Community package, so the installer needs neither the MSFS SDK nor the add-on's source, and the add-on's repository can stay private. Its repository must:

- publish a release asset matching `assetPattern`, a zip whose only root folder is the package (`packageFolder`, with its MSFS `manifest.json`), named so that the `*` of the pattern is the version (e.g. `shot-director-0.2.0.zip`);
- publish Stable builds as its **latest release**, and Dev builds as a release with a fixed tag (`releaseTags.dev`, e.g. a rolling `dev-build` prerelease);
- give this repository a token that can read its releases. Create a fine-grained token on the add-on's repository with **Contents: Read-only**, save it here as the Actions secret named in `tokenSecret`, and name that secret in the download step of `build-app.yml` (`matrix.app == '<id>' && secrets.<NAME>`). `pnpm test` checks that line exists.

The build job downloads the zip, checks it holds only the package, adds the installer's `manifest.json` next to it and publishes it as `<tagPrefix><channel>-<commit count>-<short sha>`, the commit the release points at, like a server build (e.g. `shot-director-dev-65-f0ca9a4`). The app's own version (`assetVersion`, e.g. `0.2.0`) is kept in the build's `manifest.json` as `appVersion`. On the user's PC, the installer installs the build like any other, then copies the package folder into the MSFS Community folder in use. Rollback copies the previous version back, and uninstalling removes the folder. The Community folder is the one chosen in the installer, otherwise the first MSFS install found.

Any other kind of app (a desktop .exe…) needs a new `launch` and `packaging` kind first: add it to `src/core/app-definition.ts`, then handle it in `scripts/package-app.ts`, `.github/workflows/build-app.yml` and `src/main/app-controller.ts`.

## Steps

1. **Write the definition** next to [remote-cockpit.ts](../src/catalog/remote-cockpit.ts), for example `src/catalog/my-app.ts`:

   | Field                          | What to set                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
   | ------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
   | `id`                           | Lowercase letters, digits and dashes. Used for folders (`apps/<id>`) and settings. Never change it once released.                                                                                                                                                                                                                                                                                                                                                                                                                                   |
   | `name`, `description`          | Shown in the installer.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
   | `releases`                     | Where builds are published. In this repository, use a new `indexTag` (for example `my-app-index`) and `tagPrefix` (`my-app-`). No prefix may start with another app's prefix.                                                                                                                                                                                                                                                                                                                                                                       |
   | `build.repo`, `build.branches` | Source repository and the branch for each channel.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
   | `build.packaging`              | Servers: `serverPackage`, `serverBundle`, `webDist`, `nodeVersionFile`, and what to remove from the deployed server. Add-ons: `assetPattern`, `assetVersion`, `releaseTags`, `packageFolder`, `tokenSecret`.                                                                                                                                                                                                                                                                                                                                        |
   | `launch`                       | Servers: paths inside the package (`node/node.exe`, `server/…`), the default port (not used by another app), the health path, and `env()`, which turns the port, LAN setting and data folder into the app's environment variables. Add `pairingCode()` if the app prints one. Add-ons: `{ kind: 'msfs-community', packageFolder }`, plus `workFolder: { inbox, extensions, noun }` when the add-on's WASM module imports files from its work folder: the Home page then offers **Import file…** (copies them into the inbox) and **Open … folder**. |
   | `prerequisites`                | Any of `community`, `mobiflight`, `simbridge`, `a32nx`, `firewall`.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
   | `firewallRule`                 | Servers reachable from the network: the Windows Firewall rule name (usually the app's name). Leave it out otherwise.                                                                                                                                                                                                                                                                                                                                                                                                                                |

2. **List it** in `APPS` in `src/catalog/index.ts`. `pnpm test` checks that ids, ports and release tags are unique.
3. **A server app's repository must be public.** The build workflow checks it out with its own token, which can read any public repository and no private one. (Add-ons are downloaded with their own read token instead, see above.)
4. **Builds are published in this repository.** The build workflow publishes with its own token, which can't write anywhere else, and `pnpm test` checks that every app's `releases` points here.
5. **Build it.** Go to **Actions** → **Build app** → **Run workflow**, enter the app's id and a channel.
6. **Release the installer** so users get the new catalog. Bump `version` in `package.json` and push the tag `installer-v<version>`. While the builds are private, users need a token that can read the repository they are published in (see [installer-token.md](installer-token.md)).
7. **Optional: build on push.** Copy Remote Cockpit's `.github/workflows/notify-installer.yml` into the app's repository, and add `"app": "<id>"` to the `client_payload` it sends (see [auto-build.md](auto-build.md)). Add-ons send it after publishing a release, with `"tag": "<release tag>"` so the build mirrors exactly that release (Shot Director's `notify-installer.yml` does).

## Try it locally

```sh
node scripts/ci-plan.ts --app my-app --channel both   # what CI would build
node scripts/package-app.ts --app my-app --source <built checkout> --channel stable
node scripts/package-app.ts --app my-addon --asset <downloaded zip> --commit <full sha> --channel dev
```

The second command writes the zip and `build-info.json` to `out/`. Unzip it into an empty folder and run `node\node.exe` with the app's entry and environment to check that it starts on its own.
