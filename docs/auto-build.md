# Automatic builds on push (opt-in)

By default, builds run only when you start **Build app** by hand. Remote-Cockpit can also ask for a build after every push to `main` or `dev`, through its workflow `.github/workflows/notify-installer.yml`. It does nothing until you turn it on. Shot-Director has the same workflow and the same settings. [secrets-and-tokens.md](secrets-and-tokens.md) lists them for every app.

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
