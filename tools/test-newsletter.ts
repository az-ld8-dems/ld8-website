// Checks the newsletter signup (src/lib/newsletter.ts) with a made-up Mailchimp in place of fetch: who is asked to confirm, who is left
// alone, what's refused, and that nothing logged holds an address, a name or the key.
import assert from 'node:assert/strict';
import { MAX_NAME, type RateLimiter, TRAP_FIELD } from '../src/lib/form.ts';
import { type NewsletterServices, signUp } from '../src/lib/newsletter.ts';
import { TOKEN_FIELD } from '../src/lib/turnstile.ts';
import { MAILCHIMP, sampleMailchimp } from './lib/sample-mailchimp.ts';
import { TURNSTILE, withTurnstile } from './lib/sample-turnstile.ts';

const logged: string[] = [];
const keep = (...parts: unknown[]) => {
  logged.push(parts.map(String).join(' '));
};
console.error = keep;
console.warn = keep;

const mailchimp = sampleMailchimp();
const requests: { method: string; url: URL }[] = [];
const working: typeof fetch = async (input, init) => {
  const url = new URL(String(input));
  const method = init?.method ?? 'GET';
  requests.push({ method, url });
  const authorization = new Headers(init?.headers).get('Authorization') ?? undefined;
  const { status, body } = mailchimp.answer(method, url.pathname.replace('/3.0', ''), authorization, String(init?.body ?? ''));
  return Response.json(body, { status });
};
globalThis.fetch = withTurnstile(working);

const services: NewsletterServices = {
  apiKey: MAILCHIMP.apiKey,
  audienceId: MAILCHIMP.audienceId,
  turnstile: { secretKey: TURNSTILE.secretKey },
  visitorLimit: undefined,
  formLimit: undefined,
  ip: null,
};
const send = (fields: Record<string, string>, more: Partial<NewsletterServices> = {}) => {
  const form = new FormData();
  form.set(TOKEN_FIELD, TURNSTILE.good);
  for (const [key, value] of Object.entries(fields)) form.set(key, value);
  return signUp(form, { ...services, ...more });
};
const methods = () => requests.splice(0).map((r) => r.method);

// ---- someone new is asked to confirm, not added outright
assert.deepEqual(await send({ email: ' Visitor@Example.com ', first_name: 'Sample' }), { status: 'sent' });
assert.deepEqual(mailchimp.contact('visitor@example.com'), { status: 'pending', merge_fields: { FNAME: 'Sample' } });
assert.ok(
  requests.every(({ url }) => url.origin === 'https://us0.api.mailchimp.com' && url.pathname.startsWith('/3.0/lists/')),
  "the address comes from the key's data center",
);
assert.ok(
  requests.every(({ url }) => !/visitor|sample@/i.test(url.href)),
  'no address in a URL',
);
assert.equal(requests.at(-1)?.url.searchParams.get('skip_merge_validation'), 'true');
assert.deepEqual(methods(), ['GET', 'PUT']);

// ---- without a name, none is sent, so one Mailchimp already has is kept
await send({ email: 'noname@example.com', first_name: ' ' });
assert.deepEqual(mailchimp.contact('noname@example.com'), { status: 'pending' });
await send({ email: 'long@example.com', first_name: 'x'.repeat(MAX_NAME + 1) });
assert.equal(mailchimp.contact('long@example.com')?.merge_fields?.FNAME?.length, MAX_NAME);
methods();

// ---- already subscribed: the same answer, and nothing changes
assert.deepEqual(await send({ email: MAILCHIMP.subscribed, first_name: 'Other' }), { status: 'sent' });
assert.deepEqual(mailchimp.contact(MAILCHIMP.subscribed), { status: 'subscribed' });
assert.deepEqual(methods(), ['GET']);

// ---- unsubscribed earlier: has to confirm again
assert.deepEqual(await send({ email: MAILCHIMP.unsubscribed }), { status: 'sent' });
assert.equal(mailchimp.contact(MAILCHIMP.unsubscribed)?.status, 'pending');
methods();

// ---- never reaches Mailchimp
for (const email of ['', 'visitor@example', 'a@example.com, b@example.com'])
  assert.deepEqual(await send({ email, first_name: 'Sample' }), { status: 'invalid', values: { email, firstName: 'Sample' } });
assert.deepEqual(await send({ email: 'visitor@example.com', [TRAP_FIELD]: 'spam' }), { status: 'sent' });
const full: RateLimiter = { limit: async () => ({ success: false }) };
const values = { email: 'visitor@example.com', firstName: '' };
assert.deepEqual(await send({ email: values.email }, { visitorLimit: full, ip: '192.0.2.1' }), { status: 'limited', values });
assert.deepEqual(await send({ email: values.email }, { formLimit: full }), { status: 'limited', values });
const uncounted: RateLimiter = { limit: async () => assert.fail('a form Turnstile refused counts toward the limits') };
for (const token of ['', TURNSTILE.used])
  assert.deepEqual(await send({ email: values.email, [TOKEN_FIELD]: token }, { formLimit: uncounted }), { status: 'unverified', values });
const failed = { status: 'error', values };
assert.deepEqual(await send({ email: values.email }, { turnstile: { secretKey: undefined } }), failed);
for (const missing of [{ apiKey: undefined }, { audienceId: undefined }, { apiKey: 'made-up-key' }])
  assert.deepEqual(await send({ email: values.email }, missing), failed);
assert.deepEqual(methods(), []);

// ---- Mailchimp refuses, or can't be reached
const refused = await send({ email: MAILCHIMP.refused });
assert.equal(refused.status, 'error');
assert.ok(logged.at(-1)?.includes('400 Member In Compliance State'), "Mailchimp's title is logged");
assert.deepEqual(await send({ email: values.email }, { apiKey: 'made-up-wrong-us0' }), failed);
assert.ok(logged.at(-1)?.includes('401 API Key Invalid'));
assert.deepEqual(methods(), ['GET', 'PUT', 'GET'], 'nothing is added after a failed lookup');
// ---- a room signing up together: Mailchimp is full at first, and the site asks again
let busy = 2;
globalThis.fetch = withTurnstile(async (input, init) =>
  busy-- > 0 ? Response.json({ title: 'Too Many Requests' }, { status: 429 }) : working(input, init),
);
assert.deepEqual(await send({ email: 'crowd@example.com' }), { status: 'sent' });
assert.equal(mailchimp.contact('crowd@example.com')?.status, 'pending');
busy = Number.POSITIVE_INFINITY;
assert.deepEqual(await send({ email: values.email }), failed, 'it gives up in the end');
assert.ok(logged.at(-1)?.includes('429'));

globalThis.fetch = withTurnstile(async () => new Response('<html>', { status: 502 }));
assert.deepEqual(await send({ email: values.email }), failed, 'an answer that is not JSON');
globalThis.fetch = withTurnstile(async () => {
  throw new TypeError(values.email);
});
assert.deepEqual(await send({ email: values.email }), failed);

assert.equal(logged.length, 14);
assert.ok(
  logged.every((line) => !/@|sample|made-up|192\.0\.2/i.test(line)),
  `a log line holds an address, a name or the key: ${logged.join(' | ')}`,
);
process.stdout.write('test-newsletter: ok\n');
