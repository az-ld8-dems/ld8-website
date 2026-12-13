# What is vendored, and who tracks it

Files copied in by hand ship to the browser and are not npm packages, so Dependabot doesn't see them. They're listed here.

| What | Where | Tracked by |
|---|---|---|
| `maplibre-gl`, `pmtiles`, `@protomaps/basemaps` (the precinct map) | npm dev dependencies, copied into `public/lib/` by `tools/map-assets.ts` (`fflate`, which `pmtiles` needs, comes with it) | Dependabot |
| The EmDash admin's font: Noto Sans variable (weights 100-900), normal and italic, in the eight character sets EmDash loads by default (Latin, Latin Extended, Cyrillic, Cyrillic Extended, Greek, Greek Extended, Devanagari, Vietnamese) | `vendor/fonts/noto-sans/`, registered in `astro.config.mjs` with EmDash's own font download turned off (`fonts: false`); `faces.json` gives each file's character range. The same files EmDash's build fetched from Google Fonts (Noto Sans v42) on 2026-12-13. SIL Open Font License 1.1, in `OFL.txt` | By hand. If an EmDash update changes the admin's font, the admin falls back to system fonts until this is updated |
| Map glyphs: Noto Sans Regular, Medium and Italic, ranges 0-255, 256-511 and 8192-8447 (Latin, accented letters and punctuation); no sprite | `vendor/map-fonts/`, copied from the cure tracker's `vendor/map-fonts/`, which came from https://protomaps.github.io/basemaps-assets/fonts/ (the `basemaps-assets` repository, commit `028c18f713baecad011301ff7a69acc39bcc2ae7`, fetched 2026-10-26). Noto Sans is under the SIL Open Font License 1.1 | By hand |
| The street map, `ld8.pmtiles`: a Protomaps planet build cut to the box around LD8 | R2 bucket `azld8dems-media`, key `tiles/ld8.pmtiles` (README, "The precinct map's street map") | Twice a year by `street-map.yml` (it records the build date, box and size in its run summary), or by hand: record them here |
