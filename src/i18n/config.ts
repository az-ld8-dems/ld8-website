/**
 * Single source of truth for active locales.
 *
 * Consumed by:
 *   - astro.config.mjs  → Astro's i18n routing
 *   - keystatic.config.ts → one parallel collection set per locale
 *   - src/i18n/*        → UI string lookup + path helpers
 *
 * To add Spanish later: add `'es'` here, run the site, and Keystatic will show
 * `Posts (es)` etc. writing to `src/content/posts/es/`. English URLs never move.
 */
export const locales = ['en'] as const;

export type Locale = (typeof locales)[number];

export const defaultLocale: Locale = 'en';

export const localeNames: Record<Locale, string> = {
  en: 'English',
};
