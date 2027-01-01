// Cloudflare Turnstile, the check that a person is sending a form (contact, newsletter). Its widget (src/components/Turnstile.astro) adds
// a token to the form, and only Cloudflare can say whether the token is good: without asking, the widget stops nobody. Pure apart from
// fetch, so Node's tests run it with a made-up Cloudflare (tools/lib/sample-turnstile.ts).
// The API: https://developers.cloudflare.com/turnstile/get-started/server-side-validation/
import { errorCode, text } from './form.ts';
import { readJson } from './json.ts';

export const SITEVERIFY = 'https://challenges.cloudflare.com/turnstile/v0/siteverify';
/** The widget's script. Cloudflare updates it in place, so it can't be copied to this site. */
export const TURNSTILE_SCRIPT = 'https://challenges.cloudflare.com/turnstile/v0/api.js';
/** The field the widget adds to its form. */
export const TOKEN_FIELD = 'cf-turnstile-response';
const MAX_TOKEN = 2048;
const TIMEOUT_MS = 10_000;

/** What Cloudflare answers about the token itself. Anything else (a wrong secret key, an outage) is the site's problem, not the visitor's. */
const TOKEN_PROBLEMS = ['missing-input-response', 'invalid-input-response', 'timeout-or-duplicate'];

export interface TurnstileAccount {
  secretKey: string | undefined;
  /** Where to ask, when it isn't Cloudflare (the tests). */
  url?: string | undefined;
}

/**
 * null when Cloudflare vouches for the form. 'unverified': no token, or one that's bad, used or over five minutes old; a new check can fix
 * it. 'error': Cloudflare couldn't be asked. Both stop the form, and both are logged, with Cloudflare's codes only.
 */
export async function turnstileProblem(
  form: FormData,
  { secretKey, url = SITEVERIFY }: TurnstileAccount,
  tag: string,
): Promise<'unverified' | 'error' | null> {
  if (!secretKey) {
    console.error(`[${tag}] TURNSTILE_SECRET_KEY is not set`);
    return 'error';
  }
  const token = text(form, TOKEN_FIELD);
  if (token === '' || token.length > MAX_TOKEN) {
    console.warn(`[${tag}] refused by Turnstile: no token`);
    return 'unverified';
  }
  try {
    // Without the visitor's IP address, which Cloudflare doesn't require.
    const response = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ secret: secretKey, response: token }),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    const answer = await readJson(response);
    if (answer.success === true) return null;
    const listed = answer['error-codes'];
    const codes = Array.isArray(listed) ? listed.filter((code) => typeof code === 'string' && /^[a-z-]+$/.test(code)) : [];
    if (codes.length > 0 && codes.every((code) => TOKEN_PROBLEMS.includes(code))) {
      console.warn(`[${tag}] refused by Turnstile: ${codes.join(', ')}`);
      return 'unverified';
    }
    console.error(`[${tag}] Turnstile answered ${[response.status, ...codes].join(' ')}`);
  } catch (error) {
    console.error(`[${tag}] could not ask Turnstile (${errorCode(error)})`);
  }
  return 'error';
}
