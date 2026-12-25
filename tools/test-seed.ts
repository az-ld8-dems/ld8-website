// Checks .emdash/seed.json, the site's content types: it applies to an empty database (EmDash's own `--validate` misses some errors,
// and a seed that fails on a real site stops setup halfway), and every field the pages read exists in it.
import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { promisify } from 'node:util';
import { documentCategoryLabels, eventTypeLabels } from '../src/lib/format.ts';

const root = new URL('../', import.meta.url).pathname;
const seedPath = join(root, '.emdash', 'seed.json');

const dir = await mkdtemp(join(tmpdir(), 'ld8-seed-'));
try {
  const { stdout } = await promisify(execFile)(
    join(root, 'node_modules', '.bin', 'emdash'),
    ['seed', seedPath, '--database', join(dir, 'test.db')],
    {
      cwd: root,
    },
  );
  assert.match(stdout, /Collections: 5 created/);
} finally {
  await rm(dir, { recursive: true, force: true });
}

// The fields the pages and src/lib/content.ts use, by collection. A renamed or removed field fails here, not on the live site.
const used: Record<string, string[]> = {
  posts: ['title', 'excerpt', 'featured_image', 'content'],
  events: ['title', 'event_type', 'starts_at', 'ends_at', 'location_name', 'location_address', 'link', 'content'],
  documents: ['title', 'category', 'document_date', 'excerpt', 'pdf', 'content'],
  officials: ['title', 'office', 'congressional_district', 'sort_order', 'photo', 'links', 'content'],
  pages: ['title', 'excerpt', 'photo', 'photo_credit', 'photo_credit_url', 'content'],
};
const seed: { collections: { slug: string; fields: { slug: string }[] }[] } = JSON.parse(readFileSync(seedPath, 'utf8'));
for (const [collection, fields] of Object.entries(used)) {
  const found = seed.collections.find((c) => c.slug === collection);
  assert.ok(found, `the seed has no "${collection}" collection`);
  const have = new Set(found.fields.map((f) => f.slug));
  for (const f of fields) assert.ok(have.has(f), `${collection}.${f} is used by the pages but not in the seed`);
}

// The select options the pages label must match the seed's.
const options = (collection: string, field: string): string[] => {
  const f = seed.collections.find((c) => c.slug === collection)?.fields.find((x) => x.slug === field) as
    | { validation?: { options?: string[] } }
    | undefined;
  return f?.validation?.options ?? [];
};
assert.deepEqual(options('events', 'event_type').toSorted(), Object.keys(eventTypeLabels).toSorted());
assert.deepEqual(options('documents', 'category').toSorted(), Object.keys(documentCategoryLabels).toSorted());
console.log('test-seed: ok');
