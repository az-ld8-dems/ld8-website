// Adds a row to the committee's volunteer spreadsheet in Google Sheets, for the contact form. The site signs in as a Google "service
// account": a robot with a key of its own and no access but to the files shared with it, so nobody signs in and Google has no app to
// verify. Pure apart from fetch, so Node's tests (tools/test-volunteer-sheet.ts) run it with a made-up Google.
// Signing in: https://developers.google.com/identity/protocols/oauth2/service-account
// Adding a row: https://developers.google.com/workspace/sheets/api/reference/rest/v4/spreadsheets.values/append
import { asObject, readJson } from './json.ts';

const TIMEOUT_MS = 5000;
const SCOPE = 'https://www.googleapis.com/auth/spreadsheets';
const TOKEN_ADDRESS = 'https://oauth2.googleapis.com/token';

export interface VolunteerSheet {
  /** The service account's key: the whole JSON file Google gives. */
  account: string | undefined;
  sheetId: string | undefined;
  /** Google's address, when it isn't the real one (the tests). */
  url?: string | undefined;
}

/** A sign-in lasts an hour; each Worker instance keeps its own for most of that. */
let signedIn: { account: string; token: string; until: number } | null = null;

/** Adds the cells as a new last row of the spreadsheet's first tab. null when it worked, or what went wrong, safe to log. */
export async function addRow(cells: string[], { account, sheetId, url }: VolunteerSheet): Promise<string | null> {
  if (!account || !sheetId) return 'GOOGLE_SERVICE_ACCOUNT or VOLUNTEER_SHEET_ID is not set';
  const token = await signIn(account, url ? `${url}/token` : TOKEN_ADDRESS);
  if ('problem' in token) return token.problem;
  // RAW: what a visitor typed is kept as text, never run as a formula.
  const query = new URLSearchParams({ valueInputOption: 'RAW', insertDataOption: 'INSERT_ROWS' });
  const range = encodeURIComponent(`A:${String.fromCharCode(64 + cells.length)}`);
  const base = url ?? 'https://sheets.googleapis.com';
  const response = await fetch(`${base}/v4/spreadsheets/${encodeURIComponent(sheetId)}/values/${range}:append?${query}`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token.token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ values: [cells] }),
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  if (response.ok) return null;
  signedIn = null;
  // Google's status only ("PERMISSION_DENIED"): its message can hold more.
  const { status } = asObject((await readJson(response)).error);
  return `Sheets answered ${response.status}${typeof status === 'string' ? ` ${status}` : ''}`;
}

async function signIn(account: string, address: string): Promise<{ token: string } | { problem: string }> {
  if (signedIn && signedIn.account === account && Date.now() < signedIn.until) return signedIn;
  const { client_email, private_key } = readAccount(account);
  if (typeof client_email !== 'string' || typeof private_key !== 'string') {
    return { problem: "GOOGLE_SERVICE_ACCOUNT is not a service account's JSON key" };
  }
  const now = Math.floor(Date.now() / 1000);
  const claims = { iss: client_email, scope: SCOPE, aud: TOKEN_ADDRESS, iat: now, exp: now + 3600 };
  const response = await fetch(address, {
    method: 'POST',
    body: new URLSearchParams({
      grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
      assertion: await sign(claims, private_key),
    }),
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  const { access_token, error } = await readJson(response);
  if (!response.ok || typeof access_token !== 'string') {
    return { problem: `Google's sign-in answered ${response.status}${typeof error === 'string' ? ` ${error}` : ''}` };
  }
  signedIn = { account, token: access_token, until: Date.now() + 50 * 60 * 1000 };
  return signedIn;
}

function readAccount(account: string): Record<string, unknown> {
  try {
    return asObject(JSON.parse(account));
  } catch {
    return {};
  }
}

/** A JSON Web Token signed with the account's private key (RS256). */
async function sign(claims: object, privateKey: string): Promise<string> {
  const der = Uint8Array.from(atob(privateKey.replace(/-----[^-]+-----|\s/g, '')), (c) => c.charCodeAt(0));
  const algorithm = { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' };
  const key = await crypto.subtle.importKey('pkcs8', der, algorithm, false, ['sign']);
  const encoder = new TextEncoder();
  const part = (value: object) => base64url(encoder.encode(JSON.stringify(value)));
  const unsigned = `${part({ alg: 'RS256', typ: 'JWT' })}.${part(claims)}`;
  return `${unsigned}.${base64url(new Uint8Array(await crypto.subtle.sign(algorithm, key, encoder.encode(unsigned))))}`;
}

function base64url(bytes: Uint8Array): string {
  return btoa(String.fromCharCode(...bytes))
    .replaceAll('+', '-')
    .replaceAll('/', '_')
    .replace(/=+$/, '');
}
