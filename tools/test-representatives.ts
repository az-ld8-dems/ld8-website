// Checks who the precinct finder lists as representing a precinct (src/lib/representatives.ts).
import assert from 'node:assert/strict';
import { districtOf, represents } from '../src/lib/representatives.ts';

// An editor's district, as EmDash hands it over: a number, or nothing.
assert.equal(districtOf(4), 4);
assert.equal(districtOf('3'), 3);
assert.equal(districtOf(' 1 '), 1);
for (const empty of [undefined, null, '', '  ', 0, -2, 2.5, 'CD4', Number.NaN]) {
  assert.equal(districtOf(empty), null, `${String(empty)} is no district`);
}

// Everyone for all of LD8, and the U.S. Representative only for their own district.
const senator = { cd: null };
const cd1 = { cd: 1 };
const cd4 = { cd: 4 };
assert.ok(represents(senator, 1) && represents(senator, 4), 'an official for all of LD8 represents every precinct');
assert.ok(represents(cd1, 1), 'CD1’s representative represents a CD1 precinct');
assert.ok(!represents(cd4, 1), 'CD4’s representative does not represent a CD1 precinct');
process.stdout.write('test-representatives: ok\n');
