/**
 * Reads the committee's Google Calendar feed (iCalendar text) into a list of
 * upcoming events: recurring events expanded into dates, moved or cancelled
 * occurrences applied, and every time pinned to an instant.
 *
 * Pure: no fetching and no runtime clock, so Node can test it (tools/test-calendar.ts).
 */
import ICAL from 'ical.js';

export interface CalendarEvent {
  /** Unique per occurrence: the event's UID plus its start. */
  id: string;
  title: string;
  /** ISO instant; for all-day events, noon Arizona time on the first day. */
  start: string;
  /** ISO instant, or null when the feed gives no end. */
  end: string | null;
  allDay: boolean;
  location: string;
  /** Plain text; Google may send HTML, which is reduced to text. */
  description: string;
}

export interface ReadOptions {
  /** Events that end before this are left out. */
  from: Date;
  /** Events that start after this are left out. */
  until: Date;
  limit?: number;
}

// Arizona doesn't observe daylight saving time, so a time with no zone ("floating")
// is read as -07:00 all year.
const ARIZONA_OFFSET_MS = 7 * 60 * 60 * 1000;
// A guard against runaway recurrence rules; a daily event for 30 years is ~11,000.
const MAX_OCCURRENCES = 20_000;

export function readCalendarFeed(ics: string, { from, until, limit = 50 }: ReadOptions): CalendarEvent[] {
  const root = new ICAL.Component(ICAL.parse(ics));
  for (const zone of root.getAllSubcomponents('vtimezone')) ICAL.TimezoneService.register(zone);

  // A recurring event's moved or cancelled occurrences arrive as separate VEVENTs
  // with the same UID and a RECURRENCE-ID.
  const masters: ICAL.Event[] = [];
  const exceptions = new Map<string, ICAL.Event[]>();
  for (const component of root.getAllSubcomponents('vevent')) {
    const event = new ICAL.Event(component);
    if (event.isRecurrenceException()) {
      exceptions.set(event.uid, [...(exceptions.get(event.uid) ?? []), event]);
    } else {
      masters.push(event);
    }
  }

  const events: CalendarEvent[] = [];
  for (const master of masters) {
    for (const exception of exceptions.get(master.uid) ?? []) master.relateException(exception);
    if (!master.isRecurring()) {
      if (!cancelled(master)) add(events, master, master.startDate, master.endDate, from, until);
      continue;
    }
    const iterator = master.iterator();
    for (let n = 0; n < MAX_OCCURRENCES; n++) {
      const next = iterator.next();
      if (!next) break;
      const details = master.getOccurrenceDetails(next);
      if (toDate(details.startDate) > until) break;
      if (!cancelled(details.item)) add(events, details.item, details.startDate, details.endDate, from, until);
    }
  }

  events.sort((a, b) => a.start.localeCompare(b.start) || a.title.localeCompare(b.title));
  return events.slice(0, limit);
}

function add(events: CalendarEvent[], event: ICAL.Event, startTime: ICAL.Time, endTime: ICAL.Time | null, from: Date, until: Date): void {
  const start = toDate(startTime);
  const end = endTime ? toDate(endTime) : null;
  // An all-day event's end is the (exclusive) next day, so it still shows on its last day.
  if ((end ?? start) <= from || start > until) return;
  events.push({
    id: `${event.uid}/${startTime.toString()}`,
    title: event.summary?.trim() || 'Untitled event',
    start: startTime.isDate ? noonInArizona(startTime).toISOString() : start.toISOString(),
    end: end ? end.toISOString() : null,
    allDay: startTime.isDate,
    location: event.location?.trim() ?? '',
    description: toPlainText(event.description ?? ''),
  });
}

function cancelled(event: ICAL.Event): boolean {
  return String(event.component.getFirstPropertyValue('status') ?? '').toUpperCase() === 'CANCELLED';
}

/** The instant a calendar time stands for. */
function toDate(time: ICAL.Time): Date {
  if (time.isDate) return new Date(arizonaWallClock(time)); // midnight starting the day, in Arizona
  if (time.zone && time.zone !== ICAL.Timezone.localTimezone) return time.toJSDate();
  return new Date(arizonaWallClock(time)); // floating time: Arizona
}

function arizonaWallClock(time: ICAL.Time): number {
  return Date.UTC(time.year, time.month - 1, time.day, time.hour, time.minute, time.second) + ARIZONA_OFFSET_MS;
}

function noonInArizona(time: ICAL.Time): Date {
  return new Date(Date.UTC(time.year, time.month - 1, time.day, 12) + ARIZONA_OFFSET_MS);
}

const ENTITIES: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' };

/** Google Calendar descriptions may be HTML; keep their text and line breaks. */
export function toPlainText(value: string): string {
  return value
    .replace(/<br\s*\/?>|<\/(p|div|li)>/gi, '\n')
    .replace(/<[^>]*>/g, '')
    .replace(/&(#\d+|#x[0-9a-f]+|[a-z]+);/gi, (match, code: string) => {
      if (code.startsWith('#x') || code.startsWith('#X')) return String.fromCodePoint(Number.parseInt(code.slice(2), 16));
      if (code.startsWith('#')) return String.fromCodePoint(Number.parseInt(code.slice(1), 10));
      return ENTITIES[code.toLowerCase()] ?? match;
    })
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

export type TextPart = { text: string } | { url: string };

/** Splits text so web addresses can render as links (and nothing else as HTML). */
export function linkify(text: string): TextPart[] {
  const parts: TextPart[] = [];
  let last = 0;
  for (const match of text.matchAll(/https?:\/\/[^\s<>"]+[^\s<>".,;:!?)\]]/g)) {
    const index = match.index ?? 0;
    if (index > last) parts.push({ text: text.slice(last, index) });
    parts.push({ url: match[0] });
    last = index + match[0].length;
  }
  if (last < text.length) parts.push({ text: text.slice(last) });
  return parts;
}

/** A web address as link text: without the scheme, which says nothing to a reader (and Lighthouse's link-text audit rejects full addresses). */
export function linkText(url: string): string {
  return url.replace(/^https?:\/\//i, '');
}

/** The feed address for a Google Calendar embed URL (its `src` is the calendar ID). */
export function feedUrlFromEmbed(embedUrl: string): string | null {
  if (!embedUrl) return null;
  const id = new URL(embedUrl).searchParams.get('src');
  if (!id) return null;
  // Embeds may carry the ID base64-encoded.
  const decoded = id.includes('@') ? id : base64ToText(id);
  if (!decoded?.includes('@')) return null;
  return `https://calendar.google.com/calendar/ical/${encodeURIComponent(decoded)}/public/basic.ics`;
}

function base64ToText(value: string): string | null {
  try {
    return atob(value);
  } catch {
    return null;
  }
}
