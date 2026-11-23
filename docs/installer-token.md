# Give the installer access to the builds

While the builds are private, the installer needs a GitHub token to download them. Each person who uses the installer creates their own token and saves it in the installer. It is stored encrypted for their Windows account, in `%LOCALAPPDATA%\RemoteCockpit\github-token.bin`.

The builds are published in **Remote-Cockpit-Installer**, not in Remote-Cockpit, so the token must have access to that repository. The `APP_REPO_TOKEN` used by the build workflow (see [app-repo-token.md](app-repo-token.md)) only has access to Remote-Cockpit, so it will not work here.

Once the builds are public, the installer needs no token.

## 1. Create the token

Go to <https://github.com/settings/personal-access-tokens/new> and fill in:

| Field                             | Value                                                       |
| --------------------------------- | ----------------------------------------------------------- |
| Token name                        | `Remote Cockpit installer (downloads)`                      |
| Expiration                        | your choice (see [When it expires](#when-it-expires))       |
| Resource owner                    | `clement75000`                                              |
| Repository access                 | **Only select repositories** → **Remote-Cockpit-Installer** |
| Repository permissions → Contents | **Read-only**                                               |

Leave every other permission on **No access**. Click **Generate token** and copy it. GitHub shows it only once.

The person must be able to see Remote-Cockpit-Installer themselves, as the owner or a collaborator. A token can never see more than its owner.

## 2. Save it in the installer

Open the installer and go to **Settings** → **GitHub access**. If a token is already saved, click **Remove token** first. Paste the new token and click **Save token**. The installer checks for updates straight away.

## Check a token

```sh
curl -s -o /dev/null -w "%{http_code}\n" \
  -H "Authorization: Bearer <token>" \
  https://api.github.com/repos/clement75000/Remote-Cockpit-Installer/releases/tags/index
```

| Result | Meaning                                                                            |
| ------ | ---------------------------------------------------------------------------------- |
| `200`  | The token works.                                                                   |
| `401`  | The token is invalid or has expired.                                               |
| `403`  | The token has no **Contents: Read-only** permission.                               |
| `404`  | The token has no access to Remote-Cockpit-Installer (a different repo was picked). |

## What the installer's messages mean

| Message                                              | Fix                                                                                     |
| ---------------------------------------------------- | --------------------------------------------------------------------------------------- |
| _Builds not found. … is private: add a GitHub token_ | No token is saved. Follow steps 1 and 2.                                                |
| _The GitHub token is invalid or has expired_         | Create a new token, or regenerate the old one, and save it again.                       |
| _The GitHub token can't see …_                       | The token was made for another repository. Edit it and select Remote-Cockpit-Installer. |
| _The GitHub token can't read …_                      | Edit the token: set **Contents** to **Read-only**.                                      |
| _GitHub limits how often it can be asked_            | Wait a few minutes and click **Check for updates**.                                     |

## When it expires

Open the token from <https://github.com/settings/personal-access-tokens>, click **Regenerate token**, then save the new value in the installer (step 2).
