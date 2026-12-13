// Checks the EmDash admin's vendored font (vendor/fonts/noto-sans/, registered in astro.config.mjs): every face listed in faces.json
// has its file, every file is listed, each character set comes in normal and italic, and each file is a WOFF2 font.
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';

const dir = new URL('../vendor/fonts/noto-sans/', import.meta.url);
const faces: { file: string; subset: string; style: string; weight: string; unicodeRange: string[] }[] = JSON.parse(
  readFileSync(new URL('faces.json', dir), 'utf8'),
);
const files = readdirSync(dir).filter((f) => f.endsWith('.woff2'));
assert.deepEqual([...faces.map((f) => f.file)].sort(), [...files].sort(), 'faces.json and the .woff2 files differ');
const subsets = ['latin', 'latin-ext', 'cyrillic', 'cyrillic-ext', 'greek', 'greek-ext', 'devanagari', 'vietnamese'];
for (const subset of subsets) {
  for (const style of ['normal', 'italic']) {
    assert.equal(faces.filter((f) => f.subset === subset && f.style === style).length, 1, `${subset} ${style}`);
  }
}
assert.equal(faces.length, subsets.length * 2);
for (const face of faces) {
  assert.equal(face.weight, '100 900', face.file);
  assert.ok(face.unicodeRange.length > 0 && face.unicodeRange.every((r) => /^U\+[0-9A-F]+(-[0-9A-F]+)?$/.test(r)), face.file);
  const head = readFileSync(new URL(face.file, dir)).subarray(0, 4).toString('latin1');
  assert.equal(head, 'wOF2', `${face.file} is not a WOFF2 file`);
}
const latin = faces.find((f) => f.subset === 'latin' && f.style === 'normal');
assert.ok(latin?.unicodeRange.includes('U+0000-00FF'), 'the Latin face covers basic Latin');
assert.ok(readFileSync(new URL('OFL.txt', dir), 'utf8').includes('SIL Open Font License'), 'the licence is there');
process.stdout.write('test-fonts: ok\n');
