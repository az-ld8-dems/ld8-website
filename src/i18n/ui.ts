import type { Locale } from './config';

/**
 * All user-facing chrome strings (nav, buttons, footer, form labels).
 * Page/collection *content* lives in EmDash — this file is only the
 * scaffolding around it. Add a locale by adding a sibling key to `en`.
 */
export const ui = {
  en: {
    'site.name': 'Arizona LD8 Democrats',
    'site.tagline': 'Legislative District 8 Democratic Committee',

    'skip.toContent': 'Skip to main content',

    'nav.primaryLabel': 'Primary',
    'nav.home': 'Home',
    'nav.about': 'About',
    'nav.getInvolved': 'Get Involved',
    'nav.events': 'Events',
    'nav.votingInfo': 'Voting Info',
    'nav.news': 'News',
    'nav.documents': 'Documents',
    'nav.contact': 'Contact',
    'nav.donate': 'Donate',

    'footer.contactHeading': 'Contact',
    'footer.followHeading': 'Follow us',
    'footer.rights': 'All rights reserved.',
    'footer.disclaimer': 'Paid for by the Arizona LD8 Democratic Committee. Not authorized by any candidate or candidate’s committee.',

    'action.readMore': 'Read more',
    'action.viewAll': 'View all',
    'action.rsvp': 'RSVP',
    'action.backToNews': 'Back to News',
    'action.backToEvents': 'Back to Events',
    'action.backToDocuments': 'Back to Documents',

    'contact.intro': 'Send us a message and a committee volunteer will follow up with you.',
    'contact.name': 'Your name',
    'contact.email': 'Email address',
    'contact.message': 'Message',
    'contact.send': 'Send message',
    'contact.required': 'required',
    'contact.emailHint': 'We’ll only use this to reply to you.',

    'events.empty': 'No events on the calendar in the next two months.',
    'events.unavailable': 'The calendar couldn’t be loaded right now.',
    'events.allDay': 'All day',
    'events.map': 'Map',
    'events.upcoming': 'Upcoming events',
    'events.calendar': 'Calendar',
    'events.calendarTitle': 'Arizona LD8 Democrats Google Calendar',
    'events.showCalendar': 'Show the Google Calendar',
    'events.openCalendar': 'Open the calendar in Google Calendar',
    'events.when': 'When',
    'events.where': 'Where',

    'documents.empty': 'No documents are posted yet.',
    'officials.title': 'Our Elected Officials',
    'officials.intro': 'The Democrats who represent Legislative District 8, from the Arizona Legislature to Congress.',
    'officials.findYours': 'Find everyone who represents your address',
    'officials.empty': 'No officials are listed yet.',
    'about.officials': 'Our elected officials',
    'documents.downloadPdf': 'Download PDF',
    'documents.pdfOnly': 'This document is available as a PDF.',
    'news.empty': 'No posts yet.',
  },
} as const satisfies Record<Locale, Record<string, string>>;

/** Valid string keys — every locale must provide the full set (`satisfies` above). */
export type UIKey = keyof (typeof ui)['en'];
