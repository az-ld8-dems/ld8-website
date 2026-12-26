/**
 * Past newsletters for News, kept for a few minutes per Worker instance, so pages don't wait on Mailchimp each time.
 */
import { env } from 'cloudflare:workers';
import { fetchPastNewsletters, type PastNewsletter } from './past-newsletters';

const FRESH_MS = 10 * 60 * 1000;
// After a failure, try again soon rather than keep it for the full ten minutes.
const RETRY_MS = 60 * 1000;

let cache: { until: number; newsletters: PastNewsletter[] | null } | null = null;

/** Newest first. null = Mailchimp couldn't be asked, and there's no earlier answer to show. */
export async function listPastNewsletters(): Promise<PastNewsletter[] | null> {
  if (cache && Date.now() < cache.until) return cache.newsletters;
  const newsletters = await fetchPastNewsletters({
    apiKey: env.MAILCHIMP_API_KEY,
    audienceId: env.MAILCHIMP_AUDIENCE_ID,
    url: env.MAILCHIMP_URL,
  });
  cache = { until: Date.now() + (newsletters ? FRESH_MS : RETRY_MS), newsletters: newsletters ?? cache?.newsletters ?? null };
  return cache.newsletters;
}
