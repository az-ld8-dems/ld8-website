// The monthly precinct check (ci-proposed/precinct-check.yml): after tools/fetch-precincts.ts has written a fresh copy, compares it
// with the committed one, and asks the County's public services list whether a newer precincts layer exists. Prints a Markdown
// report, and when run in GitHub Actions sets the step outputs `changed` (true or false) and `newer_layers` (their names, or empty).
//   node tools/precinct-updates.ts <before.json> <after.json>
// Exits 0 whatever it finds; a failure to read the files or the services list exits 1.
import { appendFileSync, readFileSync } from 'node:fs';
import type { PrecinctData } from '../src/lib/precincts.ts';
import { newerPrecinctLayers, precinctChanges } from './lib/precinct-changes.ts';
import { COUNTY_SERVICES, PRECINCT_LAYER } from './lib/precinct-sources.ts';

const [beforePath, afterPath] = process.argv.slice(2);
if (!beforePath || !afterPath) {
  console.error('usage: node tools/precinct-updates.ts <before.json> <after.json>');
  process.exit(2);
}
const read = (path: string): PrecinctData => JSON.parse(readFileSync(path, 'utf8'));
const changes = precinctChanges(read(beforePath), read(afterPath));

const res = await fetch(`${COUNTY_SERVICES}?f=json`, { signal: AbortSignal.timeout(30_000) });
if (!res.ok) throw new Error(`the County's services list answered ${res.status}`);
const list: { services?: { name?: unknown }[] } = await res.json();
const names = (list.services ?? []).map((s) => s.name).filter((n): n is string => typeof n === 'string');
if (!names.includes(PRECINCT_LAYER)) throw new Error(`the County's services list no longer has ${PRECINCT_LAYER}`);
const newer = newerPrecinctLayers(names, PRECINCT_LAYER);

const report = [
  '## Precinct check',
  '',
  changes.length
    ? `The County's precincts for LD8 changed since the committed copy (layer \`${PRECINCT_LAYER}\`):`
    : `No changes in LD8's precincts (layer \`${PRECINCT_LAYER}\`).`,
  ...changes.map((line) => `- ${line}`),
  '',
  newer.length
    ? `The County has published a newer precincts layer: ${newer.map((n) => `\`${n}\``).join(', ')}. Point \`PRECINCT_LAYER\` in ` +
      '`tools/lib/precinct-sources.ts` at it once it takes effect, run `node tools/fetch-precincts.ts`, and update the counts in ' +
      '`tools/test-precincts.ts`.'
    : 'No newer precincts layer from the County.',
].join('\n');
console.log(report);

const output = process.env.GITHUB_OUTPUT;
if (output) appendFileSync(output, `changed=${changes.length > 0}\nnewer_layers=${newer.join(' ')}\n`);
