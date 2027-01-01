// Console messages Playwright's WebKit build produces that real Safari does not, and that are not ours to fix. The smoke test counts
// each ignored message and lists it at the end, so a quirk that stops appearing can be removed. Anything not listed still fails.
export const webkitQuirks: { label: string; re: RegExp }[] = [
  {
    // The precinct map loads its label glyphs while it settles. When a test moves on to the next page first, WebKit cancels those
    // requests and MapLibre warns about each one, with status 0. Chromium stays quiet; Firefox's counterpart is in firefox-quirks.ts.
    // Only cancelled requests for the map's own glyphs: a missing file answers 404, which fails the run on its own.
    label: 'map glyph requests cancelled by leaving the page',
    re: /^Unable to load glyph range \d+, \d+-\d+\. Rendering codepoint U\+[0-9A-F]+ locally instead\. Error: AJAXError: Load failed \(0\): \/lib\/fonts\//,
  },
  {
    // The same for the map's workers: leaving the page while they start (the smoke test submits the address form right away) cancels
    // their script, and MapLibre reports each one. A worker that is really broken still fails the run: a missing file answers 404, and
    // with no worker the map has no precincts, so the smoke test's click on it finds none.
    label: 'map workers cancelled by leaving the page',
    re: /^Error: Worker failed to load\. Check that the worker URL is correct\./,
  },
];
