import { getEmDashCollection, getEmDashEntry } from 'emdash';
import type { FileValue } from 'emdash';
import { defaultLocale, type Locale } from '../i18n/config';

/**
 * Content reads from EmDash (D1), on each request. Public queries only return
 * published entries. Collection and field names come from .emdash/seed.json.
 *
 * Every helper throws on a query error rather than rendering an empty page, so
 * a broken database shows up as a 500 in the logs instead of a silent "no posts".
 */

type Data = Record<string, any>;
export interface Entry {
  /** The entry's slug (what goes in its URL). */
  id: string;
  data: Data;
}

async function list(collection: string, options: Parameters<typeof getEmDashCollection>[1] = {}) {
  const { entries, error } = await getEmDashCollection(collection, options);
  if (error) throw error;
  return entries as unknown as Entry[];
}

async function one(collection: string, slug: string) {
  const { entry, error } = await getEmDashEntry(collection, slug);
  if (error) throw error;
  return (entry ?? null) as unknown as Entry | null;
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
  const upcoming = events.filter((e) => {
    const end = e.data.ends_at ?? e.data.starts_at;
    return end && new Date(end).getTime() >= now;
  });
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

/** Where a file field's upload is served from (R2 via EmDash's media route). */
export function fileUrl(file: FileValue | null | undefined): string | null {
  if (!file) return null;
  if (file.url) return file.url;
  if (file.src) return file.src;
  const key = file.meta?.storageKey;
  return typeof key === 'string' ? `/_emdash/api/media/file/${key}` : null;
}

/** "1.2 MB" for a byte count, or null when unknown. */
export function fileSize(bytes: number | undefined): string | null {
  if (!bytes) return null;
  const units = ['bytes', 'KB', 'MB', 'GB'];
  let n = bytes;
  let i = 0;
  while (n >= 1024 && i < units.length - 1) {
    n /= 1024;
    i++;
  }
  return `${i === 0 ? n : n.toFixed(1)} ${units[i]}`;
}
