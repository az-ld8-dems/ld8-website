/**
 * Single source of truth for active locales.
 *
 * Consumed by:
 *   - astro.config.mjs  → Astro's i18n routing
 *   - src/i18n/*        → UI string lookup + path helpers
 *
 * To add Spanish later: add `'es'` here and to EmDash's i18n config; entries get
 * an `es` translation in the admin. English URLs never move.
 */
export const locales = ['en'] as const;

export type Locale = (typeof locales)[number];

export const defaultLocale: Locale = 'en';

export const localeNames: Record<Locale, string> = {
  en: 'English',
};
