# Third-party notices

App Installer is free software, licensed under the [GNU General Public License v3.0](LICENSE) (GPL-3.0-only). Copyright © 2026 clement75000.

The full licence text of every npm package included in the installer is written to `dist/THIRD-PARTY-LICENSES.txt` by `pnpm build`, and ships next to `App Installer.exe` with this file and `LICENSE`. Electron's and Chromium's licences ship as `LICENSE.electron.txt` and `LICENSES.chromium.html`.

## Software it installs or works with (not included)

| Component                                                                      | Licence                 | How App Installer uses it                                                                                                              |
| ------------------------------------------------------------------------------ | ----------------------- | -------------------------------------------------------------------------------------------------------------------------------------- |
| [FlyByWire installer](https://github.com/flybywiresim/installer)               | GPL-3.0                 | Linked to, so the user installs the A32NX and SimBridge with it. App Installer's look is inspired by it; no code or assets are copied. |
| [FlyByWire A32NX](https://github.com/flybywiresim/aircraft)                    | GPL-3.0, CC BY-NC 4.0   | Detected in the Community folder. Not downloaded or redistributed.                                                                     |
| [FlyByWire SimBridge](https://github.com/flybywiresim/simbridge)               | GPL-3.0                 | Detected and started from the user's own install. Not downloaded or redistributed.                                                     |
| [MobiFlight WASM module](https://github.com/MobiFlight/MobiFlight-WASM-Module) | MIT                     | Downloaded on request from MobiFlight's own GitHub releases into the Community folder, unmodified.                                     |
| Microsoft Flight Simulator                                                     | Proprietary (Microsoft) | Its Community folder is detected. Not included.                                                                                        |

App Installer is not affiliated with or endorsed by FlyByWire Simulations, MobiFlight, Microsoft or Asobo Studio. Their names are used only to name the software it works with. FlyByWire logos and assets are not used.

## Included software

| Component                               | Licence                        | Notes                                                                                          |
| --------------------------------------- | ------------------------------ | ---------------------------------------------------------------------------------------------- |
| [Electron](https://www.electronjs.org)  | MIT (Chromium: BSD and others) | The installer's runtime. Licences ship as `LICENSE.electron.txt` and `LICENSES.chromium.html`. |
| npm packages (React, Fluent UI, zod, …) | MIT, ISC, BSD, Apache-2.0…     | Bundled into `dist/`. See `THIRD-PARTY-LICENSES.txt`.                                          |

## Apps it packages

Each app package built by [`scripts/package-app.ts`](scripts/package-app.ts) includes the app's own `LICENSE` and `THIRD-PARTY-NOTICES.md` (when the app has them), its production `node_modules` with their licence files, and a portable [Node.js](https://nodejs.org) with Node's `LICENSE` (MIT, with the licences of its bundled components).

## Rules for contributors

See "Licence and third-party code" in [CONTRIBUTING.md](CONTRIBUTING.md).
