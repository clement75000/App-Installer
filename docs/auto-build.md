# Automatic builds on push (opt-in)

By default, builds run only when you start **Build app** by hand. Remote-Cockpit and Shot-Director can also ask for a build after every push to `main` (Stable) or `dev` (Dev). It does nothing until you turn it on. [secrets-and-tokens.md](secrets-and-tokens.md) lists the settings for every app.

## How it works

Both apps work the same way:

1. A push to `main` or `dev` runs the app's **CI**.
2. Once CI has passed, its `notify` job calls the reusable workflow `.github/workflows/notify-installer.yml`. A commit that fails CI is never built here.
3. That workflow sends a `repository_dispatch` of type `app-pushed` to this repository, with `client_payload`:

   | Field    | Value                                                                                   |
   | -------- | --------------------------------------------------------------------------------------- |
   | `app`    | The catalog id: `remote-cockpit` or `shot-director`                                     |
   | `branch` | `main` (Stable) or `dev` (Dev)                                                          |
   | `sha`    | The commit pushed                                                                       |
   | `tag`    | `prebuilt-release` apps only: the release holding the zip (`main-build` or `dev-build`) |

4. **Build app** builds that channel: Remote-Cockpit from its source, Shot-Director from the zip its own CI published (it needs the MSFS SDK, which this repository doesn't have).

Shot-Director's `vX.Y.Z` tags also notify, with `branch: main` and the tag: its public GitHub releases.

## Turn it on

### 1. Create the dispatch token

Go to <https://github.com/settings/personal-access-tokens/new> and fill in:

| Field                             | Value                                                      |
| --------------------------------- | ---------------------------------------------------------- |
| Token name                        | `INSTALLER_DISPATCH_TOKEN` (shared by every app)           |
| Expiration                        | 90 days, or a custom date                                  |
| Resource owner                    | `clement75000`                                             |
| Repository access                 | **Only select repositories** → **App-Installer**           |
| Repository permissions → Contents | **Read and write** (GitHub requires it to send a dispatch) |

Leave every other permission on **No access**. Click **Generate token** and copy it.

The token is stored in the app repositories (the same token in each one's `INSTALLER_DISPATCH_TOKEN` secret), not in App-Installer. See [secrets-and-tokens.md](secrets-and-tokens.md).

### 2. Configure Remote-Cockpit

In Remote-Cockpit, open **Settings** → **Secrets and variables** → **Actions**:

- **Secrets** tab → **New repository secret**: name `INSTALLER_DISPATCH_TOKEN`, value the token.
- **Variables** tab → **New repository variable**: name `INSTALLER_AUTOBUILD`, value `true`.
- Optional, on the **Variables** tab: `INSTALLER_AUTOBUILD_BRANCHES`, for example `dev` to build only Dev automatically. The default is `main,dev`.

With the GitHub CLI:

```sh
gh secret set INSTALLER_DISPATCH_TOKEN -R clement75000/Remote-Cockpit
gh variable set INSTALLER_AUTOBUILD -R clement75000/Remote-Cockpit --body true
gh variable set INSTALLER_AUTOBUILD_BRANCHES -R clement75000/Remote-Cockpit --body dev   # optional
```

### 3. Check it

Push to `dev`. In Remote-Cockpit, the **Notify installer** run should say `Requested an installer build of dev`. In this repository, a **Build app** run starts with the event `repository_dispatch`.

If the variable is on but the secret is missing, the notify run ends with a warning and requests nothing.

## Turn it off

Set `INSTALLER_AUTOBUILD` to anything other than `true`, or delete it. The notify job is then skipped. You can also delete the secret and the token.
