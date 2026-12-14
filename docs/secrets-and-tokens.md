# Secrets, variables and tokens

Every secret, variable and personal access token used by App-Installer, Remote-Cockpit and Shot-Director: where each lives, what it does and what it is linked to. All three repositories are public, so the only token still needed is the one that lets an app ask App-Installer for a build.

## Naming convention

The same `notify-installer.yml` workflow is copied into each app's repository, so the secret and variables have the same names in every app. What tells them apart is the **token's name**, which says where its value is stored:

| Thing                            | Convention                                                      | Example                                                 |
| -------------------------------- | --------------------------------------------------------------- | ------------------------------------------------------- |
| Secret                           | `<TARGET>_<ACTION>_TOKEN`: whom it talks to, and what it does   | `INSTALLER_DISPATCH_TOKEN`: dispatches to App-Installer |
| Variable                         | The secret's prefix, so they sort together on the settings page | `INSTALLER_AUTOBUILD`, `INSTALLER_AUTOBUILD_BRANCHES`   |
| Personal access token (its name) | `<repository holding the secret> · <SECRET NAME>`               | `Shot-Director · INSTALLER_DISPATCH_TOKEN`              |

Rules:

- **One token per secret.** Never paste the same token into two repositories: deleting or renewing it then touches one place only.
- **Give every token an expiry date.** When a dispatch token expires, the app's **Notify installer** job fails, and its builds stop reaching App-Installer until the token is renewed.
- **Grant the least access:** one repository, and only the permission in the tables below.

## What each repository needs

### Remote-Cockpit (sends builds to App-Installer)

| Kind     | Name                           | Value                                             | Description                                                                             |
| -------- | ------------------------------ | ------------------------------------------------- | --------------------------------------------------------------------------------------- |
| Secret   | `INSTALLER_DISPATCH_TOKEN`     | Token `Remote-Cockpit · INSTALLER_DISPATCH_TOKEN` | Lets `notify-installer.yml` send a `repository_dispatch` to App-Installer after a push. |
| Variable | `INSTALLER_AUTOBUILD`          | `true`                                            | Turns the notify job on. Anything else, or no variable, turns it off.                   |
| Variable | `INSTALLER_AUTOBUILD_BRANCHES` | `main,dev` (default)                              | Optional: which branches ask for a build (`main` = Stable, `dev` = Dev).                |

### Shot-Director (sends builds to App-Installer)

| Kind     | Name                           | Value                                            | Description                                                                                                       |
| -------- | ------------------------------ | ------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------- |
| Secret   | `INSTALLER_DISPATCH_TOKEN`     | Token `Shot-Director · INSTALLER_DISPATCH_TOKEN` | Lets `notify-installer.yml` ask App-Installer to mirror the release it just published (`dev-build`, or `vX.Y.Z`). |
| Variable | `INSTALLER_AUTOBUILD`          | `true`                                           | Turns the notify job on.                                                                                          |
| Variable | `INSTALLER_AUTOBUILD_BRANCHES` | `main,dev` (default)                             | Optional, as for Remote-Cockpit.                                                                                  |

### App-Installer (builds and publishes)

Nothing. The build workflow reads the public app repositories, and publishes in this repository, with its own `GITHUB_TOKEN`.

## Personal access tokens

All are fine-grained tokens (<https://github.com/settings/personal-access-tokens>), owned by `clement75000`.

| Token name                                  | Repository access | Permission               | Stored as                                          | Status |
| ------------------------------------------- | ----------------- | ------------------------ | -------------------------------------------------- | ------ |
| `Remote-Cockpit · INSTALLER_DISPATCH_TOKEN` | App-Installer     | Contents: Read and write | Remote-Cockpit → secret `INSTALLER_DISPATCH_TOKEN` | Needed |
| `Shot-Director · INSTALLER_DISPATCH_TOKEN`  | App-Installer     | Contents: Read and write | Shot-Director → secret `INSTALLER_DISPATCH_TOKEN`  | Needed |

GitHub requires **Contents: Read and write** to send a `repository_dispatch`; leave every other permission on **No access**.

### No longer needed

Delete these, and their secrets, once nothing uses them:

| What                                                           | Was for                                                                                                          | Why it's no longer needed                                                                                  |
| -------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------- |
| App-Installer secret `SHOT_DIRECTOR_READ_TOKEN`, and its token | Downloading Shot-Director's releases while that repository was private                                           | Shot-Director is public: the build workflow downloads with its own token (since #47).                      |
| `APP_REPO_TOKEN` and its token                                 | Checking out Remote-Cockpit while it was private                                                                 | Remote-Cockpit is public (since 2026-12-01).                                                               |
| A user's installer token (`App Installer (downloads)`)         | Letting the installer download builds while App-Installer was private ([installer-token.md](installer-token.md)) | App-Installer is public: the installer downloads without a token and hides its **GitHub access** settings. |

## Set up an app's dispatch token

For an app repository `<App>` (Remote-Cockpit, Shot-Director, or a new one):

1. Go to <https://github.com/settings/personal-access-tokens/new>:

   | Field                             | Value                                            |
   | --------------------------------- | ------------------------------------------------ |
   | Token name                        | `<App> · INSTALLER_DISPATCH_TOKEN`               |
   | Expiration                        | A date you'll remember to renew (1 year at most) |
   | Resource owner                    | `clement75000`                                   |
   | Repository access                 | **Only select repositories** → **App-Installer** |
   | Repository permissions → Contents | **Read and write**                               |

2. Copy the token, then save it in `<App>` without it passing through anything else:

   ```sh
   gh secret set INSTALLER_DISPATCH_TOKEN -R clement75000/<App>    # paste the token when asked
   gh variable set INSTALLER_AUTOBUILD -R clement75000/<App> --body true
   ```

3. Check it: push to `dev`, or re-run its latest CI run. In `<App>`, the **notify** job logs `Requested an installer build of dev`. In App-Installer, a **Build app** run starts with the event `repository_dispatch`.

To renew a token, regenerate it on GitHub (the name stays), then run the `gh secret set` line again. To turn automatic builds off, set `INSTALLER_AUTOBUILD` to anything other than `true` ([auto-build.md](auto-build.md)).
