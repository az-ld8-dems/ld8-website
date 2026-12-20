// Imports LD8's Democratic precinct committeeman seats from the County's PC13B report into src/data/pc-seats.json, and prints what
// changed. The County's elections site turns away scripts, so a person downloads the report in a browser (see README.md, "PC seats")
// and runs:
//   node tools/import-pcs.ts <PC13B.xlsx> [--date YYYY-MM-DD]
// The report's date comes from its file name (the County names it by date, e.g. 2026-10-01.xlsx) unless --date gives it.
// Changes nothing if the report doesn't fit LD8's precincts (tools/lib/pc13b.ts says why).
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { basename } from 'node:path';
import { parseArgs } from 'node:util';
import type { PcSeatData } from '../src/lib/pc-seats.ts';
import type { PrecinctData } from '../src/lib/precincts.ts';
import { ld8Seats, readPc13b, seatChanges } from './lib/pc13b.ts';
import { readSheet } from './lib/xlsx.ts';

const OUT = new URL('../src/data/pc-seats.json', import.meta.url);
const PRECINCTS = new URL('../src/data/precincts.json', import.meta.url);
const PC13B_PAGE = 'https://elections.maricopa.gov/candidates/running-for-office.html#PC';

const { values, positionals } = parseArgs({ options: { date: { type: 'string' } }, allowPositionals: true });
const [file] = positionals;
if (!file || positionals.length > 1) {
  console.error('usage: node tools/import-pcs.ts <PC13B.xlsx> [--date YYYY-MM-DD]');
  process.exit(2);
}
const asOf = values.date ?? /\d{4}-\d{2}-\d{2}/.exec(basename(file))?.[0];
if (!asOf || !/^\d{4}-\d{2}-\d{2}$/.test(asOf) || Number.isNaN(Date.parse(asOf))) {
  console.error(`The report's date isn't in its file name (${basename(file)}): give it with --date YYYY-MM-DD.`);
  process.exit(2);
}

const precincts: PrecinctData = JSON.parse(readFileSync(PRECINCTS, 'utf8'));
const before: PcSeatData | undefined = existsSync(OUT) ? JSON.parse(readFileSync(OUT, 'utf8')) : undefined;
if (before && asOf < before.asOf) {
  console.error(`This report is from ${asOf}, older than the one already imported (${before.asOf}). Nothing changed.`);
  process.exit(1);
}

let seats: PcSeatData['precincts'];
try {
  seats = ld8Seats(readPc13b(readSheet(readFileSync(file))), precincts.precincts);
} catch (err) {
  console.error(err instanceof Error ? err.message : err);
  console.error('Nothing changed.');
  process.exit(1);
}

const data: PcSeatData = { source: `Maricopa County Elections, PC13B report (${PC13B_PAGE})`, asOf, precincts: seats };
writeFileSync(OUT, `${JSON.stringify(data, null, 2)}\n`);

const names = new Map(precincts.precincts.map((p) => [p.id, p.name]));
const changes = seatChanges(before?.precincts ?? {}, seats, names);
const total = Object.values(seats).reduce((sum, s) => ({ quota: sum.quota + s.quota, filled: sum.filled + s.filled }), {
  quota: 0,
  filled: 0,
});
console.log(`PC seats in LD8 as of ${asOf}: ${total.filled} of ${total.quota} filled, in ${Object.keys(seats).length} precincts.`);
if (!before) console.log('First import: wrote src/data/pc-seats.json.');
else if (changes.length) console.log(`Changed since ${before.asOf}:\n${changes.map((c) => `- ${c}`).join('\n')}`);
else console.log(`No changes since ${before.asOf}; only the date moved.`);
