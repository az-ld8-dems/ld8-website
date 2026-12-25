// Made-up content for the smoke test and Lighthouse: one or more entries of every collection, so every page renders with something on
// it. Names, places and links are invented. Applied with the site's own seed (.emdash/seed.json) by tools/lib/test-server.ts.

interface Block {
  _type: 'block';
  _key: string;
  style: string;
  markDefs: unknown[];
  children: { _type: 'span'; _key: string; text: string; marks: string[] }[];
}

// Portable Text: one paragraph per string, or a heading when the string starts with "## ".
export function text(...paragraphs: string[]): Block[] {
  return paragraphs.map((p, i) => ({
    _type: 'block',
    _key: `b${i}`,
    style: p.startsWith('## ') ? 'h2' : 'normal',
    markDefs: [],
    children: [{ _type: 'span', _key: `s${i}`, text: p.replace(/^## /, ''), marks: [] }],
  }));
}

// One paragraph that is a link to a page of the site.
function linkTo(href: string, label: string): Block {
  return {
    _type: 'block',
    _key: 'link',
    style: 'normal',
    markDefs: [{ _type: 'link', _key: 'href', href }],
    children: [{ _type: 'span', _key: 's0', text: label, marks: ['href'] }],
  };
}

// Days from now as an ISO time, at 7 pm Arizona time (02:00 UTC the next day), so "upcoming" stays true whenever the test runs.
function eveningIn(days: number): string {
  const d = new Date();
  d.setUTCDate(d.getUTCDate() + days + 1);
  d.setUTCHours(2, 0, 0, 0);
  return d.toISOString();
}

// The photos the sample pages show: files in content/photos/, which test-server.ts puts in the test site's media storage.
export const samplePhotos = ['papago-park.jpg', 'arizona-flag.jpg', 'arizona-capitol.jpg'] as const;

// An image field's value as the admin saves it.
function photo(file: (typeof samplePhotos)[number], alt: string, width: number, height: number) {
  return { id: file, provider: 'local', alt, width, height, filename: file, mimeType: 'image/jpeg', meta: { storageKey: file } };
}

export const SAMPLE = {
  post: { slug: 'sample-announcement', title: 'Sample announcement' },
  event: { slug: 'sample-meeting', title: 'Sample monthly meeting' },
  pastEvent: { slug: 'sample-past-event', title: 'Sample past event' },
  document: { slug: 'sample-bylaws', title: 'Sample bylaws' },
  page: { slug: 'sample-resources', title: 'Sample resources' },
  credit: 'Pat Example / Sample Photos',
  homeAlt: 'A sample view of red buttes',
  about: { title: 'About the sample committee' },
  official: { title: 'Pat Example', office: 'Sample State Senator' },
};

export const sampleContent = {
  posts: [
    {
      id: 'post-1',
      slug: SAMPLE.post.slug,
      status: 'published',
      data: {
        title: SAMPLE.post.title,
        excerpt: 'A short summary of a made-up announcement.',
        content: text('## What happened', 'The first paragraph of a made-up post.', 'The second paragraph.'),
      },
    },
    {
      id: 'post-2',
      slug: 'sample-draft',
      status: 'draft',
      data: { title: 'Sample draft that must not show', content: text('Hidden.') },
    },
  ],
  events: [
    {
      id: 'event-1',
      slug: SAMPLE.event.slug,
      status: 'published',
      data: {
        title: SAMPLE.event.title,
        event_type: 'monthly-meeting',
        starts_at: eveningIn(5),
        location_name: 'Sample Community Center',
        location_address: '100 Example St\nTempe, AZ 85281',
        link: 'https://example.org/rsvp',
        content: text('A made-up agenda.'),
      },
    },
    {
      id: 'event-2',
      slug: SAMPLE.pastEvent.slug,
      status: 'published',
      data: { title: SAMPLE.pastEvent.title, event_type: 'other', starts_at: eveningIn(-30) },
    },
  ],
  documents: [
    {
      id: 'doc-1',
      slug: SAMPLE.document.slug,
      status: 'published',
      data: {
        title: SAMPLE.document.title,
        category: 'bylaws',
        document_date: '2025-03-01',
        excerpt: 'Made-up bylaws.',
        // A file value as EmDash stores one; the smoke test checks the link, it doesn't download it.
        pdf: {
          id: 'file-1',
          filename: 'sample-bylaws.pdf',
          mimeType: 'application/pdf',
          size: 123456,
          meta: { storageKey: 'sample-bylaws.pdf' },
        },
        content: text('## Article I. Name', 'The name of this made-up organization.', '## Article II. Purpose', 'Its made-up purpose.'),
      },
    },
  ],
  officials: [
    {
      id: 'official-1',
      slug: 'pat-example',
      status: 'published',
      data: {
        title: SAMPLE.official.title,
        office: SAMPLE.official.office,
        sort_order: 10,
        links: [
          { label: 'Website', url: 'https://example.org/pat' },
          { label: 'Facebook', url: 'https://example.org/pat-facebook' },
        ],
        content: text('A made-up bio.'),
      },
    },
    {
      id: 'official-2',
      slug: 'sam-sample',
      status: 'published',
      // The sample precinct's congressional district (Alma, CD1: tools/lib/sample-geocoder.ts).
      data: { title: 'Sam Sample', office: 'Sample U.S. Representative, CD1', congressional_district: 1, sort_order: 20 },
    },
    {
      id: 'official-4',
      slug: 'casey-sample',
      status: 'published',
      // Another district: the finder must not list them for the sample precinct.
      data: { title: 'Casey Sample', office: 'Sample U.S. Representative, CD4', congressional_district: 4, sort_order: 30 },
    },
    {
      id: 'official-3',
      slug: 'hidden-official',
      status: 'draft',
      data: { title: 'Draft official that must not show', office: 'Hidden', sort_order: 5 },
    },
  ],
  // Voting Info has no entry and Become a PC no photo, so their homepage cards show without one.
  pages: [
    {
      id: 'page-home',
      slug: 'home',
      status: 'published',
      data: { title: 'Home', photo: photo('papago-park.jpg', SAMPLE.homeAlt, 1600, 1200), photo_credit: SAMPLE.credit },
    },
    {
      id: 'page-get-involved',
      slug: 'get-involved',
      status: 'published',
      data: {
        title: 'Get Involved',
        photo: photo('arizona-flag.jpg', 'Two sample flags', 1600, 1067),
        photo_credit: 'Sam Sample / Sample Photos',
        photo_credit_url: 'https://example.org/photo',
        // The only link to the sample resources page, as Get Involved is to PC Resources.
        content: [...text('Made-up ways to help.'), linkTo(`/${SAMPLE.page.slug}`, SAMPLE.page.title)],
      },
    },
    {
      id: 'page-officials',
      slug: 'officials',
      status: 'published',
      data: { title: 'Officials', photo: photo('arizona-capitol.jpg', 'A sample capitol', 1600, 800), photo_credit: SAMPLE.credit },
    },
    {
      id: 'page-about',
      slug: 'about',
      status: 'published',
      data: { title: SAMPLE.about.title, excerpt: 'Who the sample committee is.', content: text('A made-up about page.') },
    },
    {
      id: 'page-resources',
      slug: SAMPLE.page.slug,
      status: 'published',
      data: { title: SAMPLE.page.title, content: text('Made-up resources.') },
    },
    // The other pages the footer links to.
    {
      id: 'page-become-a-pc',
      slug: 'become-a-pc',
      status: 'published',
      data: { title: 'Become a PC', content: text('A made-up page.') },
    },
    {
      id: 'page-know-your-rights',
      slug: 'know-your-rights',
      status: 'published',
      data: { title: 'Know Your Rights', content: text('A made-up page.') },
    },
    {
      id: 'page-protest-guidelines',
      slug: 'protest-guidelines',
      status: 'published',
      data: { title: 'Protest Guidelines', content: text('A made-up page.') },
    },
  ],
};
