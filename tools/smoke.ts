// Smoke test: drives the built site in a real browser against a local Worker with made-up content (tools/lib/test-server.ts).
// Checks that every page renders what the CMS and the calendar feed hold (and hides what they shouldn't: drafts, past and cancelled
// events), that the navigation and the detail links work, that every page can be reached by clicking, and, on every page in light and dark and at phone and desktop width: no console errors, no failed requests,
// nothing overflows sideways, exactly one h1, no <script> but the ones named below, and axe finds no violations.
// Usage: [SMOKE_BROWSER=chromium|firefox|webkit] node tools/smoke.ts     (after `npm run build`)
// Dev-only: needs `npx playwright install <browser>` once.
import { readFileSync } from 'node:fs';
import AxeBuilder from '@axe-core/playwright';
import { type Browser, type BrowserContext, chromium, firefox, type Page, webkit } from 'playwright';
import { linkText } from '../src/lib/calendar-feed.ts';
import type { PcSeatData } from '../src/lib/pc-seats.ts';
import type { PrecinctData } from '../src/lib/precincts.ts';
import { CONTACT_ADDRESS, FORMS_OPEN } from '../src/lib/site.ts';
import { TOKEN_FIELD, TURNSTILE_SCRIPT } from '../src/lib/turnstile.ts';
import { chromiumQuirks } from './lib/chromium-quirks.ts';
import { crawl } from './lib/crawl.ts';
import { firefoxQuirks } from './lib/firefox-quirks.ts';
import { CALENDAR } from './lib/sample-calendar.ts';
import { SAMPLE } from './lib/sample-content.ts';
import { GEOCODER } from './lib/sample-geocoder.ts';
import { MAILCHIMP } from './lib/sample-mailchimp.ts';
import { TURNSTILE, WIDGET_SCRIPT } from './lib/sample-turnstile.ts';
import { startTestServer } from './lib/test-server.ts';
import { webkitQuirks } from './lib/webkit-quirks.ts';

const name = process.env.SMOKE_BROWSER || 'chromium';
const launchers = { chromium, firefox, webkit };
if (!(name in launchers)) {
  console.error(`unknown SMOKE_BROWSER: ${name}`);
  process.exit(2);
}
const launcher = launchers[name as keyof typeof launchers];
console.log(`smoke: ${name}`);

const problems: string[] = [];
const problem = (where: string, what: string) => problems.push(`${where}: ${what}`);
const expect = (where: string, ok: boolean, what: string) => {
  if (!ok) problem(where, what);
};
// Known browser-specific console messages that were ignored, by label (tools/lib/*-quirks.ts); listed at the end.
const quirks = { chromium: chromiumQuirks, firefox: firefoxQuirks, webkit: webkitQuirks }[name as keyof typeof launchers];
const ignored = new Map<string, number>();

// Precincts from the committed PC data, whichever they are this month: one with some seats open, one with no PC (its call to become
// one stands out), one with every seat filled (a quiet note and "Run for PC"). Any may be missing: in October 2026 none was full.
const readJson = (path: string) => JSON.parse(readFileSync(new URL(path, import.meta.url), 'utf8'));
const pcSeats: PcSeatData = readJson('../src/data/pc-seats.json');
const lived = (readJson('../src/data/precincts.json') as PrecinctData).precincts.filter((p) => p.voters);
const seatsOf = (p: { id: string }) => pcSeats.precincts[p.id] ?? { quota: 0, filled: -1 };
const pcSome = lived.find((p) => seatsOf(p).filled > 0 && seatsOf(p).filled < seatsOf(p).quota);
const pcNone = lived.find((p) => seatsOf(p).filled === 0);
const pcFull = lived.find((p) => seatsOf(p).filled > 0 && seatsOf(p).filled >= seatsOf(p).quota);
const PC_NONE = 'This precinct has no Democratic PC yet';
const PC_FULL = 'Every PC seat in this precinct is filled.';
const CONTACT_PC = 'Contact your precinct’s PCs';

// What the checks that post the contact form send.
const FIELDS = {
  topic: 'general',
  firstName: 'Sample',
  lastName: 'Visitor',
  email: 'visitor@example.com',
  message: 'A made-up message to keep.',
};
// What /contact and /newsletter say while the forms are off (FORMS_OPEN), when the checks of the forms themselves are skipped.
const CONTACT_CLOSED = 'Our contact form is off for now';
const NEWSLETTER_CLOSED = 'Newsletter signup is off for now';

// The module that the script of EmDash's image component imports; the built file's name starts with it.
const PLACEHOLDER_MODULE = '/image-placeholder.';

// Every public page, and the text that proves it rendered its content. `status` is for the pages that answer 404 on purpose.
const pages: { path: string; shows: string; status?: number }[] = [
  { path: '/', shows: CALENDAR.happyHour },
  { path: '/about', shows: SAMPLE.about.title },
  { path: '/officials', shows: SAMPLE.official.office },
  { path: '/get-involved', shows: 'Get Involved' },
  { path: '/voting-info', shows: 'Voting Info' },
  { path: '/news', shows: SAMPLE.post.title },
  { path: `/news/${SAMPLE.post.slug}`, shows: 'The first paragraph of a made-up post.' },
  { path: '/events', shows: CALENDAR.fair },
  { path: `/events/${SAMPLE.event.slug}`, shows: 'Sample Community Center' },
  { path: '/documents', shows: SAMPLE.document.title },
  { path: `/documents/${SAMPLE.document.slug}`, shows: 'Article I. Name' },
  { path: `/${SAMPLE.page.slug}`, shows: 'Made-up resources.' },
  { path: '/contact', shows: FORMS_OPEN ? 'Send message' : CONTACT_CLOSED },
  { path: '/contact?sent&newsletter', shows: FORMS_OPEN ? 'we’ve also sent you an email with a link to confirm' : CONTACT_CLOSED },
  { path: '/newsletter', shows: FORMS_OPEN ? 'Sign up' : NEWSLETTER_CLOSED },
  { path: '/newsletter?sent', shows: FORMS_OPEN ? 'Sign up another address' : NEWSLETTER_CLOSED },
  { path: '/find-your-precinct', shows: 'Find my precinct' },
  { path: '/no-such-page', shows: 'Page not found', status: 404 },
];

// The browser first: if it can't start, no server is left running.
// Firefox on a runner with no graphics is told to try WebGL anyway, for the precinct map to come.
const browser: Browser = await launcher.launch(name === 'firefox' ? { firefoxUserPrefs: { 'webgl.force-enabled': true } } : {});
const server = await startTestServer().catch(async (error: unknown) => {
  await browser.close();
  throw error;
});
const base = server.base;

async function context(opts: { dark?: boolean; phone?: boolean } = {}): Promise<BrowserContext> {
  const ctx = await browser.newContext({
    colorScheme: opts.dark ? 'dark' : 'light',
    viewport: opts.phone ? { width: 375, height: 812 } : { width: 1280, height: 800 },
    hasTouch: opts.phone === true,
  });
  await fakeTurnstile(ctx);
  return ctx;
}

// The forms' Turnstile widget, without asking Cloudflare: a script that adds a good token (tools/lib/sample-turnstile.ts).
async function fakeTurnstile(ctx: BrowserContext): Promise<void> {
  await ctx.route(TURNSTILE_SCRIPT, (route) => route.fulfill({ contentType: 'text/javascript', body: WIDGET_SCRIPT }));
}

// Collects what the page complains about while the test drives it. `allowed` are statuses this page is expected to get.
function watch(page: Page, where: () => string, allowed: number[] = []): void {
  page.on('console', (m) => {
    const quirk = quirks.find((q) => q.re.test(m.text()));
    if (quirk) {
      ignored.set(quirk.label, (ignored.get(quirk.label) ?? 0) + 1);
      return;
    }
    const expected = allowed.some((status) => m.text().includes(`status of ${status}`));
    if ((m.type() === 'error' || m.type() === 'warning') && !expected) problem(where(), `console ${m.type()}: ${m.text()}`);
  });
  page.on('pageerror', (e) => problem(where(), `page error: ${e.message}`));
  page.on('requestfailed', (r) => {
    const error = r.failure()?.errorText ?? '';
    // The precinct map loads its files after the page, and the browser fetches a font only when text first uses it, sometimes after
    // the load event, as Firefox does the tab icon. Photos down the page load late too. Leaving the page early cancels them, and that is
    // not a failure. A missing file still fails, with a 404, and every photo is loaded in full below.
    if (/^\/(?:(?:lib|tiles|fonts)\/|favicon\.svg$|_image$)/.test(new URL(r.url()).pathname) && /aborted|cancel/i.test(error)) return;
    problem(where(), `request failed: ${r.url()} ${error}`);
  });
  page.on('response', (r) => {
    if (r.status() >= 400 && !allowed.includes(r.status())) problem(where(), `${r.status()} for ${r.url()}`);
  });
}

// The code of every script on the page but Turnstile's, whether it is in the page or in a file of its own.
async function scriptTexts(page: Page): Promise<string[]> {
  const scripts = await page
    .locator(`script:not([src="${TURNSTILE_SCRIPT}"])`)
    .evaluateAll((all) => all.map((s) => ({ src: s.getAttribute('src'), text: s.textContent ?? '' })));
  return Promise.all(scripts.map(async ({ src, text }) => (src ? (await fetch(new URL(src, page.url()))).text() : text)));
}

async function check(page: Page, where: string): Promise<void> {
  expect(where, !(await page.content()).includes(CONTACT_ADDRESS), "the page shows the committee's email address");
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  if (overflow > 0) problem(where, `the page overflows sideways by ${overflow}px`);
  const h1s = await page.locator('h1').count();
  expect(where, h1s === 1, `${h1s} h1 elements, expected 1`);
  const axe = await new AxeBuilder({ page }).analyze();
  for (const v of axe.violations) {
    problem(
      where,
      `axe ${v.id} (${v.impact}): ${v.nodes
        .map((n) => n.target.join(' '))
        .slice(0, 3)
        .join('; ')}`,
    );
  }
}

try {
  // ---- every page, in four looks
  for (const look of [{}, { dark: true }, { phone: true }, { phone: true, dark: true }]) {
    const label = `${look.phone ? 'phone' : 'desktop'} ${look.dark ? 'dark' : 'light'}`;
    const ctx = await context(look);
    const page = await ctx.newPage();
    let where = '';
    watch(page, () => where, [404]);
    for (const { path, shows, status = 200 } of pages) {
      where = `${path} (${label})`;
      const res = await page.goto(`${base}${path}`);
      expect(where, res?.status() === status, `status ${res?.status()}, expected ${status}`);
      // Public pages are plain HTML. React and the other bundles in the build are for the EmDash admin only. There are three exceptions:
      // Turnstile's widget, on the two forms and nowhere else; the precinct finder's map, one module; and on a page with a photo, the
      // small script of EmDash's image component, which clears the blurred stand-in once the photo is in (photos show without it). Counted before axe, which adds its own.
      const scripts = await scriptTexts(page);
      const placeholder = scripts.filter((text) => text.includes(PLACEHOLDER_MODULE)).length;
      const photos = await page.locator('main img').count();
      expect(where, placeholder <= (photos ? 1 : 0), `${placeholder} image placeholder script(s) for ${photos} photo(s)`);
      const others = scripts.length - placeholder;
      const allowed = path === '/find-your-precinct' ? 1 : 0;
      expect(where, others === allowed, `${others} other <script> element(s), expected ${allowed}`);
      const widgets = await page.locator(`form .cf-turnstile, script[src="${TURNSTILE_SCRIPT}"]`).count();
      const wanted = FORMS_OPEN && ['/contact', '/newsletter'].includes(path) ? 2 : 0;
      expect(where, widgets === wanted, `${widgets} of Turnstile's widget and script, expected ${wanted}`);
      const found = await page.getByText(shows, { exact: false }).first().isVisible();
      expect(where, found, `does not show "${shows}"`);
      await check(page, where);
    }
    await ctx.close();
  }

  // ---- what the content pages show and hide, and the links between them (desktop, light)
  const ctx = await context();
  const page = await ctx.newPage();
  let where = 'flows';
  watch(page, () => where, [404]);

  where = 'home';
  await page.goto(`${base}/`);
  expect(where, await page.getByText(SAMPLE.post.title).isVisible(), 'the latest post is not listed');
  expect(where, (await page.getByText('Sample draft that must not show').count()) === 0, 'a draft post is listed');
  expect(where, (await page.getByText(CALENDAR.past).count()) === 0, 'a past event is listed');
  // The photos: the headline's is described, a card's is decorative, a card with no photo is still there, and all are credited.
  const hero = page.getByRole('img', { name: SAMPLE.homeAlt });
  expect(where, (await hero.count()) === 1, 'the photo beside the headline is missing or has no alt text');
  expect(where, (await page.locator('.photo-card').count()) === 3, 'not all three cards are shown');
  expect(where, (await page.locator('.photo-card img[alt=""]').count()) === 1, 'the Get Involved card has no photo');
  const credits = (await page.locator('.photo-credits').textContent())?.replace(/\s+/g, ' ').trim();
  expect(where, credits === `Photos: ${SAMPLE.credit} · Sam Sample / Sample Photos`, `the photo credits read "${credits}"`);
  for (const path of ['/', '/get-involved', '/officials']) {
    await page.goto(`${base}${path}`);
    for (const img of await page.getByRole('main').locator('img').all()) {
      await img.scrollIntoViewIfNeeded();
      const loaded = await img.evaluate((el: HTMLImageElement) =>
        el.decode().then(
          () => el.naturalWidth > 0,
          () => false,
        ),
      );
      expect(path, loaded, `the image ${await img.getAttribute('src')} did not load`);
    }
  }
  const caption = page.locator('.page-photo figcaption');
  expect('/officials', (await caption.textContent())?.includes(SAMPLE.credit) === true, 'the photo has no credit');
  await page.goto(`${base}/home`);
  expect('/home', new URL(page.url()).pathname === '/', 'the entry that holds the homepage photo has a page of its own');
  await page.goto(`${base}/`);

  // Every internal link in the main navigation leads to a page that answers.
  const navLinks = await page.getByRole('navigation', { name: 'Primary' }).getByRole('link').all();
  for (const link of navLinks) {
    const href = (await link.getAttribute('href')) ?? '';
    if (!href.startsWith('/')) continue;
    const res = await page.request.get(`${base}${href}`);
    expect(where, res.status() === 200, `nav link ${href} answered ${res.status()}`);
  }

  // Every published page can be reached by clicking from the homepage, and no link on the way is broken. The exception is events entered
  // in EmDash: the event lists come from the Google Calendar, so nothing on the site links to an event's own page.
  where = 'crawl';
  const { reached, unlinked, broken } = await crawl(base);
  for (const path of ['/know-your-rights', `/${SAMPLE.page.slug}`, `/documents/${SAMPLE.document.slug}`]) {
    expect(where, reached.includes(path), `did not reach ${path}`);
  }
  for (const path of unlinked) expect(where, path.startsWith('/events/'), `no page links to ${path}`);
  for (const link of broken) problem(where, `the link to ${link.path} on ${link.from} answered ${link.status}`);

  where = 'skip link';
  await page.keyboard.press('Tab');
  const focused = await page.evaluate(() => document.activeElement?.getAttribute('href'));
  expect(where, focused === '#main-content', `the first Tab lands on ${focused}, not the skip link`);

  where = 'news';
  await page.goto(`${base}/news`);
  await page.getByRole('link', { name: SAMPLE.post.title }).click();
  await page.waitForURL(`**/news/${SAMPLE.post.slug}`);
  expect(where, await page.getByRole('heading', { name: 'What happened' }).isVisible(), 'the post body has no heading');
  // Past newsletters, from the made-up Mailchimp: dated in Arizona's time, and without the one sent to a part of the audience.
  await page.goto(`${base}/news`);
  const letter = page.getByRole('listitem').filter({ has: page.getByRole('link', { name: MAILCHIMP.newsletter }) });
  expect(where, ((await letter.textContent()) ?? '').includes('November 30, 2026'), 'the past newsletter or its date is missing');
  expect(where, !(await page.content()).includes(MAILCHIMP.internal), 'a newsletter for a part of the audience shows');
  const draft = await page.request.get(`${base}/news/sample-draft`);
  expect(where, draft.status() === 404, `a draft post answers ${draft.status()}, not 404`);

  where = 'officials';
  await page.goto(`${base}/about`);
  await page.getByRole('link', { name: /Our elected officials/ }).click();
  await page.waitForURL('**/officials');
  const names = await page.getByRole('main').getByRole('heading', { level: 2 }).allTextContents();
  expect(where, names.join() === `${SAMPLE.official.title},Sam Sample,Casey Sample`, `the officials are listed as ${names.join(', ')}`);
  expect(
    where,
    (await page.getByRole('link', { name: /Find your precinct/ }).getAttribute('href')) === '/find-your-precinct',
    'no link to the finder',
  );
  expect(
    where,
    (await page.getByRole('link', { name: new RegExp(`^Facebook ?: ${SAMPLE.official.title}$`) }).getAttribute('href')) ===
      'https://example.org/pat-facebook',
    'the Facebook link is wrong',
  );

  where = 'voting info';
  await page.goto(`${base}/voting-info`);
  await page.getByRole('main').getByRole('link', { name: 'Find Your Precinct' }).click();
  await page.waitForURL('**/find-your-precinct');

  where = 'events';
  await page.goto(`${base}/events`);
  for (const hidden of [CALENDAR.past, CALENDAR.cancelled]) {
    expect(where, (await page.getByText(hidden, { exact: true }).count()) === 0, `"${hidden}" is listed`);
  }
  expect(where, await page.getByText(CALENDAR.moved).isVisible(), 'the moved meeting is not listed');
  const event = (title: string) => page.getByRole('listitem').filter({ has: page.getByRole('heading', { name: title, exact: true }) });
  // The feed gives the meeting in Arizona time and the happy hour in UTC; both must show Arizona time, not the server's (UTC).
  expect(
    where,
    await event(CALENDAR.weekly)
      .getByText(/at 7:00\s?PM – 8:30\s?PM/)
      .first()
      .isVisible(),
    'the weekly meeting does not show 7:00 PM – 8:30 PM',
  );
  expect(
    where,
    await event(CALENDAR.happyHour)
      .getByText(/at 5:30\s?PM – 7:30\s?PM/)
      .isVisible(),
    'the happy hour (given in UTC) does not show 5:30 PM Arizona time',
  );
  const map = await page
    .getByRole('link', { name: `Map: ${CALENDAR.location}` })
    .first()
    .getAttribute('href');
  expect(where, map?.startsWith('https://www.google.com/maps/search/') === true, `the location links to ${map}`);
  // Web addresses show without https:// and still link to the full address.
  for (const url of [CALENDAR.zoomUrl, CALENDAR.onlineUrl]) {
    const links = await page.getByRole('link', { name: linkText(url), exact: true }).all();
    const hrefs = await Promise.all(links.map((link) => link.getAttribute('href')));
    expect(where, hrefs.length > 0 && hrefs.every((href) => href === url), `the links to ${url} go to: ${hrefs.join(', ') || 'no link'}`);
  }

  // A link made in Google Calendar keeps its words.
  const signup = await page.getByRole('link', { name: CALENDAR.signup.text, exact: true }).first().getAttribute('href');
  expect(where, signup === CALENDAR.signup.url, `the link in a description goes to ${signup}`);

  // An event entered in EmDash still has its own page.
  await page.goto(`${base}/events/${SAMPLE.event.slug}`);
  const address = await page.getByRole('link', { name: /100 Example St/ }).getAttribute('href');
  expect(where, address?.startsWith('https://www.google.com/maps/search/') === true, `the address links to ${address}`);
  expect(
    where,
    (await page.getByRole('link', { name: 'RSVP' }).getAttribute('href')) === 'https://example.org/rsvp',
    'the RSVP link is wrong',
  );

  where = 'documents';
  await page.goto(`${base}/documents`);
  expect(where, await page.getByRole('heading', { name: 'Bylaws' }).isVisible(), 'documents are not grouped under Bylaws');
  const listPdf = await page
    .getByRole('link', { name: /Download PDF/ })
    .first()
    .getAttribute('href');
  expect(where, listPdf === '/_emdash/api/media/file/sample-bylaws.pdf', `the list's PDF link is ${listPdf}`);
  await page.getByRole('link', { name: SAMPLE.document.title, exact: true }).click();
  await page.waitForURL(`**/documents/${SAMPLE.document.slug}`);
  const pdfButton = page.getByRole('link', { name: /Download PDF/ });
  expect(where, (await pdfButton.textContent())?.includes('120.6 KB') === true, 'the PDF button does not show the size');
  expect(where, (await pdfButton.getAttribute('download')) !== null, 'the PDF link is not a download');

  // The precinct finder: one made-up address for each answer (tools/lib/sample-geocoder.ts). The page is a plain form posted to the
  // server, so the address must never reach the URL, and no answer may be cached.
  const find = async (address: string) => {
    await page.goto(`${base}/find-your-precinct`);
    await page.getByLabel('Your home address').fill(address);
    const [res] = await Promise.all([
      page.waitForResponse((r) => r.request().method() === 'POST'),
      page.getByRole('button', { name: 'Find my precinct' }).click(),
    ]);
    await page.waitForLoadState();
    expect(where, !page.url().includes('Sample') && !page.url().includes('?'), `the address reached the URL: ${page.url()}`);
    expect(where, res.headers()['cache-control'] === 'no-store', `an answer is cached: ${res.headers()['cache-control']}`);
    const result = page.locator('section[aria-labelledby="result-title"]');
    return { heading: (await page.locator('#result-title').textContent())?.trim() ?? '', text: (await result.textContent()) ?? '' };
  };
  where = 'finder: in LD8';
  let found = await find(GEOCODER.inLd8);
  expect(where, found.heading === `Your precinct: ${GEOCODER.precinctName}`, `the heading is "${found.heading}"`);
  expect(where, found.text.includes(GEOCODER.matched), 'the matched address is not shown');
  // "Become a PC", or "Become this precinct's PC" in the standout box when the precinct has none.
  const become = await page
    .locator('main')
    .locator('a:visible', { hasText: /^Become (a PC|this precinct’s PC)$/ })
    .count();
  expect(where, become === 1, `${become} Become a PC links`);
  // The sample precinct is in CD1 (sample-content.ts): its representative is listed, CD4's is not, and everyone for all of LD8 is.
  const reps = await page.locator('.finder-officials li:visible a').allTextContents();
  expect(where, reps.join() === `${SAMPLE.official.title},Sam Sample`, `the representatives are ${reps.join(', ')}`);
  const samLink = await page.getByRole('link', { name: 'Sam Sample' }).getAttribute('href');
  expect(where, samLink === '/officials#sam-sample', `the representative links to ${samLink}`);
  expect(where, (await page.getByLabel('Your home address').inputValue()) === GEOCODER.inLd8, 'the form does not keep the address');
  await check(page, where);
  where = 'finder: outside LD8';
  found = await find(GEOCODER.outside);
  expect(where, found.heading === 'This address is outside LD8', `the heading is "${found.heading}"`);
  expect(
    where,
    /Legislative district\s*7/.test(found.text) && /Congressional district\s*2/.test(found.text),
    'the districts are not shown',
  );
  await check(page, where);
  where = 'finder: two places';
  found = await find(GEOCODER.twoPlaces);
  expect(where, found.heading === 'Which of these is your address?', `the heading is "${found.heading}"`);
  await check(page, where);
  // Wait for the POST's answer, not the URL: the pick posts to the page already open, so in WebKit the URL matches before the answer
  // arrives, and the next lookup cancels it.
  await Promise.all([
    page.waitForResponse((r) => r.request().method() === 'POST'),
    page.getByRole('button', { name: GEOCODER.twoPlacesLd8 }).click(),
  ]);
  await page.waitForLoadState();
  await page.locator('#result-title').waitFor();
  const picked = (await page.locator('#result-title').textContent())?.trim();
  expect(where, picked === `Your precinct: ${GEOCODER.precinctName}`, `after picking, the heading is "${picked}"`);
  expect(where, !page.url().includes('SAMPLE') && !page.url().includes('?'), `the picked address reached the URL: ${page.url()}`);
  where = 'finder: no match';
  found = await find(GEOCODER.nowhere);
  expect(where, found.heading === 'We couldn’t find that address', `the heading is "${found.heading}"`);
  where = 'finder: geocoder down';
  found = await find(GEOCODER.broken);
  expect(where, found.heading === 'The address lookup isn’t answering', `the heading is "${found.heading}"`);
  await check(page, where);
  await ctx.close();

  // The precinct map. A browser with no WebGL (Firefox on GitHub's runners) gets a notice instead, and the list still works.
  const mapCtx = await browser.newContext({
    viewport: { width: 1280, height: 900 },
    geolocation: GEOCODER.point,
    permissions: ['geolocation'],
  });
  const mapPage = await mapCtx.newPage();
  watch(mapPage, () => where);
  const sent: string[] = [];
  mapPage.on('request', (r) => sent.push(`${r.method()} ${r.url()} ${r.postData() ?? ''}`));
  const heading = async () => (await mapPage.locator('#result-title').textContent())?.trim() ?? '';
  where = 'finder map: an address';
  await mapPage.goto(`${base}/find-your-precinct`);
  await mapPage.getByLabel('Your home address').fill(GEOCODER.inLd8);
  // Wait for the answer page: WebKit can still be showing the form page after the click, and its map would draw before the answer
  // replaces it.
  await Promise.all([
    mapPage.waitForResponse((r) => r.request().method() === 'POST'),
    mapPage.getByRole('button', { name: 'Find my precinct' }).click(),
  ]);
  await mapPage.waitForLoadState();
  await mapPage.locator('section[aria-labelledby="result-title"]').waitFor();
  const canvas = mapPage.locator('#precinct-map canvas');
  const failed = mapPage.getByText('The map couldn’t be shown in this browser');
  await canvas.or(failed).first().waitFor({ timeout: 20_000 });
  const drawn = await canvas.isVisible();
  console.log(`smoke: the map ${drawn ? 'drew' : 'could not draw here (no WebGL); its notice showed'}`);
  await check(mapPage, where);
  if (drawn) {
    // The map fits the answer's precinct, so its middle is inside it (the sample's precinct is a plain shape; see sample-geocoder.ts).
    where = 'finder map: a click';
    await mapPage.waitForTimeout(1500);
    const box = await canvas.boundingBox();
    if (box) await mapPage.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
    await mapPage.waitForTimeout(500);
    expect(where, (await heading()) === `Precinct: ${GEOCODER.precinctName}`, `after a click the heading is "${await heading()}"`);
  }
  where = 'finder map: the list';
  const before = mapPage.url();
  await mapPage.getByLabel('Precinct', { exact: true }).selectOption({ index: 2 });
  const listed = (await mapPage.getByLabel('Precinct', { exact: true }).locator('option:checked').textContent())
    ?.trim()
    .replace(/ \(\d+\)$/, '');
  await mapPage.getByRole('button', { name: 'Show precinct' }).click();
  await mapPage.waitForTimeout(500);
  expect(where, (await heading()) === `Precinct: ${listed}`, `the heading is "${await heading()}", expected ${listed}`);
  expect(where, mapPage.url() === before, 'picking from the list reloaded the page');
  // The template lists every official; the script keeps the U.S. Representative for this precinct's district only.
  const districts = await mapPage.locator('#finder-result').evaluate((r) => ({
    cd: r.querySelector('[data-field="cd"]')?.textContent?.trim(),
    shown: [...r.querySelectorAll<HTMLLIElement>('.finder-officials li[data-cd]')].filter((li) => !li.hidden).map((li) => li.dataset.cd),
    hidden: [...r.querySelectorAll<HTMLLIElement>('.finder-officials li[data-cd]')].filter((li) => li.hidden).map((li) => li.dataset.cd),
    all: [...r.querySelectorAll<HTMLLIElement>('.finder-officials li:not([data-cd])')].filter((li) => !li.hidden).length,
  }));
  expect(
    where,
    districts.shown.every((cd) => cd === districts.cd) && districts.hidden.every((cd) => cd !== districts.cd) && districts.all === 1,
    `CD${districts.cd}: representatives shown for ${districts.shown.join(', ')}, hidden for ${districts.hidden.join(', ')}, ${districts.all} for all of LD8`,
  );
  // Its PCs: the count and the quota from the data; a contact link when it has some, the standout call to become one when it has none,
  // a quiet note and "Run for PC" when every seat is filled; the events link always.
  for (const p of [pcSome, pcNone, pcFull]) {
    if (!p) continue;
    const seats = pcSeats.precincts[p.id];
    where = `finder map: PCs in ${p.name}`;
    await mapPage.getByLabel('Precinct', { exact: true }).selectOption(p.id);
    await mapPage.getByRole('button', { name: 'Show precinct' }).click();
    await mapPage.locator('#result-title', { hasText: `Precinct: ${p.name}` }).waitFor();
    const shown = await mapPage.locator('#finder-result').evaluate((r) => ({
      filled: r.querySelector('[data-field="pc-filled"]')?.textContent?.trim(),
      quota: r.querySelector('[data-field="pc-quota"]')?.textContent?.trim(),
    }));
    expect(
      where,
      shown.filled === String(seats?.filled) && shown.quota === String(seats?.quota),
      `shows ${shown.filled} PCs of ${shown.quota}, expected ${seats?.filled} of ${seats?.quota}`,
    );
    const none = seats?.filled === 0;
    expect(where, (await mapPage.getByRole('heading', { name: PC_NONE }).isVisible()) === none, `the no-PC call shows: ${!none}`);
    const contact = mapPage.getByRole('link', { name: CONTACT_PC });
    expect(where, (await contact.isVisible()) === !none, `the contact link shows: ${none}`);
    if (!none) {
      const href = await contact.getAttribute('href');
      expect(where, href === `/contact?precinct=${p.id}`, `the contact link goes to ${href}`);
    }
    const full = p === pcFull;
    expect(where, (await mapPage.getByText(PC_FULL).isVisible()) === full, `the all-filled note shows: ${!full}`);
    expect(where, (await mapPage.getByRole('link', { name: 'Run for PC' }).isVisible()) === full, `Run for PC shows: ${!full}`);
    const becomeShown = await mapPage.getByRole('main').getByRole('link', { name: 'Become a PC', exact: true }).isVisible();
    expect(where, becomeShown === (p === pcSome), `Become a PC shows: ${becomeShown}`);
    const events = await mapPage.getByRole('link', { name: 'Come to one of our events' }).getAttribute('href');
    expect(where, events === '/events', `the events link goes to ${events}`);
    await check(mapPage, where);
  }
  where = 'finder map: my location';
  sent.length = 0;
  await mapPage.getByRole('button', { name: 'Use my location' }).click();
  await mapPage.waitForFunction(() => document.querySelector('#result-title')?.textContent?.startsWith('Your precinct'), null, {
    timeout: 10_000,
  });
  expect(where, (await heading()) === `Your precinct: ${GEOCODER.precinctName}`, `the heading is "${await heading()}"`);
  expect(where, await mapPage.getByText('Found from your device’s location').isVisible(), 'no note that the location is approximate');
  const mine = await mapPage.locator('.finder-officials li:visible a').allTextContents();
  expect(where, mine.join() === `${SAMPLE.official.title},Sam Sample`, `the representatives are ${mine.join(', ')}`);
  expect(where, (await mapPage.evaluate(() => document.activeElement?.id)) === 'result-title', 'focus did not move to the answer');
  const coordinate = String(GEOCODER.point.latitude).slice(0, 6);
  const leaked = sent.filter((line) => line.includes(coordinate) || line.includes(GEOCODER.precinctName));
  expect(where, leaked.length === 0, `the location or its precinct was sent: ${leaked.join(' | ')}`);
  await check(mapPage, where);
  await mapCtx.close();

  // Without JavaScript: no map frame, and the list reloads the page with the precinct in the URL.
  where = 'finder: no JavaScript';
  const plainCtx = await browser.newContext({ javaScriptEnabled: false });
  const plain = await plainCtx.newPage();
  watch(plain, () => where);
  await plain.goto(`${base}/find-your-precinct`);
  expect(where, !(await plain.locator('#finder-map').isVisible()), 'the map frame shows without JavaScript');
  await plain.getByLabel('Precinct', { exact: true }).selectOption({ index: 2 });
  await Promise.all([plain.waitForURL('**/find-your-precinct?precinct=*'), plain.getByRole('button', { name: 'Show precinct' }).click()]);
  const plainHeading = (await plain.locator('#result-title').textContent())?.trim() ?? '';
  expect(where, plainHeading.startsWith('Precinct: '), `the heading is "${plainHeading}"`);
  // The PCs, from the server: the standout call for a precinct with none, the contact link (and its pre-filled message) for one with.
  if (pcNone) {
    where = `finder: no JavaScript, PCs in ${pcNone.name}`;
    await plain.goto(`${base}/find-your-precinct?precinct=${pcNone.id}`);
    expect(where, await plain.getByRole('heading', { name: PC_NONE }).isVisible(), 'no standout call to become a PC');
    expect(where, !(await plain.getByRole('link', { name: CONTACT_PC }).isVisible()), 'a contact link with no PCs to contact');
  }
  if (pcSome) {
    where = `finder: no JavaScript, PCs in ${pcSome.name}`;
    await plain.goto(`${base}/find-your-precinct?precinct=${pcSome.id}`);
    expect(where, !(await plain.getByRole('heading', { name: PC_NONE }).isVisible()), 'the no-PC call shows for a precinct with PCs');
    await Promise.all([plain.waitForURL('**/contact?precinct=*'), plain.getByRole('link', { name: CONTACT_PC }).click()]);
    if (FORMS_OPEN) {
      const message = await plain.getByLabel(/Message/).inputValue();
      expect(where, message.includes(`precinct ${pcSome.number} (${pcSome.name})`), `the message starts "${message.trim()}"`);
    }
  }
  // Without JavaScript there's no Turnstile, so the forms say what to do instead, and refuse what's sent with the visitor's words kept.
  if (FORMS_OPEN) {
    where = 'newsletter: no JavaScript';
    await plain.goto(`${base}/newsletter`);
    // Playwright's getByText skips everything in a <noscript>, shown or not.
    expect(where, await plain.locator('noscript p').isVisible(), 'no note that the form needs JavaScript');
    for (const path of ['/contact', '/newsletter']) {
      where = `${path}: no token`;
      const answer = await fetch(`${base}${path}`, {
        method: 'POST',
        body: new URLSearchParams(FIELDS),
        redirect: 'manual',
      });
      const html = await answer.text();
      expect(where, answer.status === 403, `a form without Turnstile's token answers ${answer.status}, not 403`);
      expect(
        where,
        html.includes('We couldn’t check that you’re a person') &&
          html.includes('value="visitor@example.com"') &&
          !html.includes(CONTACT_ADDRESS),
        "it does not say why, or keep the visitor's address, or it shows the committee's",
      );
    }
  }
  // No axe here: it runs as a script, which this page can't. The same markup is checked with scripts on above.
  await plainCtx.close();

  // The contact form, sent through the local runtime's pretend email binding (nothing leaves the machine): the thank-you
  // page after a good message, and the form with the visitor's words kept after a bad one the browser itself would have let through.
  if (FORMS_OPEN) {
    const sendCtx = await context();
    const form = await sendCtx.newPage();
    watch(form, () => where);
    where = 'contact: sent';
    await form.goto(`${base}/contact`);
    await form.getByLabel(/contacted about/).selectOption('Volunteering');
    await form.getByLabel(/First name/).fill('Sample');
    await form.getByLabel(/Last name/).fill('Visitor');
    await form.getByLabel(/Phone number/).fill('602-555-0100');
    await form.getByLabel(/Email address/).fill('visitor@example.com');
    await form.getByLabel(/Message/).fill('A made-up message.');
    await form.getByRole('checkbox', { name: 'Get the newsletter by email' }).check();
    await Promise.all([form.waitForURL('**/contact?sent&newsletter'), form.getByRole('button', { name: 'Send message' }).click()]);
    expect(where, await form.getByRole('heading', { level: 1, name: 'Message sent' }).isVisible(), 'no confirmation after sending');
    // The newsletter, against a made-up Mailchimp (tools/lib/sample-mailchimp.ts).
    where = 'newsletter: sent';
    await form.goto(`${base}/`);
    await Promise.all([form.waitForURL('**/newsletter'), form.getByRole('link', { name: 'Sign up for the newsletter' }).click()]);
    await form.getByLabel(/Email address/).fill('visitor@example.com');
    await form.getByLabel(/First name/).fill('Sample');
    await Promise.all([form.waitForURL('**/newsletter?sent'), form.getByRole('button', { name: 'Sign up' }).click()]);
    expect(where, await form.getByRole('heading', { level: 1, name: 'Check your email' }).isVisible(), 'no confirmation after signing up');
    await sendCtx.close();
  }

  if (FORMS_OPEN) {
    where = 'contact: invalid';
    const badCtx = await context();
    const bad = await badCtx.newPage();
    watch(bad, () => where, [400]);
    await bad.goto(`${base}/contact`);
    await bad.getByLabel(/contacted about/).selectOption('Volunteering');
    await bad.getByLabel(/First name/).fill('Sample');
    await bad.getByLabel(/Last name/).fill('Visitor');
    // Browsers accept an address with no dot in its domain; the server doesn't.
    await bad.getByLabel(/Email address/).fill('visitor@example');
    await bad.getByLabel(/Message/).fill('A made-up message to keep.');
    await Promise.all([
      bad.waitForResponse((r) => r.request().method() === 'POST' && r.status() === 400),
      bad.getByRole('button', { name: 'Send message' }).click(),
    ]);
    await bad.getByRole('heading', { name: 'Please check the form' }).waitFor();
    expect(where, (await bad.getByLabel(/Message/).inputValue()) === 'A made-up message to keep.', 'the message is not kept');
    expect(where, (await bad.getByLabel(/contacted about/).inputValue()) === 'volunteer', 'the topic is not kept');
    expect(where, (await bad.getByLabel(/Email address/).getAttribute('aria-invalid')) === 'true', 'the email field is not marked');
    await check(bad, where);
    const crossSite = await fetch(`${base}/contact`, {
      method: 'POST',
      headers: { 'Sec-Fetch-Site': 'cross-site' },
      body: new URLSearchParams(FIELDS),
    });
    expect(where, crossSite.status === 403, `a form posted from another site answers ${crossSite.status}, not 403`);
    await badCtx.close();
  } else {
    // A script that posts without the form gets nothing sent: the page that says the form is off, not a thank-you.
    for (const [path, says] of [
      ['/contact', CONTACT_CLOSED],
      ['/newsletter', NEWSLETTER_CLOSED],
    ] as const) {
      where = `${path}: closed`;
      const answer = await fetch(`${base}${path}`, {
        method: 'POST',
        body: new URLSearchParams(FIELDS),
        redirect: 'manual',
      });
      const html = await answer.text();
      expect(where, answer.status === 503, `a posted form answers ${answer.status}, not 503`);
      expect(where, html.includes(says) && !html.includes('<form'), 'the page does not say the form is off, or still has it');
    }
  }

  if (FORMS_OPEN) {
    // The newsletter form's two other answers: an address to fix, and one Mailchimp refuses.
    for (const [address, code, title] of [
      ['visitor@example', 400, 'Please check the form'],
      [MAILCHIMP.refused, 503, 'You’re not signed up yet'],
    ] as const) {
      where = `newsletter: ${code}`;
      const ctx = await context();
      const page = await ctx.newPage();
      watch(page, () => where, [code]);
      await page.goto(`${base}/newsletter`);
      await page.getByLabel(/Email address/).fill(address);
      await Promise.all([
        page.waitForResponse((r) => r.request().method() === 'POST' && r.status() === code),
        page.getByRole('button', { name: 'Sign up' }).click(),
      ]);
      await page.getByRole('heading', { name: title }).waitFor();
      expect(where, (await page.getByLabel(/Email address/).inputValue()) === address, 'the address is not kept');
      await check(page, where);
      await ctx.close();
    }
    const crossSignup = await fetch(`${base}/newsletter`, {
      method: 'POST',
      headers: { 'Sec-Fetch-Site': 'cross-site' },
      body: new URLSearchParams({ email: 'visitor@example.com' }),
    });
    expect(where, crossSignup.status === 403, `a signup posted from another site answers ${crossSignup.status}, not 403`);
  }

  if (FORMS_OPEN) {
    // Too many messages from one visitor. The limiter's minutes follow the clock, so a new one can start once along the way: twice the
    // limit is always too many. The address is made up, so the messages sent above don't count.
    where = 'contact: too many';
    const visitor = { 'CF-Connecting-IP': '203.0.113.7' };
    let status = 0;
    for (let i = 0; i < 62 && status !== 429; i++) {
      const answer = await fetch(`${base}/contact`, {
        method: 'POST',
        headers: visitor,
        body: new URLSearchParams({ ...FIELDS, [TOKEN_FIELD]: TURNSTILE.good }),
        redirect: 'manual',
      });
      await answer.arrayBuffer();
      status = answer.status;
    }
    expect(where, status === 429, `the last of 62 messages in a row answers ${status}, not 429`);
    const manyCtx = await browser.newContext({ extraHTTPHeaders: visitor });
    await fakeTurnstile(manyCtx);
    const many = await manyCtx.newPage();
    watch(many, () => where, [429]);
    await many.goto(`${base}/contact?volunteer`);
    await many.getByLabel(/First name/).fill(FIELDS.firstName);
    await many.getByLabel(/Last name/).fill(FIELDS.lastName);
    await many.getByLabel(/Email address/).fill(FIELDS.email);
    await many.getByLabel(/Message/).fill(FIELDS.message);
    const [refused] = await Promise.all([
      many.waitForResponse((r) => r.request().method() === 'POST'),
      many.getByRole('button', { name: 'Send message' }).click(),
    ]);
    // Unless a new minute began just now, which lets it through.
    if (refused.status() === 429) {
      await many.getByRole('heading', { name: 'Please wait a minute' }).waitFor();
      expect(where, (await many.getByLabel(/Message/).inputValue()) === FIELDS.message, 'the message is not kept');
      expect(where, (await many.getByLabel(/contacted about/).inputValue()) === 'volunteer', 'the topic the link chose is not kept');
      await check(many, where);
    }
    await manyCtx.close();
  }
} finally {
  await browser.close();
  await server.close();
}

for (const [label, count] of ignored) console.log(`ignored ${count}× (${name} quirk): ${label}`);
if (problems.length) {
  console.log(`PROBLEMS:\n${problems.join('\n')}`);
  process.exit(1);
}
console.log('smoke: ok');
