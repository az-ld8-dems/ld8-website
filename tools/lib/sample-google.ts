// A stand-in for Google Sheets, for the volunteer spreadsheet's tests (tools/test-volunteer-sheet.ts, tools/test-contact.ts, and
// tools/lib/test-server.ts serves it to the smoke test; GOOGLE_URL points the site at it). It keeps the rows in memory. Signing in isn't
// part of it: Cloudflare does that, only for the deployed site.
import type { GoogleBinding } from '../../src/lib/volunteer-sheet.ts';

export const GOOGLE = { sheetId: 'sample-sheet' };

export function sampleGoogle() {
  const rows: string[][] = [];
  const problem = (status: number, code: string) => ({ status, body: { error: { status: code, message: 'about visitor@example.com' } } });
  /** `path` includes the query. */
  const answer = (path: string, sent: string): { status: number; body: object } => {
    const url = new URL(path, 'https://sheets.googleapis.com');
    if (decodeURIComponent(url.pathname) !== `/v4/spreadsheets/${GOOGLE.sheetId}/values/A:E:append`)
      return problem(403, 'PERMISSION_DENIED');
    if (url.searchParams.get('valueInputOption') !== 'RAW') return problem(400, 'INVALID_ARGUMENT');
    rows.push(...JSON.parse(sent).values);
    return { status: 200, body: {} };
  };
  const binding: GoogleBinding = {
    async fetch(address, init) {
      const url = new URL(address);
      if (url.origin !== 'https://sheets.googleapis.com') throw new Error('gcp_host_not_allowed: made up');
      const { status, body } = answer(url.pathname + url.search, String(init.body));
      return Response.json(body, { status });
    },
  };
  return { rows, answer, binding };
}
