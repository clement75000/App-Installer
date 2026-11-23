# Adding an app

The installer offers the apps listed in [src/catalog/index.ts](../src/catalog/index.ts). Each one is an [`AppDefinition`](../src/core/app-definition.ts). Both the installer and the build workflow read it, so an app is defined in one place.

## What an app needs today

The installer supports one kind of app: a **local web server run with Node**, packaged from a **pnpm workspace** (`pnpm-node-server`). For that, the app's repository must:

- build with `pnpm install --frozen-lockfile` then `pnpm build` at its root
- have a workspace package for the server, deployable with `pnpm --filter <package> deploy --prod`
- produce a server entry file (its `serverBundle`, for example `apps/api/dist/main.js`) and, optionally, a static web app folder with an `index.html` (`webDist`)
- pin a Node major in a file (`nodeVersionFile`, usually `.nvmrc`)
- take its settings from environment variables (port, host, data folder…), and answer `2xx` on a health URL once it is ready

Another kind of app (a desktop .exe, an MSFS package copied into Community…) needs a new `launch` and `packaging` kind first: add it to `src/core/app-definition.ts`, then handle it in `scripts/package-app.ts` and `src/core/launch.ts`.

## Steps

1. **Write the definition** next to [remote-cockpit.ts](../src/catalog/remote-cockpit.ts), for example `src/catalog/my-app.ts`:

   | Field                                                 | What to set                                                                                                                                                                                                                                                          |
   | ----------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
   | `id`                                                  | Lowercase letters, digits and dashes. Used for folders (`apps/<id>`) and settings. Never change it once released.                                                                                                                                                    |
   | `name`, `description`                                 | Shown in the installer.                                                                                                                                                                                                                                              |
   | `releases`                                            | Where builds are published. In this repository, use a new `indexTag` (for example `my-app-index`) and `tagPrefix` (`my-app-`). No prefix may start with another app's prefix.                                                                                        |
   | `build.repo`, `build.branches`                        | Source repository and the branch for each channel.                                                                                                                                                                                                                   |
   | `build.packaging`                                     | `serverPackage`, `serverBundle`, `webDist`, `nodeVersionFile`, and what to remove from the deployed server.                                                                                                                                                          |
   | `launch`                                              | Paths inside the package (`node/node.exe`, `server/…`), the default port (not used by another app), the health path, and `env()`, which turns the port, LAN setting and data folder into the app's environment variables. Add `pairingCode()` if the app prints one. |
   | `build.sourceTokenSecret`, `build.publishTokenSecret` | Names of this app's own Actions secrets (steps 3 and 4).                                                                                                                                                                                                             |
   | `prerequisites`                                       | Any of `community`, `mobiflight`, `simbridge`, `a32nx`, `firewall`.                                                                                                                                                                                                  |
   | `access`                                              | `{ kind: 'github-token' }` (the only kind today; see [licensing.md](licensing.md)).                                                                                                                                                                                  |
   | `firewallRule`                                        | The Windows Firewall rule name (usually the app's name).                                                                                                                                                                                                             |

2. **List it** in `APPS` in `src/catalog/index.ts`. `pnpm test` checks that ids, ports and release tags are unique.
3. **Give CI access** if the app's repository is private: create a token for that repository only and save it as the Actions secret named by `build.sourceTokenSecret` (for example `MY_APP_REPO_TOKEN`; see [app-repo-token.md](app-repo-token.md)). Each app has its own secret; the tests reject a secret name used twice.
4. **Publishing elsewhere.** To publish builds in another repository than this one, set `build.publishTokenSecret` (for example `MY_APP_RELEASES_TOKEN`) and save that secret here: a token with **Contents: Read and write** on that repository only.
5. **Build it.** Go to **Actions** → **Build app** → **Run workflow**, enter the app's id and a channel.
6. **Release the installer** so users get the new catalog. Bump `version` in `package.json` and push the tag `installer-v<version>`. While the builds are private, users need a token that can read the repository they are published in (see [installer-token.md](installer-token.md)).
7. **Optional: build on push.** Copy Remote Cockpit's `.github/workflows/notify-installer.yml` into the app's repository, and add `"app": "<id>"` to the `client_payload` it sends (see [auto-build.md](auto-build.md)).

## Try it locally

```sh
node scripts/ci-plan.ts --app my-app --channel both   # what CI would build
node scripts/package-app.ts --app my-app --source <built checkout> --channel stable
```

The second command writes the zip and `build-info.json` to `out/`. Unzip it into an empty folder and run `node\node.exe` with the app's entry and environment to check that it starts on its own.
