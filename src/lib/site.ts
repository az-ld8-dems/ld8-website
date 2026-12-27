/**
 * Site-wide settings that aren't worth a CMS field.
 */

/**
 * The committee's inbox: shown in the footer, and where the contact form's messages go. Cloudflare only delivers to an address
 * verified in its dashboard (README → Contact form), so verify a new one before changing this. Change it in cloudflare.config.ts too.
 */
export const CONTACT_ADDRESS = 'azld8democrats@gmail.com';

/**
 * Who the contact form's emails come from. Its domain must be set up for Email Sending in the site's Cloudflare account; the address
 * needs no mailbox, since replies go to the visitor. Move it to azld8dems.org at cutover, here and in cloudflare.config.ts.
 */
export const CONTACT_SENDER = 'website@azld8cures.com';

/**
 * Whether the contact form (volunteers' messages included) and the newsletter signup show and accept anything. Off since December 27,
 * 2026, because of spam, until Cloudflare Turnstile is on both (README → Contact form). While they're off, no page shows
 * CONTACT_ADDRESS either, and theirs link to the events and the past newsletters.
 */
export const FORMS_OPEN: boolean = false;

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
