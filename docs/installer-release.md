# Releasing the installer (the zip)

The installer is published as a zip, `app-installer-<version>-win-x64.zip`. This page explains why it is a zip, when it is built and how.

## Why a zip

Windows **Smart App Control** blocks unsigned programs unless Microsoft already knows the exact file. The installer is not code-signed.

The installer runs on Electron. Electron's official `electron.exe` is used by thousands of apps, so Microsoft knows it and lets it run. The installer ships that official file, renamed to `App Installer.exe`, and changes nothing inside it. Any change, such as an icon, version info or a checksum, makes it an unknown file, and it gets blocked. This is what happened to the 0.2.0 setup and portable .exe files.

A setup program would itself be a new, unsigned, unknown .exe and would be blocked too, so the files ship in a zip instead.

What this costs:

- no setup wizard: users unzip the folder anywhere and run `App Installer.exe`. On first launch the installer adds an **App Installer** shortcut to the Start menu, and moves it if the folder moves ([src/main/shortcut.ts](../src/main/shortcut.ts))
- `App Installer.exe` shows Electron's icon and has no version info in its file properties
- updating the installer means replacing the folder. Apps, their data and settings stay in `%LOCALAPPDATA%\AppInstaller`.

Code signing would remove these limits and allow a normal setup again (see [Code signing](#code-signing)).

## When it is built

| Trigger                                                                | Result                                                                                                                   |
| ---------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------ |
| Push a tag `installer-v<version>` matching `version` in `package.json` | The **Build installer** workflow builds the zip and publishes it as a GitHub release. This is how a version is released. |
| **Actions** → **Build installer** → **Run workflow**                   | Builds the zip and keeps it as a workflow artifact for 14 days, for testing. Nothing is published.                       |
| `pnpm dist` on a PC                                                    | Writes the zip to `release\`.                                                                                            |

### Release a version

1. Bump `version` in `package.json` (for example `0.2.2`) and commit.
2. Push the matching tag:

   ```sh
   git tag installer-v0.2.2
   git push origin installer-v0.2.2
   ```

3. Wait for **Build installer** to finish, then check the release page.

The workflow refuses a tag that does not match `package.json`.

## How it is built

The workflow is [.github/workflows/installer.yml](../.github/workflows/installer.yml):

1. **Checks:** lint, typecheck and tests. For a tag, it also checks that the tag matches `package.json`.
2. **Compile:** `pnpm dist` runs [scripts/build.ts](../scripts/build.ts), which compiles the installer into `dist/`: the main process and preload with esbuild, and the window with Vite.
3. **Package:** `electron-builder` follows [electron-builder.yml](../electron-builder.yml):
   - it copies Electron's files and renames `electron.exe` to `App Installer.exe` **without modifying it** (`signAndEditExecutable: false`)
   - it puts the installer's code as plain files in `resources\app\` (`asar: false`). An asar archive would write its checksum into the .exe.
   - it zips the folder into `release\app-installer-<version>-win-x64.zip`.
4. **Safety check:** the workflow downloads Electron's official binary and compares its SHA-256 with `App Installer.exe`. If they differ, the build fails instead of publishing something Smart App Control would block.
5. **Publish (tags only):** it creates the GitHub release `installer-v<version>` with the zip and marks it as the latest release.

Never add an icon, version info, `asar` or a signing step to the Windows build without code signing: each one changes the .exe.

## Not the app zips

The apps the installer downloads also come as zips, for example `remote-cockpit-stable-…-win-x64.zip`. Those are built separately by **Build app** ([build-app.yml](../.github/workflows/build-app.yml)) from each app's repository. They contain the app's server, its web app and Node's own `node.exe`. That `node.exe` is signed by the OpenJS Foundation, so Smart App Control lets it run.

## Code signing

Code signing would let the installer go back to a normal setup .exe with its own icon:

- **Azure Trusted Signing:** about $10 a month, works in GitHub Actions without a certificate file. Microsoft has to verify your identity, and individual developers are only accepted in some countries.
- **A code-signing certificate** (Certum, SSL.com, Sectigo…): about $100–300 a year. The key lives on a hardware token or in a cloud signing service.

Once signed, set `signAndEditExecutable` back to `true`, add the signing configuration, and remove the hash check from the workflow.
