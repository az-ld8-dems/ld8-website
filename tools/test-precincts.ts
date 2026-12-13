// Checks the precinct finder's lookup (src/lib/precincts.ts, src/lib/geo.ts) on made-up shapes, then the real data
// (src/data/precincts.json, from tools/fetch-precincts.ts): every precinct is found from inside it, they don't overlap, and together
// they cover LD8 with no gaps.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { type Geometry, inGeometry, interiorPoints, type Position } from '../src/lib/geo.ts';
import { type Precinct, type PrecinctData, PrecinctIndex } from '../src/lib/precincts.ts';

// ---- geometry
const square = (x: number, y: number, size: number): Position[] => [
  [x, y],
  [x + size, y],
  [x + size, y + size],
  [x, y + size],
  [x, y],
];
const donut: Geometry = { type: 'Polygon', coordinates: [square(0, 0, 10), square(4, 4, 2)] };
assert.equal(inGeometry([1, 1], donut), true, 'inside the outer ring');
assert.equal(inGeometry([5, 5], donut), false, 'in the hole');
assert.equal(inGeometry([11, 5], donut), false, 'outside');
const pair: Geometry = { type: 'MultiPolygon', coordinates: [[square(0, 0, 1)], [square(5, 5, 1)]] };
assert.equal(inGeometry([5.5, 5.5], pair), true, 'in the second part');
assert.equal(inGeometry([3, 3], pair), false, 'between the parts');
for (const p of interiorPoints(donut, 9)) assert.ok(inGeometry(p, donut), `interior point ${p.join(',')} is inside`);
// A U shape: its middle is outside it, the interior points must not be.
const u: Geometry = {
  type: 'Polygon',
  coordinates: [
    [
      [0, 0],
      [3, 0],
      [3, 3],
      [2, 3],
      [2, 1],
      [1, 1],
      [1, 3],
      [0, 3],
      [0, 0],
    ],
  ],
};
assert.ok(interiorPoints(u, 9).length > 0);
for (const p of interiorPoints(u, 9)) assert.ok(inGeometry(p, u), `U shape: ${p.join(',')} is inside`);

// ---- lookup, on two made-up precincts side by side near Phoenix, each about 1 km square, in a district a bit larger than both
const X = -111.9;
const Y = 33.4;
const KM = 0.01; // about a kilometer, in degrees
const M = KM / 1000; // about a meter (a bit more north–south, a bit less east–west: fine for these distances)
const made = (id: string, x: number): Precinct => ({
  id,
  number: Number(id),
  name: `Sample ${id}`,
  cd: 1,
  supervisor: 1,
  voters: true,
  geometry: { type: 'Polygon', coordinates: [square(x, Y, KM)] },
});
const a = made('1', X);
const b = made('2', X + KM);
const sample = (ld8: Geometry): PrecinctIndex => new PrecinctIndex({ source: {}, ld8, precincts: [a, b] });
// The district reaches 100 m past the precincts on every side.
const index = sample({
  type: 'Polygon',
  coordinates: [
    [
      [X - 100 * M, Y - 100 * M],
      [X + 2 * KM + 100 * M, Y - 100 * M],
      [X + 2 * KM + 100 * M, Y + KM + 100 * M],
      [X - 100 * M, Y + KM + 100 * M],
      [X - 100 * M, Y - 100 * M],
    ],
  ],
});
const found = (point: Position, inLd8?: boolean): string => {
  const r = index.lookup(point, inLd8);
  return r.found === 'precinct' ? r.precinct.id : r.found;
};
assert.equal(found([X + KM / 2, Y + KM / 2]), '1', 'inside the first');
assert.equal(found([X + 1.5 * KM, Y + KM / 2]), '2', 'inside the second');
assert.ok(['1', '2'].includes(found([X + KM, Y + KM / 2])), 'on the line between them: one of the two');
assert.equal(found([X - 10 * M, Y + KM / 2]), '1', '10 m outside, inside the district: the nearest precinct');
assert.equal(found([X - 60 * M, Y + KM / 2]), 'ld8', '60 m outside every precinct but in the district: no precinct');
assert.equal(found([X - 500 * M, Y + KM / 2]), 'outside', 'outside the district');
assert.equal(found([X + KM / 2, Y + KM / 2], false), 'outside', 'the geocoder says not LD8: not LD8, even inside a precinct');
assert.equal(found([X - 500 * M, Y + KM / 2], true), 'ld8', 'the geocoder says LD8, far from every precinct: no precinct');
// The district drawn exactly around the precincts: 10 m outside it is outside, unless the geocoder says LD8 (across a boundary street).
const tight = sample({ type: 'Polygon', coordinates: [square(X, Y, KM).map(([x, y]) => [x === X ? x : X + 2 * KM, y] as const)] });
assert.equal(tight.lookup([X - 10 * M, Y + KM / 2]).found, 'outside');
const across = tight.lookup([X - 10 * M, Y + KM / 2], true);
assert.equal(across.found === 'precinct' && across.precinct.id, '1');

// ---- the real data
const data: PrecinctData = JSON.parse(readFileSync(new URL('../src/data/precincts.json', import.meta.url), 'utf8'));
const real = new PrecinctIndex(data);
assert.equal(data.precincts.length, 58, 'LD8 has 58 precincts in the County data (57 with voters, and NVP 21)');
assert.equal(data.precincts.filter((p) => p.voters).length, 57);
assert.equal(new Set(data.precincts.map((p) => p.id)).size, data.precincts.length, 'precinct codes are unique');
assert.deepEqual([...new Set(data.precincts.map((p) => p.cd))].sort(), [1, 3, 4], 'LD8 is in CD1, CD3 and CD4');
for (const p of data.precincts) {
  for (const point of interiorPoints(p.geometry, 9)) {
    const holders = data.precincts.filter((q) => inGeometry(point, q.geometry));
    assert.deepEqual(
      holders.map((q) => q.name),
      [p.name],
      `a point inside ${p.name} is in exactly that precinct`,
    );
    const r = real.lookup(point);
    assert.equal(r.found === 'precinct' && r.precinct.id, p.id, `${p.name} is found from inside it`);
  }
}
// Every point of a 100 m grid over LD8 that is inside the district's outline gets a precinct.
const [w, s, e, n] = ((): [number, number, number, number] => {
  const xs = (data.ld8.type === 'Polygon' ? [data.ld8.coordinates] : data.ld8.coordinates).flatMap((p) => p[0] ?? []);
  return [
    Math.min(...xs.map((p) => p[0])),
    Math.min(...xs.map((p) => p[1])),
    Math.max(...xs.map((p) => p[0])),
    Math.max(...xs.map((p) => p[1])),
  ];
})();
let checked = 0;
const gaps: string[] = [];
for (let x = w; x <= e; x += 0.001) {
  for (let y = s; y <= n; y += 0.001) {
    if (!inGeometry([x, y], data.ld8)) continue;
    checked++;
    if (real.lookup([x, y]).found !== 'precinct') gaps.push(`${y.toFixed(5)}, ${x.toFixed(5)}`);
  }
}
assert.ok(checked > 10_000, `the grid covered LD8 (${checked} points)`);
assert.deepEqual(gaps, [], 'points in LD8 with no precinct');
assert.equal(real.lookup([-111.6513, 35.1983]).found, 'outside', 'Flagstaff is not in LD8');
console.log(`test-precincts: ok (${data.precincts.length} precincts, ${checked} grid points)`);
