// Loads the site's starting content (content/) into an EmDash site through EmDash's own CLI, so EmDash handles signing in.
//
//   npx emdash login --url https://azld8cures.com        (once: signs you in with your passkey; stores your session for the CLI)
//   npm run content:load -- --url https://azld8cures.com
//
// content/<collection>/<slug>.md: a front matter block (`key: value` lines; for officials, `links:` then `  - Label | https://…`),
// then the body in Markdown, which EmDash turns into rich text. A document's `pdf:` is the address of its PDF: it is downloaded
// once into .cache/content-files/ and uploaded to the media library; so is an official's `photo:` (its alt text is their name). A page's
// `photo:` is a file in content/photos/, with `photo_alt:` and, for the credit, `photo_credit:` and `photo_credit_url:`.
// `draft: true` loads an entry unpublished.
//
// Entries that already exist are left alone, so running this again never overwrites edits made in the admin. --update overwrites
// them with the files' content (and pending drafts become the files' content too). --photos adds only the photo and its credit to
// existing pages that have no photo yet, and changes nothing else in them; with --replace too, it also swaps the
// photo of pages whose photo is a different file. --dry-run shows what would happen.
import { execFile } from 'node:child_process';
import { existsSync } from 'node:fs';
import { mkdir, mkdtemp, readdir, readFile, rm, stat, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { basename, join } from 'node:path';
import { parseArgs, promisify } from 'node:util';
import { type Collection, collections, type Entry, parseEntry } from './lib/content-files.ts';

const root = new URL('../', import.meta.url).pathname;
const run = promisify(execFile);

const { values: args } = parseArgs({
  options: {
    url: { type: 'string' },
    update: { type: 'boolean', default: false },
    photos: { type: 'boolean', default: false },
    replace: { type: 'boolean', default: false },
    'dry-run': { type: 'boolean', default: false },
    only: { type: 'string' },
  },
});
const url = args.url || process.env.EMDASH_URL;
if (!url) {
  console.error(
    'usage: npm run content:load -- --url https://your-site [--update | --photos [--replace]] [--dry-run] [--only officials | pages/about]',
  );
  process.exit(2);
}
if (args.update && args.photos) {
  console.error('--update and --photos are alternatives: --update already loads the photos');
  process.exit(2);
}
if (args.replace && !args.photos) {
  console.error('--replace goes with --photos');
  process.exit(2);
}

const tmp = await mkdtemp(join(tmpdir(), 'ld8-content-'));
const summary = { created: 0, updated: 0, skipped: 0, failed: 0 };
try {
  for (const collection of collections) {
    const dir = join(root, 'content', collection);
    if (!existsSync(dir)) continue;
    for (const file of (await readdir(dir)).filter((f) => f.endsWith('.md')).sort()) {
      const entry = parseEntry(collection, file.replace(/\.md$/, ''), await readFile(join(dir, file), 'utf8'));
      if (args.only && args.only !== collection && args.only !== `${collection}/${entry.slug}`) continue;
      try {
        await load(entry);
      } catch (error) {
        summary.failed++;
        console.error(`✗ ${collection}/${entry.slug}: ${error instanceof Error ? error.message : String(error)}`);
      }
    }
  }
} finally {
  await rm(tmp, { recursive: true, force: true });
}
console.log(
  `\n${args['dry-run'] ? 'dry run: ' : ''}${summary.created} created, ${summary.updated} updated, ${summary.skipped} skipped (already there), ${summary.failed} failed`,
);
if (summary.failed > 0) process.exit(1);

async function load(entry: Entry): Promise<void> {
  const name = `${entry.collection}/${entry.slug}`;
  const existing = await getEntry(entry.collection, entry.slug);
  if (existing && args.photos && entry.collection === 'pages' && entry.photo && wantsPhoto(entry.photo, existing.data.photo)) {
    await addPhoto(entry, entry.photo, existing);
    return;
  }
  if (existing && !args.update) {
    summary.skipped++;
    console.log(`· ${name}: already there, skipped`);
    return;
  }
  if (args['dry-run']) {
    if (existing) summary.updated++;
    else summary.created++;
    console.log(`${existing ? '↻' : '+'} ${name}: would ${existing ? 'update' : 'create'}${entry.draft ? ' (draft)' : ''}`);
    return;
  }

  const data = { ...entry.data };
  if (entry.pdf) data.pdf = await pdfValue(entry.pdf, existing?.data.pdf);
  if (entry.photo) data.photo = await photoValue(entry.photo, entry.photoAlt ?? String(entry.data.title ?? ''), existing?.data.photo);
  const dataFile = join(tmp, `${entry.collection}-${entry.slug}.json`);
  await writeFile(dataFile, JSON.stringify(data));
  const draft = entry.draft ? ['--draft'] : [];
  if (existing) {
    await emdash(['content', 'update', entry.collection, entry.slug, '--rev', existing.rev, '--file', dataFile, ...draft]);
    summary.updated++;
    console.log(`↻ ${name}: updated${entry.draft ? ' (draft)' : ''}`);
  } else {
    await emdash(['content', 'create', entry.collection, '--slug', entry.slug, '--file', dataFile, ...draft]);
    summary.created++;
    console.log(`+ ${name}: created${entry.draft ? ' (draft)' : ''}`);
  }
}

/** Whether --photos sets a page's photo: when it has none, or with --replace when it has another file. */
function wantsPhoto(photo: string, current: unknown): boolean {
  if (!current) return true;
  return args.replace && !(isRecord(current) && current.filename === photo);
}

/** Sets a page's photo and credit on an existing entry, leaving its other fields as they are in the admin. */
async function addPhoto(entry: Entry, photo: string, existing: Existing): Promise<void> {
  const name = `${entry.collection}/${entry.slug}`;
  // Saving publishes the entry's whole draft, so one with edits waiting, or never published, only gets the photo in its draft.
  const draft = !existing.published || existing.pendingEdits;
  const verb = existing.data.photo ? 'replace' : 'add';
  if (args['dry-run']) {
    summary.updated++;
    console.log(`↻ ${name}: would ${verb} the photo${draft ? ' (to its draft)' : ''}`);
    return;
  }
  const data: Record<string, unknown> = { photo: await photoValue(photo, entry.photoAlt ?? '', undefined) };
  // A field the file leaves out is cleared, so a new photo never keeps the old one's credit.
  for (const key of ['photo_credit', 'photo_credit_url']) data[key] = entry.data[key] ?? null;
  const dataFile = join(tmp, `${entry.collection}-${entry.slug}-photo.json`);
  await writeFile(dataFile, JSON.stringify(data));
  const command = ['content', 'update', entry.collection, entry.slug, '--rev', existing.rev, '--file', dataFile];
  await emdash(draft ? [...command, '--draft'] : command);
  summary.updated++;
  console.log(`↻ ${name}: photo ${verb === 'add' ? 'added' : 'replaced'}${draft ? ' to its draft: publish it in the admin' : ''}`);
}

interface Existing {
  rev: string;
  data: Record<string, unknown>;
  published: boolean;
  /** Edits saved in the admin and not published yet. */
  pendingEdits: boolean;
}

async function getEntry(collection: Collection, slug: string): Promise<Existing | null> {
  try {
    const out = await emdash(['content', 'get', collection, slug, '--raw', '--json']);
    const item = JSON.parse(out) as Record<string, unknown>;
    if (typeof item._rev !== 'string' || !isRecord(item.data)) throw new Error(`unexpected answer for ${collection}/${slug}`);
    return {
      rev: item._rev,
      data: item.data,
      published: item.status === 'published',
      pendingEdits: Boolean(item.draftRevisionId) && item.draftRevisionId !== item.liveRevisionId,
    };
  } catch (error) {
    if (error instanceof Error && /not found/i.test(error.message)) return null;
    throw error;
  }
}

/** A file field's value for a PDF: reuses the entry's current file when it's the same one, else downloads and uploads it. */
async function pdfValue(source: string, current: unknown): Promise<Record<string, unknown>> {
  const local = await download(source, 'application/pdf');
  const size = (await stat(local)).size;
  if (isRecord(current) && current.filename === basename(local) && current.size === size) return current;
  const { id, filename, mimeType, storageKey } = await upload(local);
  return { id, filename, mimeType, size, meta: { storageKey } };
}

/** An image field's value, in the shape the admin saves; reuses the entry's current image when it's the same file. */
async function photoValue(source: string, alt: string, current: unknown): Promise<Record<string, unknown>> {
  const local = /^https?:/.test(source) ? await download(source, 'image/') : join(root, 'content', 'photos', source);
  if (isRecord(current) && current.filename === basename(local)) return current;
  const { id, filename, mimeType, storageKey, width, height } = await upload(local, alt);
  return { id, provider: 'local', alt, width, height, filename, mimeType, meta: { storageKey } };
}

async function upload(file: string, alt?: string): Promise<Record<string, unknown> & { id: string; storageKey: string }> {
  const media = JSON.parse(await emdash(['media', 'upload', file, '--json', ...(alt ? ['--alt', alt] : [])])) as Record<string, unknown>;
  const { id, storageKey } = media;
  if (typeof id !== 'string' || typeof storageKey !== 'string') throw new Error(`the upload of ${basename(file)} returned no file`);
  return { ...media, id, storageKey };
}

/** Downloads a file once into .cache/content-files/, checking that the server says it is the expected type. */
async function download(source: string, expectedType: string): Promise<string> {
  const dir = join(root, '.cache', 'content-files');
  const file = join(dir, basename(new URL(source).pathname));
  if (existsSync(file)) return file;
  await mkdir(dir, { recursive: true });
  const res = await fetch(source, { headers: { 'user-agent': 'Mozilla/5.0 (ld8-website content loader)' } });
  const type = res.headers.get('content-type') ?? '';
  if (!res.ok || !type.startsWith(expectedType)) throw new Error(`${source} answered ${res.status} ${type}`);
  await writeFile(file, new Uint8Array(await res.arrayBuffer()));
  return file;
}

/** Runs the EmDash CLI against the site; its stdout, or an error carrying its message. */
async function emdash(command: string[]): Promise<string> {
  try {
    const { stdout } = await run(join(root, 'node_modules', '.bin', 'emdash'), [...command, '--url', url ?? ''], {
      cwd: root,
      maxBuffer: 16 * 1024 * 1024,
      env: { ...process.env, NO_COLOR: '1' },
    });
    // The CLI prints progress lines before the JSON; the JSON starts at the first line that opens an object.
    const start = stdout.search(/^[[{]/m);
    return start >= 0 ? stdout.slice(start) : stdout;
  } catch (error) {
    const output = isRecord(error) ? `${String(error.stderr ?? '')}${String(error.stdout ?? '')}` : '';
    const message = output.replace(/\s+/g, ' ').trim() || (error instanceof Error ? error.message : String(error));
    throw new Error(message);
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}
