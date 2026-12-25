// Democratic precinct committeeman (PC) seats in each LD8 precinct: how many the precinct has and how many are filled, from the
// County's PC13B report, imported by hand with tools/import-pcs.ts into src/data/pc-seats.json. The board
// chose to show the count and the quota, never names (December 2026): the precinct finder shows them (PrecinctResult.astro).

export interface PrecinctSeats {
  /** Seats the precinct has (A.R.S. 16-821: one, plus one per 125 registered Democrats or major fraction of 125). */
  quota: number;
  /** Seats with a PC on file. */
  filled: number;
}

export interface PcSeatData {
  /** Where the numbers come from. */
  source: string;
  /** The date of the County's report, YYYY-MM-DD. */
  asOf: string;
  /** By precinct code ("0014"), as in src/data/precincts.json. */
  precincts: Record<string, PrecinctSeats>;
}

/** Seats with no PC. */
export const openSeats = (seats: PrecinctSeats): number => Math.max(0, seats.quota - seats.filled);

/**
 * What the finder shows about a precinct's PCs: nothing for land no one lives on or a precinct the data lacks. `none` (no PC) makes
 * the call to become one stand out; `full` (every seat filled) says so quietly and asks the visitor to run next time, since a
 * contested PC race is a good thing.
 */
export type PcView = { shown: false } | { shown: true; filled: number; quota: number; none: boolean; full: boolean };

export function pcView(seats: PrecinctSeats | undefined, voters: boolean): PcView {
  if (!seats || !voters) return { shown: false };
  const none = seats.filled === 0;
  return { shown: true, filled: seats.filled, quota: seats.quota, none, full: !none && seats.filled >= seats.quota };
}

/** The contact page, told which precinct the visitor wants to reach the PCs of. */
export const contactPcHref = (precinctId: string): string => `/contact?precinct=${encodeURIComponent(precinctId)}`;
