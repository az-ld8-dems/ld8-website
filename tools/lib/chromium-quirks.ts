// Console messages headless Chromium produces that real browsers do not, and that are not ours to fix. The smoke test counts each
// ignored message and lists it at the end, so a quirk that stops appearing can be removed. Anything not listed still fails.
// None yet; the cure tracker's list is the place to look when the precinct map (WebGL) arrives.
export const chromiumQuirks: { label: string; re: RegExp }[] = [];
