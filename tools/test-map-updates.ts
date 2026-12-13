// Checks the tools the scheduled map updates run (ci-proposed/): the precinct comparison and the newer-layer check
// (tools/lib/precinct-changes.ts), and the street-map box and file check (src/lib/map-area.ts, tools/lib/street-map-check.ts).
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { bytesToHeader, TileType } from 'pmtiles';
import { mapEdge, streetMapBox } from '../src/lib/map-area.ts';
import type { PrecinctData } from '../src/lib/precincts.ts';
import { newerPrecinctLayers, precinctChanges } from './lib/precinct-changes.ts';
import { PRECINCT_LAYER } from './lib/precinct-sources.ts';
import { checkStreetMap, type StreetMapHeader } from './lib/street-map-check.ts';

const data: PrecinctData = JSON.parse(readFileSync(new URL('../src/data/precincts.json', import.meta.url), 'utf8'));
const copy = (): PrecinctData => JSON.parse(JSON.stringify(data));

// ---- precinct changes
assert.deepEqual(precinctChanges(data, copy()), [], 'the same data: no changes');
const refetched = copy();
refetched.source.fetched = '2099-01-01';
assert.deepEqual(precinctChanges(data, refetched), [], 'only the fetch date differs: no changes');
const changed = copy();
const [first, second, third] = changed.precincts;
assert.ok(first && second && third);
first.name = 'Sample Renamed';
second.cd = second.cd === 1 ? 4 : 1;
const ring = third.geometry.type === 'Polygon' ? third.geometry.coordinates[0] : third.geometry.coordinates[0]?.[0];
assert.ok(ring?.[0]);
const [lon, lat] = ring[0];
(ring as [number, number][])[0] = [lon + 0.0001, lat];
const gone = changed.precincts.pop();
assert.ok(gone);
changed.precincts.push({ ...gone, id: '9999', number: 9999, name: 'Sample New' });
const lines = precinctChanges(data, changed);
assert.ok(
  lines.some((l) => l.startsWith('Renamed: ') && l.includes('Sample Renamed')),
  lines.join('\n'),
);
assert.ok(
  lines.some((l) => l.startsWith('Congressional district: ') && l.includes(second.name)),
  lines.join('\n'),
);
assert.ok(
  lines.some((l) => l === `Boundary changed: ${third.name} (${third.number}, County code ${third.id})`),
  lines.join('\n'),
);
assert.ok(
  lines.some((l) => l.startsWith('Removed: ') && l.includes(gone.name)),
  lines.join('\n'),
);
assert.ok(
  lines.some((l) => l.startsWith('Added: Sample New (9999')),
  lines.join('\n'),
);
assert.equal(lines.length, 5, lines.join('\n'));

// ---- a newer County layer (names as the County's services list has them, 2026-12-13)
const county = [
  'Maricopa_County_Justice_Precincts_(2026_)',
  'Maricopa_County_Voter_Totals_By_Voting_Precinct',
  'Maricopa_County_Voting_Precinct_Census_Demographics_(2022-)',
  'Maricopa_County_Voting_Precincts_(2012-2017)',
  'Maricopa_County_Voting_Precincts_(2018-2021)',
  'Maricopa_County_Voting_Precincts_(2022-)',
  'Maricopa_County_Voting_Precincts_(2026_)',
];
assert.equal(PRECINCT_LAYER, 'Maricopa_County_Voting_Precincts_(2026_)');
assert.deepEqual(newerPrecinctLayers(county, PRECINCT_LAYER), [], 'today: none newer');
assert.deepEqual(
  newerPrecinctLayers([...county, 'Maricopa_County_Voting_Precincts_(2026-2029)'], PRECINCT_LAYER),
  [],
  'the same year renamed is not newer',
);
assert.deepEqual(
  newerPrecinctLayers([...county, 'Maricopa_County_Voting_Precincts_(2030_)', 'Maricopa_County_Justice_Precincts_(2030_)'], PRECINCT_LAYER),
  ['Maricopa_County_Voting_Precincts_(2030_)'],
  'a later voting-precincts layer, and only that kind',
);
assert.throws(() => newerPrecinctLayers(county, 'Something_Else'), /can't read a year/);

// ---- the street-map box: LD8 and its margin, rounded outward, matching the map's own edge
const box = streetMapBox(data.ld8);
assert.match(box, /^-?\d+\.\d\d,-?\d+\.\d\d,-?\d+\.\d\d,-?\d+\.\d\d$/);
const [w, s, e, n] = box.split(',').map(Number);
const edge = mapEdge(data.ld8);
assert.ok(w !== undefined && s !== undefined && e !== undefined && n !== undefined);
assert.ok(w <= edge[0] && s <= edge[1] && e >= edge[2] && n >= edge[3], `the box ${box} does not cover the map's edge ${edge.join(',')}`);
assert.ok(edge[0] - w < 0.01 && n - edge[3] < 0.01, 'the box is rounded by less than 0.01');

// ---- reading a street-map file's header: one built by hand from the PMTiles v3 spec, read with the library the tool uses
const header = new DataView(new ArrayBuffer(127));
new Uint8Array(header.buffer).set(new TextEncoder().encode('PMTiles'), 0);
header.setUint8(7, 3); // version
header.setUint8(99, 1); // tile type: vector (MVT)
header.setUint8(100, 0); // min zoom
header.setUint8(101, 14); // max zoom
header.setInt32(102, Math.round(w * 1e7), true);
header.setInt32(106, Math.round(s * 1e7), true);
header.setInt32(110, Math.round(e * 1e7), true);
header.setInt32(114, Math.round(n * 1e7), true);
const read = bytesToHeader(header.buffer);
assert.equal(read.specVersion, 3);
assert.equal(read.tileType, TileType.Mvt);
assert.deepEqual([read.minZoom, read.maxZoom], [0, 14]);
assert.ok(Math.abs(read.minLon - w) < 1e-6 && Math.abs(read.maxLat - n) < 1e-6, `read ${read.minLon},${read.maxLat}`);

// ---- what a cut must be
const good: StreetMapHeader = {
  magic: 'PMTiles',
  specVersion: 3,
  vector: true,
  minZoom: 0,
  maxZoom: 14,
  minLon: w - 0.05,
  minLat: s - 0.05,
  maxLon: e + 0.05,
  maxLat: n + 0.05,
};
assert.deepEqual(checkStreetMap(good, 40e6, box), []);
const problem = (h: Partial<StreetMapHeader>, size = 40e6) => checkStreetMap({ ...good, ...h }, size, box).join(' ');
assert.match(problem({ magic: 'Garbage' }), /not a PMTiles version 3/);
assert.match(problem({ specVersion: 2 }), /not a PMTiles version 3/);
assert.match(problem({ vector: false }), /not vector tiles/);
assert.match(problem({ maxZoom: 10 }), /reach at least 12/);
assert.match(problem({}, 500_000), /outside/);
assert.match(problem({}, 900e6), /outside/);
assert.match(problem({ maxLon: e - 0.2 }), /not all of/);
assert.match(problem({ minLat: s + 0.2 }), /not all of/);
process.stdout.write('test-map-updates: ok\n');
