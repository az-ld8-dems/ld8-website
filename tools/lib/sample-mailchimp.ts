// A stand-in for Mailchimp's API, for the newsletter's tests (tools/test-newsletter.ts, and tools/lib/test-server.ts serves it to the
// smoke test; MAILCHIMP_URL points the site at it). It keeps its made-up contacts in memory and sends no email.
import { createHash } from 'node:crypto';

export const MAILCHIMP = {
  apiKey: 'made-up-key-us0',
  audienceId: 'sample0001',
  subscribed: 'subscribed@example.com',
  unsubscribed: 'unsubscribed@example.com',
  /** Mailchimp won't take this one back. */
  refused: 'refused@example.com',
};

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
