# Give the installer access to the builds

While an app's builds are private, the installer needs a GitHub token to download them. **Each app has its own token**: each person who uses the installer creates one per app and saves it on that app's **Settings** page. It is used only for that app, and stored encrypted for their Windows account in `%LOCALAPPDATA%\AppInstaller\apps\<app>\github-token.bin`.

The token must have access to the repository where the app's builds are published (its `releases` in the catalog). Remote Cockpit's builds are published in **App-Installer**, not in Remote-Cockpit. The tokens used by the build workflow (see [app-repo-token.md](app-repo-token.md)) only have access to the apps' source repositories, so they will not work here.

Once the builds are public, the installer needs no token.

## 1. Create the token

Go to <https://github.com/settings/personal-access-tokens/new> and fill in:

| Field                             | Value                                                                                               |
| --------------------------------- | --------------------------------------------------------------------------------------------------- |
| Token name                        | `<app> downloads`, e.g. `Remote Cockpit downloads`                                                  |
| Expiration                        | your choice (see [When it expires](#when-it-expires))                                               |
| Resource owner                    | `clement75000`                                                                                      |
| Repository access                 | **Only select repositories** → the app's releases repository (**App-Installer** for Remote Cockpit) |
| Repository permissions → Contents | **Read-only**                                                                                       |

Leave every other permission on **No access**. Click **Generate token** and copy it. GitHub shows it only once.

The person must be able to see App-Installer themselves, as the owner or a collaborator. A token can never see more than its owner.

## 2. Save it in the installer

Open the installer, select the app in the sidebar, and go to its **Settings** tab → **GitHub access**. If a token is already saved, click **Remove token** first. Paste the new token and click **Save token**. The installer checks for updates straight away.

## Check a token

```sh
curl -s -o /dev/null -w "%{http_code}\n" \
  -H "Authorization: Bearer <token>" \
  https://api.github.com/repos/clement75000/App-Installer/releases/tags/index
```

| Result | Meaning                                                                 |
| ------ | ----------------------------------------------------------------------- |
| `200`  | The token works.                                                        |
| `401`  | The token is invalid or has expired.                                    |
| `403`  | The token has no **Contents: Read-only** permission.                    |
| `404`  | The token has no access to App-Installer (a different repo was picked). |

## What the installer's messages mean

| Message                                                                    | Fix                                                                          |
| -------------------------------------------------------------------------- | ---------------------------------------------------------------------------- |
| _Builds not found. … is private: add a GitHub token in the app's Settings_ | No token is saved. Follow steps 1 and 2.                                     |
| _The GitHub token is invalid or has expired_                               | Create a new token, or regenerate the old one, and save it again.            |
| _The GitHub token can't see …_                                             | The token was made for another repository. Edit it and select App-Installer. |
| _The GitHub token can't read …_                                            | Edit the token: set **Contents** to **Read-only**.                           |
| _GitHub limits how often it can be asked_                                  | Wait a few minutes and click **Check for updates**.                          |

## When it expires

Open the token from <https://github.com/settings/personal-access-tokens>, click **Regenerate token**, then save the new value in the installer (step 2).
