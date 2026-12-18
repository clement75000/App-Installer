# Secrets, variables and tokens

Every secret, variable and personal access token used by App-Installer, Remote-Cockpit and Shot-Director: where each lives, what it does and what it is linked to. All three repositories are public, so the only token still needed is the one that lets an app ask App-Installer for a build.

## Naming convention

The same `notify-installer.yml` workflow is copied into each app's repository, so the secret and variables have the same names in every app. One token fills that secret everywhere, and it is named after the secret, so the two are easy to match:

| Thing                            | Convention                                                      | Example                                                 |
| -------------------------------- | --------------------------------------------------------------- | ------------------------------------------------------- |
| Secret                           | `<TARGET>_<ACTION>_TOKEN`: whom it talks to, and what it does   | `INSTALLER_DISPATCH_TOKEN`: dispatches to App-Installer |
| Variable                         | The secret's prefix, so they sort together on the settings page | `INSTALLER_AUTOBUILD`, `INSTALLER_AUTOBUILD_BRANCHES`   |
| Personal access token (its name) | The name of the secret it fills                                 | `INSTALLER_DISPATCH_TOKEN`                              |

Rules:

- **One shared dispatch token** for every app that sends builds to App-Installer. Its secret is set in each of those repositories (the tables below list them). Renewing the token means setting the secret again in all of them.
- **Give every token an expiry date.** When the dispatch token expires, every app's **Notify installer** job fails, and builds stop reaching App-Installer until the token is renewed.
- **Grant the least access:** one repository, and only the permission in the tables below.

## What each repository needs

### Remote-Cockpit (sends builds to App-Installer)

| Kind     | Name                           | Value                            | Description                                                                             |
| -------- | ------------------------------ | -------------------------------- | --------------------------------------------------------------------------------------- |
| Secret   | `INSTALLER_DISPATCH_TOKEN`     | Token `INSTALLER_DISPATCH_TOKEN` | Lets `notify-installer.yml` send a `repository_dispatch` to App-Installer after a push. |
| Variable | `INSTALLER_AUTOBUILD`          | `true`                           | Turns the notify job on. Anything else, or no variable, turns it off.                   |
| Variable | `INSTALLER_AUTOBUILD_BRANCHES` | `main,dev` (default)             | Optional: which branches ask for a build (`main` = Stable, `dev` = Dev).                |

### Shot-Director (sends builds to App-Installer)

| Kind     | Name                           | Value                            | Description                                                                                                                     |
| -------- | ------------------------------ | -------------------------------- | ------------------------------------------------------------------------------------------------------------------------------- |
| Secret   | `INSTALLER_DISPATCH_TOKEN`     | Token `INSTALLER_DISPATCH_TOKEN` | Lets `notify-installer.yml` ask App-Installer to mirror the release it just published (`main-build`, `dev-build`, or `vX.Y.Z`). |
| Variable | `INSTALLER_AUTOBUILD`          | `true`                           | Turns the notify job on.                                                                                                        |
| Variable | `INSTALLER_AUTOBUILD_BRANCHES` | `main,dev` (default)             | Optional, as for Remote-Cockpit.                                                                                                |

### App-Installer (builds and publishes)

Nothing. The build workflow reads the public app repositories, and publishes in this repository, with its own `GITHUB_TOKEN`.

## Personal access tokens

All are fine-grained tokens (<https://github.com/settings/personal-access-tokens>), owned by `clement75000`.

| Token name                 | Repository access | Permission               | Stored as                                                                | Status |
| -------------------------- | ----------------- | ------------------------ | ------------------------------------------------------------------------ | ------ |
| `INSTALLER_DISPATCH_TOKEN` | App-Installer     | Contents: Read and write | Secret `INSTALLER_DISPATCH_TOKEN` in Remote-Cockpit and in Shot-Director | Needed |

GitHub requires **Contents: Read and write** to send a `repository_dispatch`; leave every other permission on **No access**.

### No longer needed

Delete these, and their secrets, once nothing uses them:

| What                                                           | Was for                                                                                                          | Why it's no longer needed                                                                                  |
| -------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------- |
| App-Installer secret `SHOT_DIRECTOR_READ_TOKEN`, and its token | Downloading Shot-Director's releases while that repository was private                                           | Shot-Director is public: the build workflow downloads with its own token (since #47).                      |
| `APP_REPO_TOKEN` and its token                                 | Checking out Remote-Cockpit while it was private                                                                 | Remote-Cockpit is public (since 2026-12-01).                                                               |
| A user's installer token (`App Installer (downloads)`)         | Letting the installer download builds while App-Installer was private ([installer-token.md](installer-token.md)) | App-Installer is public: the installer downloads without a token and hides its **GitHub access** settings. |

## Create or renew the dispatch token

1. Go to <https://github.com/settings/personal-access-tokens/new> (to renew, open the token and click **Regenerate token** instead):

   | Field                             | Value                                            |
   | --------------------------------- | ------------------------------------------------ |
   | Token name                        | `INSTALLER_DISPATCH_TOKEN`                       |
   | Expiration                        | A date you'll remember to renew (1 year at most) |
   | Resource owner                    | `clement75000`                                   |
   | Repository access                 | **Only select repositories** → **App-Installer** |
   | Repository permissions → Contents | **Read and write**                               |

2. Copy the token, then set the secret in every app repository that sends builds. `gh` asks for the value once per repository, so the token never lands in your shell history:

   ```sh
   for app in Remote-Cockpit Shot-Director; do
     gh secret set INSTALLER_DISPATCH_TOKEN -R "clement75000/$app"   # paste the token when asked
   done
   ```

3. For an app that doesn't send builds yet, also turn it on:

   ```sh
   gh variable set INSTALLER_AUTOBUILD -R clement75000/<App> --body true
   ```

   A new app also goes into the loop above, and into the tables on this page.

4. Check it: push to `dev`, or re-run an app's latest CI run. In the app, the **notify** job logs `Requested an installer build of dev`. In App-Installer, a **Build app** run starts with the event `repository_dispatch`.

To turn automatic builds off for one app, set its `INSTALLER_AUTOBUILD` to anything other than `true` ([auto-build.md](auto-build.md)).
