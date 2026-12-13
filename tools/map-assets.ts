// Copies what the precinct map loads in the browser into public/lib/ (gitignored), so the map loads nothing from another host:
// MapLibre (its module and the worker file it loads beside itself), the PMTiles reader with fflate, the map's glyphs (vendor/map-fonts),
// and two map styles (light and dark) written from the Protomaps basemap's layer list. Run before `astro dev` and `astro build`.
// Modeled on the cure tracker's tools/build.sh and tools/map-style.ts.
import { cpSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { layers, namedFlavor } from '@protomaps/basemaps';
import { TILES_PATH } from '../src/lib/tiles.ts';

const root = new URL('../', import.meta.url);
const lib = new URL('public/lib/', root);
const from = (path: string) => new URL(`node_modules/${path}`, root);
rmSync(lib, { recursive: true, force: true });
mkdirSync(lib, { recursive: true });

// Copied as .js, which every static server serves as JavaScript (.mjs is not always); the worker's address is set in the page's script.
cpSync(from('maplibre-gl/dist/maplibre-gl.mjs'), new URL('maplibre-gl.js', lib));
cpSync(from('maplibre-gl/dist/maplibre-gl-worker.mjs'), new URL('maplibre-gl-worker.js', lib));
cpSync(from('maplibre-gl/dist/maplibre-gl.css'), new URL('maplibre-gl.css', lib));
// The PMTiles reader imports fflate by its bare name, which a browser can't resolve without an import map: point it at our copy.
const pmtiles = readFileSync(from('pmtiles/dist/esm/index.js'), 'utf8');
if (!pmtiles.includes('from"fflate"')) throw new Error('pmtiles no longer imports fflate the expected way: update tools/map-assets.ts');
writeFileSync(new URL('pmtiles.js', lib), pmtiles.replace('from"fflate"', 'from"/lib/fflate.js"'));
cpSync(from('fflate/esm/browser.js'), new URL('fflate.js', lib));
cpSync(new URL('vendor/map-fonts/', root), new URL('fonts/', lib), { recursive: true });

// The styles name the tile file by our own path and the glyphs by our own folder, and have no sprite: layers that draw an icon (points
// of interest, road shields) are left out, and the labels that remain are text.
for (const flavor of ['light', 'dark']) {
  const style = {
    version: 8,
    glyphs: '/lib/fonts/{fontstack}/{range}.pbf',
    sources: {
      protomaps: {
        type: 'vector',
        url: `pmtiles://${TILES_PATH}`,
        attribution: '<a href="https://openstreetmap.org/copyright">© OpenStreetMap</a>',
      },
    },
    layers: layers('protomaps', namedFlavor(flavor), { lang: 'en' }).filter(
      (l) => !('layout' in l && l.layout && 'icon-image' in l.layout),
    ),
  };
  writeFileSync(new URL(`style-${flavor}.json`, lib), `${JSON.stringify(style)}\n`);
}
console.log('map-assets: public/lib/ written');
