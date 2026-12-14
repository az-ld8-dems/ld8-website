// @ts-check

import cloudflare from '@astrojs/cloudflare';
import react from '@astrojs/react';
import { d1, r2 } from '@emdash-cms/cloudflare';
import { defineConfig, fontProviders } from 'astro/config';
import emdash from 'emdash/astro';

import { defaultLocale, locales } from './src/i18n/config.ts';
import notoSans from './vendor/fonts/noto-sans/faces.json' with { type: 'json' };

// The deployed address. The board demo runs on azld8cures.com; switch this to
// https://azld8dems.org at cutover. It sets canonical URLs and the origin the
// EmDash admin's passkeys are bound to, so it must match where setup is done.
const SITE_URL = process.env.SITE_URL ?? 'https://azld8cures.com';

// One @font-face per vendored file. The local provider takes a non-empty list, and each face's character set as a list.
function notoSansVariants() {
  const variants = notoSans.map((face) => ({
    src: /** @type {[string]} */ ([`./vendor/fonts/noto-sans/${face.file}`]),
    weight: face.weight,
    style: face.style === 'italic' ? /** @type {const} */ ('italic') : /** @type {const} */ ('normal'),
    unicodeRange: /** @type {[string, ...string[]]} */ (face.unicodeRange),
  }));
  const [first, ...rest] = variants;
  if (!first) throw new Error('vendor/fonts/noto-sans/faces.json lists no fonts');
  return /** @type {[typeof first, ...typeof rest]} */ ([first, ...rest]);
}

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

  // The local runtime keeps its data in .cloudflare/state/; the test server gives each run a folder of its own
  // (tools/lib/test-server.ts).
  adapter: cloudflare(process.env.LD8_TEST_STATE ? { persistState: { path: process.env.LD8_TEST_STATE } } : {}),

  // `react()` is required: the EmDash admin is a React app.
  integrations: [
    react(),
    emdash({
      database: d1({ binding: 'DB' }),
      storage: r2({ binding: 'MEDIA' }),
      // EmDash's admin would download Noto Sans from Google Fonts on every build, and a failed download fails the build. The same
      // files are vendored instead and registered below under the name the admin reads.
      fonts: false,
    }),
  ],

  // The EmDash admin's font, Noto Sans, from vendor/fonts/noto-sans/ (see vendor/README.md): the character sets EmDash loads
  // by default, each in normal and italic. The admin page includes it when `--font-emdash` is registered. The public site's own
  // fonts are plain @font-face rules in src/styles/tokens.css.
  fonts: [
    {
      provider: fontProviders.local(),
      name: 'Noto Sans',
      cssVariable: '--font-emdash',
      fallbacks: ['ui-sans-serif', 'system-ui', 'sans-serif'],
      options: {
        variants: notoSansVariants(),
      },
    },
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
