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
    'voting.finderTitle': 'What precinct am I in?',
    'voting.finderText': 'Look up your address to see your precinct, your districts and the Democrats who represent you.',
    'officials.title': 'Our Elected Officials',
    'officials.intro': 'The Democrats who represent Legislative District 8, from the Arizona Legislature to Congress.',
    'officials.findYours': 'Find your precinct to see which of them represent your address.',
    'officials.empty': 'No officials are listed yet.',
    'about.officials': 'Our elected officials',
    'documents.downloadPdf': 'Download PDF',
    'documents.pdfOnly': 'This document is available as a PDF.',
    'news.empty': 'No posts yet.',

    'finder.title': 'Find Your Precinct',
    'finder.intro': 'Enter your home address to see your voting precinct and the districts you vote in.',
    'finder.address': 'Your home address',
    'finder.addressHint': 'Street address and city, or street address and ZIP code.',
    'finder.search': 'Find my precinct',
    'finder.privacyTitle': 'Your privacy',
    'finder.privacyKept':
      'We don’t keep your address. It isn’t saved, logged, or put in this page’s web address, and the result isn’t stored.',
    'finder.privacyCensus':
      'To place your address, our server asks the U.S. Census Bureau’s free address lookup. The Census sees the address, but not who is asking.',
    'finder.privacyNothingElse': 'No account, no cookies, no tracking.',
    'finder.result': 'Your result',
    'finder.matched': 'We matched this address:',
    'finder.notYours': 'Not your address? Check it and search again below.',
    'finder.precinct': 'Your precinct',
    'finder.precinctNumber': 'Precinct number',
    'finder.ld': 'Legislative district',
    'finder.cd': 'Congressional district',
    'finder.noVoters': 'No one is registered to vote in this precinct. If you live here, check the address you typed.',
    'finder.representatives': 'Democrats who represent this precinct',
    'finder.representativesNone': 'No Democrats are listed for this precinct yet.',
    'finder.seeOfficials': 'More about LD8’s Democratic officials',
    'finder.pcTitle': 'Get involved in your precinct',
    'finder.pcIntro': 'Precinct Committee Persons (PCs) are your neighborhood’s link to the Democratic Party.',
    'finder.becomePc': 'Become a PC',
    'finder.contactPc': 'Contact us to reach your precinct’s PCs',
    'finder.votingPlace': 'Where to vote: the County’s polling place lookup',
    'finder.outsideTitle': 'This address is outside LD8',
    'finder.outsideMore': 'Find the Democrats in your district through the Arizona Democratic Party',
    'finder.notArizonaTitle': 'This address isn’t in Arizona',
    'finder.notArizona': 'LD8 is in Maricopa County, Arizona. Check the address and search again.',
    'finder.ld8NoPrecinctTitle': 'This address is in LD8',
    'finder.ld8NoPrecinct': 'We couldn’t match it to one of our precincts. The County’s lookup shows the precinct it has on file for you:',
    'finder.countyLookup': 'Be Ballot Ready (Maricopa County)',
    'finder.chooseTitle': 'Which of these is your address?',
    'finder.choose': 'That address is in more than one place. Pick yours:',
    'finder.chooseNone': 'Not listed? Add your city or ZIP code and search again below.',
    'finder.chooseMore': 'Only the first few are listed. Add your city or ZIP code and search again below.',
    'finder.precinctHeading': 'Precinct',
    'finder.pickTitle': 'Or look up any LD8 precinct',
    'finder.pickLabel': 'Precinct',
    'finder.pickShow': 'Show precinct',
    'finder.mapLabel': 'Map of LD8’s precincts',
    'finder.mapNote':
      'Pick a precinct on the map to see it. The map is a picture: with a keyboard or screen reader, use the list of precincts instead.',
    'finder.mapFailed': 'The map couldn’t be shown in this browser. The list of precincts works the same way.',
    'finder.useLocation': 'Use my location',
    'finder.locating': 'Finding your location…',
    'finder.locationDenied': 'Your browser didn’t share your location. Type your address instead.',
    'finder.locationFailed': 'Your location couldn’t be found. Type your address instead.',
    'finder.locationNote':
      'Found from your device’s location, which can be off by a block or more. Near a precinct line, search with your address to be sure.',
    'finder.outsideLocationTitle': 'This location is outside LD8',
    'finder.outsideLocation': 'Search with your address to see the districts you vote in.',
    'finder.privacyLocation':
      'With “Use my location,” your precinct is looked up in your browser. Your location isn’t sent to us or anyone else.',
    'finder.notFoundTitle': 'We couldn’t find that address',
    'finder.notFound':
      'Include the street number, the street, and the city or ZIP code. A new address can take a while to reach the Census’s records: try a neighbor’s address, or the County’s lookup:',
    'finder.errorTitle': 'The address lookup isn’t answering',
    'finder.error': 'Please try again in a few minutes.',
    'finder.invalid': 'Type your address in the box, then search.',
  },
} as const satisfies Record<Locale, Record<string, string>>;

/** Valid string keys — every locale must provide the full set (`satisfies` above). */
export type UIKey = keyof (typeof ui)['en'];
