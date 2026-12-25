// A stand-in for Mailchimp's API, for the newsletter's tests (tools/test-newsletter.ts, tools/test-past-newsletters.ts, and tools/lib/test-server.ts serves it to the
// smoke test; MAILCHIMP_URL points the site at it). It keeps its made-up contacts in memory and sends no email.
import { createHash } from 'node:crypto';

export const MAILCHIMP = {
  apiKey: 'made-up-key-us0',
  audienceId: 'sample0001',
  subscribed: 'subscribed@example.com',
  unsubscribed: 'unsubscribed@example.com',
  /** Mailchimp won't take this one back. */
  refused: 'refused@example.com',
  /** A newsletter sent to everyone, at 6:30 pm on November 30 in Arizona (already December in UTC). */
  newsletter: 'A made-up newsletter',
  /** One sent to a part of the audience: never shown. */
  internal: 'A made-up note for PCs',
};

const campaign = (subject: string, sent: string, recipients: object = {}) => ({
  send_time: sent,
  long_archive_url: `https://us0.campaign-archive.com/?u=sample&id=${sent.slice(0, 10)}`,
  settings: { subject_line: subject },
  recipients: { list_id: MAILCHIMP.audienceId, segment_text: '', ...recipients },
});
export const sampleCampaigns = [
  campaign(MAILCHIMP.internal, '2026-12-08T01:30:00+00:00', {
    segment_text: '<p>Contacts tagged PC</p>',
    segment_opts: { saved_segment_id: 1 },
  }),
  campaign(MAILCHIMP.newsletter, '2026-12-01T01:30:00+00:00'),
];

export interface Contact {
  status: string;
  merge_fields?: Record<string, string>;
}

const hash = (address: string) => createHash('md5').update(address.toLowerCase()).digest('hex');

export function sampleMailchimp() {
  const contacts = new Map<string, Contact>([
    [hash(MAILCHIMP.subscribed), { status: 'subscribed' }],
    [hash(MAILCHIMP.unsubscribed), { status: 'unsubscribed' }],
  ]);
  const problem = (status: number, title: string) => ({ status, body: { title, status, detail: `about ${MAILCHIMP.refused}` } });
  return {
    contact: (address: string) => contacts.get(hash(address)),
    /** `path` starts at the API's root: /lists/... */
    answer(method: string, path: string, authorization: string | undefined, sent: string): { status: number; body: object } {
      if (authorization !== `Bearer ${MAILCHIMP.apiKey}`) return problem(401, 'API Key Invalid');
      if (method === 'GET' && path === '/campaigns') return { status: 200, body: { campaigns: sampleCampaigns } };
      const [, list, audience, members, id = ''] = path.split('/');
      if (list !== 'lists' || audience !== MAILCHIMP.audienceId || members !== 'members') return problem(404, 'Resource Not Found');
      const known = contacts.get(id);
      if (method === 'GET') return known ? { status: 200, body: { status: known.status } } : problem(404, 'Resource Not Found');
      if (method !== 'PUT') return problem(405, 'Method Not Allowed');
      const { email_address, status, status_if_new, merge_fields } = JSON.parse(sent);
      if (hash(email_address) !== id) return problem(400, 'Invalid Resource');
      if (email_address === MAILCHIMP.refused) return problem(400, 'Member In Compliance State');
      const contact: Contact = { status: known ? status : status_if_new, ...(merge_fields && { merge_fields }) };
      contacts.set(id, contact);
      return { status: 200, body: contact };
    },
  };
}
