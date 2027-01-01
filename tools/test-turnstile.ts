// Checks Turnstile's server side (src/lib/turnstile.ts) with a made-up Cloudflare: only a confirmed token passes, a visitor's problem is
// told from the site's own, and nothing logged holds a token or the key.
import assert from 'node:assert/strict';
import { TOKEN_FIELD, turnstileProblem } from '../src/lib/turnstile.ts';
import { TURNSTILE, withTurnstile } from './lib/sample-turnstile.ts';

const logged: string[] = [];
const keep = (...parts: unknown[]) => {
  logged.push(parts.map(String).join(' '));
};
console.error = keep;
console.warn = keep;

let asked = 0;
const answering = (others: () => Response) => {
  globalThis.fetch = async () => {
    asked++;
    return others();
  };
};
const ask = (token?: string, secretKey: string | undefined = TURNSTILE.secretKey) => {
  const form = new FormData();
  if (token !== undefined) form.set(TOKEN_FIELD, token);
  return turnstileProblem(form, { secretKey }, 'test');
};

globalThis.fetch = withTurnstile(async () => assert.fail('only Turnstile is asked'));
assert.equal(await ask(TURNSTILE.good), null);
assert.equal(logged.length, 0);
assert.equal(await ask(TURNSTILE.used), 'unverified');
assert.ok(logged.at(-1)?.includes('timeout-or-duplicate'));
assert.equal(await ask('made-up-forged-token'), 'unverified');
assert.equal(await ask(TURNSTILE.good, 'made-up-wrong-secret'), 'error', "a wrong key is the site's problem");
assert.ok(logged.at(-1)?.includes('invalid-input-secret'));

// ---- never asked about
answering(() => Response.json({ success: true }));
assert.equal(await ask(), 'unverified', 'no token');
assert.equal(await ask('x'.repeat(2049)), 'unverified', 'too long to be a token');
assert.equal(await turnstileProblem(new FormData(), { secretKey: undefined }, 'test'), 'error');
assert.ok(logged.at(-1)?.includes('TURNSTILE_SECRET_KEY'));
assert.equal(asked, 0);

// ---- Cloudflare can't say: nothing gets through
for (const answer of [
  () => new Response('<html>', { status: 502 }),
  () => Response.json({ success: 'true' }),
  () => Response.json({ success: false, 'error-codes': ['internal-error'] }),
  () => {
    throw new TypeError(TURNSTILE.good);
  },
]) {
  answering(answer);
  assert.equal(await ask(TURNSTILE.good), 'error');
}

assert.equal(logged.length, 10);
assert.ok(
  logged.every((line) => !/made-up/.test(line)),
  `a log line holds a token or the key: ${logged.join(' | ')}`,
);
process.stdout.write('test-turnstile: ok\n');
