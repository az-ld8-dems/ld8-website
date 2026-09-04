import { createReader } from '@keystatic/core/reader';
import keystaticConfig from '../../keystatic.config';
import { defaultLocale, type Locale } from '../i18n/config';

/**
 * Read Keystatic content at build time.
 *
 * `createReader` uses the Node filesystem, which is available while Astro
 * prerenders the (static) public pages. The Keystatic *admin* never uses this —
 * it talks to GitHub directly.
 */
export const reader = createReader(process.cwd(), keystaticConfig);

// Collection keys are generated as `${name}_${locale}` (see keystatic.config.ts).
// The reader's types don't index well by a computed string, so narrow here.
const collections = reader.collections as unknown as Record<
  string,
  {
    all: () => Promise<Array<{ slug: string; entry: Record<string, any> }>>;
    read: (slug: string) => Promise<Record<string, any> | null>;
  }
>;

export async function listPosts(locale: Locale = defaultLocale) {
  const entries = await collections[`posts_${locale}`].all();
  return entries
    .filter((e) => !e.entry.draft)
    .sort(
      (a, b) =>
        new Date(b.entry.publishDate).getTime() -
        new Date(a.entry.publishDate).getTime(),
    );
}

export async function listEvents(locale: Locale = defaultLocale) {
  const entries = await collections[`events_${locale}`].all();
  return entries.sort(
    (a, b) =>
      new Date(a.entry.startDateTime).getTime() -
      new Date(b.entry.startDateTime).getTime(),
  );
}

/** Events whose start (or end, if given) is in the future. */
export async function listUpcomingEvents(locale: Locale = defaultLocale) {
  const now = Date.now();
  const entries = await listEvents(locale);
  return entries.filter((e) => {
    const end = e.entry.endDateTime ?? e.entry.startDateTime;
    return new Date(end).getTime() >= now;
  });
}

export async function listOfficials(locale: Locale = defaultLocale) {
  const entries = await collections[`officials_${locale}`].all();
  return entries.sort((a, b) => (a.entry.order ?? 0) - (b.entry.order ?? 0));
}

export async function listPages(locale: Locale = defaultLocale) {
  return collections[`pages_${locale}`].all();
}

export async function getPage(slug: string, locale: Locale = defaultLocale) {
  return collections[`pages_${locale}`].read(slug);
}
