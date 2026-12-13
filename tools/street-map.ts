// The precinct map's street map (README, "The street map"), for the twice-yearly refresh (ci-proposed/street-map.yml) and by hand.
//   node tools/street-map.ts box            the box to cut, from LD8's outline: west,south,east,north
//   node tools/street-map.ts check <file>   checks a cut before it's uploaded; exits 1 if it's wrong
import { openSync, readSync, statSync } from 'node:fs';
import { bytesToHeader, TileType } from 'pmtiles';
import data from '../src/data/precincts.json' with { type: 'json' };
import { streetMapBox } from '../src/lib/map-area.ts';
import type { PrecinctData } from '../src/lib/precincts.ts';
import { checkStreetMap } from './lib/street-map-check.ts';

const precincts = data as unknown as PrecinctData;
const [command, file] = process.argv.slice(2);
const box = streetMapBox(precincts.ld8);

if (command === 'box') console.log(box);
else if (command === 'check' && file) {
  // A PMTiles file starts with a 127-byte header: format version, tile type, zoom levels and the area it covers.
  const bytes = new Uint8Array(127);
  const fd = openSync(file, 'r');
  readSync(fd, bytes, 0, 127, 0);
  const header = bytesToHeader(bytes.buffer);
  const problems = checkStreetMap(
    { ...header, vector: header.tileType === TileType.Mvt, magic: new TextDecoder().decode(bytes.subarray(0, 7)) },
    statSync(file).size,
    box,
  );
  if (problems.length) {
    console.error(`street map ${file} is not right:\n${problems.map((p) => `- ${p}`).join('\n')}`);
    process.exit(1);
  }
  console.log(
    `street map ${file}: ok (${(statSync(file).size / 1e6).toFixed(1)} MB, zoom ${header.minZoom}-${header.maxZoom}, box ${box})`,
  );
} else {
  console.error('usage: node tools/street-map.ts box | check <file>');
  process.exit(2);
}
