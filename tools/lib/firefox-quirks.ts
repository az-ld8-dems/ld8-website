// Console messages Firefox produces in CI that are not about the pages. The smoke test counts each ignored message and lists it at the
// end, so a quirk that stops appearing can be removed. Anything not listed still fails the run.
export const firefoxQuirks: { label: string; re: RegExp }[] = [
  {
    // From the cure tracker's CI: Firefox warns when a preloaded font was not used within a few seconds, which happens when a page in a
    // new context is not being painted yet.
    label: 'font preload warned as unused',
    re: /^\[JavaScript Warning: "The resource at .*\.woff2.* preloaded with link preload was not used within a few seconds/,
  },
  {
    // From the cure tracker's CI: GitHub's runner has no graphics, and Firefox's blocklist then refuses WebGL. The precinct map says so on
    // the page, and the smoke test accepts that notice in place of the map.
    label: 'Firefox cannot create a WebGL context here',
    re: /^\[JavaScript Warning: "Failed to create WebGL context/,
  },
  {
    // The precinct map loads MapLibre after the page is idle. When a test submits the form before that finishes, the page is left
    // mid-import and Firefox warns that the module failed to load. Chromium and WebKit stay quiet, and the smoke test already ignores
    // the aborted request. Only the map's own files under /lib/; a missing file still fails the run as a 404.
    label: 'a map module import cut off by leaving the page',
    re: /^\[JavaScript Warning: "Loading failed for the module with source “https?:\/\/127\.0\.0\.1:\d+\/lib\/[\w.-]+\.js”\./,
  },
];
