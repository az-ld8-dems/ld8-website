// Who represents a precinct, from the Officials list: everyone who represents all of LD8 (U.S. senators, statewide offices, LD8's
// legislators), and the U.S. Representative for the precinct's congressional district. An official's `congressional_district` is set
// only for U.S. Representatives; empty means all of LD8.

export interface Representative {
  slug: string;
  title: string;
  office: string;
  /** Empty for all of LD8. */
  cd: number | null;
}

/** The district as a number, or null when it's empty or not a whole number (an editor's typo then shows them to everyone). */
export function districtOf(value: unknown): number | null {
  const n = typeof value === 'string' && value.trim() !== '' ? Number(value) : value;
  return typeof n === 'number' && Number.isInteger(n) && n > 0 ? n : null;
}

export function represents(official: Pick<Representative, 'cd'>, cd: number): boolean {
  return official.cd === null || official.cd === cd;
}
