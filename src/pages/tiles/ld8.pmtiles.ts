// The precinct map's street map, from the media bucket (src/lib/tiles.ts).
import { env } from 'cloudflare:workers';
import type { APIRoute } from 'astro';
import { serveTiles } from '../../lib/tiles';

export const ALL: APIRoute = ({ request }) => serveTiles(request, env.MEDIA);
