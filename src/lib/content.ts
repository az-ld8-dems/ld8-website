import { type EmDashCollections, getEmDashCollection, getEmDashEntry } from 'emdash';
import { defaultLocale, type Locale } from '../i18n/config';

/**
 * Content reads from EmDash (D1), on each request. Public queries only return
 * published entries. Collection and field names come from .emdash/seed.json.
 *
 * Every helper throws on a query error rather than rendering an empty page, so
 * a broken database shows up as a 500 in the logs instead of a silent "no posts".
 */

// Each collection's data type comes from emdash-env.d.ts, which EmDash generates
// from the schema when the dev server starts (keep it committed and up to date).
type Collection = keyof EmDashCollections;
type Filter = Parameters<typeof getEmDashCollection>[1];

async function list<C extends Collection>(collection: C, options: Filter = {}) {
  const { entries, error } = await getEmDashCollection(collection, options);
  if (error) throw error;
  return entries;
}

async function one<C extends Collection>(collection: C, slug: string) {
  const { entry, error } = await getEmDashEntry(collection, slug);
  if (error) throw error;
  return entry ?? null;
}

export function listPosts(locale: Locale = defaultLocale, limit?: number) {
  return list('posts', { locale, limit, orderBy: { published_at: 'desc' } });
}

export function getPost(slug: string) {
  return one('posts', slug);
}

/** Events that haven't ended yet, soonest first. */
export async function listUpcomingEvents(locale: Locale = defaultLocale, limit?: number) {
  const events = await list('events', { locale, orderBy: { starts_at: 'asc' } });
  const now = Date.now();
  const upcoming = events.filter((e) => new Date(e.data.ends_at ?? e.data.starts_at).getTime() >= now);
  return limit ? upcoming.slice(0, limit) : upcoming;
}

export function getEvent(slug: string) {
  return one('events', slug);
}

export function listDocuments(locale: Locale = defaultLocale) {
  return list('documents', { locale, orderBy: { document_date: 'desc', title: 'asc' } });
}

export function getDocument(slug: string) {
  return one('documents', slug);
}

export function listOfficials(locale: Locale = defaultLocale) {
  return list('officials', { locale, orderBy: { sort_order: 'asc', title: 'asc' } });
}

export function getPage(slug: string) {
  return one('pages', slug);
}
