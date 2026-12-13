// The precinct finder: from what a visitor typed to what the page shows. The geocoder and the precinct data are passed in, so the page
// (src/pages/find-your-precinct.astro) and Node's tests (tools/test-geocode.ts) run the same code.

import type { Position } from './geo.ts';
import { cleanAddress, type Geocoded, type Place } from './geocode.ts';
import type { Precinct, PrecinctIndex } from './precincts.ts';

export type Finding =
  /** Nothing usable was typed. */
  | { kind: 'invalid' }
  | { kind: 'not-found' }
  /** The geocoder failed or didn't answer. */
  | { kind: 'error' }
  | { kind: 'not-arizona'; matched: string }
  /** In Arizona, outside LD8. The districts are the Census's; either may be missing. */
  | { kind: 'outside'; matched: string; ld: number | null; cd: number | null }
  /** `point` is where the Census put the address, for the map's pin. */
  | { kind: 'precinct'; matched: string; precinct: Precinct; point: Position }
  /** In LD8 by the Census's districts, but in no precinct of ours: the data needs a look, not the visitor. */
  | { kind: 'ld8'; matched: string; cd: number | null }
  /** The address matched more than one place (no city, say): the visitor picks one, which is looked up again. At most MAX_CHOICES. */
  | { kind: 'choose'; choices: string[]; more: boolean };

/** The most places offered to choose from; past that, the visitor is asked to add the city or ZIP code. */
export const MAX_CHOICES = 10;

export async function findByAddress(
  input: unknown,
  geocode: (address: string) => Promise<Geocoded>,
  precincts: PrecinctIndex,
): Promise<Finding> {
  const address = cleanAddress(input);
  if (!address) return { kind: 'invalid' };
  const answer = await geocode(address);
  if (answer.status !== 'found') return { kind: answer.status };
  // The same address can come back more than once (one per side of a street segment, say): one choice each.
  const choices = [...new Set(answer.places.map((p) => p.matched).filter(Boolean))];
  if (choices.length > 1) return { kind: 'choose', choices: choices.slice(0, MAX_CHOICES), more: choices.length > MAX_CHOICES };
  return placeFinding(answer.places[0], precincts);
}

function placeFinding({ matched, point, arizona, ld, cd }: Place, precincts: PrecinctIndex): Finding {
  if (!arizona) return { kind: 'not-arizona', matched };
  // The Census's district decides in or out of LD8: it knows which side of a boundary street an address is on. When it gave none,
  // the precinct shapes decide.
  const found = precincts.lookup(point, ld === null ? undefined : ld === 8);
  if (found.found === 'precinct') return { kind: 'precinct', matched, precinct: found.precinct, point };
  if (found.found === 'ld8') return { kind: 'ld8', matched, cd };
  return { kind: 'outside', matched, ld, cd };
}
