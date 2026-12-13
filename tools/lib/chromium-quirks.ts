// Console messages headless Chromium produces that real browsers do not, and that are not ours to fix. The smoke test counts each
// ignored message and lists it at the end, so a quirk that stops appearing can be removed. Anything not listed still fails.
export const chromiumQuirks: { label: string; re: RegExp }[] = [
  {
    // From the cure tracker: headless Chromium draws WebGL in software (SwiftShader). MapLibre reads pixels back to find what is under a
    // click, and the driver warns about the stall. Real browsers on real graphics hardware don't.
    label: 'software WebGL warns about a GPU stall on the precinct map',
    re: /^\[\.WebGL-[0-9a-fx]+\]GL Driver Message \(OpenGL, Performance, GL_CLOSE_PATH_NV, High\): GPU stall due to ReadPixels/,
  },
];
