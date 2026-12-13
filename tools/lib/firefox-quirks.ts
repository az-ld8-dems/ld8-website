// Console messages Firefox produces in CI that are not about the pages. The smoke test counts each ignored message and lists it at the
// end, so a quirk that stops appearing can be removed. Anything not listed still fails the run.
export const firefoxQuirks: { label: string; re: RegExp }[] = [
  {
    // From the cure tracker's CI: Firefox warns when a preloaded font was not used within a few seconds, which happens when a page in a
    // new context is not being painted yet.
    label: 'font preload warned as unused',
    re: /^\[JavaScript Warning: "The resource at .*\.woff2.* preloaded with link preload was not used within a few seconds/,
  },
];
