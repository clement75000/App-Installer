# Set up an app repository token

The build workflow (`build-app.yml`) checks out each app's source repository. A public repository needs nothing: the workflow reads it with its own token. A private one needs a read-only token. **Each app has its own token and its own Actions secret**, named by `build.sourceTokenSecret` in its catalog entry ([src/catalog](../src/catalog/)).

Remote Cockpit is public, so it has no token and its catalog entry sets no `sourceTokenSecret`. The steps below are for a private app; they use `MY_APP_REPO_TOKEN` and `my-app` as the example. Once that app's repository is public, remove its `sourceTokenSecret` and delete both the token and the secret.

## 1. Create the token

1. Go to <https://github.com/settings/personal-access-tokens/new>. From any GitHub page: profile picture → **Settings** → **Developer settings** → **Personal access tokens** → **Fine-grained tokens** → **Generate new token**.
2. Fill in the form:

   | Field                             | Value                                                 |
   | --------------------------------- | ----------------------------------------------------- |
   | Token name                        | `App-Installer build`                                 |
   | Expiration                        | 90 days, or a custom date (see [Renewing](#renewing)) |
   | Resource owner                    | `clement75000`                                        |
   | Repository access                 | **Only select repositories** → **my-app**             |
   | Repository permissions → Contents | **Read-only**                                         |

   GitHub adds **Metadata: Read-only** on its own. Leave every other permission on **No access**.

3. Click **Generate token**, then copy it straight away. GitHub shows it only once.

## 2. Save it as a secret

Use either option.

**In the browser:** open <https://github.com/clement75000/App-Installer/settings/secrets/actions>, click **New repository secret**, then set:

- Name: `MY_APP_REPO_TOKEN`
- Secret: the token

**With the GitHub CLI:**

```sh
gh secret set MY_APP_REPO_TOKEN -R clement75000/App-Installer
```

The command asks for the value. Paste the token and press Enter.

Never commit the token or paste it into an issue, a chat or a log.

## 3. Check it

Run **Actions** → **Build app** → **Run workflow**. If the token is missing, expired or lacks access, the checkout step fails with `repository not found`.

## Renewing

When the token expires, open it from **Fine-grained tokens** and click **Regenerate token**. Then repeat step 2 with the new value. The secret name stays the same.
