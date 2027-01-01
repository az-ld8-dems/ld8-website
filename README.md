# azld8dems.org

Website for the **Arizona LD8 Democratic Committee**, replacing the old
WordPress/Elementor site. The board demo runs at <https://azld8cures.com>.

- **Framework:** [Astro](https://astro.build), server-rendered on Cloudflare
  Workers (`@astrojs/cloudflare` adapter).
- **CMS:** [EmDash](https://docs.emdashcms.com), built into the site. Content
  lives in **D1**, uploads (images, PDFs) in **R2**. Editors sign in at
  `/_emdash/admin` with a passkey; no GitHub account needed. Edits show up on
  the next page load, with no rebuild.
- **Styling:** hand-written CSS. Design tokens in
  [`src/styles/tokens.css`](src/styles/tokens.css); component styles use Astro
  scoped `<style>` blocks. Mobile-first.
- **i18n:** Astro i18n routing, `en` only for now, structured so `es` (etc.) can
  be added later without moving any English URL.

---

## Prerequisites

- Node 26.12+ (`.nvmrc` pins it)
- For deploys: the Cloudflare account that holds the site's domain

> **TypeScript stays on 5.x.** TS 7 (the native compiler) is GA but doesn't yet
> expose the programmatic API `astro check` needs. Bump when
> [withastro/roadmap#1321](https://github.com/withastro/roadmap/discussions/1321)
> ships.

## Local development

```bash
npm install
npx emdash secrets generate --write .env   # EMDASH_ENCRYPTION_KEY, read by the local Worker runtime too
npm run dev
```

- Site: <http://localhost:4321>
- Content admin: <http://localhost:4321/_emdash/admin>. The first visit runs
  the setup wizard (site title, your name and email, then a passkey).

`astro dev` runs on Cloudflare's `workerd` runtime with a local D1 database and
R2 bucket under `.cloudflare/state/`. On the first request EmDash creates its
tables and applies [`.emdash/seed.json`](.emdash/seed.json) (the content
types). To start over, stop the dev server and delete `.cloudflare/state/`.
(Before the move to `cf`, local data was in `.wrangler/state/`, and secrets
were copied to `.dev.vars`. Neither is read any more: delete both. A `.dev.vars`
would replace `.env` and the environment entirely, so the smoke test refuses to
run with one.) Local secrets go in `.env` ([`.env.example`](.env.example)).

## Scripts

| Command           | What it does                                  |
| ----------------- | --------------------------------------------- |
| `npm run dev`     | Dev server (`workerd` via Vite plugin)        |
| `npm run build`   | Production build to `.cloudflare/output/`     |
| `npm run build:test` | The build the smoke test and Lighthouse run: production, plus the five addresses they point at made-up services (`cloudflare.config.ts`) |
| `npm run preview` | Build, then serve on the real Workers runtime |
| `npm run deploy`  | Build, then `cf deploy --prebuilt`            |
| `npm run typecheck` | `astro check` for the site, `tsc` for `tools/` |
| `npm test`        | Unit tests: date formatting, PDF links, the calendar feed (recurring, moved and cancelled events), the precinct lookup and its data, the PC seat import, the address lookup, Turnstile, the contact form, the volunteer spreadsheet, the newsletter signup, the past newsletters, the EmDash seed, the content files, Lighthouse budget rules |
| `npm run check`   | Biome lint + format (warnings fail); `npm run fix` applies safe fixes |
| `npm run smoke`   | Playwright through every page with axe, light/dark, phone/desktop (`SMOKE_BROWSER=firefox\|webkit` for the others) |
| `npm run links -- --url …` | Crawls a running site from its homepage: lists published pages nothing links to, and broken links (the smoke test does the same with made-up content) |
| `npm run lighthouse` | Lighthouse budgets on every kind of page, phone and desktop |
| `npm run content:load -- --url …` | Loads [`content/`](content/) into an EmDash site ([below](#loading-the-starting-content)) |

`smoke` and `lighthouse` run the test build: `npm run build:test` first, and
`npx playwright install chromium` once. They start it with `astro preview` on
the local Workers runtime, with a database of their own, filled with made-up
content ([`tools/lib/sample-content.ts`](tools/lib/sample-content.ts)), so
they never touch `.cloudflare/state/` or Cloudflare.

---

## Content model

Defined in [`.emdash/seed.json`](.emdash/seed.json), applied once when a site is
set up. After that, change content types in the admin (**Content Types**) or
with EmDash's schema tools, and keep the seed file in step so a fresh site
matches. CI checks that the seed applies to an empty database.

| Collection  | URL                 | Fields                                                                 |
| ----------- | ------------------- | ---------------------------------------------------------------------- |
| `posts`     | `/news/{slug}`      | title, summary, hero image, body                                       |
| `events`    | `/events/{slug}`    | title, type, starts/ends (Arizona time), location, address, link, description |
| `documents` | `/documents/{slug}` | title, category, date, summary, **PDF**, text of the document          |
| `officials` | listed on `/officials` | name, office, sort order, photo, links, bio                         |
| `pages`     | `/{slug}`           | title, description, photo and its credit, body                         |

- **Photos** on pages are optional. A page's photo shows at the top of the page
  with its credit under it. The photos of `get-involved`, `voting-info` and
  `become-a-pc` also show on their homepage cards, credited at the bottom of the
  homepage. Two entries only hold a photo: `home` (beside the homepage's
  headline) and `officials` (top of `/officials`). See [Photos](#photos).
- **Documents** are shown as an HTML page (readable on a phone, by a screen
  reader, and by search engines) with a "Download PDF" button for the official
  copy. Paste or retype the document's text into "Text of the document".
- **Pages** with the slugs `about`, `get-involved` and `voting-info` fill the
  pages of those names; any other published page lives at `/{slug}`.
- **Events are entered in the committee's Google Calendar**, not in EmDash.
  The site reads the calendar's public feed on the server
  ([`src/lib/calendar.ts`](src/lib/calendar.ts)), keeps it for ten minutes, and
  lists the next 60 days on `/events` and the next three on the homepage, in
  Arizona time. `/events` also offers the full Google Calendar behind a "Show"
  toggle, so Google's frame and cookies load only on request. The calendar's
  address is in [`src/lib/site.ts`](src/lib/site.ts); the calendar must stay public.
  The EmDash **Events** collection remains for an event that needs a page of its
  own (`/events/{slug}`); its entries don't appear in the lists.
- All dates render in `America/Phoenix` ([`src/lib/format.ts`](src/lib/format.ts)).
- Add alt text to every image in the media library. EmDash can't make it
  required the way Keystatic did, so this is up to editors.

## Precinct finder

[`/find-your-precinct`](src/pages/find-your-precinct.astro) takes a home address and shows its precinct and districts, or
says it's outside LD8 (with its LD and CD). A list of LD8's precincts shows any one of them. Both are plain forms the server
answers, so they work without JavaScript. The address goes in the request body, never the URL; the server sends it to the U.S. Census Bureau's free
geocoder ([`src/lib/geocode.ts`](src/lib/geocode.ts)), and nothing stores or logs it. Answers are sent `Cache-Control: no-store`.
The Census's legislative district decides whether an address is in LD8 (it knows which side of a boundary street an address
is on); the precinct comes from the County's shapes. The smoke test and Lighthouse use a made-up geocoder
([`tools/lib/sample-geocoder.ts`](tools/lib/sample-geocoder.ts)), never the Census.

### The map

With JavaScript, a map of the precincts ([`src/scripts/precinct-map.ts`](src/scripts/precinct-map.ts), MapLibre) outlines the
answer. A precinct picked on the map, from the list, or with **Use my location** is looked up in the browser, so neither the
location nor the precinct is sent anywhere. The map is a picture; the list is the way in with a keyboard or a screen reader.
Everything it loads comes from this site: MapLibre, the PMTiles reader, the styles and the glyphs are copied into `public/lib/`
by [`tools/map-assets.ts`](tools/map-assets.ts) (run by `npm run dev` and `npm run build`; see [`vendor/README.md`](vendor/README.md)),
and the street map is one file served by [`src/pages/tiles/ld8.pmtiles.ts`](src/pages/tiles/ld8.pmtiles.ts). Until that file is
uploaded, the map draws the precincts on a plain background. This page alone allows location access (EmDash's default policy
turns it off everywhere else), and its Lighthouse performance budget is looser, like the cure tracker's map page: MapLibre is
about a megabyte of script.

#### The street map (from your own terminal)

The street map is a cut of the [Protomaps](https://protomaps.com) basemap (OpenStreetMap data), kept in the media bucket as
`tiles/ld8.pmtiles`. R2's free allowance is per account, so it costs nothing extra. Once
[`street-map.yml`](ci-proposed/street-map.yml) is in `.github/workflows/`, it refreshes the file on January 10 and July 10
(or from Actions > street map > Run workflow) with the same steps; these are for doing it by hand.
`node tools/street-map.ts box` prints the box, from LD8's outline and the margin the map allows
([`src/lib/map-area.ts`](src/lib/map-area.ts)).

1. Install the [`pmtiles` command-line tool](https://github.com/protomaps/go-pmtiles/releases), find the newest build's
   filename at https://maps.protomaps.com/builds (daily builds are kept for a week), and cut the box the map may show (LD8 and
   about five miles around it):

```bash
pmtiles extract https://build.protomaps.com/YYYYMMDD.pmtiles ld8.pmtiles --bbox=-112.10,33.29,-111.55,33.67 --maxzoom=14 --dry-run
pmtiles extract https://build.protomaps.com/YYYYMMDD.pmtiles ld8.pmtiles --bbox=-112.10,33.29,-111.55,33.67 --maxzoom=14
```

   A few tens of megabytes is normal. If it's much more, lower `--maxzoom`: the streets just get blurrier past it.
   `node tools/street-map.ts check ld8.pmtiles` checks the cut: its format, zoom levels, size and area.

2. Upload it:

```bash
npx cf r2 objects put tiles/ld8.pmtiles --bucket-name azld8dems-media --file ld8.pmtiles --content-type application/octet-stream
```

3. Reload `/find-your-precinct`: the street map shows. Write the build date, the box and the file's size in
   [`vendor/README.md`](vendor/README.md). To replace it later, run step 2 again; browsers keep the old one for up to a day.

### Precinct data

The finder uses [`src/data/precincts.json`](src/data/precincts.json): LD8's 58 precincts as
Maricopa County draws them from January 2, 2026, each with its congressional and supervisor district, and LD8's outline.
57 have voters; "NVP 21" is land no one lives on. [`tools/fetch-precincts.ts`](tools/fetch-precincts.ts) builds it from
the County's precinct shapes and district fields, cross-checked against the Census's district outlines; it stops if the
two disagree. It's public geometry, so the file is committed. Run it again when the County redraws precincts:

```bash
node tools/fetch-precincts.ts
```

Once [`precinct-check.yml`](ci-proposed/precinct-check.yml) is in `.github/workflows/`, it does this on the 3rd of each
month and compares the result with the committed file ([`tools/precinct-updates.ts`](tools/precinct-updates.ts)). It never
changes `main` itself. If a precinct changed, it opens a pull request on the branch `precinct-data-update` listing what
changed, for a person to check and merge. If the County has published a newer precincts layer (each redraw is a new layer,
named by year), it opens an issue: point `PRECINCT_LAYER` in [`tools/lib/precinct-sources.ts`](tools/lib/precinct-sources.ts)
at it once it takes effect.

The lookup ([`src/lib/precincts.ts`](src/lib/precincts.ts)) finds the precinct a point is in, with no outside service.

### PC seats

[`src/data/pc-seats.json`](src/data/pc-seats.json) holds each LD8 precinct's Democratic precinct committeeman seats: the
quota (A.R.S. 16-821: one, plus one per 125 registered Democrats or major fraction of 125) and how many are filled, from the
County's PC13B report on its [running for office page](https://elections.maricopa.gov/candidates/running-for-office.html#PC).
The board chose (December 2026) to show the count and the quota, never names. The finder's answer
([`PrecinctResult.astro`](src/components/PrecinctResult.astro), and the map's script for a precinct picked in the browser) shows
both, with "Contact your precinct's PCs" (to `/contact?precinct=…`, which starts the message with the precinct), "Become a PC",
and "Come to one of our events" (`/events`, where the monthly meeting is listed). A precinct with no PC instead gets a box in the
accent color asking the visitor to become its first. One with every seat filled says so quietly and offers "Run for PC": the
committee wants contested PC races. Land no one lives on shows no PC numbers.

elections.maricopa.gov answers scripts with a Cloudflare bot check ("Just a moment..."), so a GitHub Action can't fetch the
report. A person downloads it in a browser (it's named by date, e.g. `2026-10-01.xlsx`), then, on a branch:

```bash
node tools/import-pcs.ts ~/Downloads/2026-10-01.xlsx
```

[`tools/import-pcs.ts`](tools/import-pcs.ts) reads the spreadsheet (no package: an `.xlsx` is a zip of XML,
[`tools/lib/xlsx.ts`](tools/lib/xlsx.ts)), finds the party, precinct, quota and filled columns by their headers
([`tools/lib/pc13b.ts`](tools/lib/pc13b.ts)), and writes the file only if every LD8 precinct with voters is there, under
LD8, with the same counts on each of its rows (the report has one row per PC), as many PCs named as seats filled, and no more
filled seats than its quota. It prints what changed since the last import, for the pull request. It refuses a
report older than the one already imported, and a web page saved in place of the spreadsheet. Only the counts are kept, never
names. Once [`pc-seats-reminder.yml`](ci-proposed/pc-seats-reminder.yml) is in `.github/workflows/`, it opens an issue on the
5th of each month with these steps.

## Contact form

**The form and the [newsletter](#newsletter) signup are off** (since December 27, 2026, because of spam) until [Turnstile](#turnstile)'s keys are set: `/contact`
(`/contact?volunteer` included) and `/newsletter` say so and refuse anything posted. To turn them back on, set `FORMS_OPEN` to `true` in
[`src/lib/site.ts`](src/lib/site.ts); the smoke test then checks the forms again. The rest of this section describes the form when it's on.

[`/contact`](src/pages/contact.astro) emails each message to the committee's inbox through Cloudflare
([`src/lib/contact.ts`](src/lib/contact.ts), the `CONTACT_EMAIL` binding in [`cloudflare.config.ts`](cloudflare.config.ts)). "Reply"
answers the visitor. Two checkboxes offer to volunteer ([below](#volunteer-spreadsheet)) and to get the
[newsletter](#newsletter); the email says what was ticked. The site doesn't store messages or log what's in them. [Turnstile](#turnstile) and a hidden field keep out spam scripts, and
each visitor (by IP address, which the site doesn't store) can send 30 messages a minute, everyone together 120: past that, the page asks
to wait a minute and keeps the message. The limits are in `cloudflare.config.ts`. The inbox
(`CONTACT_ADDRESS`, which no page shows) and the sender (`CONTACT_SENDER`) are in [`src/lib/site.ts`](src/lib/site.ts)
and again in `cloudflare.config.ts`; change both together (`npm test` checks that they match). Local
runs and the tests only pretend to send.

Sending to a verified address is free on Cloudflare's Workers Free plan. **Set it up once in the Cloudflare dashboard, before
deploying the form** (or changing either address), in the account that holds the site:

1. **Compute > Email Service > Email Routing > Destination Addresses:** add the inbox's address. Cloudflare emails it a link; someone
   who can read that inbox opens it and picks **Verify email address**. Don't turn on Email Routing itself: that is for receiving mail.
2. **Compute > Email Service > Email Sending > Onboard Domain:** pick the sender's domain. Cloudflare adds the DNS records, all under
   `cf-bounce` except a DMARC record if there is none. They usually work within 15 minutes.

After the deploy, send a message from the live page and check that it arrives (look in spam too) and that Reply goes to the address
you typed. If the page says the message wasn't sent, the Worker's logs have a line starting `[contact]` with Cloudflare's
[error code](https://developers.cloudflare.com/email-service/api/send-emails/workers-api/).

### Turnstile

[Cloudflare Turnstile](https://developers.cloudflare.com/turnstile/) checks that a person is sending the contact form or the newsletter
signup, usually without asking them anything. Its widget ([`src/components/Turnstile.astro`](src/components/Turnstile.astro)) sits above
each form's button; the server then has Cloudflare confirm the answer ([`src/lib/turnstile.ts`](src/lib/turnstile.ts)) before anything is
emailed or sent to Mailchimp. If the check fails, or Cloudflare can't be asked, the page keeps what was typed and asks to try
again. It needs JavaScript; without it, the forms say so. It is free.

**Set it up before merging.** A deploy stops while a secret named in `cloudflare.config.ts` has never been set.

1. In the Cloudflare dashboard, open **Turnstile > Add widget**. Name it "LD8 website", add the hostnames `azld8cures.com` and
   `azld8dems.org`, and pick the **Managed** mode. It gives a site key (public) and a secret key.
2. Give both to the Worker. Each command asks for the value:

   ```bash
   npx cf workers secrets update TURNSTILE_SITE_KEY --worker azld8dems
   npx cf workers secrets update TURNSTILE_SECRET_KEY --worker azld8dems
   ```

Local runs use Cloudflare's test keys, which always pass ([`.env.example`](.env.example)); add them to an older `.env`. If the live page
says it couldn't check that you're a person, or the form wasn't sent, the Worker's logs have a line with "Turnstile" and Cloudflare's
[error code](https://developers.cloudflare.com/turnstile/get-started/server-side-validation/).

### Volunteer spreadsheet

When someone ticks **Volunteer**, or writes "volunteer" in the message, their message is also added to a Google spreadsheet
([`src/lib/volunteer-sheet.ts`](src/lib/volunteer-sheet.ts)), as a new row on its first tab: date, name, email address, message, and which
of the two it was. The email still goes to the inbox, with "Volunteer" in its subject. If the row can't be added, the email says to add
them by hand. `/contact?volunteer` opens the form with the box ticked.

The site acts as a Google **service account**: a robot that can open only the files shared with it. No key is stored anywhere. Google is
told to trust this one Cloudflare Worker, and Cloudflare signs each request in
([federated credentials](https://developers.cloudflare.com/workers/configuration/federated-credentials/google-cloud/), in open beta since
December 2026). **Set it up before merging**, in the committee's Google account:

1. **Spreadsheet.** Make one, with these headings in the first row of the first tab: Date, Name, Email, Message, How we know. Its ID is the
   long part of its address, between `/d/` and `/edit`. Give it to the Worker:

   ```bash
   npx cf workers secrets update VOLUNTEER_SHEET_ID --worker azld8dems --type secret_text
   ```

2. **Project.** At [console.cloud.google.com](https://console.cloud.google.com/), create a project named "LD8 website".
3. **Cloudflare's two IDs.** `npx wrangler whoami` prints the account ID. `npx cf workers get azld8dems` prints the Worker's `id`. (A Worker
   that is deleted and made again gets a new one, and Google has to be told.)
4. **Trust.** Open Cloud Shell, the terminal in Google's console (the `>_` button), with the project selected. Set the two IDs, then paste
   the rest:

   ```bash
   ACCOUNT_ID=<Cloudflare account ID>
   WORKER_ID=<Worker ID>
   ```

   ```bash
   PROJECT_ID=$(gcloud config get-value project)
   NUMBER=$(gcloud projects describe "$PROJECT_ID" --format='value(projectNumber)')
   ROBOT="website@$PROJECT_ID.iam.gserviceaccount.com"
   gcloud services enable sheets.googleapis.com iam.googleapis.com sts.googleapis.com iamcredentials.googleapis.com
   gcloud iam service-accounts describe "$ROBOT" >/dev/null 2>&1 || gcloud iam service-accounts create website --display-name="LD8 website"
   gcloud iam workload-identity-pools create workers --location=global --display-name="Cloudflare Workers"
   gcloud iam workload-identity-pools providers create-oidc cloudflare --location=global --workload-identity-pool=workers \
     --issuer-uri="https://oidc.cloudflare.com/accounts/$ACCOUNT_ID/federated" \
     --attribute-mapping="google.subject=assertion.sub" \
     --attribute-condition="assertion.sub == 'worker:$WORKER_ID' && assertion.execution == 'deployed'"
   gcloud iam service-accounts add-iam-policy-binding "$ROBOT" --role=roles/iam.workloadIdentityUser \
     --member="principal://iam.googleapis.com/projects/$NUMBER/locations/global/workloadIdentityPools/workers/subject/worker:$WORKER_ID"
   echo "Project number: $NUMBER"; echo "Service account: $ROBOT"
   ```

5. **Share the spreadsheet** with the service account it prints, as an **Editor**, with "Notify people" unticked. Share it only with
   people who should see volunteers' details.
6. **Configuration.** Put the project number and the service account in `cloudflare.config.ts` (`GOOGLE_PROJECT_NUMBER`,
   `GOOGLE_SERVICE_ACCOUNT`). They aren't secrets. `npm test` fails until they're filled in.

This can't be tried on a development machine: Cloudflare signs in only for the deployed Worker. After the deploy, send a message with the box
ticked and check the row. If it's missing, the Worker's logs have a line starting `[contact]`. `PERMISSION_DENIED` means the spreadsheet
isn't shared with the service account, or the Sheets API isn't enabled; a code starting `gcp_` means Google didn't accept the sign-in
([what each means](https://developers.cloudflare.com/workers/configuration/federated-credentials/google-cloud/)).

## Newsletter

**The signup is off for now**, with the contact form ([Contact form](#contact-form)). Past newsletters still show on News.

[`/newsletter`](src/pages/newsletter.astro) asks Mailchimp to add an address to the committee's audience
([`src/lib/newsletter.ts`](src/lib/newsletter.ts)). Mailchimp emails the person a link to confirm, and only then are they on the list,
so nobody can sign up someone else. Someone already on the list is left alone; someone who unsubscribed has to confirm again. The page
says "Check your email" in each case, so it can't be used to look up who is on the list. The site stores nothing. It has the contact
form's [Turnstile](#turnstile) check and hidden field, and limits of its own in `cloudflare.config.ts`: 300 signups a minute from one visitor (a whole room can share the
venue's Wi-Fi), 600 from everyone. When Mailchimp is briefly full, the site waits a moment and asks again.

**Set it up before merging.** A deploy stops while a secret named in `cloudflare.config.ts` has never been set.

1. **Audience ID.** In Mailchimp, open the audience's settings and copy its **Audience ID** (letters and digits, not its name).
2. **API key.** In Mailchimp, open your profile's **Extras > API keys** and create one named "LD8 website". Copy it whole: the end, like
   `-us21`, says which Mailchimp server the account is on. It gives access to the whole account, so it goes nowhere but the command
   below. It stops working if the person who made it is removed from the account.
3. **Give both to the Worker.** Each command asks for the value:

   ```bash
   npx cf workers secrets update MAILCHIMP_API_KEY --worker azld8dems
   npx cf workers secrets update MAILCHIMP_AUDIENCE_ID --worker azld8dems
   ```

After the deploy, sign up from the live page with an address that isn't on the list. Check that the email comes, that the contact turns
from pending to subscribed in Mailchimp after its link, and how the email looks: its wording is Mailchimp's, edited there with the
audience's signup forms. If the page says you're not signed up yet, the Worker's logs have a line starting `[newsletter]` with
Mailchimp's [error](https://mailchimp.com/developer/marketing/docs/errors/). Mailchimp can refuse an address that unsubscribed, bounced
or was permanently deleted; the page then links to the contact form.

### Replacing the API key

Mailchimp's keys [stop working a year after they're made](https://mailchimp.com/help/about-api-keys/). Signups then fail, and News can't
load past newsletters. Once [`mailchimp-key-reminder.yml`](ci-proposed/mailchimp-key-reminder.yml) is in `.github/workflows/`, it checks
the date once a month and opens an issue with the steps when 60 days or fewer are left. The date is a repository variable, set by hand
with each new key, to a year after it was made:

```bash
gh variable set MAILCHIMP_KEY_EXPIRES --repo az-ld8-dems/ld8-website --body 2027-12-25
```

GitHub turns off scheduled workflows in a public repository after 60 days without activity in it; turn them back on under **Actions**.

### Past newsletters

[`/news`](src/pages/news/index.astro) lists the newsletters already sent, newest first, each linked to its page in Mailchimp's archive
([`src/lib/past-newsletters.ts`](src/lib/past-newsletters.ts)). It uses the same two secrets, asks for the latest 100, and keeps the
answer for ten minutes, so a new one shows up within about that long after it's sent. Nobody has to post it.

Only newsletters sent to the **whole audience** are listed. One sent to a segment, a tag or a group is left out, since it may be
internal: to keep a mailing off the site, send it to a tag or segment. The Worker's logs say how many were left out (`[newsletter] past
newsletters: 30 listed, 4 left out`).

## Loading the starting content

The pages, officials and documents carried over from the old site are files in
[`content/`](content/), one per entry: a short front matter block, then the body
in Markdown, which EmDash turns into rich text. Documents name their PDF on the
old site (`pdf:`); the loader downloads each one once (into `.cache/`) and
uploads it to the media library; officials' headshots (`photo:`) the same way. What was kept, changed and dropped, and why, is
in [`docs/content-inventory.md`](docs/content-inventory.md).

From your own terminal:

```bash
npx emdash login --url https://azld8cures.com
npm run content:load -- --url https://azld8cures.com --dry-run
npm run content:load -- --url https://azld8cures.com
```

`login` signs you in with your passkey in the browser and keeps the session for
the CLI. The loader creates the entries that don't exist yet and skips the ones
that do, so it never overwrites edits made in the admin; `--update` overwrites
them with the files (`--only officials` limits it to one collection, `--only pages/about` to one entry). Entries
marked `draft: true` arrive unpublished, for someone to check and publish in the
admin. After the first load, the admin is where content is edited; the files
are only the starting point.

## Photos

The photos in [`content/photos/`](content/photos/) are from Unsplash (free to use
under its license; we credit them anyway), except `no-kings-pride.jpg`, which
is our own. When choosing others: nobody recognizable, at most one
per page, no location data left in the file, and alt text that says what it shows.

To change one in the admin: **Pages**, open the page, pick or upload a **Photo**,
fill in its alt text and credit, and publish.

To change one from the files instead, edit the page's `photo` lines in
`content/pages/`, then run this. It replaces only photos that are a different
file, with their credits, and leaves the rest of the page alone. Without
`--only`, it also undoes photo changes made in the admin:

```bash
npm run content:load -- --url https://azld8cures.com --only pages/home --photos --replace
```

A site set up before pages had photos needs the three fields added once, then the
photos. The second command changes nothing else in the pages, and skips any page
that already has a photo:

```bash
npx emdash schema add-field pages photo --type image --label "Photo (top of the page, and its homepage card)" --url https://azld8cures.com
npx emdash schema add-field pages photo_credit --type string --label "Photo credit (photographer and source)" --url https://azld8cures.com
npx emdash schema add-field pages photo_credit_url --type url --label "Photo credit link" --url https://azld8cures.com
npm run content:load -- --url https://azld8cures.com --only pages --photos --dry-run
npm run content:load -- --url https://azld8cures.com --only pages --photos
```

## Importing the old WordPress site

This imports everything as it was. We used the loader above instead, to
reorganize the content; the import remains an option for a site that wants a
copy.

1. On the old site: **Tools → Export → All content**, download the `.xml`.
2. In the admin: **Import → WordPress**, upload it, review the mapping
   (WordPress posts → `posts`, pages → `pages`), and import.
3. The **Copy media** step downloads every image and PDF from the live
   WordPress site into R2. Keep the old site online until that's done and the
   pages are checked.

---

## Deployment (Cloudflare Workers)

Merging to `main` deploys (`.github/workflows/deploy.yml`). Pull requests run
every check above, with the smoke test in Chromium, Firefox and WebKit
(`.github/workflows/ci.yml`).
Agents can't push under `.github/workflows/`, so workflow changes are drafted in
`ci-proposed/` and moved into place by a maintainer. Worker config is
[`cloudflare.config.ts`](cloudflare.config.ts), for Cloudflare's `cf` CLI and
Astro's Cloudflare adapter: the custom domain, D1 (`DB`), R2 (`MEDIA`), KV
(`SESSION`), the encryption key secret and a cron trigger for scheduled
publishing. `cf` replaced Wrangler for building and deploying; Wrangler is
still installed, because `cf` uses it, and for the one command `cf` has no
equivalent for: printing a token for `emdash migrate` (below).

### One-time setup (from your own terminal)

1. **API token.** In the Cloudflare account that holds the domain: My Profile →
   API Tokens → Create Token → *Edit Cloudflare Workers* template. Check it
   includes Workers R2 Storage and Workers KV Storage (Edit), add **D1: Edit**,
   and limit the zone resources to the site's domain.
2. **GitHub.** Repo → Settings → Environments → New environment `production`,
   restrict it to the `main` branch, and add secrets `CLOUDFLARE_API_TOKEN` and
   `CLOUDFLARE_ACCOUNT_ID`.
3. **First deploy, then set up the admin straight away.**

   ```bash
   npx cf auth login
   npm run deploy
   npx emdash secrets generate        # copy the key it prints
   npx cf workers secrets update EMDASH_ENCRYPTION_KEY --worker azld8dems
   ```

   The first deploy creates the D1 database and R2 bucket. **Then open
   `https://<domain>/_emdash/admin` right away and finish the setup wizard:**
   until someone does, anyone who finds that URL can make themselves the
   admin. Passkeys are tied to the domain where setup ran, so do it on the
   real domain, not a `workers.dev` URL.
4. Invite the other editors from the admin (**Users**).

### Database migrations

EmDash is meant to apply its own database migrations on the first request after
a deploy. On the first production deploy it didn't, and every page answered
`503 Database migrations are required`. When that happens, apply them from your
own terminal, in a checkout of `main`:

```bash
npm ci && npm run build          # writes .emdash/migrations.json, the list to apply
npx wrangler login
TOKEN="$(npx wrangler auth token 2>/dev/null | tail -n 1)"   # last line only: the first is wrangler's banner
CLOUDFLARE_ACCOUNT_ID=<account id> CLOUDFLARE_API_TOKEN="$TOKEN" npx emdash migrate --status --d1 2de31362-c631-41b6-8f59-ce5e63e0eb80
CLOUDFLARE_ACCOUNT_ID=<account id> CLOUDFLARE_API_TOKEN="$TOKEN" npx emdash migrate --d1 2de31362-c631-41b6-8f59-ce5e63e0eb80
unset TOKEN
```

`npx cf auth whoami` shows the account ID. If `--status` reports a lock held
by a failed attempt, add `--take-over-lock=<the id it shows>` to the second
command. The database ID is the one in `cloudflare.config.ts`.

### Moving from the demo domain to azld8dems.org

Change `domains` in `cloudflare.config.ts` and `SITE_URL` in
`astro.config.mjs`, after azld8dems.org's DNS is on Cloudflare. Change the sender in `src/lib/site.ts`
(`CONTACT_SENDER`) and `cloudflare.config.ts` too, once the new
domain is set up for Email Sending ([Contact form](#contact-form)). Passkeys made on
azld8cures.com won't work on azld8dems.org: each editor adds a new passkey after
the move (or the site is set up fresh there).

---

## Accessibility

Built in from the start:

- Semantic landmarks (`header` / `nav` / `main#main-content` / `footer`),
  single `h1` per page, ordered heading levels.
- Skip-to-content link ([`src/components/SkipLink.astro`](src/components/SkipLink.astro)).
- Visible `:focus-visible` outline on everything; a stronger variant on buttons.
- Design tokens chosen for WCAG AA contrast (ratios noted in `tokens.css`).
- Contact form uses real `<label for>`, `required`, and `aria-describedby`.
- Every document has an HTML version, not only a PDF.
- `prefers-reduced-motion` respected in the reset.

---

## Internationalization

- `src/i18n/config.ts` — the active-locales list (single source of truth,
  imported by `astro.config.mjs`).
- `src/i18n/ui.ts` — every chrome string (nav, buttons, footer, form labels).
- `src/i18n/utils.ts` — `useTranslations(locale)`, `getLocaleFromUrl`,
  `localizedPath` (default locale stays unprefixed).
- `src/i18n/nav.ts` — top-level navigation definition.

Adding a locale = add it to `config.ts`, add a matching block to `ui.ts`,
turn on EmDash's i18n for that locale. English URLs don't change.

---

## Not done yet

- Precinct finder: the representatives for each district, and links to the finder from the other pages
- Turning the contact form and the newsletter signup back on, now that they have Turnstile ([Contact form](#contact-form))
- `public/_headers` with CSP / `X-Frame-Options` / etc.
- A broken-link check
