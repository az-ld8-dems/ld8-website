// Democratic precinct committeeman (PC) seats in each LD8 precinct: how many the precinct has and how many are filled, from the
// County's PC13B report, imported by hand with tools/import-pcs.ts into src/data/pc-seats.json. Nothing on the site shows it yet: the
// board is deciding what PC information to show.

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
