// Checks the precinct finder's address path (src/lib/geocode.ts, src/lib/finder.ts) against made-up geocoder answers: what's sent,
// how answers are read, every outcome the page shows, and that nothing logged ever holds the address.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { findByAddress, MAX_CHOICES } from '../src/lib/finder.ts';
import { interiorPoints, type Position } from '../src/lib/geo.ts';
import { cleanAddress, type Geocoded, geocode, readCensusAnswer } from '../src/lib/geocode.ts';
import { type PrecinctData, PrecinctIndex } from '../src/lib/precincts.ts';

// Everything logged during the tests, to check the address never is.
const logged: string[] = [];
console.error = (...parts: unknown[]) => {
  logged.push(parts.map(String).join(' '));
};

// ---- cleaning what was typed
assert.equal(cleanAddress('  100  Sample St,  Tempe AZ  '), '100 Sample St, Tempe AZ');
assert.equal(cleanAddress('100 Sample St, Tempe'), '100 Sample St, Tempe, AZ', 'no state or ZIP: Arizona is assumed');
assert.equal(cleanAddress('100 Sample St 85281'), '100 Sample St 85281', 'a ZIP is enough');
assert.equal(cleanAddress('100 Sample St, Mesa, Arizona'), '100 Sample St, Mesa, Arizona');
assert.equal(
  cleanAddress('100 Example Ave, Springfield, IL 62701'),
  '100 Example Ave, Springfield, IL 62701',
  'other states pass as typed',
);
assert.equal(cleanAddress(''), null);
assert.equal(cleanAddress('  '), null);
assert.equal(cleanAddress('x'.repeat(201)), null, 'too long');
assert.equal(cleanAddress(undefined), null);
assert.equal(cleanAddress(['100 Sample St']), null);

// ---- reading the Census's answer (made-up values, in the Census's shape)
const census = (match: Record<string, unknown> | null) => ({ result: { input: {}, addressMatches: match ? [match] : [] } });
const sampleMatch = (point: Position, geographies: Record<string, unknown[]>) => ({
  matchedAddress: '100 SAMPLE ST, TEMPE, AZ, 85281',
  coordinates: { x: point[0], y: point[1] },
  geographies,
});
const azGeographies = (ld: string, cd: string) => ({
  States: [{ STATE: '04', BASENAME: 'Arizona' }],
  '2026 State Legislative Districts - Upper': [{ BASENAME: ld, SLDU: ld.padStart(3, '0') }],
  '2026 State Legislative Districts - Lower': [{ BASENAME: ld }],
  '120th Congressional Districts': [{ BASENAME: cd }],
});
assert.deepEqual(readCensusAnswer(census(sampleMatch([-111.9, 33.4], azGeographies('8', '4'))))[0], {
  matched: '100 SAMPLE ST, TEMPE, AZ, 85281',
  point: [-111.9, 33.4],
  arizona: true,
  ld: 8,
  cd: 4,
});
assert.deepEqual(readCensusAnswer(census(null)), [], 'no match');
const [noDistricts] = readCensusAnswer(census(sampleMatch([-111.9, 33.4], { States: [{ STATE: '04' }] })));
assert.deepEqual([noDistricts?.ld, noDistricts?.cd], [null, null], 'districts missing: null, not 0');
assert.equal(readCensusAnswer(census(sampleMatch([-89.6, 39.8], { States: [{ STATE: '17' }] })))[0]?.arizona, false);
const several = {
  result: {
    addressMatches: [
      sampleMatch([-111.9, 33.4], {}),
      { ...sampleMatch([-111.8, 33.4], {}), matchedAddress: '100 SAMPLE ST, MESA, AZ, 85201' },
    ],
  },
};
assert.deepEqual(
  readCensusAnswer(several).map((p) => p.matched),
  ['100 SAMPLE ST, TEMPE, AZ, 85281', '100 SAMPLE ST, MESA, AZ, 85201'],
  'every match, in order',
);
assert.throws(() => readCensusAnswer({ errors: ['bad request'] }), /not a Census/);
assert.throws(() => readCensusAnswer(census({ matchedAddress: 'X' })), /no coordinates/);

// ---- the request, and failures
const ADDRESS = '100 Sample St, Tempe, AZ';
let asked: URL | null = null;
const answering =
  (status: number, body: unknown): typeof fetch =>
  async (input) => {
    asked = new URL(String(input));
    return new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
  };
const found = await geocode(ADDRESS, { fetch: answering(200, census(sampleMatch([-111.9, 33.4], azGeographies('8', '4')))) });
assert.equal(found.status, 'found');
assert.ok(asked);
const sent = asked as URL;
assert.equal(sent.origin + sent.pathname, 'https://geocoding.geo.census.gov/geocoder/geographies/onelineaddress');
assert.equal(sent.searchParams.get('address'), ADDRESS);
assert.equal(sent.searchParams.get('format'), 'json');
const other = await geocode(ADDRESS, { url: 'http://127.0.0.1:9/geocode', fetch: answering(200, census(null)) });
assert.equal(other.status, 'not-found');
assert.equal((asked as URL).host, '127.0.0.1:9', 'a test address replaces the Census');
assert.equal((await geocode(ADDRESS, { fetch: answering(500, {}) })).status, 'error');
assert.equal((await geocode(ADDRESS, { fetch: answering(200, { unexpected: true }) })).status, 'error');
const unreachable: typeof fetch = async () => {
  throw new TypeError(`fetch failed for ${ADDRESS}`);
};
assert.equal((await geocode(ADDRESS, { fetch: unreachable })).status, 'error');
assert.ok(logged.length >= 3, 'failures are logged');
assert.ok(
  logged.every((line) => !line.includes('Sample') && !line.includes('100')),
  `a log line holds the address: ${logged.join(' | ')}`,
);

// ---- every outcome, on the real precincts
const data: PrecinctData = JSON.parse(readFileSync(new URL('../src/data/precincts.json', import.meta.url), 'utf8'));
const precincts = new PrecinctIndex(data);
const some = data.precincts.find((p) => p.voters);
assert.ok(some);
const [inside] = interiorPoints(some.geometry, 3);
assert.ok(inside);
const answer =
  (result: Geocoded) =>
  async (_address: string): Promise<Geocoded> =>
    result;
const place = (point: Position, ld: number | null, cd: number | null, arizona = true): Geocoded => ({
  status: 'found',
  places: [{ matched: '100 SAMPLE ST', point, arizona, ld, cd }],
});
const at = (matched: string, point: Position = inside) => ({ matched, point, arizona: true, ld: 8, cd: some.cd });
const kind = async (input: unknown, result: Geocoded) => findByAddress(input, answer(result), precincts);

const inPrecinct = await kind('100 Sample St', place(inside, 8, some.cd));
assert.equal(inPrecinct.kind === 'precinct' && inPrecinct.precinct.id, some.id, 'an LD8 address: its precinct');
assert.equal((await kind('100 Sample St', place(inside, null, null))).kind, 'precinct', 'no districts from the Census: the shapes decide');
const across = await kind('100 Sample St', place(inside, 18, 4));
assert.deepEqual(
  across,
  { kind: 'outside', matched: '100 SAMPLE ST', ld: 18, cd: 4 },
  'the Census says LD18: outside, even inside our shape',
);
const flagstaff: Position = [-111.6513, 35.1983];
assert.deepEqual(await kind('100 Sample St', place(flagstaff, 7, 2)), { kind: 'outside', matched: '100 SAMPLE ST', ld: 7, cd: 2 });
assert.deepEqual(await kind('100 Sample St', place([-89.6, 39.8], null, 13, false)), { kind: 'not-arizona', matched: '100 SAMPLE ST' });
assert.deepEqual(
  await kind('100 Sample St', place(flagstaff, 8, 2)),
  { kind: 'ld8', matched: '100 SAMPLE ST', cd: 2 },
  'LD8 by the Census, no precinct',
);
// More than one place: the visitor chooses; the same address twice is one place.
assert.deepEqual(
  await kind('100 Sample St', { status: 'found', places: [at('100 SAMPLE ST, TEMPE'), at('100 SAMPLE ST, MESA', flagstaff)] }),
  { kind: 'choose', choices: ['100 SAMPLE ST, TEMPE', '100 SAMPLE ST, MESA'], more: false },
  'two places: choose, and no guess',
);
const twice = await kind('100 Sample St', { status: 'found', places: [at('100 SAMPLE ST, TEMPE'), at('100 SAMPLE ST, TEMPE', flagstaff)] });
assert.equal(twice.kind === 'precinct' && twice.precinct.id, some.id, 'one address twice: the first, no choice');
const many = await kind('100 Sample St', {
  status: 'found',
  places: [at('A 0'), ...Array.from({ length: MAX_CHOICES + 2 }, (_, i) => at(`A ${i + 1}`))],
});
assert.ok(many.kind === 'choose' && many.choices.length === MAX_CHOICES && many.more, 'a long list is cut, and says so');
assert.equal((await kind('100 Sample St', { status: 'not-found' })).kind, 'not-found');
assert.equal((await kind('100 Sample St', { status: 'error' })).kind, 'error');
assert.equal((await kind('', { status: 'error' })).kind, 'invalid', 'nothing typed: no lookup');
let called = false;
await findByAddress(
  ' ',
  async () => {
    called = true;
    return { status: 'not-found' };
  },
  precincts,
);
assert.equal(called, false, 'nothing typed: the geocoder is not asked');
process.stdout.write('test-geocode: ok\n');
