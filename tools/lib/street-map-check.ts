// What a street-map cut must be before it replaces the one in the media bucket. Pure, so tools/test-map-updates.ts runs it.

/** Smallest and largest believable sizes: a few tens of megabytes is normal for LD8 to zoom 14 (README, "The street map"). */
export const MIN_BYTES = 2_000_000;
export const MAX_BYTES = 300_000_000;

export interface StreetMapHeader {
  magic: string;
  specVersion: number;
  vector: boolean;
  minZoom: number;
  maxZoom: number;
  minLon: number;
  minLat: number;
  maxLon: number;
  maxLat: number;
}

/** Problems with a cut, in words; none when it's fine to upload. `box` is west,south,east,north. */
export function checkStreetMap(header: StreetMapHeader, size: number, box: string): string[] {
  const problems: string[] = [];
  if (header.magic !== 'PMTiles' || header.specVersion !== 3)
    problems.push(`not a PMTiles version 3 file (${header.magic} ${header.specVersion})`);
  if (!header.vector) problems.push('its tiles are not vector tiles');
  if (header.minZoom > 0 || header.maxZoom < 12)
    problems.push(`zoom ${header.minZoom}-${header.maxZoom}: it should start at 0 and reach at least 12`);
  if (size < MIN_BYTES || size > MAX_BYTES)
    problems.push(`${(size / 1e6).toFixed(1)} MB is outside ${MIN_BYTES / 1e6}-${MAX_BYTES / 1e6} MB`);
  const [w, s, e, n] = box.split(',').map(Number);
  // The tool cuts whole tiles, so the file covers at least the box; a little slack for rounding.
  const slack = 0.01;
  if (w === undefined || s === undefined || e === undefined || n === undefined) problems.push(`can't read the box ${box}`);
  else if (header.minLon > w + slack || header.minLat > s + slack || header.maxLon < e - slack || header.maxLat < n - slack) {
    problems.push(`it covers ${[header.minLon, header.minLat, header.maxLon, header.maxLat].join(',')}, not all of ${box}`);
  }
  return problems;
}
