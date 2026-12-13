// Turns an address into a point and its districts, with the US Census Bureau's free geocoder. The site's server makes the request, so
// the Census sees the address but not who asked; nothing here stores or logs the address. Pure apart from the fetch it's given, so
// Node's tests (tools/test-geocode.ts) run it against made-up answers.
import type { Position } from './geo.ts';

/** The Census geocoder's address search, with districts: https://geocoding.geo.census.gov/geocoder/ */
export const CENSUS_GEOCODER = 'https://geocoding.geo.census.gov/geocoder/geographies/onelineaddress';
/** Longest address accepted; longer input is not an address. */
export const MAX_ADDRESS = 200;
const TIMEOUT_MS = 10_000;

export interface Place {
  /** The address as the Census matched it, e.g. "31 E 5TH ST, TEMPE, AZ, 85281": shown back so the visitor can tell it's theirs. */
  matched: string;
  point: Position;
  /** Whether the address is in Arizona. */
  arizona: boolean;
  /** Arizona legislative district, when the Census gave one. */
  ld: number | null;
  /** Congressional district, when the Census gave one. */
  cd: number | null;
}

/** `places` holds every match, in the Census's order: more than one when the address could be in several places (no city, say). */
export type Geocoded = { status: 'found'; places: [Place, ...Place[]] } | { status: 'not-found' } | { status: 'error' };

/**
 * The address to send: trimmed, spaces collapsed, at most MAX_ADDRESS characters, or null when there's nothing to look up. An address
 * with no state or ZIP gets ", AZ": the Census needs one, and "123 Main St, Tempe" is meant to be in Arizona.
 */
export function cleanAddress(input: unknown): string | null {
  if (typeof input !== 'string') return null;
  const address = input.replace(/\s+/g, ' ').trim();
  if (address.length < 3 || address.length > MAX_ADDRESS) return null;
  return /\b(az|ariz|arizona)\b|\b\d{5}(-\d{4})?\s*$/i.test(address) ? address : `${address}, AZ`;
}

export async function geocode(address: string, options: { url?: string | undefined; fetch?: typeof fetch } = {}): Promise<Geocoded> {
  const url = new URL(options.url || CENSUS_GEOCODER);
  url.search = new URLSearchParams({ address, benchmark: 'Public_AR_Current', vintage: 'Current_Current', format: 'json' }).toString();
  try {
    const res = await (options.fetch ?? fetch)(url, { signal: AbortSignal.timeout(TIMEOUT_MS) });
    // The status only: the URL holds the address.
    if (!res.ok) {
      console.error(`[geocode] the geocoder answered ${res.status}`);
      return { status: 'error' };
    }
    const [first, ...rest] = readCensusAnswer(await res.json());
    return first ? { status: 'found', places: [first, ...rest] } : { status: 'not-found' };
  } catch (error) {
    console.error(`[geocode] the geocoder could not be reached (${error instanceof Error ? error.name : 'error'})`);
    return { status: 'error' };
  }
}

/** The matches in a Census answer, in its order; none when it matched nothing. Throws on an answer that isn't the Census's shape. */
export function readCensusAnswer(answer: unknown): Place[] {
  const matches = field(field(answer, 'result'), 'addressMatches');
  if (!Array.isArray(matches)) throw new Error('not a Census geocoder answer');
  return matches.map(readMatch);
}

function readMatch(match: unknown): Place {
  const coordinates = field(match, 'coordinates');
  const x = field(coordinates, 'x');
  const y = field(coordinates, 'y');
  if (typeof x !== 'number' || typeof y !== 'number') throw new Error('a match with no coordinates');
  const geographies = field(match, 'geographies');
  // Layer names carry a year or a Congress number ("2026 State Legislative Districts - Upper", "120th Congressional Districts"),
  // which change; match on the rest.
  const layer = (pattern: RegExp): unknown => {
    if (typeof geographies !== 'object' || geographies === null) return undefined;
    const key = Object.keys(geographies).find((k) => pattern.test(k));
    const list = key === undefined ? undefined : field(geographies, key);
    return Array.isArray(list) ? list[0] : undefined;
  };
  const state = field(layer(/^States$/), 'STATE');
  const number = (value: unknown): number | null => {
    const n = Number(value);
    return value !== undefined && value !== '' && Number.isInteger(n) && n > 0 ? n : null;
  };
  const matched = field(match, 'matchedAddress');
  return {
    matched: typeof matched === 'string' ? matched : '',
    point: [x, y],
    arizona: state === '04',
    ld: number(field(layer(/State Legislative Districts - Upper$/), 'BASENAME')),
    cd: number(field(layer(/Congressional Districts$/), 'BASENAME')),
  };
}

function field(value: unknown, key: string): unknown {
  return typeof value === 'object' && value !== null ? (value as Record<string, unknown>)[key] : undefined;
}
