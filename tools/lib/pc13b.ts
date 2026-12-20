// Reads the County's PC13B report (precinct committeeman seats by party and precinct) from a sheet's rows, and picks out LD8's
// Democratic seats. Columns are found by their headers, not their places, so a reordered or extended report still reads; a report
// without the columns needed stops with the headers it has. Used by tools/import-pcs.ts, tested by tools/test-pc-seats.ts.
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
}

/** Header names, upper-cased with spaces squeezed, for each column. */
const HEADERS = {
  party: /^PARTY$/,
  precinct: /^(PREC|PCT|PRECINCT) ?(#|NO\.?|NUM(BER)?|CODE)$/,
  ld: /^(LD|LEG|LEGISLATIVE( DISTRICT)?)$/,
  quota: /^(QUOTA|SEATS|ALLOT(MENT|TED)?|ALLOC(ATION|ATED)?)$/,
  filled: /^(FILLED|(PCS? )?ON FILE|SEATED|ELECTED)$/,
  vacant: /^(VACANT|VACANCIES|VACANCY|OPEN)$/,
};
type Column = keyof typeof HEADERS;

const normal = (header: string): string => header.toUpperCase().replace(/\s+/g, ' ').trim();

/** A whole number from a cell: "12", "12.0", "0014", "0014 ALMA". */
const whole = (cell: string): number | undefined => {
  const m = /^\s*(\d+)(?:\.0+)?\b/.exec(cell);
  return m ? Number(m[1]) : undefined;
};

/** The report's rows with a party, a precinct and a quota. Title rows above the header and total rows below are skipped. */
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
  const found = header >= 0 ? (rows[header] ?? []).filter(Boolean).join(' | ') : '(no row with a QUOTA column in the first 30)';
  const party = at.party;
  const precinct = at.precinct;
  const quota = at.quota;
  if (party === undefined || precinct === undefined || quota === undefined || (at.filled === undefined && at.vacant === undefined)) {
    throw new Error(
      'PC13B: expected columns for the party, the precinct number, the quota and the filled (or vacant) seats; ' +
        `the header row has: ${found}. If the County renamed a column, add its name in tools/lib/pc13b.ts.`,
    );
  }

  const out: PcRow[] = [];
  for (const [i, row] of rows.slice(header + 1).entries()) {
    const cell = (index: number | undefined): string => (index === undefined ? '' : (row[index] ?? ''));
    const p = whole(cell(precinct));
    const q = whole(cell(quota));
    const name = cell(party).toUpperCase();
    if (!name || p === undefined || q === undefined) continue;
    const vacant = whole(cell(at.vacant));
    const filled = at.filled !== undefined ? whole(cell(at.filled)) : vacant === undefined ? undefined : q - vacant;
    if (filled === undefined) throw new Error(`PC13B row ${header + i + 2}: precinct ${p} has a quota but no filled or vacant count`);
    const ld = whole(cell(at.ld));
    out.push({ party: name, precinct: p, ...(ld === undefined ? {} : { ld }), quota: q, filled });
  }
  if (!out.length) throw new Error('PC13B: no rows with a party, a precinct number and a quota below the header');
  return out;
}

const DEMOCRATIC = new Set(['DEM', 'DEMOCRAT', 'DEMOCRATIC']);

/**
 * LD8's Democratic seats, by precinct code. Stops if a precinct anyone lives in is missing, appears twice, is filed under another
 * legislative district, or has impossible numbers: better no update than a wrong one.
 */
export function ld8Seats(rows: PcRow[], precincts: Precinct[]): Record<string, PrecinctSeats> {
  const byNumber = new Map(precincts.map((p) => [p.number, p]));
  const seats: Record<string, PrecinctSeats> = {};
  const problems: string[] = [];
  for (const row of rows) {
    if (!DEMOCRATIC.has(row.party)) continue;
    const precinct = byNumber.get(row.precinct);
    if (!precinct) continue;
    const label = `${precinct.id} ${precinct.name}`;
    if (seats[precinct.id]) problems.push(`${label} appears more than once`);
    else if (row.ld !== undefined && row.ld !== 8) problems.push(`${label} is listed under LD${row.ld}`);
    else if (row.quota < 0 || row.filled < 0 || row.filled > row.quota)
      problems.push(`${label} has ${row.filled} filled of ${row.quota} seats`);
    else seats[precinct.id] = { quota: row.quota, filled: row.filled };
  }
  for (const p of precincts) if (p.voters && !seats[p.id]) problems.push(`${p.id} ${p.name} has no Democratic row`);
  if (problems.length) throw new Error(`PC13B doesn't fit LD8's precincts:\n- ${problems.join('\n- ')}`);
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
