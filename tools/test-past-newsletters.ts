// Checks the list of past newsletters (src/lib/past-newsletters.ts) with a made-up Mailchimp in place of fetch: what's asked for, which
// newsletters are listed and which are left out, and that a failure is told apart from an empty list and logs no key.
import assert from 'node:assert/strict';
import { fetchPastNewsletters } from '../src/lib/past-newsletters.ts';
import { MAILCHIMP, sampleCampaigns } from './lib/sample-mailchimp.ts';

const logged: string[] = [];
const keep = (...parts: unknown[]) => {
  logged.push(parts.map(String).join(' '));
};
console.error = keep;
console.info = keep;

const account = { apiKey: MAILCHIMP.apiKey, audienceId: MAILCHIMP.audienceId };
let asked: { url: URL; authorization: string | null } | undefined;
const answering = (body: unknown, status = 200) => {
  globalThis.fetch = async (input, init) => {
    asked = { url: new URL(String(input)), authorization: new Headers(init?.headers).get('Authorization') };
    return Response.json(body, { status });
  };
  return fetchPastNewsletters(account);
};

// ---- only the one sent to everyone
const listed = await answering({ campaigns: sampleCampaigns });
assert.deepEqual(listed, [
  { subject: MAILCHIMP.newsletter, sentAt: '2026-12-01T01:30:00+00:00', url: 'https://us0.campaign-archive.com/?u=sample&id=2026-12-01' },
]);
assert.ok(logged.at(-1)?.endsWith('1 listed, 1 left out'));
assert.ok(asked);
assert.equal(asked.url.origin + asked.url.pathname, 'https://us0.api.mailchimp.com/3.0/campaigns');
assert.equal(asked.authorization, `Bearer ${MAILCHIMP.apiKey}`);
const { status, list_id, sort_field, sort_dir } = Object.fromEntries(asked.url.searchParams);
assert.deepEqual([status, list_id, sort_field, sort_dir], ['sent', MAILCHIMP.audienceId, 'send_time', 'DESC']);

// ---- anything that names a part of the audience, or another audience, is left out
const [, everyone] = sampleCampaigns;
assert.ok(everyone);
const sentTo = async (recipients: unknown) => (await answering({ campaigns: [{ ...everyone, recipients }] }))?.length;
const whole = { list_id: MAILCHIMP.audienceId };
assert.equal(await sentTo(whole), 1);
assert.equal(await sentTo({ ...whole, segment_text: '', segment_opts: { match: 'any', conditions: [] }, segments: { targets: [] } }), 1);
assert.equal(await sentTo({ ...whole, segment_text: '<p>Tagged PC</p>' }), 0);
assert.equal(await sentTo({ ...whole, segment_opts: { saved_segment_id: 12 } }), 0);
assert.equal(await sentTo({ ...whole, segment_opts: { saved_segment_id: '12' } }), 0);
assert.equal(await sentTo({ ...whole, segment_opts: { prebuilt_segment_id: 'sample' } }), 0);
assert.equal(await sentTo({ ...whole, segment_opts: { conditions: [{ field: 'interests' }] } }), 0);
assert.equal(await sentTo({ ...whole, segments: { targets: [{ id: 1, name: 'PC' }] } }), 0);
assert.equal(await sentTo({ list_id: 'sample0002' }), 0);
assert.equal(await sentTo(undefined), 0, 'nothing says who it went to');

// ---- subjects, and campaigns with a piece missing
const subject = async (subject_line: unknown) =>
  (await answering({ campaigns: [{ ...everyone, settings: { subject_line } }] }))?.[0]?.subject;
assert.equal(await subject('*|FNAME|*, join us  Tuesday'), 'join us Tuesday');
assert.equal(await subject('*|FNAME|*'), undefined);
assert.equal(await subject(undefined), undefined);
const changed = async (change: object) => answering({ campaigns: [{ ...everyone, ...change }] });
assert.deepEqual(await changed({ long_archive_url: 'javascript:alert(1)' }), []);
assert.deepEqual(await changed({ long_archive_url: undefined }), []);
assert.deepEqual(await changed({ send_time: '' }), []);
assert.deepEqual(await answering({ campaigns: [null] }), []);

// ---- none sent yet is an empty list; a failure is null
assert.deepEqual(await answering({ campaigns: [] }), []);
assert.equal(await answering({ title: 'API Key Invalid', detail: MAILCHIMP.apiKey }, 401), null);
assert.ok(logged.at(-1)?.includes('401 API Key Invalid'));
assert.equal(await answering('nonsense'), null);
globalThis.fetch = async () => {
  throw new TypeError(MAILCHIMP.apiKey);
};
assert.equal(await fetchPastNewsletters(account), null);
assert.equal(await fetchPastNewsletters({ ...account, apiKey: undefined }), null);
assert.ok(logged.at(-1)?.includes('MAILCHIMP_API_KEY'), 'the log names the missing setting');
assert.ok(
  logged.every((line) => !line.includes(MAILCHIMP.apiKey)),
  'a log line holds the key',
);
process.stdout.write('test-past-newsletters: ok\n');
