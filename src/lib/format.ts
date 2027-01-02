/**
 * Date formatting. The Worker runs in UTC and EmDash stores datetimes in UTC,
 * so every formatter pins Arizona time (no DST) — otherwise a 7 pm meeting
 * would render as 2 am the next day.
 */
const TIME_ZONE = 'America/Phoenix';

const formatters = {
  dateTime: new Intl.DateTimeFormat('en-US', { dateStyle: 'medium', timeStyle: 'short', timeZone: TIME_ZONE }),
  dateTimeFull: new Intl.DateTimeFormat('en-US', { dateStyle: 'full', timeStyle: 'short', timeZone: TIME_ZONE }),
  date: new Intl.DateTimeFormat('en-US', { dateStyle: 'long', timeZone: TIME_ZONE }),
  dateFull: new Intl.DateTimeFormat('en-US', { dateStyle: 'full', timeZone: TIME_ZONE }),
  time: new Intl.DateTimeFormat('en-US', { timeStyle: 'short', timeZone: TIME_ZONE }),
};

export function formatDate(value: string | Date | null | undefined, style: keyof typeof formatters = 'date') {
  if (!value) return '';
  const date =
    typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value)
      ? new Date(`${value}T12:00:00-07:00`) // a bare calendar date: noon in Arizona, so it never slips a day
      : new Date(value);
  return Number.isNaN(date.getTime()) ? String(value) : formatters[style].format(date);
}

/** The Arizona calendar day of an instant, as YYYY-MM-DD. */
export function arizonaDay(value: string | Date) {
  return new Intl.DateTimeFormat('en-CA', { timeZone: TIME_ZONE }).format(new Date(value));
}

/** An instant as Google Sheets counts dates: days since December 30, 1899, in Arizona time (always UTC-7). */
export function sheetDateTime(value: Date): number {
  return (value.getTime() / 3_600_000 - 7) / 24 + 25_569;
}

/**
 * When an event happens, in Arizona time: "Tuesday, January 12, 2027, 6:00 PM – 7:45 PM".
 * All-day events show the day (or days); an end on another day shows in full.
 */
export function formatEventTime(start: string, end: string | null, allDay: boolean) {
  if (allDay) {
    // An all-day end is exclusive: an event on the 12th ends at midnight starting the 13th.
    const last = end ? new Date(new Date(end).getTime() - 1) : null;
    return last && arizonaDay(last) !== arizonaDay(start)
      ? `${formatDate(start, 'dateFull')} – ${formatDate(last, 'dateFull')}`
      : formatDate(start, 'dateFull');
  }
  if (!end) return formatDate(start, 'dateTimeFull');
  const sameDay = arizonaDay(end) === arizonaDay(start);
  return `${formatDate(start, 'dateTimeFull')} – ${formatDate(end, sameDay ? 'time' : 'dateTimeFull')}`;
}

/** ISO string for a <time datetime> attribute. */
export function isoDate(value: string | Date | null | undefined) {
  if (!value) return undefined;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? undefined : date.toISOString();
}

export const eventTypeLabels: Record<string, string> = {
  'monthly-meeting': 'Monthly meeting',
  'candidate-event': 'Candidate event',
  'volunteer-fair': 'Volunteer fair',
  fundraiser: 'Fundraiser',
  other: 'Event',
};

export const documentCategoryLabels: Record<string, string> = {
  bylaws: 'Bylaws',
  minutes: 'Minutes',
  resolutions: 'Resolutions',
  'pc-resources': 'PC resources',
  other: 'Other documents',
};
