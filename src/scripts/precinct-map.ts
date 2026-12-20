// The precinct finder's map (src/pages/find-your-precinct.astro): LD8's precincts over a street map, the answer outlined. A precinct
// picked on the map, or the one the device's location falls in, is looked up here in the browser and shown in the page's answer box
// from a <template> the server rendered, so the words match the server's. Neither the location nor the precinct is sent anywhere.
//
// MapLibre and the PMTiles reader are served from /lib (tools/map-assets.ts) and the street map from our own origin (src/lib/tiles.ts),
// so the map loads nothing from another host. MapLibre is over a megabyte, so it's fetched once the page is idle. The map is a picture:
// the list of precincts under it is the way in with a keyboard or a screen reader, and works without this script.
import type { MultiPolygon, Polygon } from 'geojson';
import type { GeoJSONSource, Map as MapLibreMap, StyleSpecification } from 'maplibre-gl';
import seatData from '../data/pc-seats.json';
import data from '../data/precincts.json';
import { bbox, type Geometry, type Position } from '../lib/geo.ts';
import { mapEdge } from '../lib/map-area.ts';
import { contactPcHref, type PcSeatData, pcView } from '../lib/pc-seats.ts';
import { type Precinct, type PrecinctData, PrecinctIndex } from '../lib/precincts.ts';
import { TILES_PATH } from '../lib/tiles.ts';

// The JSON's inferred types are looser than the data's; tools/fetch-precincts.ts writes it in this shape and tools/test-precincts.ts
// checks it.
const precincts = data as unknown as PrecinctData;
const index = new PrecinctIndex(precincts);
const seats: PcSeatData = seatData;
const LD8 = bbox(precincts.ld8);
// How far past LD8 the map may be moved; the street-map file is cut to the same area (src/lib/map-area.ts).
const EDGE = mapEdge(precincts.ld8);
const MAPLIBRE = '/lib/maplibre-gl.js';
const PMTILES = '/lib/pmtiles.js';
const MAPLIBRE_CSS = '/lib/maplibre-gl.css';

const element = <T extends Element>(id: string, type: new () => T): T | null => {
  const found = document.getElementById(id);
  return found instanceof type ? found : null;
};
const box = element('finder-map', HTMLDivElement);
const frame = element('precinct-map', HTMLDivElement);
const result = element('finder-result', HTMLElement);
const template = element('precinct-template', HTMLTemplateElement);
const outside = element('outside-template', HTMLTemplateElement);
const locate = element('use-location', HTMLButtonElement);
const status = element('map-status', HTMLSpanElement);
const pickForm = element('precinct-pick', HTMLFormElement);
const pickList = element('precinct', HTMLSelectElement);

if (box && frame && result && template && outside && locate && status && pickForm && pickList) {
  // Kept narrowed for the functions below, which TypeScript can't see are only called from here.
  const mapFrame: HTMLDivElement = frame;
  let map: MapLibreMap | null = null;
  let picked: number | null = precinctIndex(box.dataset.precinct);
  let pin: Position | null = pointFrom(box.dataset.point);
  const tiles = box.dataset.tiles === 'yes';
  const say = (text: string) => {
    status.textContent = text;
  };

  /** Shows a precinct in the answer box, from the template: picked on the map or from the list, or found from the device's location. */
  const show = (i: number, how: 'picked' | 'location') => {
    const precinct = precincts.precincts[i];
    if (!precinct) return;
    const answer = document.importNode(template.content, true);
    const prefix = how === 'location' ? template.dataset.yours : template.dataset.picked;
    fill(answer, 'heading', `${prefix}: ${precinct.name}`);
    fill(answer, 'number', String(precinct.number));
    fill(answer, 'cd', String(precinct.cd));
    reveal(answer, 'no-voters', !precinct.voters);
    reveal(answer, 'location-note', how === 'location');
    // The template lists every official; a U.S. Representative stays only for this precinct's district (src/lib/representatives.ts).
    let listed = 0;
    for (const li of answer.querySelectorAll<HTMLLIElement>('[data-field="officials"] > li')) {
      li.hidden = li.dataset.cd !== undefined && Number(li.dataset.cd) !== precinct.cd;
      if (!li.hidden) listed++;
    }
    reveal(answer, 'officials', listed > 0);
    reveal(answer, 'no-officials', listed === 0);
    // Its PCs, as PrecinctResult.astro shows them: the count and the quota; with none, the call to become one stands out; with every
    // seat filled, a quiet note and "Run for PC".
    const pc = pcView(seats.precincts[precinct.id], precinct.voters);
    const none = pc.shown && pc.none;
    const full = pc.shown && pc.full;
    reveal(answer, 'pc-seats', pc.shown);
    reveal(answer, 'pc-none', none);
    reveal(answer, 'pc-full', full);
    reveal(answer, 'pc-contact-item', !none);
    reveal(answer, 'pc-become', !none && !full);
    reveal(answer, 'pc-run', full);
    if (pc.shown) {
      fill(answer, 'pc-filled', String(pc.filled));
      fill(answer, 'pc-quota', String(pc.quota));
      answer.querySelector<HTMLAnchorElement>('[data-field="pc-contact"]')?.setAttribute('href', contactPcHref(precinct.id));
    }
    present(answer);
    pickList.value = precinct.id;
    picked = i;
    drawAnswer();
  };
  const present = (answer: DocumentFragment) => {
    result.replaceChildren(answer);
    result.setAttribute('aria-labelledby', 'result-title');
    result.hidden = false;
    // Screen readers read the new answer; keyboard users continue from it.
    result.querySelector<HTMLElement>('#result-title')?.focus();
  };

  // The list: without this script it reloads the page with ?precinct=; with it, the answer shows in place.
  pickForm.addEventListener('submit', (event) => {
    const i = precinctIndex(pickList.value);
    if (i === null) return;
    event.preventDefault();
    pin = null;
    show(i, 'picked');
  });

  if ('geolocation' in navigator) {
    locate.addEventListener('click', () => {
      say(locate.dataset.locating ?? '');
      navigator.geolocation.getCurrentPosition(
        (position) => {
          const point: Position = [position.coords.longitude, position.coords.latitude];
          const found = index.lookup(point);
          pin = point;
          if (found.found === 'precinct') {
            say('');
            show(precincts.precincts.indexOf(found.precinct), 'location');
          } else if (found.found === 'outside') {
            say('');
            picked = null;
            present(document.importNode(outside.content, true));
            drawAnswer();
          } else say(locate.dataset.failed ?? '');
        },
        (error) => say((error.code === error.PERMISSION_DENIED ? locate.dataset.denied : locate.dataset.failed) ?? ''),
        { enableHighAccuracy: true, timeout: 15_000, maximumAge: 60_000 },
      );
    });
  } else locate.hidden = true;

  /** Outlines the answer and puts the pin down, and moves the map to them. */
  function drawAnswer(): void {
    const m = map;
    if (!m) return;
    m.removeFeatureState({ source: 'precincts' });
    if (picked !== null) m.setFeatureState({ source: 'precincts', id: picked }, { picked: true });
    m.getSource<GeoJSONSource>('pin')?.setData({
      type: 'FeatureCollection',
      features: pin ? [{ type: 'Feature', properties: {}, geometry: { type: 'Point', coordinates: [pin[0], pin[1]] } }] : [],
    });
    m.fitBounds(answerBounds(), { padding: 40, maxZoom: 15, duration: reducedMotion() ? 0 : 600 });
  }

  function answerBounds(): [number, number, number, number] {
    const shape = picked === null ? undefined : precincts.precincts[picked];
    let [w, s, e, n] = shape ? bbox(shape.geometry) : LD8;
    if (pin && shape) [w, s, e, n] = [Math.min(w, pin[0]), Math.min(s, pin[1]), Math.max(e, pin[0]), Math.max(n, pin[1])];
    return [w, s, e, n];
  }

  void start().catch((error: unknown) => {
    // Not a warning: a browser without WebGL is expected, and the page says so (the smoke test fails on warnings).
    console.info('[precinct map] could not start:', error);
    // The notice takes the map's place at the map's size, so nothing below it moves.
    const notice = document.createElement('p');
    notice.className = 'finder-map__failed';
    notice.textContent = box.dataset.failed ?? '';
    frame.replaceChildren(notice);
  });

  async function start(): Promise<void> {
    await idle();
    await stylesheet(MAPLIBRE_CSS);
    const lib: typeof import('maplibre-gl') = await import(/* @vite-ignore */ MAPLIBRE);
    lib.setWorkerUrl('/lib/maplibre-gl-worker.js');
    if (tiles) {
      const reader: typeof import('pmtiles') = await import(/* @vite-ignore */ PMTILES);
      const protocol = new reader.Protocol();
      protocol.add(new reader.PMTiles(`${location.origin}${TILES_PATH}`));
      lib.addProtocol('pmtiles', protocol.tile);
    }
    const m = new lib.Map({
      container: mapFrame,
      style: await styleFor(theme()),
      bounds: answerBounds(),
      fitBoundsOptions: { padding: 40, maxZoom: 15 },
      maxBounds: [EDGE[0], EDGE[1], EDGE[2], EDGE[3]],
      // In the page's flow: one finger (or the scroll wheel) scrolls the page, two fingers (or Ctrl and the wheel) move the map.
      cooperativeGestures: true,
      attributionControl: { compact: true },
    });
    map = m;
    m.addControl(new lib.NavigationControl({ showCompass: false }), 'top-right');
    m.on('style.load', () => {
      addLayers(m);
      drawAnswer();
    });
    m.on('click', 'precinct-fill', (event) => {
      const id = event.features?.[0]?.id;
      if (typeof id === 'number') {
        pin = null;
        show(id, 'picked');
      }
    });
    m.on('mouseenter', 'precinct-fill', () => {
      m.getCanvas().style.cursor = 'pointer';
    });
    m.on('mouseleave', 'precinct-fill', () => {
      m.getCanvas().style.cursor = '';
    });
    matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => {
      void styleFor(theme()).then((style) => m.setStyle(style, { diff: false }));
    });
  }

  /** The street map's style, or a plain background with the same glyphs when the street map isn't uploaded yet. */
  async function styleFor(flavor: 'light' | 'dark'): Promise<StyleSpecification> {
    const res = await fetch(`/lib/style-${flavor}.json`);
    if (!res.ok) throw new Error(`the map style answered ${res.status}`);
    const style: StyleSpecification = await res.json();
    if (tiles) return style;
    return { ...style, sources: {}, layers: style.layers.filter((l) => l.type === 'background') };
  }

  /** The precincts, LD8's outline and the pin, in the site's colors. Added again whenever the style changes. */
  function addLayers(m: MapLibreMap): void {
    const ink = token('--ink');
    const brand = token('--brand');
    const accent = token('--accent');
    const paper = token('--surface-raised');
    // The answer's precinct has the feature state `picked` (drawAnswer).
    m.addSource('precincts', {
      type: 'geojson',
      data: {
        type: 'FeatureCollection',
        features: precincts.precincts.map((p, i) => ({
          type: 'Feature',
          id: i,
          properties: { name: p.name },
          geometry: toGeoJSON(p.geometry),
        })),
      },
    });
    m.addSource('ld8', { type: 'geojson', data: { type: 'Feature', properties: {}, geometry: toGeoJSON(precincts.ld8) } });
    m.addSource('pin', { type: 'geojson', data: { type: 'FeatureCollection', features: [] } });
    // A faint fill, so a click anywhere inside a precinct finds it; the answer is filled more strongly.
    m.addLayer({
      id: 'precinct-fill',
      type: 'fill',
      source: 'precincts',
      paint: { 'fill-color': brand, 'fill-opacity': ['case', ['boolean', ['feature-state', 'picked'], false], 0.28, 0.04] },
    });
    m.addLayer({
      id: 'precinct-line',
      type: 'line',
      source: 'precincts',
      paint: {
        'line-color': ['case', ['boolean', ['feature-state', 'picked'], false], brand, ink],
        'line-width': ['case', ['boolean', ['feature-state', 'picked'], false], 3, 0.8],
        'line-opacity': 0.8,
      },
    });
    m.addLayer({ id: 'ld8-line', type: 'line', source: 'ld8', paint: { 'line-color': ink, 'line-width': 2.5, 'line-dasharray': [3, 2] } });
    m.addLayer({
      id: 'precinct-label',
      type: 'symbol',
      source: 'precincts',
      minzoom: 12,
      layout: { 'text-field': ['get', 'name'], 'text-font': ['Noto Sans Medium'], 'text-size': 12, 'text-max-width': 8 },
      paint: { 'text-color': ink, 'text-halo-color': paper, 'text-halo-width': 1.5 },
    });
    m.addLayer({
      id: 'pin',
      type: 'circle',
      source: 'pin',
      paint: { 'circle-radius': 7, 'circle-color': accent, 'circle-stroke-color': paper, 'circle-stroke-width': 2 },
    });
  }
}

function precinctIndex(id: string | undefined): number | null {
  const i = precincts.precincts.findIndex((p: Precinct) => p.id === id);
  return i === -1 ? null : i;
}

function pointFrom(value: string | undefined): Position | null {
  const [lon, lat] = (value ?? '').split(',').map(Number);
  return lon !== undefined && lat !== undefined && Number.isFinite(lon) && Number.isFinite(lat) ? [lon, lat] : null;
}

function fill(root: DocumentFragment, field: string, text: string): void {
  const target = root.querySelector(`[data-field="${field}"]`);
  if (target) target.textContent = text;
}

function reveal(root: DocumentFragment, field: string, shown: boolean): void {
  const target = root.querySelector<HTMLElement>(`[data-field="${field}"]`);
  if (target) target.hidden = !shown;
}

function toGeoJSON(geometry: Geometry): Polygon | MultiPolygon {
  const ring = (r: readonly Position[]) => r.map(([lon, lat]) => [lon, lat]);
  return geometry.type === 'Polygon'
    ? { type: 'Polygon', coordinates: geometry.coordinates.map(ring) }
    : { type: 'MultiPolygon', coordinates: geometry.coordinates.map((polygon) => polygon.map(ring)) };
}

function theme(): 'light' | 'dark' {
  const set = document.documentElement.dataset.theme;
  if (set === 'light' || set === 'dark') return set;
  return matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
}

function token(name: string): string {
  return getComputedStyle(document.documentElement).getPropertyValue(name).trim() || '#000';
}

function reducedMotion(): boolean {
  return matchMedia('(prefers-reduced-motion: reduce)').matches;
}

/** Adds MapLibre's stylesheet (its controls, attribution and canvas) and waits for it, so the map is never drawn unstyled. */
function stylesheet(href: string): Promise<void> {
  return new Promise((resolve, reject) => {
    const link = document.createElement('link');
    link.rel = 'stylesheet';
    link.href = href;
    link.addEventListener('load', () => resolve());
    link.addEventListener('error', () => reject(new Error(`${href} would not load`)));
    document.head.append(link);
  });
}

function idle(): Promise<void> {
  return new Promise((resolve) =>
    typeof requestIdleCallback === 'function' ? requestIdleCallback(() => resolve(), { timeout: 2000 }) : setTimeout(resolve, 200),
  );
}
