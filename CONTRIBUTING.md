# Contributing to App Installer

Setup and commands are in the [README](README.md#development).

## Licence and third-party code

App Installer is licensed under the [GPL-3.0](LICENSE); contributions are made under the same licence.

- **FlyByWire code** (GPL-3.0, for example from the FlyByWire installer) may be reused only if you keep its copyright and licence header, list the file in `.github/fbw-derived-files.txt` and credit the source in [THIRD-PARTY-NOTICES.md](THIRD-PARTY-NOTICES.md). `pnpm check:fbw` fails otherwise.
- **Never** add FlyByWire logos, images, 3D models or liveries, and never bundle or redistribute FlyByWire software (the A32NX, SimBridge): link to the FlyByWire installer instead.
- Third-party software the installer fetches for the user (such as the MobiFlight module) is downloaded from its publisher, unmodified, and credited in [THIRD-PARTY-NOTICES.md](THIRD-PARTY-NOTICES.md).
- **Dependencies** need a GPL-3.0-compatible licence. `pnpm licenses:check` lists any that is not on the allow-list in `scripts/compliance.mjs`. It checks every dependency, because the installer's runtime dependencies are bundled from `devDependencies`.

Both checks run in CI.
