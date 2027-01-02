// Checks the contact form's sending (src/lib/contact.ts) with a made-up email binding: what's sent and to whom, what's refused, that
// what was typed comes back after a failure, and that nothing logged holds any of it.
import assert from 'node:assert/strict';
import { type ContactServices, type EmailBinding, MAX_MESSAGE, MAX_PHONE, sendContact } from '../src/lib/contact.ts';
import { MAX_NAME, type RateLimiter, TRAP_FIELD, visitorKey } from '../src/lib/form.ts';
import { sheetDateTime } from '../src/lib/format.ts';
import { CONTACT_ADDRESS, CONTACT_SENDER } from '../src/lib/site.ts';
import { TOKEN_FIELD } from '../src/lib/turnstile.ts';
import { GOOGLE, sampleGoogle } from './lib/sample-google.ts';
import { MAILCHIMP, sampleMailchimp } from './lib/sample-mailchimp.ts';
import { TURNSTILE, withTurnstile } from './lib/sample-turnstile.ts';

const logged: string[] = [];
const keep = (...parts: unknown[]) => {
  logged.push(parts.map(String).join(' '));
};
console.error = keep;
console.warn = keep;

// The spreadsheet and Mailchimp, both made up.
const google = sampleGoogle();
const mailchimp = sampleMailchimp();
const services = withTurnstile(async (input, init) => {
  const url = new URL(String(input));
  const authorization = new Headers(init?.headers).get('Authorization') ?? undefined;
  const sent = String(init?.body ?? '');
  const { status, body } = mailchimp.answer(init?.method ?? 'GET', url.pathname.replace('/3.0', ''), authorization, sent);
  return Response.json(body, { status });
});
globalThis.fetch = services;

type Email = Parameters<EmailBinding['send']>[0];
const outbox: Email[] = [];
const working: EmailBinding = {
  async send(email) {
    outbox.push(email);
    return { messageId: 'made-up' };
  },
};
const failing = (error: unknown): EmailBinding => ({
  async send() {
    throw error;
  },
});
const using = (email: EmailBinding | undefined, more: Partial<ContactServices> = {}): ContactServices => ({
  email,
  sheet: { google: google.binding, sheetId: GOOGLE.sheetId },
  mailchimp: { apiKey: MAILCHIMP.apiKey, audienceId: MAILCHIMP.audienceId },
  turnstile: { secretKey: TURNSTILE.secretKey },
  visitorLimit: undefined,
  formLimit: undefined,
  ip: null,
  ...more,
});
const good = {
  topic: 'general',
  firstName: 'Sample',
  lastName: 'Visitor',
  email: 'visitor@example.com',
  phone: '(602) 555-0100',
  message: 'A made-up message.\r\nSecond line.',
};
const form = (fields: Record<string, string>) => {
  const data = new FormData();
  data.set(TOKEN_FIELD, TURNSTILE.good);
  for (const [key, value] of Object.entries(fields)) data.set(key, value);
  return data;
};

// ---- a good message
assert.deepEqual(await sendContact(form(good), using(working)), { status: 'sent', confirm: false });
const [email] = outbox.splice(0);
assert.ok(email);
assert.equal(email.to, CONTACT_ADDRESS);
assert.equal(email.from.email, CONTACT_SENDER);
assert.deepEqual(email.replyTo, { email: good.email, name: 'Sample Visitor' }, 'Reply answers the visitor');
assert.equal(email.subject, 'Website message from Sample Visitor: General question or comment');
assert.ok(email.text.startsWith('A made-up message.\nSecond line.\n'), 'the message, with plain line breaks');
assert.ok(email.text.includes('Sample Visitor <visitor@example.com>'), 'who it is from, in the text too');
assert.ok(email.text.includes('Phone: (602) 555-0100'));
assert.ok(!email.text.includes('NOT added'));

// A line break can't reach the headers.
await sendContact(form({ ...good, lastName: 'Visitor\r\nBcc: other@example.com' }), using(working));
const [folded] = outbox.splice(0);
assert.equal(folded?.subject, 'Website message from Sample Visitor Bcc: other@example.com: General question or comment');
assert.equal(folded?.replyTo.name, 'Sample Visitor Bcc: other@example.com');

// ---- the spreadsheet: a row for each message, in its columns' order
google.rows.splice(0);
const before = sheetDateTime(new Date());
assert.deepEqual(await sendContact(form({ ...good, topic: 'volunteer', phone: '' }), using(working)), { status: 'sent', confirm: false });
const [offer] = outbox.splice(0);
assert.equal(offer?.subject, 'Website message from Sample Visitor: Volunteering');
assert.ok(!offer?.text.includes('Phone:'), 'the phone number is optional');
const [row] = google.rows.splice(0);
const time = row?.[0];
assert.ok(typeof time === 'number' && time >= before && time <= sheetDateTime(new Date()), 'the time, as a number');
assert.deepEqual(row?.slice(1), ['Volunteering', 'Sample', 'Visitor', 'visitor@example.com', '', 'A made-up message.\nSecond line.', 'No']);
await sendContact(form({ ...good, email: 'not an address' }), using(working));
await sendContact(form({ ...good, [TRAP_FIELD]: 'spam' }), using(working));
assert.equal(google.rows.length, 0, 'a form to fix, or a spam script, adds no row');

// ---- the newsletter: asked to confirm
assert.deepEqual(await sendContact(form({ ...good, newsletter: 'yes' }), using(working)), { status: 'sent', confirm: true });
assert.deepEqual(mailchimp.contact(good.email), { status: 'pending', merge_fields: { FNAME: 'Sample' } });
assert.equal(google.rows.splice(0)[0]?.[7], 'Yes');

// ---- when either fails, the message still goes, and says what to do by hand
outbox.splice(0);
globalThis.fetch = withTurnstile(async () => {
  throw new TypeError(good.email);
});
const noSheet = using(working, { sheet: { google: google.binding, sheetId: 'another-sheet' } });
assert.deepEqual(await sendContact(form({ ...good, newsletter: 'yes' }), noSheet), { status: 'sent', confirm: false });
globalThis.fetch = services;
const [byHand] = outbox.splice(0);
assert.ok(byHand?.text.includes('NOT added to the contact spreadsheet'));
assert.ok(byHand?.text.includes('please add them in Mailchimp'));

// ---- refused, and not sent
const refused = async (change: Record<string, string>) => {
  const result = await sendContact(form({ ...good, ...change }), using(working));
  return result.status === 'invalid' ? result.fields : result.status;
};
assert.deepEqual(await refused({ topic: '' }), ['topic']);
assert.deepEqual(await refused({ topic: 'toString' }), ['topic'], 'only the listed topics');
for (const name of ['firstName', 'lastName']) {
  assert.deepEqual(await refused({ [name]: '  ' }), [name]);
  assert.deepEqual(await refused({ [name]: 'x'.repeat(MAX_NAME + 1) }), [name]);
}
assert.deepEqual(await refused({ phone: '555-0100' }), ['phone'], 'no area code');
assert.deepEqual(await refused({ phone: '6'.repeat(MAX_PHONE + 1) }), ['phone']);
assert.deepEqual(await refused({ message: '\n' }), ['message']);
assert.deepEqual(await refused({ message: 'x'.repeat(MAX_MESSAGE + 1) }), ['message']);
for (const address of [
  '',
  'visitor',
  'visitor@example',
  'a@b@example.com',
  'a b@example.com',
  'a@example.com, b@example.com',
  '<a@example.com>',
])
  assert.deepEqual(await refused({ email: address }), ['email'], address);
assert.deepEqual(await sendContact(new FormData(), using(working)), {
  status: 'invalid',
  values: { topic: '', firstName: '', lastName: '', email: '', phone: '', message: '', newsletter: false },
  fields: ['topic', 'firstName', 'lastName', 'email', 'message'],
});
assert.equal(outbox.length, 0, 'nothing refused was sent');

// ---- the hidden field: looks sent, isn't
assert.deepEqual(await sendContact(form({ ...good, [TRAP_FIELD]: 'spam' }), using(working)), { status: 'sent', confirm: false });
assert.equal(outbox.length, 0);

// ---- failures keep what was typed
const kept = {
  status: 'error',
  values: { ...good, message: 'A made-up message.\nSecond line.', newsletter: false },
};
const refusal = Object.assign(new Error(`could not send for ${good.email}`), { code: 'E_RECIPIENT_NOT_ALLOWED' });
assert.deepEqual(await sendContact(form(good), using(failing(refusal))), kept);
assert.ok(logged.at(-1)?.includes('E_RECIPIENT_NOT_ALLOWED'), "Cloudflare's code is logged");
assert.deepEqual(await sendContact(form(good), using(failing(new TypeError(good.email)))), kept);
assert.deepEqual(await sendContact(form(good), using(undefined)), kept, 'no binding');

// ---- Turnstile refuses, or can't be asked: nothing is sent or added, and it doesn't count toward the limits
const uncounted: RateLimiter = { limit: async () => assert.fail('a form Turnstile refused counts toward the limits') };
google.rows.splice(0);
const everything = { ...good, newsletter: 'yes' };
const ticks = { ...kept.values, newsletter: true };
for (const token of ['', TURNSTILE.used])
  assert.deepEqual(await sendContact(form({ ...everything, [TOKEN_FIELD]: token }), using(working, { formLimit: uncounted })), {
    status: 'unverified',
    values: ticks,
  });
assert.deepEqual(await sendContact(form(everything), using(working, { turnstile: { secretKey: undefined } })), {
  status: 'error',
  values: ticks,
});
assert.equal(outbox.length, 0);
assert.equal(google.rows.length, 0);

// ---- the limits
const limiter = (max: number) => {
  const counts = new Map<string, number>();
  const limit: RateLimiter['limit'] = async ({ key }) => {
    counts.set(key, (counts.get(key) ?? 0) + 1);
    return { success: (counts.get(key) ?? 0) <= max };
  };
  return { counts, limit };
};
const visitorLimit = limiter(2);
const formLimit = limiter(3);
const from = (ip: string | null) => sendContact(form(good), using(working, { visitorLimit, formLimit, ip }));
await sendContact(form({ ...good, email: '' }), using(working, { visitorLimit, formLimit, ip: '192.0.2.1' }));
assert.equal(visitorLimit.counts.size, 0, "a form to fix doesn't count");
assert.equal((await from('192.0.2.1')).status, 'sent');
assert.equal((await from('192.0.2.1')).status, 'sent');
assert.deepEqual(await from('192.0.2.1'), { ...kept, status: 'limited' }, 'the third from one visitor waits, and keeps its text');
assert.equal(formLimit.counts.get('everyone'), 2, "a visitor's refused message doesn't use up everyone's");
assert.equal((await from('192.0.2.2')).status, 'sent', 'another visitor is not held up');
assert.equal((await from('192.0.2.3')).status, 'limited', 'too many from everyone');
assert.equal((await from(null)).status, 'limited', 'no IP address: still counted with everyone');
assert.equal(outbox.splice(0).length, 3, 'only the allowed ones were sent');
const broken: RateLimiter = {
  async limit() {
    throw new Error('192.0.2.1');
  },
};
const despite = await sendContact(form(good), using(working, { visitorLimit: broken, formLimit: broken, ip: '192.0.2.1' }));
assert.equal(despite.status, 'sent', "a broken limiter doesn't stop a message");

assert.equal(visitorKey('192.0.2.1'), '192.0.2.1');
assert.equal(visitorKey('2001:db8:1:2:3:4:5:6'), '2001:db8:1:2');
assert.equal(visitorKey('2001:0DB8:0001:0002::9'), '2001:db8:1:2', 'however it is written');
assert.equal(visitorKey('2001:db8::1'), '2001:db8:0:0');
assert.equal(visitorKey('::1'), '0:0:0:0');
assert.equal(visitorKey(null), null);

assert.equal(logged.length, 15);
assert.ok(
  logged.every((line) => !/visitor@|sample|made-up|192\.0\.2/i.test(line)),
  `a log line holds the message or an IP address: ${logged.join(' | ')}`,
);
process.stdout.write('test-contact: ok\n');
