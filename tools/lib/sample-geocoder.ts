// A stand-in for the Census geocoder, for the smoke test and Lighthouse (tools/lib/test-server.ts serves it; GEOCODER_URL points the
// site at it). Made-up addresses, one for each outcome the finder page shows, answered in the Census's shape. The point for the
// LD8 address is inside a real precinct (public geometry), so the real lookup runs.
import { readFileSync } from 'node:fs';
import { interiorPoints, type Position } from '../../src/lib/geo.ts';
import type { PrecinctData } from '../../src/lib/precincts.ts';

const data: PrecinctData = JSON.parse(readFileSync(new URL('../../src/data/precincts.json', import.meta.url), 'utf8'));
const precinct = data.precincts.find((p) => p.voters);
const point = precinct && interiorPoints(precinct.geometry, 3)[0];
if (!precinct || !point) throw new Error('src/data/precincts.json has no precinct to place the sample address in');

export const GEOCODER = {
  /** In LD8: found in `precinctName`. */
  inLd8: '100 Sample Precinct Way, Tempe',
  precinctName: precinct.name,
  /** A point inside that precinct: the LD8 address's place, and the device location the smoke test gives the browser. */
  point: { longitude: point[0], latitude: point[1] },
  matched: '100 SAMPLE PRECINCT WAY, TEMPE, AZ, 85281',
  /** In Arizona, outside LD8: Legislative District 7, Congressional District 2. */
  outside: '200 Sample Outside Rd, Flagstaff',
  /** No match. */
  nowhere: '300 Sample Nowhere Ln',
  /** The geocoder fails. */
  broken: '400 Sample Broken Ct',
  /** In two places: Tempe (in LD8, `precinctName`) and Flagstaff (outside). Picking one sends its matched address, which matches once. */
  twoPlaces: '500 Sample Main St',
  twoPlacesLd8: '500 SAMPLE MAIN ST, TEMPE, AZ, 85281',
  twoPlacesOutside: '500 SAMPLE MAIN ST, FLAGSTAFF, AZ, 86001',
};

const match = (matchedAddress: string, [x, y]: Position, ld: string, cd: string) => ({
  matchedAddress,
  coordinates: { x, y },
  geographies: {
    States: [{ STATE: '04', BASENAME: 'Arizona' }],
    '2026 State Legislative Districts - Upper': [{ BASENAME: ld }],
    '120th Congressional Districts': [{ BASENAME: cd }],
  },
});

/** The answer to a geocoder request: a status and a JSON body. */
export function sampleGeocoder(url: URL): { status: number; body: unknown } {
  const address = url.searchParams.get('address') ?? '';
  const answer = (matches: unknown[]) => ({ status: 200, body: { result: { input: { address: { address } }, addressMatches: matches } } });
  if (address.startsWith(GEOCODER.inLd8)) return answer([match(GEOCODER.matched, point ?? [0, 0], '8', String(precinct?.cd))]);
  if (address.startsWith(GEOCODER.outside))
    return answer([match('200 SAMPLE OUTSIDE RD, FLAGSTAFF, AZ, 86001', [-111.6513, 35.1983], '7', '2')]);
  if (address.toLowerCase().startsWith(GEOCODER.twoPlaces.toLowerCase())) {
    const ld8 = match(GEOCODER.twoPlacesLd8, point ?? [0, 0], '8', String(precinct?.cd));
    const outside = match(GEOCODER.twoPlacesOutside, [-111.6513, 35.1983], '7', '2');
    if (/tempe/i.test(address)) return answer([ld8]);
    if (/flagstaff/i.test(address)) return answer([outside]);
    return answer([outside, ld8]);
  }
  if (address.startsWith(GEOCODER.broken)) return { status: 500, body: { errors: ['made-up failure'] } };
  return answer([]);
}
