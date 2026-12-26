// The newsletters already sent, from Mailchimp, for News: each one's subject, date and public page in Mailchimp's archive.
// Only those sent to the committee's whole audience. One sent to a part of it (a segment, a tag, a group: say, only PCs) was not meant
// for everyone, so anything that looks like one is left out. Pure apart from fetch; news.ts keeps the answer for a while.
// The API: https://mailchimp.com/developer/marketing/api/campaigns/list-campaigns/
import { errorCode, oneLine } from './form.ts';
import { asObject, readJson } from './json.ts';
import { describe, type MailchimpAccount, mailchimpApi } from './mailchimp.ts';

const TIMEOUT_MS = 5000;
/** How many of the latest to ask for, before leaving any out. */
const LATEST = 100;

export interface PastNewsletter {
  subject: string;
  /** When it was sent, as Mailchimp gives it (ISO 8601). */
  sentAt: string;
  url: string;
}

/** Newest first. null = Mailchimp couldn't be asked. */
export async function fetchPastNewsletters(account: MailchimpAccount): Promise<PastNewsletter[] | null> {
  try {
    const { base, headers, audienceId } = mailchimpApi(account);
    const query = new URLSearchParams({
      status: 'sent',
      list_id: audienceId,
      sort_field: 'send_time',
      sort_dir: 'DESC',
      count: String(LATEST),
      fields: 'campaigns.send_time,campaigns.long_archive_url,campaigns.settings.subject_line,campaigns.recipients',
    });
    const response = await fetch(`${base}/campaigns?${query}`, { headers, signal: AbortSignal.timeout(TIMEOUT_MS) });
    const answer = await readJson(response);
    if (!response.ok || !Array.isArray(answer.campaigns)) {
      console.error(`[newsletter] past newsletters: Mailchimp answered ${describe(response, answer)}`);
      return null;
    }
    const listed = answer.campaigns.map((campaign) => readCampaign(asObject(campaign), audienceId)).filter((n) => n !== null);
    // So the log can explain a newsletter that's missing from the page.
    const left = answer.campaigns.length - listed.length;
    if (left > 0) console.info(`[newsletter] past newsletters: ${listed.length} listed, ${left} left out`);
    return listed;
  } catch (error) {
    console.error(`[newsletter] past newsletters: could not ask Mailchimp (${errorCode(error)})`);
    return null;
  }
}

function readCampaign(campaign: Record<string, unknown>, audienceId: string): PastNewsletter | null {
  if (!toWholeAudience(asObject(campaign.recipients), audienceId)) return null;
  const { subject_line } = asObject(campaign.settings);
  const { send_time: sentAt, long_archive_url: url } = campaign;
  // A subject can hold a placeholder for each reader's name: "*|FNAME|*, join us" becomes "join us".
  const subject = typeof subject_line === 'string' ? oneLine(subject_line.replace(/\*\|.*?\|\*[,:!]?/g, ' ')) : '';
  if (subject === '' || typeof sentAt !== 'string' || Number.isNaN(Date.parse(sentAt))) return null;
  if (typeof url !== 'string' || !url.startsWith('https://')) return null;
  return { subject, sentAt, url };
}

/** Mailchimp describes the part of the audience in up to three places. All have to be empty. */
function toWholeAudience(recipients: Record<string, unknown>, audienceId: string): boolean {
  const { list_id, segment_text, segment_opts, segments } = recipients;
  const { saved_segment_id, prebuilt_segment_id, conditions } = asObject(segment_opts);
  return (
    list_id === audienceId && [segment_text, saved_segment_id, prebuilt_segment_id, conditions, asObject(segments).targets].every(isEmpty)
  );
}

function isEmpty(value: unknown): boolean {
  return value === undefined || value === null || value === '' || value === 0 || (Array.isArray(value) && value.length === 0);
}
