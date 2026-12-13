/**
 * Site-wide settings that aren't worth a CMS field.
 */

/**
 * The committee's public Google Calendar, embedded on /events.
 * Google Calendar → Settings → (the calendar) → Integrate calendar → "Embed code":
 * paste the iframe's `src` here. The calendar must be public.
 * Empty = the embed is hidden and only the CMS event list shows.
 */
// From the old site's Events Calendar page (azld8dems.org, December 2026).
export const GOOGLE_CALENDAR_EMBED_URL =
  'https://calendar.google.com/calendar/embed?height=600&wkst=1&bgcolor=%23ffffff&ctz=America%2FPhoenix&showTitle=0&showPrint=0&showTabs=0&showCalendars=0&src=YXpsZDhkZW1vY3JhdHNAZ21haWwuY29t&color=%23039BE5';

/**
 * The embed address with Arizona time pinned. Google's embed takes a `ctz`
 * parameter; without it the calendar shows times in the viewer's zone, which
 * is wrong for anyone out of state. null when there's no calendar.
 */
export const GOOGLE_CALENDAR_SRC = GOOGLE_CALENDAR_EMBED_URL
  ? (() => {
      const url = new URL(GOOGLE_CALENDAR_EMBED_URL);
      url.searchParams.set('ctz', 'America/Phoenix');
      return url.toString();
    })()
  : null;
