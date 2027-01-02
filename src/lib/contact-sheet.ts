// Adds a row to the committee's contact spreadsheet in Google Sheets, for the contact form. The site acts as a Google "service account",
// a robot that can open only the files shared with it, and holds no key: Cloudflare proves to Google which Worker is asking, and adds the
// sign-in to each request outside the Worker (GOOGLE_SHEETS in cloudflare.config.ts). Node's tests (tools/test-contact-sheet.ts) give it
// a made-up one.
// Signing in: https://developers.cloudflare.com/workers/configuration/federated-credentials/google-cloud/
// Adding a row: https://developers.google.com/workspace/sheets/api/reference/rest/v4/spreadsheets.values/append
import { errorCode } from './form.ts';
import { asObject, readJson } from './json.ts';

const TIMEOUT_MS = 8000;

/** What the site uses of Cloudflare's federated credential binding: fetch, signed in to Google. */
export interface GoogleBinding {
  fetch(url: string, init: RequestInit): Promise<Response>;
}

/** Text stays text. A number is how Sheets takes a date (sheetDateTime in format.ts). */
export type Cell = string | number;

export interface ContactSheet {
  google: GoogleBinding | undefined;
  sheetId: string | undefined;
}

/** Adds the cells as a new last row of the spreadsheet's first tab. null when it worked, or what went wrong, safe to log. */
export async function addRow(cells: Cell[], { google, sheetId }: ContactSheet): Promise<string | null> {
  if (!google || !sheetId) return 'the GOOGLE_SHEETS binding or CONTACT_SHEET_ID is missing';
  // RAW: what a visitor typed is kept as text, never run as a formula.
  const query = new URLSearchParams({ valueInputOption: 'RAW', insertDataOption: 'INSERT_ROWS' });
  const range = encodeURIComponent(`A:${String.fromCharCode(64 + cells.length)}`);
  const address = `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(sheetId)}/values/${range}:append?${query}`;
  try {
    const response = await google.fetch(address, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ values: [cells] }),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (response.ok) return null;
    // Google's status only ("PERMISSION_DENIED"): its message can hold more.
    const { status } = asObject((await readJson(response)).error);
    return `Sheets answered ${response.status}${typeof status === 'string' ? ` ${status}` : ''}`;
  } catch (error) {
    // A sign-in Google refused is an error whose message starts with Cloudflare's code for it.
    const code = error instanceof Error ? /^(gcp_\w+|authorization_error|Internal error)\b/.exec(error.message)?.[1] : undefined;
    return `could not ask Google (${code ?? errorCode(error)})`;
  }
}
