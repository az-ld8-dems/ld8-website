// @ts-check

import cloudflare from '@astrojs/cloudflare';
import react from '@astrojs/react';
import { d1, r2 } from '@emdash-cms/cloudflare';
import { defineConfig } from 'astro/config';
import emdash from 'emdash/astro';

import { defaultLocale, locales } from './src/i18n/config.ts';

// The deployed address. The board demo runs on azld8cures.com; switch this to
// https://azld8dems.org at cutover. It sets canonical URLs and the origin the
// EmDash admin's passkeys are bound to, so it must match where setup is done.
const SITE_URL = process.env.SITE_URL ?? 'https://azld8cures.com';

// https://astro.build/config
export default defineConfig({
  site: SITE_URL,

  // Content lives in D1 and is read on each request, so an edit in the admin
  // shows up without a rebuild. Pages that never touch content (e.g. the
  // precinct map) can still opt into `export const prerender = true`.
  output: 'server',

  // Astro 7's default (`'jsx'`) strips whitespace between inline elements the way
  // JSX does, which silently eats spaces around <a>/<code> in hand-written prose
  // when a tag wraps to a new line. Keep HTML-aware compression.
  compressHTML: true,

  adapter: cloudflare(),

  // `react()` is required: the EmDash admin is a React app.
  integrations: [
    react(),
    emdash({
      database: d1({ binding: 'DB' }),
      storage: r2({ binding: 'MEDIA' }),
    }),
  ],

  i18n: {
    defaultLocale,
    locales: [...locales],
    routing: {
      // English stays at unprefixed URLs (/about). A future locale lands at
      // /es/about without changing any existing English URL.
      prefixDefaultLocale: false,
    },
  },
});
