// Checks how the precinct map's street-map file is served (src/lib/tiles.ts): whole, by range, by suffix, HEAD, and when it's missing.
import assert from 'node:assert/strict';
import { serveTiles, TILES_KEY, type TileBucket, type TileObject, tilesReady } from '../src/lib/tiles.ts';

const SIZE = 1000;
// What the bucket was last asked for.
const last: { asked: { key: string; range: string | null } | null } = { asked: null };
const bucket = (present: boolean): TileBucket => ({
  head: async (key) => (present && key === TILES_KEY ? {} : null),
  get: async (key, { range }) => {
    last.asked = { key, range: range.get('range') };
    if (!present || key !== TILES_KEY) return null;
    const object: TileObject = { body: new Blob(['x']).stream(), size: SIZE, httpEtag: '"made-up"' };
    const header = range.get('range');
    const m = header?.match(/^bytes=(\d*)-(\d*)$/);
    if (m?.[1]) object.range = { offset: Number(m[1]), length: Number(m[2]) - Number(m[1]) + 1 };
    else if (m?.[2]) object.range = { suffix: Number(m[2]) };
    return object;
  },
});
const get = (headers: Record<string, string> = {}, method = 'GET') =>
  serveTiles(new Request('http://x/tiles/ld8.pmtiles', { method, headers }), bucket(true));

let res = await get();
assert.equal(res.status, 200);
assert.equal(res.headers.get('content-length'), String(SIZE));
assert.equal(res.headers.get('accept-ranges'), 'bytes');
assert.match(res.headers.get('cache-control') ?? '', /^public/);
assert.deepEqual(last.asked, { key: TILES_KEY, range: null });

res = await get({ range: 'bytes=0-16383' });
assert.equal(res.status, 206);
assert.equal(res.headers.get('content-range'), `bytes 0-16383/${SIZE}`);
assert.equal(last.asked?.range, 'bytes=0-16383', 'the range is passed on');
res = await get({ range: 'bytes=100-199' });
assert.equal(res.headers.get('content-range'), `bytes 100-199/${SIZE}`);
assert.equal(res.headers.get('content-length'), '100');
res = await get({ range: 'bytes=-50' });
assert.equal(res.headers.get('content-range'), `bytes 950-999/${SIZE}`);

res = await get({}, 'HEAD');
assert.equal(res.status, 200);
assert.equal(await res.text(), '', 'HEAD has no body');
assert.equal((await get({}, 'POST')).status, 405);

const missing = await serveTiles(new Request('http://x/tiles/ld8.pmtiles'), bucket(false));
assert.equal(missing.status, 404);
assert.equal(missing.headers.get('cache-control'), 'no-store', 'a missing file is not cached');
assert.equal((await serveTiles(new Request('http://x/tiles/ld8.pmtiles'), undefined)).status, 404);

assert.equal(await tilesReady(bucket(true)), true);
assert.equal(await tilesReady(bucket(false)), false);
assert.equal(await tilesReady(undefined), false);
const broken: TileBucket = {
  head: async () => {
    throw new Error('made-up R2 failure');
  },
  get: async () => null,
};
assert.equal(await tilesReady(broken), false, 'a failing bucket: no street map, no error page');
process.stdout.write('test-tiles: ok\n');
