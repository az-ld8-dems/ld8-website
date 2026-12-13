// The precinct finder's lookup: which LD8 precinct a point is in, and the districts that come with it. Pure functions over the data
// tools/fetch-precincts.ts saves (src/data/precincts.json), so the Worker, the browser and the tests share them.
import { type BBox, bbox, type Geometry, inBBox, inGeometry, type Position, type Ring } from './geo.ts';

export interface Precinct {
  /** The County's precinct code, e.g. "0652". */
  id: string;
  number: number;
  name: string;
  /** Congressional district. */
  cd: number;
  /** Maricopa County supervisor district. */
  supervisor: number;
  /** Whether anyone is registered there; false for land no one lives on (the County's "NVP" precincts). */
  voters: boolean;
  geometry: Geometry;
}

export interface PrecinctData {
  source: Record<string, string>;
  /** LD8's outline. */
  ld8: Geometry;
  precincts: Precinct[];
}

/**
 * How far outside every precinct a point inside LD8 can be and still be given the nearest one, in meters. The shapes are simplified
 * by about 2 meters, and precinct lines run down the middle of streets, so a point on a boundary street can land just outside
 * every precinct.
 */
export const NEAREST_METERS = 30;

export type Lookup =
  | { found: 'precinct'; precinct: Precinct }
  /** In LD8 but not in or near any precinct: the data is off, not the visitor. */
  | { found: 'ld8' }
  | { found: 'outside' };

export class PrecinctIndex {
  readonly #ld8: Geometry;
  readonly #ld8Box: BBox;
  readonly #entries: { precinct: Precinct; box: BBox }[];

  constructor(data: PrecinctData) {
    this.#ld8 = data.ld8;
    this.#ld8Box = bbox(data.ld8);
    this.#entries = data.precincts.map((precinct) => ({ precinct, box: bbox(precinct.geometry) }));
  }

  get precincts(): Precinct[] {
    return this.#entries.map((e) => e.precinct);
  }

  /**
   * The precinct a point is in. `inLd8` is what the caller already knows: the Census geocoder says which legislative district an
   * address is in, telling apart the two sides of a boundary street, which the shapes here can't. Without it, the point's place in
   * LD8's outline decides.
   */
  lookup(point: Position, inLd8?: boolean): Lookup {
    if (inLd8 === false) return { found: 'outside' };
    const inside = this.#entries.find((e) => inBBox(point, e.box) && inGeometry(point, e.precinct.geometry));
    if (inside) return { found: 'precinct', precinct: inside.precinct };
    if (!(inLd8 ?? (inBBox(point, this.#ld8Box) && inGeometry(point, this.#ld8)))) return { found: 'outside' };
    // In LD8 but just outside every precinct (a boundary street): the nearest one, if it's close.
    let nearest: Precinct | null = null;
    let best = NEAREST_METERS;
    for (const { precinct, box } of this.#entries) {
      if (!nearBBox(point, box, NEAREST_METERS)) continue;
      const d = distanceToGeometry(point, precinct.geometry);
      if (d <= best) {
        best = d;
        nearest = precinct;
      }
    }
    return nearest ? { found: 'precinct', precinct: nearest } : { found: 'ld8' };
  }
}

// Meters per degree around Phoenix (33.4° N); plenty accurate over the few miles of LD8.
const M_PER_DEG_LAT = 110_950;
const M_PER_DEG_LON = 92_950;

function nearBBox([x, y]: Position, [w, s, e, n]: BBox, meters: number): boolean {
  const dx = meters / M_PER_DEG_LON;
  const dy = meters / M_PER_DEG_LAT;
  return x >= w - dx && x <= e + dx && y >= s - dy && y <= n + dy;
}

/** The distance from a point to the nearest edge of a shape, in meters. */
export function distanceToGeometry(point: Position, geometry: Geometry): number {
  const polygons = geometry.type === 'Polygon' ? [geometry.coordinates] : geometry.coordinates;
  let best = Infinity;
  for (const polygon of polygons) for (const ring of polygon) best = Math.min(best, distanceToRing(point, ring));
  return best;
}

function distanceToRing([px, py]: Position, ring: Ring): number {
  let best = Infinity;
  for (let i = 0; i + 1 < ring.length; i++) {
    const a = ring[i];
    const b = ring[i + 1];
    if (!a || !b) continue;
    // In meters, with the point at the origin.
    const ax = (a[0] - px) * M_PER_DEG_LON;
    const ay = (a[1] - py) * M_PER_DEG_LAT;
    const bx = (b[0] - px) * M_PER_DEG_LON;
    const by = (b[1] - py) * M_PER_DEG_LAT;
    const dx = bx - ax;
    const dy = by - ay;
    const len = dx * dx + dy * dy;
    const t = len === 0 ? 0 : Math.max(0, Math.min(1, -(ax * dx + ay * dy) / len));
    best = Math.min(best, Math.hypot(ax + t * dx, ay + t * dy));
  }
  return best;
}
