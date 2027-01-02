// The contact form's message: checked, turned into an email, and handed to Cloudflare's email binding (CONTACT_EMAIL in
// cloudflare.config.ts), which delivers it to the committee's inbox. It also becomes a row in the committee's spreadsheet
// (contact-sheet.ts), and someone who asked for the newsletter gets its email to confirm (newsletter.ts). The email always goes, and says
// when either of those failed, so nobody is lost. Nothing here logs what's in a message. Pure apart from the binding it's given and fetch,
// so Node's tests (tools/test-contact.ts) run it with made-up ones.
import { addRow, type ContactSheet } from './contact-sheet.ts';
import { errorCode, isEmail, limitedBy, MAX_NAME, oneLine, type RateLimits, TRAP_FIELD, text } from './form.ts';
import { sheetDateTime } from './format.ts';
import type { MailchimpAccount } from './mailchimp.ts';
import { askToConfirm } from './newsletter.ts';
import { CONTACT_ADDRESS, CONTACT_SENDER } from './site.ts';
import { type TurnstileAccount, turnstileProblem } from './turnstile.ts';

export const MAX_MESSAGE = 5000;
export const MAX_PHONE = 40;

/**
 * What a message can be about: the form's choices, by the value it posts. The spreadsheet gets these words, which should match the
 * choices of the committee's Google Form that shares it.
 */
export const TOPICS = {
  general: 'General question or comment',
  volunteer: 'Volunteering',
  pc: 'Precinct Committee Persons (PCs)',
} as const;
export type ContactTopic = keyof typeof TOPICS;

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

/** What sending needs from the Worker (cloudflare.config.ts) and the request. */
export interface ContactServices extends RateLimits {
  email: EmailBinding | undefined;
  sheet: ContactSheet;
  mailchimp: MailchimpAccount;
  turnstile: TurnstileAccount;
}

/** The fields to type in or choose from, in the form's order. Their names in the form too. */
export type ContactField = 'topic' | 'firstName' | 'lastName' | 'email' | 'phone' | 'message';
export type ContactValues = Record<Exclude<ContactField, 'topic'>, string> & { topic: ContactTopic | ''; newsletter: boolean };

export type ContactResult =
  /** `confirm`: Mailchimp is emailing them a link to confirm the newsletter. */
  | { status: 'sent'; confirm: boolean }
  /** `fields` are the ones to fix, in the form's order. */
  | { status: 'invalid'; values: ContactValues; fields: ContactField[] }
  /** Turnstile's check didn't pass. */
  | { status: 'unverified'; values: ContactValues }
  /** Too many messages in the last minute, from this visitor or from everyone. */
  | { status: 'limited'; values: ContactValues }
  | { status: 'error'; values: ContactValues };

/** Checks a submitted form and sends it. Anything but 'sent' returns what was typed, so the form can keep it. */
export async function sendContact(form: FormData, services: ContactServices): Promise<ContactResult> {
  // One line each: a name or an address with a line break in it could otherwise add lines to the email's headers.
  const values: ContactValues = {
    topic: asTopic(text(form, 'topic')),
    firstName: oneLine(text(form, 'firstName')),
    lastName: oneLine(text(form, 'lastName')),
    email: oneLine(text(form, 'email')),
    phone: oneLine(text(form, 'phone')),
    message: text(form, 'message').replace(/\r\n?/g, '\n').trim(),
    newsletter: form.has('newsletter'),
  };
  // The script gets the same answer as a person, so it learns nothing.
  if (text(form, TRAP_FIELD) !== '') {
    console.warn('[contact] a message was dropped: the hidden field was filled in');
    return { status: 'sent', confirm: values.newsletter };
  }
  const fields: ContactField[] = [];
  const { topic } = values;
  if (topic === '') fields.push('topic');
  if (values.firstName === '' || values.firstName.length > MAX_NAME) fields.push('firstName');
  if (values.lastName === '' || values.lastName.length > MAX_NAME) fields.push('lastName');
  if (!isEmail(values.email)) fields.push('email');
  if (values.phone !== '' && !isPhone(values.phone)) fields.push('phone');
  if (values.message === '' || values.message.length > MAX_MESSAGE) fields.push('message');
  if (topic === '' || fields.length > 0) return { status: 'invalid', values, fields };

  // Before the limits, so a flood of scripts doesn't use up everyone's.
  const unchecked = await turnstileProblem(form, services.turnstile, 'contact');
  if (unchecked) return { status: unchecked, values };
  const limitedTo = await limitedBy(services, 'contact');
  if (limitedTo) {
    console.warn(`[contact] a message was refused: too many from ${limitedTo}`);
    return { status: 'limited', values };
  }

  if (!services.email) {
    console.error('[contact] the CONTACT_EMAIL binding is missing');
    return { status: 'error', values };
  }
  const about = TOPICS[topic];
  const name = `${values.firstName} ${values.lastName}`;
  const [listed, confirm] = await Promise.all([
    addToSheet(values, about, services.sheet),
    values.newsletter && askToConfirm({ email: values.email, firstName: values.firstName }, services.mailchimp),
  ]);
  const notes = [
    `About: ${about}`,
    `From: ${name} <${values.email}>`,
    values.phone && `Phone: ${values.phone}`,
    values.newsletter &&
      `Newsletter: ${confirm ? 'asked for it. Mailchimp handles the rest.' : 'asked for it, but signing them up failed: please add them in Mailchimp.'}`,
    !listed && 'NOT added to the contact spreadsheet (it failed): please add this message by hand.',
  ].filter((note) => note);
  try {
    await services.email.send({
      to: CONTACT_ADDRESS,
      from: { email: CONTACT_SENDER, name: 'LD8 website' },
      // "Reply" in the inbox answers the visitor.
      replyTo: { email: values.email, name },
      subject: `Website message from ${name}: ${about}`,
      text: `${values.message}\n\n--\n${notes.map((note) => `${note}\n`).join('')}Sent with the website's contact form. Reply to this email to answer.\n`,
    });
    return { status: 'sent', confirm };
  } catch (error) {
    // Cloudflare's error code only: its message can hold an address.
    console.error(`[contact] the message was not sent (${errorCode(error)})`);
    return { status: 'error', values };
  }
}

/** The topic a form posted, or '' when it isn't one. */
function asTopic(value: string): ContactTopic | '' {
  return Object.hasOwn(TOPICS, value) ? (value as ContactTopic) : '';
}

/** However it's written, with an area code. Only a call can prove a number works. */
function isPhone(value: string): boolean {
  return value.length <= MAX_PHONE && value.replace(/\D/g, '').length >= 10;
}

/**
 * The spreadsheet's columns, which are the committee's Google Form's: Timestamp, What would you like to be contacted about?, First Name,
 * Last Name, Email, Phone number, Message, Subscribe to newsletter? False when adding the row failed, which it logs.
 */
async function addToSheet(values: ContactValues, about: string, sheet: ContactSheet): Promise<boolean> {
  const { firstName, lastName, email, phone, message, newsletter } = values;
  const row = [sheetDateTime(new Date()), about, firstName, lastName, email, phone, message, newsletter ? 'Yes' : 'No'];
  const problem = await addRow(row, sheet).catch(errorCode);
  if (problem !== null) console.error(`[contact] a message was not added to the spreadsheet (${problem})`);
  return problem === null;
}
