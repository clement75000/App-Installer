# Building an app by hand

**Build app** ([build-app.yml](../.github/workflows/build-app.yml)) builds catalog apps and publishes each build as a release. By default it runs only when you start it. To have an app's pushes start it, see [auto-build.md](auto-build.md).

## Start a run

In this repository, open **Actions** → **Build app** → **Run workflow**, fill in the inputs and click **Run workflow**. Or, from a terminal:

```bash
gh workflow run build-app.yml -f app=remote-cockpit -f channel=both
```

Leave **Use workflow from** on `main`. The app's own source is checked out separately, from the branch its catalog entry gives for each channel.

## Inputs

| Input     | Default          | What it does                                                                                                                                 |
| --------- | ---------------- | -------------------------------------------------------------------------------------------------------------------------------------------- |
| `app`     | `remote-cockpit` | An app id from [src/catalog](../src/catalog/), or `all` to build every app. An unknown id fails the run.                                     |
| `channel` | `stable`         | `stable`, `dev`, or `both`. Each channel builds from its branch in the app's `build.branches`.                                               |
| `force`   | off              | Rebuild even if the branch's current commit is already published. Without it, those builds are skipped and the run shows a notice saying so. |

Each app and channel pair runs as its own job. If one fails, the others still finish.

## What you get

Each build becomes a release tagged `<tagPrefix><channel>-<commit count>-<sha>`, for example `app-stable-412-a1b2c3d` for Remote-Cockpit. The release is listed in the app's `releases.json`. Only the newest build per channel is kept: each new build replaces the previous one.

If an app's repository is private, the run needs that app's read token first: see [app-repo-token.md](app-repo-token.md).
