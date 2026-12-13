// The area the precinct map may show, and the street-map file is cut to: LD8 and about five miles around it, so a square map on a phone
// can still show all of LD8, which is wide. Shared by the map (src/scripts/precinct-map.ts) and the street-map tools (tools/street-map.ts),
// so the file always covers what the map shows.
import { type BBox, bbox, type Geometry } from './geo.ts';

/** About five miles, in degrees. */
export const MAP_MARGIN = 0.08;

export function mapEdge(ld8: Geometry): BBox {
  const [w, s, e, n] = bbox(ld8);
  return [w - MAP_MARGIN, s - MAP_MARGIN, e + MAP_MARGIN, n + MAP_MARGIN];
}

/** The box to cut the street map to: the map's edge rounded outward to two decimals (about a kilometer), as `pmtiles extract` takes it. */
export function streetMapBox(ld8: Geometry): string {
  const [w, s, e, n] = mapEdge(ld8);
  const down = (x: number) => Math.floor(x * 100) / 100;
  const up = (x: number) => Math.ceil(x * 100) / 100;
  return [down(w), down(s), up(e), up(n)].map((x) => x.toFixed(2)).join(',');
}
