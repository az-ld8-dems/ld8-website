// Checks src/lib/files.ts: where a document's PDF is linked from, and how its size reads.
import assert from 'node:assert/strict';
import { fileSize, fileUrl } from '../src/lib/files.ts';

// EmDash file values: a cached URL wins, then a provider's direct src, then the R2 storage key behind EmDash's media route.
assert.equal(fileUrl({ id: '1', url: '/legacy.pdf', src: '/src.pdf', meta: { storageKey: 'k.pdf' } }), '/legacy.pdf');
assert.equal(fileUrl({ id: '1', src: 'https://cdn.example.org/a.pdf' }), 'https://cdn.example.org/a.pdf');
assert.equal(fileUrl({ id: '1', meta: { storageKey: '01ABC.pdf' } }), '/_emdash/api/media/file/01ABC.pdf');
assert.equal(fileUrl({ id: '1', meta: { storageKey: 42 } }), null);
assert.equal(fileUrl({ id: '1' }), null);
assert.equal(fileUrl(null), null);
assert.equal(fileUrl(undefined), null);

assert.equal(fileSize(undefined), null);
assert.equal(fileSize(0), null);
assert.equal(fileSize(900), '900 bytes');
assert.equal(fileSize(1024), '1.0 KB');
assert.equal(fileSize(123456), '120.6 KB');
assert.equal(fileSize(5 * 1024 * 1024), '5.0 MB');
console.log('test-files: ok');
