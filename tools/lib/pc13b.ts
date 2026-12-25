// Reads the County's PC13B report (precinct committeemen by party and precinct) from a sheet's rows, and picks out LD8's Democratic
// seats. The report has one row per PC, and a "NO PC ON FILE" row for a party with none in a precinct; each row repeats its
// precinct's quota, filled and vacant counts. As of the 2026-10-01 report its columns are: Party, Precinct (the code, "0001"),
// Precinct Name, Full Name, Effective Date, PC Quota, PC Filled, PC Vacancy, Con, Leg, Sup. Columns are found by their headers, not
// their places, so a reordered report still reads; one without the columns needed stops with the headers it has. Names are read
// only to count them, never kept. Used by tools/import-pcs.ts, tested by tools/test-pc-seats.ts.
import type { PrecinctSeats } from '../../src/lib/pc-seats.ts';
import type { Precinct } from '../../src/lib/precincts.ts';

export interface PcRow {
  party: string;
  /** The precinct's number, from its code ("0014" → 14). */
  precinct: number;
  /** The legislative district, when the report has the column. */
  ld?: number;
  quota: number;
  filled: number;
  /** Whether the row names a PC (not "NO PC ON FILE"), when the report has a name column. */
  named?: boolean;
}

/** Header names, upper-cased with spaces squeezed, for each column. */
const HEADERS = {
  party: /^PARTY$/,
  precinct: /^(PREC|PCT|PRECINCT)( ?(#|NO\.?|NUM(BER)?|CODE))?$/,
  ld: /^(LD|LEG|LEGISLATIVE( DISTRICT)?)$/,
  quota: /^(PC )?QUOTA$/,
  filled: /^(PC )?FILLED$/,
  vacant: /^(PC )?(VACANT|VACANCY|VACANCIES)$/,
  name: /^(FULL )?NAME$/,
};
type Column = keyof typeof HEADERS;

const NO_PC = 'NO PC ON FILE';

const normal = (header: string): string => header.toUpperCase().replace(/\s+/g, ' ').trim();

/** A whole number from a cell: "12", "12.0", "0014". */
const whole = (cell: string): number | undefined => {
  const m = /^\s*(\d+)(?:\.0+)?\s*$/.exec(cell);
  return m ? Number(m[1]) : undefined;
};

/** The report's rows with a party, a precinct and a quota. Title rows above the header, and rows with no precinct, are skipped. */
export function readPc13b(rows: string[][]): PcRow[] {
  let header = -1;
  const at: Partial<Record<Column, number>> = {};
  for (let i = 0; i < Math.min(rows.length, 30) && header < 0; i++) {
    const names = (rows[i] ?? []).map(normal);
    if (!names.some((n) => HEADERS.quota.test(n))) continue;
    header = i;
    for (const [col, re] of Object.entries(HEADERS) as [Column, RegExp][]) {
      const index = names.findIndex((n) => re.test(n));
      if (index >= 0) at[col] = index;
    }
  }
  const found = header >= 0 ? (rows[header] ?? []).filter(Boolean).join(' | ') : '(no row with a quota column in the first 30)';
  const party = at.party;
  const precinct = at.precinct;
  const quota = at.quota;
  if (party === undefined || precinct === undefined || quota === undefined || (at.filled === undefined && at.vacant === undefined)) {
    throw new Error(
      'PC13B: expected columns for the party, the precinct, the quota and the filled (or vacant) seats; ' +
        `the header row has: ${found}. If the County renamed a column, add its name in tools/lib/pc13b.ts.`,
    );
  }

  const out: PcRow[] = [];
  for (const [i, row] of rows.slice(header + 1).entries()) {
    const cell = (index: number | undefined): string => (index === undefined ? '' : (row[index] ?? ''));
    const p = whole(cell(precinct));
    const q = whole(cell(quota));
    const partyName = cell(party).toUpperCase();
    if (!partyName || p === undefined || q === undefined) continue;
    const vacant = whole(cell(at.vacant));
    const filled = at.filled !== undefined ? whole(cell(at.filled)) : vacant === undefined ? undefined : q - vacant;
    if (filled === undefined) throw new Error(`PC13B row ${header + i + 2}: precinct ${p} has a quota but no filled or vacant count`);
    const ld = whole(cell(at.ld));
    const name = cell(at.name).toUpperCase();
    out.push({
      party: partyName,
      precinct: p,
      ...(ld === undefined ? {} : { ld }),
      quota: q,
      filled,
      ...(at.name === undefined ? {} : { named: name !== '' && name !== NO_PC }),
    });
  }
  if (!out.length) throw new Error('PC13B: no rows with a party, a precinct and a quota below the header');
  return out;
}

const DEMOCRATIC = new Set(['DEM', 'DEMOCRAT', 'DEMOCRATIC']);

/**
 * LD8's Democratic seats, by precinct code. Stops if a precinct anyone lives in is missing, its rows disagree on the counts, it is
 * filed under another legislative district, its filled count isn't the number of PCs it names, or its numbers are impossible:
 * better no update than a wrong one.
 */
export function ld8Seats(rows: PcRow[], precincts: Precinct[]): Record<string, PrecinctSeats> {
  const byNumber = new Map(precincts.map((p) => [p.number, p]));
  const seats: Record<string, PrecinctSeats> = {};
  const named = new Map<string, number>();
  const problems = new Set<string>();
  for (const row of rows) {
    if (!DEMOCRATIC.has(row.party)) continue;
    const precinct = byNumber.get(row.precinct);
    if (!precinct) continue;
    const label = `${precinct.id} ${precinct.name}`;
    const seen = seats[precinct.id];
    if (row.ld !== undefined && row.ld !== 8) problems.add(`${label} is listed under LD${row.ld}`);
    else if (row.filled > row.quota) problems.add(`${label} has ${row.filled} filled of ${row.quota} seats`);
    else if (seen && (seen.quota !== row.quota || seen.filled !== row.filled))
      problems.add(`${label}'s rows disagree: ${seen.filled} of ${seen.quota} filled, and ${row.filled} of ${row.quota}`);
    else if (!seen) seats[precinct.id] = { quota: row.quota, filled: row.filled };
    if (row.named !== undefined) named.set(precinct.id, (named.get(precinct.id) ?? 0) + (row.named ? 1 : 0));
  }
  for (const [id, count] of named) {
    const s = seats[id];
    if (s && s.filled !== count)
      problems.add(`${id} ${byNumber.get(Number(id))?.name ?? ''} names ${count} PCs but counts ${s.filled} filled`);
  }
  for (const p of precincts) if (p.voters && !seats[p.id]) problems.add(`${p.id} ${p.name} has no Democratic row`);
  if (problems.size) throw new Error(`PC13B doesn't fit LD8's precincts:\n- ${[...problems].join('\n- ')}`);
  // In precinct order, so the committed file's diffs stay readable.
  return Object.fromEntries(Object.entries(seats).sort(([a], [b]) => a.localeCompare(b)));
}

/** What changed between two imports, one line per precinct, for the person running the import and the pull request. */
export function seatChanges(
  before: Record<string, PrecinctSeats>,
  after: Record<string, PrecinctSeats>,
  names: Map<string, string>,
): string[] {
  const ids = [...new Set([...Object.keys(before), ...Object.keys(after)])].sort();
  const lines: string[] = [];
  for (const id of ids) {
    const was = before[id];
    const now = after[id];
    const label = `${id} ${names.get(id) ?? ''}`.trim();
    const show = (s: PrecinctSeats): string => `${s.filled} of ${s.quota} filled`;
    if (!was && now) lines.push(`${label}: new, ${show(now)}`);
    else if (was && !now) lines.push(`${label}: no longer listed (was ${show(was)})`);
    else if (was && now && (was.quota !== now.quota || was.filled !== now.filled)) lines.push(`${label}: ${show(was)} → ${show(now)}`);
  }
  return lines;
}
