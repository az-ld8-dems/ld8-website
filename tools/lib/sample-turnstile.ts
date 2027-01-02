// A stand-in for Cloudflare Turnstile. For Node's tests (tools/test-turnstile.ts, test-contact.ts, test-newsletter.ts), its answers about a
// token; tools/lib/test-server.ts serves them to the smoke test, with TURNSTILE_URL pointing the site at it. For the smoke test's browser,
// a script in place of the widget's, which adds a good token at once.
import { SITEVERIFY, TOKEN_FIELD } from '../../src/lib/turnstile.ts';

export const TURNSTILE = {
  // Cloudflare's own always-passes site key, since Lighthouse loads the real widget:
  // https://developers.cloudflare.com/turnstile/troubleshooting/testing/
  siteKey: '1x00000000000000000000AA',
  secretKey: 'made-up-turnstile-secret',
  good: 'made-up-good-token',
  used: 'made-up-used-token',
} as const;

export function turnstileAnswer(sent: string): { success: boolean; 'error-codes': string[] } {
  const { secret, response } = JSON.parse(sent);
  const refused = (code: string) => ({ success: false, 'error-codes': [code] });
  if (secret !== TURNSTILE.secretKey) return refused('invalid-input-secret');
  if (response === TURNSTILE.used) return refused('timeout-or-duplicate');
  return response === TURNSTILE.good ? { success: true, 'error-codes': [] } : refused('invalid-input-response');
}

/** A fetch that answers for Turnstile and leaves every other address to `others`. */
export function withTurnstile(others: typeof fetch): typeof fetch {
  return async (input, init) =>
    String(input) === SITEVERIFY ? Response.json(turnstileAnswer(String(init?.body ?? ''))) : others(input, init);
}

export const WIDGET_SCRIPT = `for (const widget of document.querySelectorAll('.cf-turnstile')) {
  const token = document.createElement('input');
  Object.assign(token, { type: 'hidden', name: '${TOKEN_FIELD}', value: '${TURNSTILE.good}' });
  widget.append(token);
}`;
