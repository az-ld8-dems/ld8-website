// Checks the contact spreadsheet (src/lib/contact-sheet.ts) with a made-up Google: that the row is added as it was typed, and that a
// failure says why without a name or an address.
import assert from 'node:assert/strict';
import { addRow, type GoogleBinding } from '../src/lib/contact-sheet.ts';
import { GOOGLE, sampleGoogle } from './lib/sample-google.ts';

const { rows, binding } = sampleGoogle();
const sheet = { google: binding, sheetId: GOOGLE.sheetId };
const row = [46364.5, 'General question or comment', 'Sample', 'Visitor', 'visitor@example.com', '', '=1+1', 'No'];
assert.equal(await addRow(row, sheet), null);
assert.deepEqual(rows, [row]);

const failing = (error: Error): GoogleBinding => ({
  async fetch() {
    throw error;
  },
});
const problems = [
  await addRow(row, { ...sheet, google: undefined }),
  await addRow(row, { ...sheet, sheetId: undefined }),
  await addRow(row, { ...sheet, sheetId: 'another-sheet' }),
  await addRow(row, { ...sheet, google: failing(new Error('gcp_sample_denied: for visitor@example.com')) }),
  await addRow(row, { ...sheet, google: failing(new Error('Internal error (reference: 1)')) }),
  await addRow(row, { ...sheet, google: failing(new TypeError('visitor@example.com')) }),
];
assert.deepEqual(problems, [
  'the GOOGLE_SHEETS binding or CONTACT_SHEET_ID is missing',
  'the GOOGLE_SHEETS binding or CONTACT_SHEET_ID is missing',
  'Sheets answered 403 PERMISSION_DENIED',
  'could not ask Google (gcp_sample_denied)',
  'could not ask Google (Internal error)',
  'could not ask Google (TypeError)',
]);
assert.equal(rows.length, 1);
process.stdout.write('test-contact-sheet: ok\n');
