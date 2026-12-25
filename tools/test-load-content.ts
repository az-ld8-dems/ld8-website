// Checks the content loader's file format (tools/load-content.ts) and that every file in content/ reads and fits the site's seed.
import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { parseEntry } from './lib/content-files.ts';

const root = new URL('../', import.meta.url).pathname;

const official = parseEntry(
  'officials',
  'pat-example',
  '---\ntitle: Pat Example\noffice: Sample Senator\nsort_order: 10\nphoto: https://example.org/pat.jpg\nlinks:\n  - Website | https://example.org/pat\n  - X | https://example.org/x\n---\nA made-up bio.\n',
);
assert.deepEqual(official, {
  collection: 'officials',
  slug: 'pat-example',
  draft: false,
  pdf: null,
  photo: 'https://example.org/pat.jpg',
  photoAlt: null,
  data: {
    title: 'Pat Example',
    office: 'Sample Senator',
    sort_order: 10,
    links: [
      { label: 'Website', url: 'https://example.org/pat' },
      { label: 'X', url: 'https://example.org/x' },
    ],
    content: 'A made-up bio.',
  },
});

const page = parseEntry(
  'pages',
  'sample',
  '---\ntitle: Sample: a page\ndraft: true\n---\n<!--\nA note for editors.\n-->\n## Heading\n\nText with a | bar.\n',
);
assert.equal(page.draft, true);
assert.deepEqual(page.data, { title: 'Sample: a page', content: '## Heading\n\nText with a | bar.' });

const withPhoto = parseEntry('pages', 'p', '---\ntitle: P\nphoto: p.jpg\nphoto_alt: A made-up view\nphoto_credit: Pat Example\n---\n');
assert.equal(withPhoto.photo, 'p.jpg');
assert.equal(withPhoto.photoAlt, 'A made-up view');
assert.deepEqual(withPhoto.data, { title: 'P', photo_credit: 'Pat Example' }, 'the photo and its alt text are not fields of their own');

const doc = parseEntry('documents', 'd', '---\ntitle: D\ncategory: minutes\npdf: https://example.org/d.pdf\n---\n');
assert.equal(doc.pdf, 'https://example.org/d.pdf');
assert.equal('content' in doc.data, false);

assert.throws(() => parseEntry('pages', 'x', 'no front matter'), /no front matter/);
assert.throws(() => parseEntry('pages', 'x', '---\ntitle: X\nnot a field\n---\n'), /can't read/);
assert.equal(
  parseEntry('officials', 'x', '---\ntitle: X\noffice: Sample U.S. Representative\ncongressional_district: 4\n---\n').data
    .congressional_district,
  4,
  'the congressional district is read as a number',
);

// Every content file reads, uses only fields the seed has, and gives the seed's select fields one of their options.
type Field = { slug: string; type: string; validation?: { options?: string[] } };
const seed: { collections: { slug: string; fields: Field[] }[] } = JSON.parse(readFileSync(join(root, '.emdash', 'seed.json'), 'utf8'));
let count = 0;
for (const collection of ['pages', 'officials', 'documents'] as const) {
  const fields = seed.collections.find((c) => c.slug === collection)?.fields ?? [];
  for (const file of readdirSync(join(root, 'content', collection)).filter((f) => f.endsWith('.md'))) {
    const entry = parseEntry(collection, file.slice(0, -3), readFileSync(join(root, 'content', collection, file), 'utf8'));
    const where = `content/${collection}/${file}`;
    assert.ok(entry.data.title, `${where} has no title`);
    assert.ok(!/^["'].*["']$/.test(String(entry.data.title)), `${where}: the title is in quotes, which would show on the site`);
    if (collection !== 'officials') assert.ok(entry.data.content || entry.pdf || entry.photo, `${where} has no body, PDF or photo`);
    for (const [key, value] of Object.entries(entry.data)) {
      const field = fields.find((f) => f.slug === key);
      assert.ok(field, `${where}: "${key}" is not a field of ${collection}`);
      const options = field.validation?.options;
      if (options) assert.ok(options.includes(String(value)), `${where}: ${key} "${String(value)}" is not one of ${options.join(', ')}`);
      if (field.type === 'integer') assert.ok(Number.isInteger(value), `${where}: ${key} is not a whole number`);
    }
    // The precinct finder lists a U.S. Representative only for their district (src/lib/representatives.ts); without one, everyone gets them.
    if (collection === 'officials' && /Representative, CD/.test(String(entry.data.office))) {
      assert.ok(entry.data.congressional_district, `${where} is a U.S. Representative with no congressional_district`);
      assert.ok(
        String(entry.data.office).endsWith(`CD${String(entry.data.congressional_district)}`),
        `${where}: the office and the district differ`,
      );
    }
    if (entry.pdf) assert.match(entry.pdf, /^https:\/\/\S+\.pdf$/, `${where}: pdf is not a PDF address`);
    if (entry.photo && collection === 'pages') {
      assert.ok(existsSync(join(root, 'content', 'photos', entry.photo)), `${where}: content/photos/${entry.photo} doesn't exist`);
      assert.ok(entry.photoAlt, `${where}: the photo has no photo_alt`);
    } else if (entry.photo) {
      assert.match(entry.photo, /^https:\/\/\S+\.(jpe?g|png|webp)$/, `${where}: photo is not an image address`);
    }
    count++;
  }
}
assert.ok(count > 0, 'no content files found');
console.log(`test-load-content: ok (${count} files)`);
