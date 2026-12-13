// Plain geometry for the precinct finder: which polygon holds a point, and a point that is surely inside a polygon. Coordinates are
// [longitude, latitude] in degrees, as GeoJSON has them. Over a few miles of Arizona the earth's curve doesn't matter, so this treats
// degrees as flat. No dependencies, so the Worker, the browser and Node's tests (tools/) all run the same code.

export type Position = readonly [lon: number, lat: number];
/** A ring: a closed line of points (the last repeats the first, as GeoJSON has it, or not; both work). */
export type Ring = readonly Position[];
/** The outer ring first, then any holes. */
export type PolygonCoords = readonly Ring[];

export type Geometry =
  | { readonly type: 'Polygon'; readonly coordinates: PolygonCoords }
  | { readonly type: 'MultiPolygon'; readonly coordinates: readonly PolygonCoords[] };

/** Whether a point is inside a ring (even-odd rule). A point exactly on an edge may land either way. */
export function inRing(point: Position, ring: Ring): boolean {
  const [x, y] = point;
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const a = ring[i];
    const b = ring[j];
    if (!a || !b) continue;
    const [xi, yi] = a;
    const [xj, yj] = b;
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

/** Whether a point is inside a polygon: inside its outer ring and in none of its holes. */
export function inPolygon(point: Position, polygon: PolygonCoords): boolean {
  const [outer, ...holes] = polygon;
  if (!outer || !inRing(point, outer)) return false;
  return !holes.some((hole) => inRing(point, hole));
}

export function inGeometry(point: Position, geometry: Geometry): boolean {
  return geometry.type === 'Polygon'
    ? inPolygon(point, geometry.coordinates)
    : geometry.coordinates.some((polygon) => inPolygon(point, polygon));
}

/** [west, south, east, north]. */
export type BBox = readonly [number, number, number, number];

export function bbox(geometry: Geometry): BBox {
  let w = Infinity;
  let s = Infinity;
  let e = -Infinity;
  let n = -Infinity;
  const polygons = geometry.type === 'Polygon' ? [geometry.coordinates] : geometry.coordinates;
  for (const polygon of polygons) {
    for (const [x, y] of polygon[0] ?? []) {
      if (x < w) w = x;
      if (x > e) e = x;
      if (y < s) s = y;
      if (y > n) n = y;
    }
  }
  return [w, s, e, n];
}

export function inBBox([x, y]: Position, [w, s, e, n]: BBox): boolean {
  return x >= w && x <= e && y >= s && y <= n;
}

/**
 * Points well inside a polygon, for labels and for checking which district a precinct falls in: on a few horizontal lines across the
 * polygon, the middle of the widest stretch that is inside it. Every point returned is inside (the middle of an inside stretch can't
 * be outside); an empty list only for a polygon with no area.
 */
export function interiorPoints(geometry: Geometry, lines = 5): Position[] {
  const [, s, , n] = bbox(geometry);
  const polygons = geometry.type === 'Polygon' ? [geometry.coordinates] : geometry.coordinates;
  const points: Position[] = [];
  for (let k = 1; k <= lines; k++) {
    const y = s + ((n - s) * k) / (lines + 1);
    let best: Position | null = null;
    let widest = 0;
    for (const polygon of polygons) {
      // Where the line crosses each ring, sorted; between alternate crossings the line is inside.
      const xs: number[] = [];
      for (const ring of polygon) {
        for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
          const a = ring[i];
          const b = ring[j];
          if (!a || !b) continue;
          if (a[1] > y !== b[1] > y) xs.push(((b[0] - a[0]) * (y - a[1])) / (b[1] - a[1]) + a[0]);
        }
      }
      xs.sort((p, q) => p - q);
      for (let i = 0; i + 1 < xs.length; i += 2) {
        const x0 = xs[i] ?? 0;
        const x1 = xs[i + 1] ?? 0;
        if (x1 - x0 > widest) {
          widest = x1 - x0;
          best = [(x0 + x1) / 2, y];
        }
      }
    }
    if (best) points.push(best);
  }
  return points;
}
