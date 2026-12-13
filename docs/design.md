# Design

The public site follows the **Arizona LD8 Democrats design system** (Claude artifact `VmUiLbvLFEoQkvpbUgPm9n`, version
`1792785154-4559`, read 2026-12-13), the same system the cure tracker (`Ballot-Wrangler/cure-tracker`, its `docs/design.md`) follows.
Warm paper ground, ink text, the logo blue `brand` (#1f497d) as the voice, Sonoran copper `accent` for the one call to action per view,
desert gold `sun` for decoration only, Barlow Condensed headings and Public Sans body. Light and dark follow the browser setting
(`prefers-color-scheme`); there is no theme switch, because the public pages run no JavaScript.

The tracker also uses Frostline (avi.me's design system) for components LD8 lacks. This site does not: the precinct map (finder PR 3)
needed nothing Frostline has that the site lacked. Its answer is the LD8 card, its list a plain `.field` select, its notices short
muted lines, and it opens no dialog or sheet, so it uses no Frostline component and no Frostline script. So the token names here are LD8's
own, unprefixed (`--accent` is copper, `--surface` is the panel color), unlike the tracker, which renames those two to make room for
Frostline's. If Frostline comes in, rename them as the tracker does (`--ld8-accent`, `--ld8-surface`) and add its alias block.

## Who supplies what

| Piece | From | Where |
| --- | --- | --- |
| Tokens: color light and dark, type, space, radius, shadow | LD8 `tokens.json` | `src/styles/tokens.css` |
| Fonts: Barlow Condensed 700 and Public Sans variable, Latin subset WOFF2, self-hosted (the CSP allows `font-src 'self'` only) | LD8 `fonts/`, the same files as the tracker | `public/fonts/`, `@font-face` in `tokens.css`. The EmDash admin keeps its own Noto Sans, vendored in `vendor/fonts/noto-sans/` (vendor/README.md) |
| Logo: the state-outline wordmark, and its dark-theme variant | LD8 `assets/Logos/`, as WebP (the tracker's copies) | `public/img/`, swapped with `<picture>` and a `prefers-color-scheme: dark` source, so no JavaScript |
| Site icon: navy square, gold sun, white bridge | LD8 `ld8-icon.svg` (a draft; the tracker's `favicon.svg`) | `public/favicon.svg` |
| Header: sticky, logo left, nav and the Donate button right, a hard 2px line (`shadow-header`), not a blur; wraps on phones, no menu | LD8 Header | `Header.astro` |
| Nav links: 600 weight, `sun` underline on hover, `brand` underline and color on the current page | LD8 Header | `Header.astro` |
| Kicker (13/16 700 uppercase, 1px tracking), h1 48/50, h2 36/40, h3 26/30 in Barlow Condensed, lead 20/30, body 16/26, small 13/20 | LD8 type | `global.css` (`.kicker`, `.lead`) |
| Home hero title: `display-xl` 60/60 | LD8 type | `index.astro` |
| Buttons: primary (`brand`), accent (`accent`, the one warm ask: Donate), ghost; 44px tall, 48px on touch, never a fixed width | LD8 Button | `.button`, `.button--accent`, `.button--ghost` in `global.css` |
| Card: hairline `border`, `radius-lg`, `surface-raised`, `shadow-card`, Barlow h3 title, muted text | LD8 EventCard / card | `.card` in `global.css`; home news, the finder's answer |
| Footer: `surface` panel, small text, Barlow headings, then a `deep` band holding the legal disclaimer | LD8 Footer | `Footer.astro` |
| Form fields: 2px `border-strong`, `radius`, `surface-raised`, 44px (48px on touch) | LD8 NewsletterForm input | `.field` in `global.css`; contact and the finder |
| Select arrow (`appearance: none` removes the native one): a chevron in `ink`, light and dark | ours | `.field select` in `global.css` |
| The precinct map: precinct lines in `ink`, the answer outlined and filled in `brand`, the pin in `accent` on a `surface-raised` ring, LD8's edge dashed; the street map is Protomaps' light or dark flavor by `prefers-color-scheme` | ours (the design system has no map); the colors are its tokens, read at run time | `src/scripts/precinct-map.ts`, `.finder-map` in `find-your-precinct.astro` |
| Event list, document list, officials list, the finder's facts | ours (the design system has none); built from its tokens | the pages' scoped styles |

## Tokens

Names and values are the design system's. The site's old names are gone, replaced like this:

| Old | New |
| --- | --- |
| `--color-bg`, `--color-white` (white) | `--bg` (warm paper), `--surface-raised` (cards, inputs) |
| `--color-surface` | `--surface` |
| `--color-ink`, `--color-muted`, `--color-border` | `--ink`, `--muted`, `--border` (plus `--border-strong` for controls) |
| `--color-primary` #0b3d91, `--color-link` | `--brand` #1f497d |
| `--color-primary-hover`, `--color-link-hover` | `--brand-strong` |
| `--color-accent` flag red #b31942 | `--accent` copper #b4501f |
| `--color-on-dark` | `--on-brand`, `--on-accent`, `--on-deep` by ground |
| `--color-focus` | `--focus` |
| system-ui, Georgia | `--font-sans` Public Sans, `--font-display` Barlow Condensed |
| `--step-*` modular scale | the design system's fixed sizes (`--text-small`, `--text-lead`, h1 to h3 in `global.css`) |
| `--radius` 6px, `--radius-lg` 12px | 8px, 16px; `--radius-sm` 4px, `--radius-pill` |

Dark values sit under `@media (prefers-color-scheme: dark)` only (the tracker also has a `data-theme` copy for its switch; this site
has no switch). `color-scheme: light dark` lets form controls and scrollbars follow.

Spacing keeps the codebase scale (`space-3xs` to `space-3xl`, 2px to 72px), container 72rem, narrow 42rem, gutter 16px (24px from 768px).
Paragraphs and lists stay at 68ch.

## What differs from the design system, on purpose

- The header is sticky from 768px up only. On a phone the nav wraps to three rows (the design system wraps rather than hiding links
  behind a menu), and a sticky header that tall would cover a third of the screen.
- No language link in the header: the site is English only for now (`src/i18n/config.ts`). It goes in when Spanish does.
- No Spotlight or sun motif yet: no page has a feature to spotlight. Use `deep` and `sun` as the design system says when one does.
- The footer has no "affiliated parties" column yet; add it when the committee confirms which links to list.
- The dark logo is the design system's derived recolor, which its README flags for the committee to approve. The tracker already ships it.

## Accessibility

Body text 4.5:1 or better on its ground in both themes (the design system's values are checked for it), a 3px `focus` ring with a 2px
offset, 44px targets (48px on touch), motion only inside `prefers-reduced-motion: no-preference`. axe runs on every page in light and dark
at phone and desktop width (`npm run smoke`), and Lighthouse must stay 100 for accessibility, best practices and SEO (`npm run lighthouse`).
