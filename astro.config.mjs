// @ts-check
import { defineConfig } from 'astro/config';
import cloudflare from '@astrojs/cloudflare';
import react from '@astrojs/react';
import keystatic from '@keystatic/astro';

import { locales, defaultLocale } from './src/i18n/config.ts';

// https://astro.build/config
export default defineConfig({
  site: 'https://azld8dems.org',

  // "Hybrid": every page is prerendered to static HTML by default. Keystatic's
  // injected admin + OAuth routes opt out with `prerender = false`, so only they
  // run on demand in the deployed Worker.
  output: 'static',

  // Astro 7's default (`'jsx'`) strips whitespace between inline elements the way
  // JSX does, which silently eats spaces around <a>/<code> in hand-written prose
  // when a tag wraps to a new line. Keep HTML-aware compression — safer for a
  // multi-editor project. (Markdoc content renders via set:html and is unaffected.)
  compressHTML: true,
  adapter: cloudflare({
    // Sharp at build time for prerendered pages. Adapter v14's default is
    // 'cloudflare-binding' (runtime Images binding); we don't need that.
    imageService: 'compile',
    // Adapter v14 prerenders in `workerd` by default. Our build-time content
    // read (@keystatic/core/reader) needs `node:fs`, so prerender in Node.
    prerenderEnvironment: 'node',
  }),

  // Nothing here uses Astro sessions (Keystatic auth is cookie-based); opting
  // out avoids the adapter auto-provisioning a `SESSION` KV namespace.
  session: false,

  // `react()` must come before `keystatic()` — the Keystatic admin UI is a React app.
  integrations: [react(), keystatic()],

  i18n: {
    defaultLocale,
    locales: [...locales],
    routing: {
      // English stays at unprefixed URLs (/about). A future locale lands at
      // /es/about without changing any existing English URL.
      prefixDefaultLocale: false,
    },
  },

  vite: {
    // Astro 7's dev server runs on `workerd` (ESM-only). Keystatic's API-route
    // dependency chain includes CJS-only packages (`cookie`, …); workerd's ESM
    // loader throws "exports is not defined" on them at dev time. Pre-bundling
    // them to ESM fixes it. (Production `astro build` is unaffected — Rolldown
    // already converts these.)
    optimizeDeps: {
      include: [
        '@keystatic/astro > @keystatic/core',
        'cookie',
        'superstruct',
        'emery',
        '@sindresorhus/slugify',
        'escape-string-regexp',
      ],
    },
  },
});
