/**
 * Upcoming events from the committee's public Google Calendar, which is the
 * one place events are entered. The feed is fetched on the server and kept
 * for a few minutes per Worker instance, so pages don't wait on Google each time.
 */
import { env } from 'cloudflare:workers';
import { type CalendarEvent, feedUrlFromEmbed, readCalendarFeed } from './calendar-feed';
import { GOOGLE_CALENDAR_EMBED_URL } from './site';

export type { CalendarEvent } from './calendar-feed';

/** How far ahead the event lists look. */
const WINDOW_DAYS = 60;
const FRESH_MS = 10 * 60 * 1000;
// After a failed fetch, try again soon rather than keep the failure for the full ten minutes.
const RETRY_MS = 60 * 1000;
const TIMEOUT_MS = 5000;

/** null = the calendar couldn't be read: show a link to it instead of an empty list. */
export type UpcomingEvents = CalendarEvent[] | null;

let cache: { at: number; ttl: number; ics: string | null } | null = null;

export async function listCalendarEvents(limit = 50): Promise<UpcomingEvents> {
  const ics = await loadFeed();
  if (ics === null) return null;
  const now = new Date();
  try {
    return readCalendarFeed(ics, {
      from: now,
      until: new Date(now.getTime() + WINDOW_DAYS * 24 * 60 * 60 * 1000),
      limit,
    });
  } catch (error) {
    console.error('[calendar] could not read the feed:', error);
    return null;
  }
}

/** The feed address: CALENDAR_FEED_URL (the tests point it at a local file), else the embedded calendar's public feed. */
function feedUrl(): string | null {
  return env.CALENDAR_FEED_URL || feedUrlFromEmbed(GOOGLE_CALENDAR_EMBED_URL);
}

async function loadFeed(): Promise<string | null> {
  if (cache && Date.now() - cache.at < cache.ttl) return cache.ics;
  const url = feedUrl();
  if (!url) return null;
  let ics: string | null = null;
  let fetched = false;
  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(TIMEOUT_MS) });
    if (res.ok) {
      ics = await res.text();
      fetched = true;
    } else console.error(`[calendar] feed answered ${res.status}`);
  } catch (error) {
    console.error('[calendar] could not fetch the feed:', error);
  }
  // On a failed fetch, keep serving the last good copy (if any) and try again soon.
  if (!fetched) ics = cache?.ics ?? null;
  cache = { at: Date.now(), ttl: fetched ? FRESH_MS : RETRY_MS, ics };
  return ics;
}
