# Per-app access and licensing (planned)

Status: design note, nothing built yet. Each catalog entry has an `access` field ([src/core/app-definition.ts](../src/core/app-definition.ts)); today every app uses `github-token`.

## Today: `github-token`

The builds are GitHub releases in a private repository. One installer-wide GitHub token, saved in **Installer settings**, opens them (see [installer-token.md](installer-token.md)). Once the repository is public, no token is needed.

A GitHub token grants access to **repositories**, not to apps. Anyone who can download one app published in a repository can download every app published there. It controls who can reach the repository during the private phase; it does not decide who may install which app.

## Why the installer alone can't restrict apps

The installer runs on the user's PC: any check it makes can be read, patched or skipped, and a downloaded zip can be copied. Restricting an app needs:

1. **The server to decide who gets the build**, and
2. **the app to check its own license** when it starts.

## Planned: `license`

```text
User ── license key ──▶ Installer ── key + app id ──▶ License server
                                                         │  checks the key for this app
                         ◀── short-lived download URL ───┤  (store: Lemon Squeezy, Paddle,
                         ◀── signed license file ────────┘   Gumroad… or a service like Keygen)
Installer downloads the build from private storage (Cloudflare R2, S3) and installs it with the
license file. The app verifies the license signature with a public key built into it.
```

What this adds when it is built:

- **Catalog:** `access: { kind: 'license'; server: string; product: string }`.
- **CI:** builds of licensed apps are uploaded to private storage instead of public GitHub releases; `releases.json` stays the list of builds.
- **Installer:** a license key field per licensed app, a new download source next to `GithubReleaseSource` (the switch in `AppController.source()`), and license status on the app's page.
- **App:** a startup check of the signed license (expiry, app id, machine binding if wanted).
- **Server:** small, keeps the signing key; can be a serverless function in front of the store's license API.

Decisions to make first: the store or license service, offline grace period, number of machines per license, trials.
