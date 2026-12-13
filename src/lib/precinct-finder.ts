// The precinct finder on the server: the precinct data, indexed once per Worker instance, and the geocoder at its configured address.
import { env } from 'cloudflare:workers';
import data from '../data/precincts.json';
import { type Finding, findByAddress } from './finder.ts';
import { geocode } from './geocode.ts';
import { type Precinct, type PrecinctData, PrecinctIndex } from './precincts.ts';

export type { Finding } from './finder.ts';

// The JSON's inferred types are looser than the data's (arrays, not [lon, lat] pairs); tools/fetch-precincts.ts writes it in this
// shape and tools/test-precincts.ts checks it.
const index = new PrecinctIndex(data as unknown as PrecinctData);

/** LD8's precincts by name, for the list a visitor can pick from. */
export const precinctList: readonly Precinct[] = [...index.precincts].sort((a, b) => a.name.localeCompare(b.name));

export function precinctById(id: unknown): Precinct | null {
  return typeof id === 'string' ? (index.precincts.find((p) => p.id === id) ?? null) : null;
}

export function findPrecinct(input: unknown): Promise<Finding> {
  return findByAddress(input, (address) => geocode(address, { url: env.GEOCODER_URL }), index);
}
