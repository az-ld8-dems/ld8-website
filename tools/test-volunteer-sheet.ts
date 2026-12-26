// Checks the volunteer spreadsheet (src/lib/volunteer-sheet.ts) with a made-up Google in place of fetch: that it signs in once and adds
// the row as it was typed, and that a failure says why without a name, an address or a key.
import assert from 'node:assert/strict';
import { addRow } from '../src/lib/volunteer-sheet.ts';
import { GOOGLE, sampleGoogle } from './lib/sample-google.ts';

const google = sampleGoogle();
const asked: string[] = [];
const working: typeof fetch = async (input, init) => {
  const url = new URL(String(input));
  asked.push(url.origin);
  const authorization = new Headers(init?.headers).get('Authorization') ?? undefined;
  const { status, body } = google.answer(url.pathname + url.search, authorization, String(init?.body ?? ''));
  return Response.json(body, { status });
};
globalThis.fetch = working;

const sheet = { account: GOOGLE.account, sheetId: GOOGLE.sheetId };
const row = ['2026-12-26', 'Sample Visitor', 'visitor@example.com', '=1+1', 'Ticked the box'];
assert.equal(await addRow(row, sheet), null);
assert.equal(await addRow(row, sheet), null);
assert.deepEqual(google.rows, [row, row]);
assert.equal(google.signIns.length, 1, 'one sign-in serves both');
assert.deepEqual(asked, ['https://oauth2.googleapis.com', 'https://sheets.googleapis.com', 'https://sheets.googleapis.com']);

// ---- failures
const problems = [
  await addRow(row, { ...sheet, account: undefined }),
  await addRow(row, { ...sheet, sheetId: undefined }),
  await addRow(row, { ...sheet, account: 'not JSON' }),
  await addRow(row, { ...sheet, account: '{"client_email":"website@example.com"}' }),
  await addRow(row, { ...sheet, sheetId: 'another-sheet' }),
  await addRow(row, { ...sheet, account: JSON.stringify({ ...JSON.parse(GOOGLE.account), client_email: 'other@example.com' }) }),
];
assert.ok(problems[0]?.includes('not set') && problems[1]?.includes('not set'));
assert.ok(problems[2]?.includes('JSON key') && problems[3]?.includes('JSON key'));
assert.equal(problems[4], 'Sheets answered 404 NOT_FOUND');
assert.equal(problems[5], "Google's sign-in answered 400 invalid_grant");
assert.ok(
  problems.every((problem) => problem && !/@|sample|visitor|PRIVATE/i.test(problem)),
  `a problem holds a name, an address or a key: ${problems.join(' | ')}`,
);
assert.equal(google.rows.length, 2);

// ---- a sign-in Google no longer takes is replaced the next time
const before = google.signIns.length;
globalThis.fetch = async () => Response.json({ error: { status: 'UNAUTHENTICATED' } }, { status: 401 });
assert.ok(await addRow(row, sheet));
globalThis.fetch = working;
assert.equal(await addRow(row, sheet), null);
assert.equal(google.signIns.length, before + 1);
process.stdout.write('test-volunteer-sheet: ok\n');
