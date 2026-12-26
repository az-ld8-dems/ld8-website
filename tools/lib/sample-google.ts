// A stand-in for Google's sign-in and Sheets API, for the volunteer spreadsheet's tests (tools/test-volunteer-sheet.ts,
// tools/test-contact.ts, and tools/lib/test-server.ts serves it to the smoke test; GOOGLE_URL points the site at it). It checks the
// sign-in's signature as Google would, with a key made up on the spot, and keeps the rows in memory.
import { generateKeyPairSync, verify } from 'node:crypto';

const { publicKey, privateKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
const email = 'website@sample.iam.gserviceaccount.com';
const token = 'made-up-google-token';

export const GOOGLE = {
  account: JSON.stringify({
    type: 'service_account',
    client_email: email,
    private_key: privateKey.export({ type: 'pkcs8', format: 'pem' }),
  }),
  sheetId: 'sample-sheet',
};

export function sampleGoogle() {
  const rows: string[][] = [];
  const signIns: string[] = [];
  const problem = (status: number, code: string) => ({ status, body: { error: { status: code, message: `about ${email}` } } });
  return {
    rows,
    signIns,
    /** `path` includes the query. */
    answer(path: string, authorization: string | undefined, sent: string): { status: number; body: object } {
      const url = new URL(path, 'https://sheets.googleapis.com');
      if (url.pathname === '/token') {
        const form = new URLSearchParams(sent);
        const [header = '', claims = '', signature = ''] = (form.get('assertion') ?? '').split('.');
        const good = verify('RSA-SHA256', Buffer.from(`${header}.${claims}`), publicKey, Buffer.from(signature, 'base64url'));
        const { iss, aud, scope, iat, exp } = JSON.parse(Buffer.from(claims, 'base64url').toString() || '{}');
        const right =
          form.get('grant_type') === 'urn:ietf:params:oauth:grant-type:jwt-bearer' &&
          iss === email &&
          aud === 'https://oauth2.googleapis.com/token' &&
          scope === 'https://www.googleapis.com/auth/spreadsheets' &&
          exp - iat <= 3600;
        if (!good || !right) return { status: 400, body: { error: 'invalid_grant', error_description: email } };
        signIns.push(iss);
        return { status: 200, body: { access_token: token, expires_in: 3600 } };
      }
      if (authorization !== `Bearer ${token}`) return problem(401, 'UNAUTHENTICATED');
      if (decodeURIComponent(url.pathname) !== `/v4/spreadsheets/${GOOGLE.sheetId}/values/A:E:append`) return problem(404, 'NOT_FOUND');
      if (url.searchParams.get('valueInputOption') !== 'RAW') return problem(400, 'INVALID_ARGUMENT');
      rows.push(...JSON.parse(sent).values);
      return { status: 200, body: {} };
    },
  };
}
