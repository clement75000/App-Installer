# Set up an app repository token

The build workflow (`build-app.yml`) checks out each app's source repository. While a repository is private, the workflow needs a read-only token for it. **Each app has its own token and its own Actions secret**, named by `build.sourceTokenSecret` in its catalog entry ([src/catalog](../src/catalog/)).

For Remote Cockpit, the secret is `APP_REPO_TOKEN` and the token reads [Remote-Cockpit](https://github.com/clement75000/Remote-Cockpit). The steps below use it as the example; for another app, use its repository and its secret name.

Once Remote-Cockpit is public, the token is no longer needed. You can then delete both the token and the secret.

## 1. Create the token

1. Go to <https://github.com/settings/personal-access-tokens/new>. From any GitHub page: profile picture → **Settings** → **Developer settings** → **Personal access tokens** → **Fine-grained tokens** → **Generate new token**.
2. Fill in the form:

   | Field                             | Value                                                 |
   | --------------------------------- | ----------------------------------------------------- |
   | Token name                        | `App-Installer build`                                 |
   | Expiration                        | 90 days, or a custom date (see [Renewing](#renewing)) |
   | Resource owner                    | `clement75000`                                        |
   | Repository access                 | **Only select repositories** → **Remote-Cockpit**     |
   | Repository permissions → Contents | **Read-only**                                         |

   GitHub adds **Metadata: Read-only** on its own. Leave every other permission on **No access**.

3. Click **Generate token**, then copy it straight away. GitHub shows it only once.

## 2. Save it as a secret

Use either option.

**In the browser:** open <https://github.com/clement75000/App-Installer/settings/secrets/actions>, click **New repository secret**, then set:

- Name: `APP_REPO_TOKEN`
- Secret: the token

**With the GitHub CLI:**

```sh
gh secret set APP_REPO_TOKEN -R clement75000/App-Installer
```

The command asks for the value. Paste the token and press Enter.

Never commit the token or paste it into an issue, a chat or a log.

## 3. Check it

Run **Actions** → **Build app** → **Run workflow**. If the token is missing, expired or lacks access, the checkout step fails with `repository not found`.

## Renewing

When the token expires, open it from **Fine-grained tokens** and click **Regenerate token**. Then repeat step 2 with the new value. The secret name stays the same.
