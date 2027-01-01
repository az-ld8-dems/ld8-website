// The Workers runtime module the site reads its Worker vars from. Only what the site uses is typed
// (the full types, @cloudflare/workers-types, would replace the DOM's fetch types across the project).
declare module 'cloudflare:workers' {
  export const env: {
    /** Overrides the calendar feed address (the smoke test points it at a local file). */
    CALENDAR_FEED_URL?: string;
    /** Overrides the Census geocoder's address (the smoke test points it at a made-up one). */
    GEOCODER_URL?: string;
    /** Sends the contact form's messages to the committee's inbox. */
    CONTACT_EMAIL?: import('./lib/contact.ts').EmailBinding;
    /** The contact form's rate limits: by visitor, and for everyone together. */
    CONTACT_VISITOR_LIMIT?: import('./lib/form.ts').RateLimiter;
    CONTACT_FORM_LIMIT?: import('./lib/form.ts').RateLimiter;
    /** The Mailchimp account's API key, and the audience the newsletter form adds people to. */
    MAILCHIMP_API_KEY?: string;
    MAILCHIMP_AUDIENCE_ID?: string;
    /** Overrides Mailchimp's address (the smoke test points it at a made-up one). */
    MAILCHIMP_URL?: string;
    /** Cloudflare Turnstile's two keys for the forms: the public one the page shows, and the one that confirms its answers. */
    TURNSTILE_SITE_KEY?: string;
    TURNSTILE_SECRET_KEY?: string;
    /** Overrides the address that confirms them (the smoke test points it at a made-up one). */
    TURNSTILE_URL?: string;
    /** Google Sheets, signed in as the site's service account (not in the tests), and the volunteer spreadsheet's ID, from its address. */
    GOOGLE_SHEETS?: import('./lib/volunteer-sheet.ts').GoogleBinding;
    VOLUNTEER_SHEET_ID?: string;
    /** Stands in for GOOGLE_SHEETS in the smoke test: the address of a made-up one. */
    GOOGLE_URL?: string;
    /** The newsletter form's rate limits: by visitor, and for everyone together. */
    NEWSLETTER_VISITOR_LIMIT?: import('./lib/form.ts').RateLimiter;
    NEWSLETTER_FORM_LIMIT?: import('./lib/form.ts').RateLimiter;
    /** The media bucket (EmDash's uploads); the precinct map's street-map file is kept in it too (src/lib/tiles.ts). */
    MEDIA?: import('./lib/tiles.ts').TileBucket;
  };
}
