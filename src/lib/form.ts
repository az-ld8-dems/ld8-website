// What the site's forms (contact, newsletter) share: reading and checking their fields, the hidden field for spam scripts, and the rate
// limits. Nothing here logs what was typed or an IP address.

export const MAX_NAME = 100;
/** The longest an email address can be. */
export const MAX_EMAIL = 254;
/** A field people never see. Scripts that fill in every field fill it too, and what they send is dropped. */
export const TRAP_FIELD = 'contact_reference';

/** What the site uses of a Cloudflare rate limiter: https://developers.cloudflare.com/workers/runtime-apis/bindings/rate-limit/ */
export interface RateLimiter {
  limit(options: { key: string }): Promise<{ success: boolean }>;
}

export interface RateLimits {
  /** Counts by visitor, so one sender can't flood a form. */
  visitorLimit: RateLimiter | undefined;
  /** Counts everyone together, for a flood from many addresses. */
  formLimit: RateLimiter | undefined;
  /** The visitor's IP address, from Cloudflare. Only the limiter gets it. */
  ip: string | null;
}

/** Whose limit a form is over, or null when it can go ahead. The visitor's first, so their refused forms don't use up everyone's. */
export async function limitedBy({ visitorLimit, formLimit, ip }: RateLimits, tag: string): Promise<'one visitor' | 'everyone' | null> {
  if (!(await allowed(visitorLimit, visitorKey(ip), tag))) return 'one visitor';
  if (!(await allowed(formLimit, 'everyone', tag))) return 'everyone';
  return null;
}

/** Whether a limiter lets one more through. With no limiter or key, or a limiter that fails, it does: a real person matters more. */
async function allowed(limiter: RateLimiter | undefined, key: string | null, tag: string): Promise<boolean> {
  if (!limiter || key === null) return true;
  try {
    return (await limiter.limit({ key })).success;
  } catch (error) {
    console.error(`[${tag}] a rate limiter failed (${errorCode(error)})`);
    return true;
  }
}

/**
 * Who a form counts against: the IP address. For IPv6, its first four groups (a /64), since one connection usually has all the
 * addresses under them.
 */
export function visitorKey(ip: string | null): string | null {
  if (!ip) return null;
  if (!ip.includes(':') || ip.includes('.')) return ip;
  const [start = '', end] = ip.toLowerCase().split('::');
  const before = start === '' ? [] : start.split(':');
  const after = end ? end.split(':') : [];
  // "::" stands for the zero groups left out.
  const zeros = end === undefined ? 0 : Math.max(0, 8 - before.length - after.length);
  const groups = [...before, ...Array.from({ length: zeros }, () => '0'), ...after];
  return groups
    .slice(0, 4)
    .map((group) => group.replace(/^0+(?=.)/, ''))
    .join(':');
}

/** One @, no spaces or brackets, a dot in the domain, and not too long. Only an answer can prove an address works. */
export function isEmail(value: string): boolean {
  return value.length <= MAX_EMAIL && /^[^\s@<>(),;:"\\[\]]+@[^\s@<>(),;:"\\[\]]+\.[^\s@<>(),;:"\\[\].]+$/.test(value);
}

export function text(form: FormData, field: string): string {
  const value = form.get(field);
  return typeof value === 'string' ? value : '';
}

export function oneLine(value: string): string {
  return value.replace(/[\p{Cc}\s]+/gu, ' ').trim();
}

export function errorCode(error: unknown): string {
  if (typeof error === 'object' && error !== null && 'code' in error && typeof error.code === 'string') return error.code;
  return error instanceof Error ? error.name : 'error';
}
