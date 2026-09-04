import { config, fields, collection } from '@keystatic/core';
import { locales, defaultLocale, type Locale } from './src/i18n/config';

/**
 * Keystatic CMS configuration.
 *
 * Storage: GitHub mode — volunteers sign in with GitHub (OAuth via a GitHub App)
 * and edits are committed to this repo through the GitHub API. No content is
 * written to the local filesystem in production.
 *
 * i18n: every collection is generated once per active locale (see src/i18n/config.ts).
 * Today that's just `en`, producing `posts_en`, `events_en`, etc. Adding a locale
 * there produces `posts_es` writing to `content/posts/es/` with zero URL churn.
 */

// TODO: set to the GitHub org repo once it exists, e.g. 'azld8dems/website'.
const GITHUB_REPO = 'azld8dems/azld8dems.org';

const IMAGE_DIR = 'public/images';

/**
 * Image + REQUIRED alt text, shown only when the editor opts in.
 * The conditional keeps alt text mandatory whenever an image is present —
 * there is no way to save an image without describing it.
 */
function optionalImageWithAlt(label: string, subdir: string) {
  return fields.conditional(
    fields.checkbox({ label: `Add ${label.toLowerCase()}`, defaultValue: false }),
    {
      false: fields.empty(),
      true: fields.object(
        {
          src: fields.image({
            label,
            directory: `${IMAGE_DIR}/${subdir}`,
            publicPath: `/images/${subdir}/`,
            validation: { isRequired: true },
          }),
          alt: fields.text({
            label: 'Alt text',
            description:
              'Describe the image for people using a screen reader. If the image is purely decorative, remove it instead.',
            validation: { length: { min: 1 } },
          }),
        },
        { label },
      ),
    },
  );
}

/** Image + REQUIRED alt text, always required (e.g. an official's headshot). */
function requiredImageWithAlt(label: string, subdir: string) {
  return fields.object(
    {
      src: fields.image({
        label,
        directory: `${IMAGE_DIR}/${subdir}`,
        publicPath: `/images/${subdir}/`,
        validation: { isRequired: true },
      }),
      alt: fields.text({
        label: 'Alt text',
        description: 'Describe the image for people using a screen reader.',
        validation: { length: { min: 1 } },
      }),
    },
    { label },
  );
}

/** news / announcements — blog-style */
function postsCollection(locale: Locale) {
  return collection({
    label: `Posts (${locale})`,
    path: `content/posts/${locale}/*/`,
    slugField: 'title',
    format: { contentField: 'body' },
    entryLayout: 'content',
    columns: ['title', 'publishDate'],
    schema: {
      title: fields.slug({ name: { label: 'Title' } }),
      publishDate: fields.date({
        label: 'Publish date',
        defaultValue: { kind: 'today' },
        validation: { isRequired: true },
      }),
      draft: fields.checkbox({
        label: 'Draft',
        description: 'Drafts are hidden from the published site.',
        defaultValue: false,
      }),
      summary: fields.text({
        label: 'Summary',
        multiline: true,
        description: 'One or two sentences for listings and link previews.',
        validation: { length: { min: 1, max: 320 } },
      }),
      heroImage: optionalImageWithAlt('Hero image', 'posts'),
      body: fields.markdoc({ label: 'Body' }),
    },
  });
}

/** unified events: monthly meetings, candidate events, volunteer fairs, … */
function eventsCollection(locale: Locale) {
  return collection({
    label: `Events (${locale})`,
    path: `content/events/${locale}/*/`,
    slugField: 'title',
    format: { contentField: 'description' },
    entryLayout: 'content',
    columns: ['title', 'startDateTime'],
    schema: {
      title: fields.slug({ name: { label: 'Title' } }),
      eventType: fields.select({
        label: 'Event type',
        options: [
          { label: 'Monthly meeting', value: 'monthly-meeting' },
          { label: 'Candidate event', value: 'candidate-event' },
          { label: 'Volunteer fair', value: 'volunteer-fair' },
          { label: 'Fundraiser', value: 'fundraiser' },
          { label: 'Other', value: 'other' },
        ],
        defaultValue: 'monthly-meeting',
      }),
      startDateTime: fields.datetime({
        label: 'Starts',
        validation: { isRequired: true },
      }),
      endDateTime: fields.datetime({ label: 'Ends (optional)' }),
      locationName: fields.text({ label: 'Location name' }),
      locationAddress: fields.text({ label: 'Address', multiline: true }),
      link: fields.url({
        label: 'Link (optional)',
        description: 'RSVP page, map, livestream, or more info.',
      }),
      description: fields.markdoc({ label: 'Description' }),
    },
  });
}

/** elected officials directory */
function officialsCollection(locale: Locale) {
  return collection({
    label: `Officials (${locale})`,
    path: `content/officials/${locale}/*/`,
    slugField: 'name',
    format: { contentField: 'bio' },
    entryLayout: 'content',
    columns: ['name', 'title'],
    schema: {
      name: fields.slug({ name: { label: 'Name' } }),
      title: fields.text({
        label: 'Office / title',
        validation: { length: { min: 1 } },
      }),
      order: fields.integer({
        label: 'Sort order',
        description: 'Lower numbers are listed first.',
        defaultValue: 100,
      }),
      photo: requiredImageWithAlt('Photo', 'officials'),
      links: fields.array(
        fields.object({
          label: fields.text({
            label: 'Label',
            description: 'e.g. "Official website", "Facebook", "Instagram".',
            validation: { length: { min: 1 } },
          }),
          url: fields.url({ label: 'URL', validation: { isRequired: true } }),
        }),
        {
          label: 'Website & social links',
          itemLabel: (props) => props.fields.label.value || 'Link',
        },
      ),
      bio: fields.markdoc({ label: 'Bio' }),
    },
  });
}

/** mostly-static pages: About, Bylaws, PC Resources, District Facts, … */
function pagesCollection(locale: Locale) {
  return collection({
    label: `Pages (${locale})`,
    path: `content/pages/${locale}/*/`,
    slugField: 'title',
    format: { contentField: 'body' },
    entryLayout: 'content',
    columns: ['title'],
    schema: {
      title: fields.slug({
        name: { label: 'Title' },
        slug: {
          label: 'URL slug',
          description: 'Lives at /{slug}. e.g. "bylaws", "pc-resources", "district-facts".',
        },
      }),
      description: fields.text({
        label: 'SEO description',
        multiline: true,
        description: 'Shown in search results and link previews.',
      }),
      updatedDate: fields.date({ label: 'Last updated' }),
      body: fields.markdoc({ label: 'Body' }),
    },
  });
}

/** Expand a base name into `{ name_en: collection, name_es: collection, … }`. */
function perLocale<T>(name: string, make: (locale: Locale) => T): Record<string, T> {
  return Object.fromEntries(locales.map((l) => [`${name}_${l}`, make(l)]));
}

export default config({
  storage: {
    kind: 'github',
    repo: GITHUB_REPO,
  },
  ui: {
    brand: { name: 'AZ LD8 Dems' },
    navigation: {
      Posts: locales.map((l) => `posts_${l}`),
      Events: locales.map((l) => `events_${l}`),
      Officials: locales.map((l) => `officials_${l}`),
      Pages: locales.map((l) => `pages_${l}`),
    },
  },
  collections: {
    ...perLocale('posts', postsCollection),
    ...perLocale('events', eventsCollection),
    ...perLocale('officials', officialsCollection),
    ...perLocale('pages', pagesCollection),
  },
});

export { locales, defaultLocale };
export type { Locale };
