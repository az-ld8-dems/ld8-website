// Fetches LD8's voting precincts and saves them as src/data/precincts.json for the precinct finder. Public geometry, not voter data, so
// the file is committed; run this again only when the County redraws precincts or the districts change:
//   node tools/fetch-precincts.ts
//
// - Precinct shapes: Maricopa County's official voting precincts, effective January 2, 2026 (the Recorder's "Voting Precincts (2026-)"
//   layer).
// - Which precincts are in LD8, and each one's congressional and supervisor district: the County's "Voter Totals By Voting Precinct"
//   layer. Only those district fields are kept, and whether anyone is registered there (a precinct with no voters, like "NVP 21", is
//   land no one lives on); no voter counts.
// - LD8's outline (2026 Arizona Senate District 8) and Arizona's congressional districts: the Census (TIGERweb). They draw the district
//   on the map, and cross-check the County: points well inside each precinct must fall in LD8 and in the precinct's congressional
//   district. The script stops if the two sources disagree, rather than guess.
import assert from 'node:assert/strict';
import { writeFileSync } from 'node:fs';
import { type Geometry, inGeometry, interiorPoints } from '../src/lib/geo.ts';

const PRECINCTS =
  'https://services.arcgis.com/ykpntM6e3tHvzKRJ/arcgis/rest/services/Maricopa_County_Voting_Precincts_(2026_)/FeatureServer/0';
const TIGER = 'https://tigerweb.geo.census.gov/arcgis/rest/services/TIGERweb/Legislative/MapServer';
const DISTRICTS =
  'https://services.arcgis.com/ykpntM6e3tHvzKRJ/arcgis/rest/services/Maricopa_County_Voter_Totals_By_Voting_Precinct/FeatureServer/0';
const CONGRESS = `${TIGER}/0`; // 120th Congress (from January 2027); Arizona's districts are the ones drawn in 2022.
const SENATE = `${TIGER}/1`; // 2026 State Legislative Districts - Upper

// About 2 meters. Precinct lines run down streets, and an address can sit a few meters from one, so the shapes stay close to the
// County's. Coordinates to 6 decimals (about 10 cm).
const SHAPE = { maxAllowableOffset: '0.00002', geometryPrecision: '6', outSR: '4326', f: 'geojson' };

interface Feature {
  properties: Record<string, unknown>;
  geometry: Geometry | null;
}

async function query(layer: string, params: Record<string, string>, shape: Record<string, string> = SHAPE): Promise<Feature[]> {
  const features: Feature[] = [];
  for (let offset = 0; ; ) {
    const url = new URL(`${layer}/query`);
    url.search = new URLSearchParams({ ...shape, ...params, resultOffset: String(offset) }).toString();
    const res = await fetch(url);
    assert.ok(res.ok, `${layer} answered ${res.status}`);
    const body = (await res.json()) as { features?: Feature[]; properties?: { exceededTransferLimit?: boolean }; error?: unknown };
    assert.ok(body.features, `${layer} answered ${JSON.stringify(body.error ?? body).slice(0, 300)}`);
    features.push(...body.features);
    if (!body.properties?.exceededTransferLimit || body.features.length === 0) return features;
    offset += body.features.length;
  }
}

function polygon(feature: Feature | undefined, what: string): Geometry {
  const g = feature?.geometry;
  assert.ok(g && (g.type === 'Polygon' || g.type === 'MultiPolygon'), `${what} is not a polygon`);
  return g;
}

// "Mitchell Park Voting Precinct" → "Mitchell Park".
function precinctName(full: unknown, short: unknown): string {
  const name = typeof full === 'string' ? full.replace(/\s+Voting Precinct$/i, '').trim() : '';
  return name || String(short ?? '').trim();
}

/** Which of `areas` holds the points: the one they all fall in, null for none, 'split' when they disagree. */
function sole<T>(points: readonly (readonly [number, number])[], areas: readonly { key: T; geometry: Geometry }[]): T | null | 'split' {
  const hits = new Set<T | null>(points.map((p) => areas.find((a) => inGeometry(p, a.geometry))?.key ?? null));
  if (hits.size !== 1) return 'split';
  return [...hits][0] ?? null;
}

const [ld8Feature] = await query(SENATE, { where: "STATE='04' AND SLDU='008'", outFields: 'NAME' });
const ld8 = polygon(ld8Feature, 'LD8');

const districts = (await query(CONGRESS, { where: "STATE='04'", outFields: 'BASENAME' })).map((f) => ({
  key: Number(f.properties.BASENAME),
  geometry: polygon(f, `congressional district ${String(f.properties.BASENAME)}`),
}));
assert.equal(districts.length, 9, 'Arizona has 9 congressional districts');

// The County's district fields for LD8's precincts.
const county = new Map<string, { cd: number; supervisor: number; voters: boolean }>();
for (const f of await query(
  DISTRICTS,
  { where: 'LegislativeDistrict=8', outFields: 'BdVal,CongressionalDistrict,SupervisorDistrict,totalvoters', returnGeometry: 'false' },
  { f: 'geojson' },
)) {
  const p = f.properties;
  county.set(String(p.BdVal), {
    cd: Number(p.CongressionalDistrict),
    supervisor: Number(p.SupervisorDistrict),
    voters: Number(p.totalvoters) > 0,
  });
}
assert.ok(county.size > 0, 'the County lists no LD8 precincts');

const problems: string[] = [];
const precincts = [];
const ids = [...county.keys()];
for (let i = 0; i < ids.length; i += 50) {
  const batch = ids.slice(i, i + 50);
  const shapes = await query(PRECINCTS, {
    where: `BdVal IN (${batch.map((id) => `'${id}'`).join(',')})`,
    outFields: 'BdVal,PctNum,BdName,DistrictFullName',
  });
  for (const f of shapes) {
    const id = String(f.properties.BdVal);
    const known = county.get(id);
    if (!known) continue;
    const geometry = polygon(f, `precinct ${id}`);
    const name = precinctName(f.properties.DistrictFullName, f.properties.BdName);
    const points = interiorPoints(geometry, 9);
    if (sole(points, [{ key: true, geometry: ld8 }]) !== true)
      problems.push(`${name}: the County puts it in LD8, the Census outline doesn't`);
    const cd = sole(points, districts);
    if (cd !== known.cd)
      problems.push(`${name}: the County says CD${known.cd}, the Census outlines say ${cd === 'split' ? 'more than one' : `CD${cd}`}`);
    precincts.push({ id, number: Number(f.properties.PctNum), name, ...known, geometry });
  }
}
assert.equal(precincts.length, county.size, `${county.size - precincts.length} of the County's LD8 precincts have no shape`);
assert.deepEqual(problems, [], `the County and the Census disagree:\n${problems.join('\n')}`);
precincts.sort((a, b) => a.name.localeCompare(b.name));

const out = new URL('../src/data/precincts.json', import.meta.url);
const data = {
  source: {
    precincts: `${PRECINCTS} (Maricopa County Recorder, effective 2026-01-02)`,
    precinctDistricts: DISTRICTS,
    districts: `${TIGER} (US Census TIGERweb: 2026 Senate District 8, 120th Congress)`,
    fetched: new Date().toISOString().slice(0, 10),
  },
  ld8,
  precincts,
};
writeFileSync(out, `${JSON.stringify(data)}\n`);
const byCd = Object.groupBy(precincts, (p) => `CD${p.cd}`);
console.log(
  `wrote ${out.pathname}: ${precincts.length} precincts, ${precincts.filter((p) => p.voters).length} with voters (${Object.entries(byCd)
    .map(([k, v]) => `${k}: ${v?.length ?? 0}`)
    .join(', ')})`,
);
