import { type EmDashCollections, getEmDashCollection, getEmDashEntry } from 'emdash';
import { defaultLocale, type Locale } from '../i18n/config';
import { districtOf, type Representative } from './representatives';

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

/** An Events entry: an event with a page of its own (the event lists come from the Google Calendar). */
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

/** The officials, for the precinct finder's answer (src/lib/representatives.ts says who represents a precinct). */
export async function listRepresentatives(locale: Locale = defaultLocale): Promise<Representative[]> {
  return (await listOfficials(locale)).map((o) => ({
    slug: o.id,
    title: o.data.title,
    office: o.data.office,
    cd: districtOf(o.data.congressional_district),
  }));
}

export function getPage(slug: string) {
  return one('pages', slug);
}
