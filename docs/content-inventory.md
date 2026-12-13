# Old site content inventory (draft for discussion)

Source: WordPress export of azld8dems.org, 2026-12-13. Everything on the old site, with a
suggested place in the new one. Nothing here has been entered into EmDash yet.

**Legend:** **Keep**: carry over, lightly edited. **Merge**: fold into another page.
**Rewrite**: the topic stays, the text needs redoing. **Drop**: leave behind.
**Ask**: needs a decision from you or the board.

## What's in the export

| Kind | Count | Notes |
|---|---|---|
| Published pages | 57 | Built in Elementor. 15 are 2026 election pages, now past. |
| Draft pages | 24 | Old election versions and homepage copies. Suggest dropping all. |
| Published posts | 34 | Every one is an embedded Mailchimp newsletter, with no text of its own. |
| PDFs | 54 | Minutes, bylaws, voter guides. See Documents below. |
| Images | ~300 | Mostly Elementor decoration. Bring over only what a page needs. |
| Forms | 4 | Contact, newsletter signup, turf request, Mailchimp signup. |
| Tables | 8 | Exec board, committees, volunteer roles, PC duties, voter FAQ. |

## Pages → new site

### About (`/about`)
| Old page | Suggestion | Notes |
|---|---|---|
| Where is LD8? | Merge → About | Two sentences: cities covered. Its "interactive map" link becomes the new precinct map. |
| District Quick Facts | Merge → About | Good history: last Democratic majorities, redistricting, cities, school boards, justice courts. The paragraph on November 2026 is current. |
| Our Leadership | Rewrite → About (board section) | **Decided:** the new board is Chair Kendra Flory, 1st Vice Chair Colleen Pope, 2nd Vice Chair Megan Rakaric, Secretary Lauren Stringham, Treasurer Lauren Whitiker. The old table also listed a Parliamentarian, a PC / Sergeant-at-Arms and a Compliance Officer. **Ask:** do those roles carry over? |
| Policy and By-laws | Merge → Documents | Links to the bylaws and speaker policy PDFs. |
| Speaker Policy | Merge → Documents | One PDF ("Allotted Times for Speakers"). |
| Committees (table) | Merge → Get Involved | GOTV, PC Engagement & Recruitment, Fundraising. |

### Get Involved (`/get-involved`)
| Old page | Suggestion | Notes |
|---|---|---|
| Volunteer + "Volunteer Opportunities" table | Keep → Get Involved | Seven roles. The "Volunteer at the polls" links need updating each cycle. |
| Become a Precinct Committee Person + "PC Responsibilities" table | Keep → own page `/become-a-pc` | The strongest page on the site. It says LD8 has **57** precincts; our tracker list has 56. **Settled** by the County's 2026 data: 57 precincts with voters (the tracker list is missing Tres, #848), plus NVP 21, which has none. The new page says "dozens", which stays true. |
| Committees | Merge → Get Involved | See above. |
| PC Resources | Rewrite → own page `/pc-resources` | Useful, but has pasted Word styling, "Coming soon" placeholders, and names a former chair (Steven Jackson). It also mentions Slack and turf requests. **Decided:** public for now; revisit later. Remove the former chair's name. |
| Turf List Request Form (+ "google" copy) | Rewrite → part of PC Resources | The form needs a new home: a Google Form, or our own contact form once it exists. |
| Volunteer Fair (Sept 17, 2026) | Drop (past) | Could become a past Event if you want a record. |
| Donate | Merge → nav button | Fixed: the Donate button now uses the old site's `actblue.com/donate/democrats-ld8` (PR #6). |

### Voting Info (`/voting-info`)
| Old page | Suggestion | Notes |
|---|---|---|
| Voter Information + FAQ tables | Keep → Voting Info | 13 "How do I…" questions, each linking to the county. Check that each link still works. |
| Request to Speak | Keep → Voting Info section, or own page | Evergreen. Good for the legislative session starting January 11. |
| Voter Guides for LD8 Cities | Merge → Documents | Five 2026 city guides. |
| Election 2026 | Drop (past) | Hub for the 2026 general election. Reuse its structure in 2028. |
| 2026 Drop Box / Early Voting locations | Drop (past) | Dates and addresses are specific to 2026. |
| Why So Many "NO" Recommendations on Props | Drop, or keep as a News post | Specific to the 2026 ballot. |
| Judge Recommendations - Why? | Drop | **Decided.** A personal reply from the former chair about the 2026 retention votes, with its placeholder greeting still in. If wanted, write a short unsigned "How we make judicial recommendations" note for 2028. |
| TEMPE CITY COUNCIL ELECTION, 10 candidate pages | Drop (past) | Primary and general are over. |
| Candidate Events | Drop | An empty bulletin board for the 2026 primary. |

### Officials (`/officials`)
| Old page | Suggestion | Notes |
|---|---|---|
| Elected Officials - Copy (Nov 9, 2026) | Keep → Officials entries | Newer than "Elected Officials" (adds Amish Shah, CD1). **Decided:** Amish Shah is the CD1 representative, so Schweikert comes off. Shah's social links in the old page are Ansari's; use his own once his House office is set up, his campaign site until then. |
| Elected Officials (Jan 2025) | Drop | Superseded by the copy. |
| "Find your PC" section | Keep → Get Involved or Officials | Links to the County's PC list. The precinct map can link to it per precinct. |

### Events (`/events` + Google Calendar)
| Old page | Suggestion | Notes |
|---|---|---|
| Events Calendar | Keep → Events page | **Found the calendar embed address.** It can fill the empty `GOOGLE_CALENDAR_EMBED_URL` in `src/lib/site.ts`. |
| Monthly Meeting - Granite Reef | Keep → Event entries (type: monthly meeting) | 2nd Tuesday, 6:00 mingle, 6:15–7:45 meeting, Granite Reef Senior Center + Zoom. **Decided:** the Zoom link stays public for now; revisit later. |
| Monthly Meeting / Monthly Meeting - Escalante | Drop | Old venues. |
| South Scottsdale Happy Hour, Tempe Happy Hour | Keep → Event entries (type: other), or calendar only | Hosted by other groups. The Tempe one has copy-paste errors ("TempeJoin South Scottsdale Dems"). |
| 2026 LD8 Reorganization Meeting | Drop (past) | Its minutes are in Documents. |

### News (`/news`)
| Old item | Suggestion | Notes |
|---|---|---|
| 34 newsletter posts (Jan–Dec 2026) | Link to Mailchimp's archive | Each post only embeds a Mailchimp campaign, so copying them gives empty pages. **Decided:** News links to Mailchimp's public campaign archive for now. **Needed:** the archive address, from Mailchimp (Audience → the signup forms / campaign archive settings). |
| Announcements, Newsletter pages | Merge → News | The Newsletter page's signup form becomes the Mailchimp placeholder. |
| ICE In Your Neighborhood (June 2025) | Rewrite → Know Your Rights page | Reposted from CHISPA Arizona, English + Spanish, about raids "this week" in June 2025. **Decided:** replace with an evergreen page. Draft: `docs/drafts/know-your-rights.md`. |
| Protest Guidelines (Jan 2026) | Keep → page `/protest-guidelines` | **Decided:** keep. |
| OBBB Timeline, Instagram (×2) | Drop | One image and an Instagram plugin feed. |

### Contact (`/contact`)
| Old page | Suggestion | Notes |
|---|---|---|
| Contact | Keep → Contact | Contact form needs a backend (still a TODO). It also offered a "Contact my PC" checkbox, worth keeping. |
| Webmaster Contact | Merge → Contact | A topic choice in the same form. |
| Unsubscribe | Drop | Mailchimp's own unsubscribe link handles this. |
| Contact Us Form - google | Drop | Duplicate of the turf request form. |

### Homepage
| Old page | Suggestion | Notes |
|---|---|---|
| Home - 2026 Election, Home | Rewrite | Both still contain "Lorem ipsum" placeholder text. The new homepage takes its own copy: next meeting, latest news, precinct finder. |

## Documents (`/documents`)

Suggested set, with document category in brackets. Duplicates and drafts are left out.

- **Bylaws** [bylaws]: `ld8-bylaws-1-1.pdf` (2024). Four older copies (2023) can be dropped. **Ask:** is the 2024 file current?
- **Speaker time policy** [bylaws, or a new "policies" category]: `Alloted-Times-for-Speakers-at-General-Meeting.pdf`.
- **Meeting minutes** [minutes]: the 17 linked from the old minutes page, Apr 2025 – Nov 30, 2026 reorganization. Also unlinked: Aug 2023, and July/Aug 2024 drafts. **Ask:** include those?
- **Voter guides 2026** [suggest a new "voter-guides" category]: the five city guides with links (Mesa, Phoenix, Scottsdale, Tempe, SRP-PIMC), the primary slate card, and the primary information guide. Drop the earlier versions without links.
- **E-Qual flyer** [pc-resources].
- **Treasurer report, July 2024** [other]. **Ask:** publish treasurer reports going forward?
- **Drop:** the six 2020 "LD26" voter guides (from before redistricting), the Jan 2024 newsletter PDF, and the "El Centro Justice Precinct" map (`downtown.pdf`).

Per our plan, each document gets an HTML page with a short summary and a Download PDF link.
Summarizing 25+ PDFs is a good job for me once you've confirmed the list.

## Things the export doesn't have

- **The new board's names**: in the Dec 1 Mailchimp newsletter.
- **The Mailchimp signup form / API key**: kept in WordPress settings, not exported. The signup button stays a placeholder until you get access.
- **Old forms' submissions**: not in the export. That's fine, and keeps personal data out of the new site.

## Privacy note

The export contains WordPress users' names and email addresses. Keep it out of the repository.
Personal emails are masked in my extracts.
