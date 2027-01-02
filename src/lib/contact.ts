// The contact form's message: checked, turned into an email, and handed to Cloudflare's email binding (CONTACT_EMAIL in
// cloudflare.config.ts), which delivers it to the committee's inbox. A volunteer's message also becomes a row in the committee's
// spreadsheet (volunteer-sheet.ts), and someone who asked for the newsletter gets its email to confirm (newsletter.ts). The email always
// goes, and says when either of those failed, so nobody is lost. Nothing here logs what's in a message. Pure apart from the binding it's
// given and fetch, so Node's tests (tools/test-contact.ts) run it with made-up ones.
import { errorCode, isEmail, limitedBy, MAX_NAME, oneLine, type RateLimits, TRAP_FIELD, text } from './form.ts';
import { arizonaDay } from './format.ts';
import type { MailchimpAccount } from './mailchimp.ts';
import { askToConfirm } from './newsletter.ts';
import { CONTACT_ADDRESS, CONTACT_SENDER } from './site.ts';
import { type TurnstileAccount, turnstileProblem } from './turnstile.ts';
import { addRow, type VolunteerSheet } from './volunteer-sheet.ts';

export const MAX_MESSAGE = 5000;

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
  volunteers: VolunteerSheet;
  mailchimp: MailchimpAccount;
  turnstile: TurnstileAccount;
}

export type ContactField = 'name' | 'email' | 'message';
/** The two checkboxes. Their names in the form too. */
export type ContactChoice = 'volunteer' | 'newsletter';
export type ContactValues = Record<ContactField, string> & Record<ContactChoice, boolean>;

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
    name: oneLine(text(form, 'name')),
    email: oneLine(text(form, 'email')),
    message: text(form, 'message').replace(/\r\n?/g, '\n').trim(),
    volunteer: form.has('volunteer'),
    newsletter: form.has('newsletter'),
  };
  // The script gets the same answer as a person, so it learns nothing.
  if (text(form, TRAP_FIELD) !== '') {
    console.warn('[contact] a message was dropped: the hidden field was filled in');
    return { status: 'sent', confirm: values.newsletter };
  }
  const fields: ContactField[] = [];
  if (values.name === '' || values.name.length > MAX_NAME) fields.push('name');
  if (!isEmail(values.email)) fields.push('email');
  if (values.message === '' || values.message.length > MAX_MESSAGE) fields.push('message');
  if (fields.length > 0) return { status: 'invalid', values, fields };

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
  // Many people offer to help in the message and miss the box.
  const volunteer = values.volunteer ? 'Ticked the box' : /\bvolunteer/i.test(values.message) ? 'Mentioned in the message' : null;
  const [listed, confirm] = await Promise.all([
    volunteer !== null && addVolunteer(values, volunteer, services.volunteers),
    values.newsletter && askToConfirm({ email: values.email, firstName: '' }, services.mailchimp),
  ]);
  const notes = [
    volunteer &&
      `Volunteer: ${volunteer.toLowerCase()}. ${listed ? 'Added to the volunteer spreadsheet.' : 'NOT added to the volunteer spreadsheet (it failed): please add them by hand.'}`,
    values.newsletter &&
      `Newsletter: ${confirm ? 'asked for it. Mailchimp handles the rest.' : 'asked for it, but signing them up failed: please add them in Mailchimp.'}`,
  ].filter((note) => note);
  try {
    await services.email.send({
      to: CONTACT_ADDRESS,
      from: { email: CONTACT_SENDER, name: 'LD8 website' },
      // "Reply" in the inbox answers the visitor.
      replyTo: { email: values.email, name: values.name },
      subject: `${volunteer ? 'Volunteer: website' : 'Website'} message from ${values.name}`,
      text: `${values.message}\n\n--\n${notes.map((note) => `${note}\n`).join('')}From: ${values.name} <${values.email}>\nSent with the website's contact form. Reply to this email to answer.\n`,
    });
    return { status: 'sent', confirm };
  } catch (error) {
    // Cloudflare's error code only: its message can hold an address.
    console.error(`[contact] the message was not sent (${errorCode(error)})`);
    return { status: 'error', values };
  }
}

/** The spreadsheet's columns: date (Arizona's), name, email address, message, and how we know. False when it failed, which it logs. */
async function addVolunteer({ name, email, message }: ContactValues, how: string, sheet: VolunteerSheet): Promise<boolean> {
  const problem = await addRow([arizonaDay(new Date()), name, email, message, how], sheet).catch(errorCode);
  if (problem !== null) console.error(`[contact] a volunteer was not added to the spreadsheet (${problem})`);
  return problem === null;
}
