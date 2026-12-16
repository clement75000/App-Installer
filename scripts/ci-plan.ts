/**
 * Turns a build request into the matrix of .github/workflows/build-app.yml, from the catalog.
 *
 *   node scripts/ci-plan.ts --app <id|all> --channel <stable|dev|both>
 *   node scripts/ci-plan.ts --app <id> --branch <branch> [--tag <tag>]   (repository_dispatch)
 *
 * Prints `matrix=<json>` for $GITHUB_OUTPUT. Each entry: app, channel, repo, ref, tagPrefix,
 * indexTag, releasesRepo and packaging (the kind). `prebuilt-release` entries also carry
 * sourceTag (the release to read; empty: the latest release; `--tag` overrides it) and
 * assetPattern.
 */
import { parseArgs } from 'node:util';
import { APPS, findApp } from '../src/catalog/index.ts';
import type { AppDefinition } from '../src/core/app-definition.ts';
import { channelSchema, type Channel } from '../src/core/releases.ts';

const { values } = parseArgs({
  options: {
    app: { type: 'string', default: 'all' },
    channel: { type: 'string' },
    branch: { type: 'string' },
    tag: { type: 'string' },
  },
});

function pick(): AppDefinition[] {
  if (values.app === 'all') return [...APPS];
  const app = findApp(values.app);
  if (!app) throw new Error(`${values.app} is not in the catalog`);
  return [app];
}

function channelsFor(app: AppDefinition): Channel[] {
  if (values.branch !== undefined) {
    const matching = channelSchema.options.filter((c) => app.build.branches[c] === values.branch);
    if (matching.length === 0) throw new Error(`${app.id} builds no channel from ${values.branch}`);
    return matching;
  }
  return values.channel === 'both'
    ? [...channelSchema.options]
    : [channelSchema.parse(values.channel)];
}

const include = pick().flatMap((app) =>
  channelsFor(app).map((channel) => ({
    app: app.id,
    channel,
    repo: app.build.repo,
    ref: app.build.branches[channel],
    tagPrefix: app.releases.tagPrefix,
    indexTag: app.releases.indexTag,
    releasesRepo: `${app.releases.owner}/${app.releases.repo}`,
    packaging: app.build.packaging.kind,
    ...(app.build.packaging.kind === 'prebuilt-release'
      ? {
          sourceTag: values.tag ?? app.build.packaging.releaseTags[channel] ?? '',
          assetPattern: app.build.packaging.assetPattern,
        }
      : {}),
  })),
);
console.log(`matrix=${JSON.stringify({ include })}`);
