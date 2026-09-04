import { defaultLocale, locales, type Locale } from './config';
import { ui, type UIKey } from './ui';

/** Read the active locale from a request URL (`/es/about` → `es`). */
export function getLocaleFromUrl(url: URL): Locale {
  const [, first] = url.pathname.split('/');
  return (locales as readonly string[]).includes(first)
    ? (first as Locale)
    : defaultLocale;
}

/** `const t = useTranslations(locale); t('nav.about')` */
export function useTranslations(locale: Locale = defaultLocale) {
  return function t(key: UIKey): string {
    return ui[locale]?.[key] ?? ui[defaultLocale][key];
  };
}

/**
 * Prefix an internal path with the locale — except the default locale, which
 * stays unprefixed. `localizedPath('/about', 'en')` → `/about`;
 * `localizedPath('/about', 'es')` → `/es/about`.
 */
export function localizedPath(path: string, locale: Locale = defaultLocale): string {
  const clean = path.startsWith('/') ? path : `/${path}`;
  return locale === defaultLocale ? clean : `/${locale}${clean}`;
}
