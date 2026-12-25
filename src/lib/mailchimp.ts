// What the newsletter's two uses of Mailchimp's API share (signing up: newsletter.ts; past newsletters: past-newsletters.ts).
// The API: https://mailchimp.com/developer/marketing/api/

export interface MailchimpAccount {
  apiKey: string | undefined;
  audienceId: string | undefined;
  /** Mailchimp's address, when it isn't the real one (the tests). */
  url?: string | undefined;
}

export interface MailchimpApi {
  /** The API's root, without a slash at the end. */
  base: string;
  headers: { Authorization: string };
  audienceId: string;
}

/** Where and how to ask Mailchimp. Throws a SetupError when the Worker's settings don't say. */
export function mailchimpApi({ apiKey, audienceId, url }: MailchimpAccount): MailchimpApi {
  if (!apiKey || !audienceId) throw new SetupError('MAILCHIMP_API_KEY or MAILCHIMP_AUDIENCE_ID is not set');
  // A key ends with its account's data center, which is part of the address: "...-us21".
  const dataCenter = /-([a-z]+\d+)$/.exec(apiKey)?.[1];
  if (!dataCenter) throw new SetupError('MAILCHIMP_API_KEY does not end with a data center, like -us21');
  return { base: url ?? `https://${dataCenter}.api.mailchimp.com/3.0`, headers: { Authorization: `Bearer ${apiKey}` }, audienceId };
}

/** Its code is safe to log (errorCode in form.ts): it names the setting, never its value. */
class SetupError extends Error {
  readonly code: string;
  constructor(code: string) {
    super(code);
    this.code = code;
  }
}

export async function readJson(response: Response): Promise<Record<string, unknown>> {
  return asObject(await response.json().catch(() => null));
}

export function asObject(value: unknown): Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value) ? { ...value } : {};
}

/** A failed answer, for the log: Mailchimp's status and title only, since its explanation can hold an address. */
export function describe(response: Response, problem: Record<string, unknown>): string {
  return `${response.status}${typeof problem.title === 'string' ? ` ${problem.title}` : ''}`;
}
