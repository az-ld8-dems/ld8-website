// The content files' format (content/<collection>/<slug>.md), read by tools/load-content.ts and checked by tools/test-load-content.ts.

/** Collections in load order. Their fields are the seed's (.emdash/seed.json). */
export const collections = ['pages', 'officials', 'documents'] as const;
export type Collection = (typeof collections)[number];

export interface Entry {
  collection: Collection;
  slug: string;
  /** Load it unpublished. */
  draft: boolean;
  /** The address of the document's PDF, to download and upload to the media library. */
  pdf: string | null;
  /** A photo to upload to the media library: a file in content/photos/, or an address to download it from. */
  photo: string | null;
  /** What the photo shows, for people who can't see it. An official's photo has none here: it is their name. */
  photoAlt: string | null;
  /** The entry's fields, with the body (Markdown) as `content`. */
  data: Record<string, unknown>;
}

/** Reads a content file: a front matter block, then the body in Markdown (HTML comments in it are notes for editors and are dropped). */
export function parseEntry(collection: Collection, slug: string, text: string): Entry {
  const match = /^---\n([\s\S]*?)\n---\n?([\s\S]*)$/.exec(text);
  if (!match) throw new Error(`content/${collection}/${slug}.md has no front matter`);
  const [, head = '', body = ''] = match;
  const data: Record<string, unknown> = {};
  const links: { label: string; url: string }[] = [];
  let draft = false;
  let pdf: string | null = null;
  let photo: string | null = null;
  let photoAlt: string | null = null;
  let inLinks = false;
  for (const line of head.split('\n')) {
    const item = /^\s+-\s+(.+?)\s+\|\s+(\S+)$/.exec(line);
    if (inLinks && item?.[1] && item[2]) {
      links.push({ label: item[1], url: item[2] });
      continue;
    }
    const field = /^([a-z_]+):\s*(.*)$/.exec(line);
    if (!field?.[1]) throw new Error(`content/${collection}/${slug}.md: can't read "${line}"`);
    const [, key, value = ''] = field;
    inLinks = key === 'links';
    if (key === 'links') continue;
    if (key === 'draft') draft = value === 'true';
    else if (key === 'pdf') pdf = value;
    else if (key === 'photo') photo = value;
    else if (key === 'photo_alt') photoAlt = value;
    else if (key === 'sort_order' || key === 'congressional_district') data[key] = Number(value);
    else data[key] = value;
  }
  if (links.length > 0) data.links = links;
  const content = body.replace(/<!--[\s\S]*?-->\n?/g, '').trim();
  if (content) data.content = content;
  return { collection, slug, draft, pdf, photo, photoAlt, data };
}
