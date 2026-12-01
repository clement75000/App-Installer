/**
 * Adds a packaged build to `releases.json`, keeping the newest builds per channel.
 * Prints the release tag of each dropped build, one per line, so the workflow can delete them.
 *
 * Usage: node scripts/update-index.ts --build build-info.json --url <asset url>
 *          [--index releases.json] [--keep 1] [--min-installer 0.1.0] [--tag-prefix app-]
 */
import { existsSync } from 'node:fs';
import { readFile, writeFile } from 'node:fs/promises';
import { parseArgs } from 'node:util';
import { z } from 'zod';
import {
  addBuild,
  appBuildSchema,
  emptyIndex,
  parseReleaseIndex,
  releaseTag,
} from '../src/core/releases.ts';

const { values } = parseArgs({
  options: {
    index: { type: 'string', default: 'releases.json' },
    build: { type: 'string' },
    url: { type: 'string' },
    keep: { type: 'string', default: '1' },
    'tag-prefix': { type: 'string', default: 'app-' },
    'min-installer': { type: 'string', default: '0.1.0' },
  },
});

const buildInfo: unknown = JSON.parse(await readFile(z.string().parse(values.build), 'utf8'));
const build = appBuildSchema.parse({ ...z.object({}).loose().parse(buildInfo), url: values.url });

let index = emptyIndex(values['min-installer']);
if (existsSync(values.index)) {
  const parsed = parseReleaseIndex(JSON.parse(await readFile(values.index, 'utf8')));
  if (!parsed.ok) throw new Error(`existing ${values.index} is invalid:\n${parsed.error}`);
  index = parsed.index;
}

const keep = z.coerce.number().int().min(1).parse(values.keep);
const { index: next, dropped } = addBuild(index, build, keep);
const checked = parseReleaseIndex(next);
if (!checked.ok) throw new Error(`new index is invalid:\n${checked.error}`);

await writeFile(values.index, `${JSON.stringify(checked.index, null, 2)}\n`);
for (const old of dropped) console.log(releaseTag(values['tag-prefix'], old));
