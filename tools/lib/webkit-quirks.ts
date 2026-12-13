// Console messages Playwright's WebKit build produces that real Safari does not, and that are not ours to fix. The smoke test counts
// each ignored message and lists it at the end, so a quirk that stops appearing can be removed. Anything not listed still fails.
export const webkitQuirks: { label: string; re: RegExp }[] = [];
