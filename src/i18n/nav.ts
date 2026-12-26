import type { UIKey } from './ui';

export interface NavItem {
  /** Key into the UI string dictionary (src/i18n/ui.ts). */
  key: UIKey;
  /** Internal path (gets locale-prefixed) or absolute URL when `external`. */
  path: string;
  external?: boolean;
}

/**
 * Top-level site navigation. Home is the brand link, so it is not repeated here.
 * Donate points at ActBlue (external).
 */
export const mainNav: NavItem[] = [
  { key: 'nav.about', path: '/about' },
  { key: 'nav.getInvolved', path: '/get-involved' },
  { key: 'nav.events', path: '/events' },
  { key: 'nav.votingInfo', path: '/voting-info' },
  { key: 'nav.news', path: '/news' },
  { key: 'nav.documents', path: '/documents' },
  { key: 'nav.contact', path: '/contact' },
  // TODO: replace with the committee's real ActBlue contribution URL.
  { key: 'nav.donate', path: 'https://secure.actblue.com/donate/democrats-ld8', external: true },
];

/** The footer's Resources list, on every page: the pages the header has no room for, which would otherwise be hard to find. */
export const footerNav: NavItem[] = [
  { key: 'newsletter.title', path: '/newsletter' },
  { key: 'finder.title', path: '/find-your-precinct' },
  { key: 'finder.becomePc', path: '/become-a-pc' },
  { key: 'officials.title', path: '/officials' },
  { key: 'nav.knowYourRights', path: '/know-your-rights' },
  { key: 'nav.protestGuidelines', path: '/protest-guidelines' },
];
