// The contact form's message: checked, turned into an email, and handed to Cloudflare's email binding (CONTACT_EMAIL in
// cloudflare.config.ts), which delivers it to the committee's inbox. Nothing here stores the message or logs what's in it. Pure apart
// from the binding it's given, so Node's tests (tools/test-contact.ts) run it with a made-up one.
import { CONTACT_ADDRESS, CONTACT_SENDER } from './site.ts';

export const MAX_NAME = 100;
/** The longest an email address can be. */
export const MAX_EMAIL = 254;
export const MAX_MESSAGE = 5000;
/** A field people never see. Scripts that fill in every field fill it too, and those messages are dropped. */
export const TRAP_FIELD = 'contact_reference';

/** What the site uses of Cloudflare's email binding: https://developers.cloudflare.com/email-service/api/send-emails/workers-api/ */
export interface EmailBinding {
  send(email: {
    to: string;
    from: { email: string; name: string };
    replyTo: { email: string; name: string };
    subject: string;
    text: string;
  }): Promise<unknown>;
}

export type ContactField = 'name' | 'email' | 'message';
export type ContactValues = Record<ContactField, string>;

export type ContactResult =
  | { status: 'sent' }
  /** `fields` are the ones to fix, in the form's order. */
  | { status: 'invalid'; values: ContactValues; fields: ContactField[] }
  | { status: 'error'; values: ContactValues };

/** Checks a submitted form and sends it. Anything but 'sent' returns what was typed, so the form can keep it. */
export async function sendContact(form: FormData, binding: EmailBinding | undefined): Promise<ContactResult> {
  // One line each: a name or an address with a line break in it could otherwise add lines to the email's headers.
  const values: ContactValues = {
    name: oneLine(text(form, 'name')),
    email: oneLine(text(form, 'email')),
    message: text(form, 'message').replace(/\r\n?/g, '\n').trim(),
  };
  // The script gets the same answer as a person, so it learns nothing.
  if (text(form, TRAP_FIELD) !== '') {
    console.warn('[contact] a message was dropped: the hidden field was filled in');
    return { status: 'sent' };
  }
  const fields: ContactField[] = [];
  if (values.name === '' || values.name.length > MAX_NAME) fields.push('name');
  if (values.email.length > MAX_EMAIL || !isEmail(values.email)) fields.push('email');
  if (values.message === '' || values.message.length > MAX_MESSAGE) fields.push('message');
  if (fields.length > 0) return { status: 'invalid', values, fields };

  if (!binding) {
    console.error('[contact] the CONTACT_EMAIL binding is missing');
    return { status: 'error', values };
  }
  try {
    await binding.send({
      to: CONTACT_ADDRESS,
      from: { email: CONTACT_SENDER, name: 'LD8 website' },
      // "Reply" in the inbox answers the visitor.
      replyTo: { email: values.email, name: values.name },
      subject: `Website message from ${values.name}`,
      text: `${values.message}\n\n--\nFrom: ${values.name} <${values.email}>\nSent with the website's contact form. Reply to this email to answer.\n`,
    });
    return { status: 'sent' };
  } catch (error) {
    // Cloudflare's error code only: its message can hold an address.
    console.error(`[contact] the message was not sent (${errorCode(error)})`);
    return { status: 'error', values };
  }
}

/** One @, no spaces or brackets, and a dot in the domain. Only a reply can prove an address works. */
function isEmail(value: string): boolean {
  return /^[^\s@<>(),;:"\\[\]]+@[^\s@<>(),;:"\\[\]]+\.[^\s@<>(),;:"\\[\].]+$/.test(value);
}

function text(form: FormData, field: string): string {
  const value = form.get(field);
  return typeof value === 'string' ? value : '';
}

function oneLine(value: string): string {
  return value.replace(/[\p{Cc}\s]+/gu, ' ').trim();
}

function errorCode(error: unknown): string {
  if (typeof error === 'object' && error !== null && 'code' in error && typeof error.code === 'string') return error.code;
  return error instanceof Error ? error.name : 'error';
}
