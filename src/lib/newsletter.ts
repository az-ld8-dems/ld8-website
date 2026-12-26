// The newsletter signup: checked, then handed to Mailchimp, which emails the person a link to confirm ("pending", its double opt-in) and
// keeps the list. So nobody can sign up someone else, and nothing is stored here. The answer never says whether an address was already
// on the list. Pure apart from fetch, so Node's tests (tools/test-newsletter.ts) run it with a made-up Mailchimp.
// The API: https://mailchimp.com/developer/marketing/api/list-members/
import { createHash } from 'node:crypto';
import { errorCode, isEmail, limitedBy, MAX_NAME, oneLine, type RateLimits, TRAP_FIELD, text } from './form.ts';

const TIMEOUT_MS = 10_000;
/** How often to ask again when Mailchimp is full, and about how long to wait, longer each time. */
const RETRIES = 4;
const RETRY_MS = 400;

/** What signing up needs from the Worker (cloudflare.config.ts) and the request. */
export interface NewsletterServices extends RateLimits {
  apiKey: string | undefined;
  audienceId: string | undefined;
  /** Mailchimp's address, when it isn't the real one (the tests). */
  url?: string | undefined;
}

export type NewsletterValues = Record<'email' | 'firstName', string>;

export type NewsletterResult =
  /** Asked to confirm, or already on the list. */
  | { status: 'sent' }
  /** 'invalid': the address needs fixing. 'limited': too many signups in the last minute, from this visitor or from everyone. */
  | { status: 'invalid' | 'limited' | 'error'; values: NewsletterValues };

/** Checks a submitted form and asks Mailchimp to add the address. Anything but 'sent' returns what was typed, so the form can keep it. */
export async function signUp(form: FormData, services: NewsletterServices): Promise<NewsletterResult> {
  const values: NewsletterValues = {
    email: oneLine(text(form, 'email')),
    firstName: oneLine(text(form, 'first_name')).slice(0, MAX_NAME),
  };
  // The script gets the same answer as a person, so it learns nothing.
  if (text(form, TRAP_FIELD) !== '') {
    console.warn('[newsletter] a signup was dropped: the hidden field was filled in');
    return { status: 'sent' };
  }
  if (!isEmail(values.email)) return { status: 'invalid', values };

  const limitedTo = await limitedBy(services, 'newsletter');
  if (limitedTo) {
    console.warn(`[newsletter] a signup was refused: too many from ${limitedTo}`);
    return { status: 'limited', values };
  }
  const problem = await addToAudience(values, services).catch(errorCode);
  if (problem === null) return { status: 'sent' };
  // Mailchimp's status and title only: its explanation can hold the address.
  console.error(`[newsletter] a signup failed (${problem})`);
  return { status: 'error', values };
}

/** null when it worked, or what went wrong. */
async function addToAudience(values: NewsletterValues, { apiKey, audienceId, url }: NewsletterServices): Promise<string | null> {
  if (!apiKey || !audienceId) return 'MAILCHIMP_API_KEY or MAILCHIMP_AUDIENCE_ID is not set';
  // A key ends with its account's data center, which is part of the address: "...-us21".
  const dataCenter = /-([a-z]+\d+)$/.exec(apiKey)?.[1];
  if (!dataCenter) return 'MAILCHIMP_API_KEY does not end with a data center, like -us21';
  const base = url ?? `https://${dataCenter}.api.mailchimp.com/3.0`;
  // Mailchimp names a contact by the MD5 of its address in lowercase.
  const id = createHash('md5').update(values.email.toLowerCase()).digest('hex');
  const member = `${base}/lists/${encodeURIComponent(audienceId)}/members/${id}`;
  const headers = { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' };

  // Someone already on the list stays as they are: "pending" would take them off it until they confirmed again.
  const known = await ask(`${member}?fields=status`, { headers });
  const contact = await readJson(known);
  if (known.ok && contact.status === 'subscribed') return null;
  if (!known.ok && known.status !== 404) return describe(known, contact);

  // New, never confirmed, or unsubscribed earlier: all have to confirm. An audience can require fields this form doesn't ask for (an
  // address, a phone number); skip_merge_validation accepts the signup without them.
  const added = await ask(`${member}?skip_merge_validation=true`, {
    method: 'PUT',
    headers,
    body: JSON.stringify({
      email_address: values.email,
      status_if_new: 'pending',
      status: 'pending',
      ...(values.firstName && { merge_fields: { FNAME: values.firstName } }),
    }),
  });
  return added.ok ? null : describe(added, await readJson(added));
}

/**
 * Mailchimp works on 10 requests at a time for an account and refuses the rest (429), which a room signing up together can reach. Those
 * wait a moment and ask again, each for a different time so they don't all come back at once.
 */
async function ask(url: string, init: RequestInit): Promise<Response> {
  for (let tries = 1; ; tries++) {
    const response = await fetch(url, { ...init, signal: AbortSignal.timeout(TIMEOUT_MS) });
    if (response.status !== 429 || tries > RETRIES) return response;
    await response.body?.cancel();
    await new Promise((resolve) => setTimeout(resolve, RETRY_MS * tries * (0.5 + Math.random())));
  }
}

async function readJson(response: Response): Promise<Record<string, unknown>> {
  const body: unknown = await response.json().catch(() => null);
  return typeof body === 'object' && body !== null ? { ...body } : {};
}

function describe(response: Response, problem: Record<string, unknown>): string {
  return `${response.status}${typeof problem.title === 'string' ? ` ${problem.title}` : ''}`;
}
