# azld8dems.org

Static site for the **Arizona LD8 Democratic Committee**, replacing the old
WordPress/Elementor site.

- **Framework:** [Astro](https://astro.build) — every public page is prerendered
  to static HTML; only the Keystatic admin + OAuth routes run on demand.
- **CMS:** [Keystatic](https://keystatic.com) in **GitHub storage mode**.
  Volunteers sign in with GitHub and edits are committed to this repo.
- **Hosting:** Cloudflare Workers with static assets (`@astrojs/cloudflare` v14
  adapter). One Worker serves the prerendered pages and the on-demand
  `/keystatic` routes.
- **Styling:** hand-written CSS. Design tokens in
  [`src/styles/tokens.css`](src/styles/tokens.css); component styles use Astro
  scoped `<style>` blocks. Mobile-first.
- **i18n:** Astro i18n routing, `en` only for now, structured so `es` (etc.) can
  be added later without moving any English URL.

---

## Prerequisites

- Node 24.20+ (`.nvmrc` pins it)
- A GitHub account that is a member of the org owning this repo
- A Cloudflare account (for deploy)

> **TypeScript stays on 5.x.** TS 7 (the native compiler) is GA but doesn't yet
> expose the programmatic API `astro check` needs — it hard-fails on 7. Bump when
> [withastro/roadmap#1321](https://github.com/withastro/roadmap/discussions/1321)
> ships. Every other dependency is on its current major.

## Local development

```bash
npm install
cp .env.example .env             # build-time vars (Keystatic values — see below)
cp .dev.vars.example .dev.vars   # same secrets, for the Worker runtime locally
npm run dev
```

- Site: <http://127.0.0.1:4321>
- Content admin: <http://127.0.0.1:4321/keystatic>

Without those filled in, the site still builds and runs — the admin UI just
can't authenticate with GitHub.

> `astro dev` and the production build both run on Cloudflare's `workerd`
> runtime now (adapter v14). Prerendering is pinned to Node
> (`prerenderEnvironment: 'node'` in `astro.config.mjs`) because the build-time
> content read needs `node:fs`.
>
> `workerd` is ESM-only, and Keystatic's API-route dependency chain still pulls
> in a few CJS-only packages (`cookie`, …). `astro.config.mjs` pre-bundles them
> (`vite.optimizeDeps.include`) so `astro dev` doesn't throw
> `exports is not defined` on `/api/keystatic/*`. Remove that block once Keystatic
> ships an ESM-clean server build.

## Scripts

| Command           | What it does                                  |
| ----------------- | --------------------------------------------- |
| `npm run dev`     | Dev server (`workerd` via Vite plugin)        |
| `npm run build`   | Production build to `dist/`                   |
| `npm run preview` | Build, then serve on the real Workers runtime |
| `npm run deploy`  | Build, then `wrangler deploy`                 |
| `npm run check`   | `astro check` (type-check `.astro` + TS)      |

---

## Keystatic + GitHub OAuth setup

Content is edited by volunteers, so Keystatic runs in **GitHub mode** from the
start (not local mode). This needs a **GitHub App** on the org.

### 1. Create the GitHub App

Org → **Settings → Developer settings → GitHub Apps → New GitHub App**

- **Homepage URL:** `https://azld8dems.org`
- **Callback URL:** add both
  - `http://127.0.0.1:4321/api/keystatic/github/oauth/callback`
  - `https://azld8dems.org/api/keystatic/github/oauth/callback`
- **Request user authorization (OAuth) during installation:** on
- **Webhook:** off
- **Permissions → Repository:**
  - Contents: **Read and write**
  - Metadata: **Read-only**
  - Pull requests: **Read and write**
- **Where can this GitHub App be installed:** Only on this account

Create it, then **Install** it on the org and grant it access to this repo.

### 2. Collect the values

From the App's settings page:

- **Client ID** → `KEYSTATIC_GITHUB_CLIENT_ID`
- **Generate a client secret** → `KEYSTATIC_GITHUB_CLIENT_SECRET`
- The App's public slug (last segment of `github.com/apps/<slug>`) →
  `PUBLIC_KEYSTATIC_GITHUB_APP_SLUG`
- `KEYSTATIC_SECRET` → generate: `openssl rand -hex 32`

For local dev put the three server secrets in **both** `.env` (build time) and
`.dev.vars` (Worker runtime); `PUBLIC_KEYSTATIC_GITHUB_APP_SLUG` only needs to be
in `.env`. **Never commit any of them** — this repo is public.

### 3. Point Keystatic at the repo

In [`keystatic.config.ts`](keystatic.config.ts), set `GITHUB_REPO` to
`"<org>/<repo>"`.

### 4. Test the editing flow

1. `npm run dev`
2. Open `/keystatic`, click **Sign in with GitHub**, authorize the App.
3. Create a Pages entry with slug `about` — it renders at `/about`.
4. Confirm the change landed as a commit/PR on GitHub.

---

## Deployment (Cloudflare Workers)

Worker config is [`wrangler.jsonc`](wrangler.jsonc) (`name`, `main` →
`@astrojs/cloudflare/entrypoints/server`, `assets` → `./dist`).

**First deploy:**

```bash
npx wrangler login
npx wrangler secret put KEYSTATIC_GITHUB_CLIENT_ID
npx wrangler secret put KEYSTATIC_GITHUB_CLIENT_SECRET
npx wrangler secret put KEYSTATIC_SECRET
npm run deploy
```

`PUBLIC_KEYSTATIC_GITHUB_APP_SLUG` is inlined at build time, so it comes from the
build environment's `.env` / CI env, not a Worker secret.

Secrets live **only** in Cloudflare (or your CI secret store) — nothing sensitive
is committed.

> Astro sessions are turned off (`session: false` in `astro.config.mjs`), so the
> adapter does **not** provision a `SESSION` KV namespace. Keystatic auth is
> cookie-based and unaffected.

---

## Content model (Keystatic collections)

Each collection is generated once per active locale, e.g. `posts_en`. Files land
in `content/<collection>/<locale>/<slug>/` — a top-level `content/` dir, not
`src/content/` (which Astro reserves for its own content collections). They're
read at build time via `@keystatic/core/reader` in [`src/lib/content.ts`](src/lib/content.ts).

| Collection  | Purpose                              | Key fields                                               |
| ----------- | ------------------------------------ | -------------------------------------------------------- |
| `posts`     | News / announcements                 | title, publishDate, draft, summary, heroImage, body      |
| `events`    | Meetings, candidate events, fairs, … | title, eventType, start/end, location, link, description |
| `officials` | Elected officials directory          | name, title, order, photo, links[], bio                  |
| `pages`     | About, Bylaws, PC Resources, …       | title (+ slug), description, updatedDate, body           |

**Alt text is required** wherever an image can be added — the image field is a
conditional/object where alt text has a min-length rule, so an image can't be
saved without a description.

---

## Accessibility

Built in from the start:

- Semantic landmarks (`header` / `nav` / `main#main-content` / `footer`),
  single `h1` per page, ordered heading levels.
- Skip-to-content link ([`src/components/SkipLink.astro`](src/components/SkipLink.astro)).
- Visible `:focus-visible` outline on everything; a stronger variant on buttons.
- Design tokens chosen for WCAG AA contrast (ratios noted in `tokens.css`).
- Contact form uses real `<label for>`, `required`, and `aria-describedby`.
- `prefers-reduced-motion` respected in the reset.

---

## Internationalization

- `src/i18n/config.ts` — the active-locales list (single source of truth,
  imported by `astro.config.mjs` and `keystatic.config.ts`).
- `src/i18n/ui.ts` — every chrome string (nav, buttons, footer, form labels).
- `src/i18n/utils.ts` — `useTranslations(locale)`, `getLocaleFromUrl`,
  `localizedPath` (default locale stays unprefixed).
- `src/i18n/nav.ts` — top-level navigation definition.

Adding a locale = add it to `config.ts`, add a matching block to `ui.ts`,
populate `content/<collection>/<newlocale>/`. English URLs don't change.

---

## Deferred (not yet wired — intentionally)

Being added after the GitHub OAuth editing flow is verified:

- Full content migration from WordPress
- `/news/[slug]` and `/events/[slug]` detail routes
- Contact form backend: an Astro API route (`src/pages/api/contact.ts`,
  `prerender = false`) + Cloudflare Turnstile
- `public/_headers` with CSP / `X-Frame-Options` / etc.
- GitHub Actions: Lighthouse CI (a11y/perf thresholds against the Worker
  preview URL), `lychee` broken-link check
- `dependabot.yml` (npm + github-actions)
