// Checks the contact form's sending (src/lib/contact.ts) with a made-up email binding: what's sent and to whom, what's refused, that
// what was typed comes back after a failure, and that nothing logged holds any of it.
import assert from 'node:assert/strict';
import { type EmailBinding, MAX_MESSAGE, MAX_NAME, sendContact, TRAP_FIELD } from '../src/lib/contact.ts';
import { CONTACT_ADDRESS, CONTACT_SENDER } from '../src/lib/site.ts';

const logged: string[] = [];
const keep = (...parts: unknown[]) => {
  logged.push(parts.map(String).join(' '));
};
console.error = keep;
console.warn = keep;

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
const good = { name: 'Sample Visitor', email: 'visitor@example.com', message: 'A made-up message.\r\nSecond line.' };
const form = (fields: Record<string, string>) => {
  const data = new FormData();
  for (const [key, value] of Object.entries(fields)) data.set(key, value);
  return data;
};

// ---- a good message
assert.deepEqual(await sendContact(form(good), working), { status: 'sent' });
const [email] = outbox.splice(0);
assert.ok(email);
assert.equal(email.to, CONTACT_ADDRESS);
assert.equal(email.from.email, CONTACT_SENDER);
assert.deepEqual(email.replyTo, { email: good.email, name: good.name }, 'Reply answers the visitor');
assert.equal(email.subject, 'Website message from Sample Visitor');
assert.ok(email.text.startsWith('A made-up message.\nSecond line.\n'), 'the message, with plain line breaks');
assert.ok(email.text.includes('Sample Visitor <visitor@example.com>'), 'who it is from, in the text too');

// A line break can't reach the headers.
await sendContact(form({ ...good, name: 'Sample\r\nBcc: other@example.com' }), working);
const [folded] = outbox.splice(0);
assert.equal(folded?.subject, 'Website message from Sample Bcc: other@example.com');
assert.equal(folded?.replyTo.name, 'Sample Bcc: other@example.com');

// ---- refused, and not sent
const refused = async (change: Record<string, string>) => {
  const result = await sendContact(form({ ...good, ...change }), working);
  return result.status === 'invalid' ? result.fields : result.status;
};
assert.deepEqual(await refused({ name: '  ' }), ['name']);
assert.deepEqual(await refused({ name: 'x'.repeat(MAX_NAME + 1) }), ['name']);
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
assert.deepEqual(await sendContact(new FormData(), working), {
  status: 'invalid',
  values: { name: '', email: '', message: '' },
  fields: ['name', 'email', 'message'],
});
assert.equal(outbox.length, 0, 'nothing refused was sent');

// ---- the hidden field: looks sent, isn't
assert.deepEqual(await sendContact(form({ ...good, [TRAP_FIELD]: 'spam' }), working), { status: 'sent' });
assert.equal(outbox.length, 0);

// ---- failures keep what was typed
const kept = { status: 'error', values: { ...good, message: 'A made-up message.\nSecond line.' } };
const refusal = Object.assign(new Error(`could not send for ${good.email}`), { code: 'E_RECIPIENT_NOT_ALLOWED' });
assert.deepEqual(await sendContact(form(good), failing(refusal)), kept);
assert.ok(logged.at(-1)?.includes('E_RECIPIENT_NOT_ALLOWED'), "Cloudflare's code is logged");
assert.deepEqual(await sendContact(form(good), failing(new TypeError(good.email))), kept);
assert.deepEqual(await sendContact(form(good), undefined), kept, 'no binding');

assert.equal(logged.length, 4);
assert.ok(
  logged.every((line) => !/visitor|sample|made-up/i.test(line)),
  `a log line holds the message: ${logged.join(' | ')}`,
);
process.stdout.write('test-contact: ok\n');
