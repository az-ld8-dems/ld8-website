// Checks src/lib/calendar-feed.ts against the made-up feed (lib/sample-calendar.ts): recurring events expand into the right dates,
// skipped, moved and cancelled weeks are applied, past and cancelled events stay hidden, and every time is the right instant.
import assert from 'node:assert/strict';
import { feedUrlFromEmbed, linkify, linkText, readCalendarFeed, toPlainText } from '../src/lib/calendar-feed.ts';
import { CALENDAR, sampleCalendar } from './lib/sample-calendar.ts';

// Tuesday, January 5, 2027 at noon in Arizona.
const now = new Date('2027-01-05T12:00:00-07:00');
const until = new Date(now.getTime() + 60 * 24 * 60 * 60 * 1000);
const events = readCalendarFeed(sampleCalendar(now), { from: now, until });

assert.deepEqual(
  events.map((e) => [e.title, e.start]),
  [
    [CALENDAR.weekly, '2027-01-06T02:00:00.000Z'], // tonight, 7 pm Arizona
    [CALENDAR.happyHour, '2027-01-07T00:30:00.000Z'], // given in UTC: 5:30 pm Arizona
    [CALENDAR.online, '2027-01-08T19:00:00.000Z'],
    [CALENDAR.weekly, '2027-01-13T02:00:00.000Z'],
    // Jan 19 is skipped (EXDATE).
    [CALENDAR.fair, '2027-01-25T19:00:00.000Z'], // all day: noon Arizona on its first day
    [CALENDAR.moved, '2027-01-27T01:00:00.000Z'], // Jan 26, moved from 7 pm to 6 pm
    // Feb 2 is cancelled.
    [CALENDAR.weekly, '2027-02-10T02:00:00.000Z'],
    [CALENDAR.weekly, '2027-02-17T02:00:00.000Z'],
    [CALENDAR.weekly, '2027-02-24T02:00:00.000Z'],
    [CALENDAR.weekly, '2027-03-03T02:00:00.000Z'], // Mar 2; Mar 9 is past the 60 days
  ],
);
assert.ok(!events.some((e) => e.title === CALENDAR.cancelled || e.title === CALENDAR.past));
assert.equal(new Set(events.map((e) => e.id)).size, events.length, 'each occurrence has its own id');

const [tonight] = events;
assert.ok(tonight);
assert.equal(tonight.end, '2027-01-06T03:30:00.000Z');
assert.equal(tonight.allDay, false);
assert.equal(tonight.location, CALENDAR.location); // the feed's escaped commas come back as commas
assert.equal(tonight.description, `Updates from the board & PCs.\nJoin by Zoom: ${CALENDAR.zoomUrl}`);

const fair = events.find((e) => e.title === CALENDAR.fair);
assert.ok(fair);
assert.equal(fair.allDay, true);
assert.equal(fair.end, '2027-01-27T07:00:00.000Z'); // midnight starting Jan 27 in Arizona: the exclusive end

// An event already under way still shows; one that has ended doesn't.
const during = readCalendarFeed(sampleCalendar(now), { from: new Date('2027-01-05T19:30:00-07:00'), until });
assert.equal(during[0]?.start, '2027-01-06T02:00:00.000Z');
const after = readCalendarFeed(sampleCalendar(now), { from: new Date('2027-01-05T20:30:00-07:00'), until });
assert.equal(after[0]?.title, CALENDAR.happyHour);

assert.equal(readCalendarFeed(sampleCalendar(now), { from: now, until, limit: 3 }).length, 3);

// A time with no zone is Arizona time.
const floating = [
  'BEGIN:VCALENDAR',
  'VERSION:2.0',
  'BEGIN:VEVENT',
  'UID:f@example.org',
  'DTSTART:20270110T190000',
  'SUMMARY:Floating',
  'END:VEVENT',
  'END:VCALENDAR',
];
assert.equal(readCalendarFeed(floating.join('\r\n'), { from: now, until })[0]?.start, '2027-01-11T02:00:00.000Z');

// Descriptions: HTML becomes text, and only web addresses become links.
assert.equal(toPlainText('<p>Bring a friend &amp; a chair</p><p>Doors at 6&#58;00</p>'), 'Bring a friend & a chair\nDoors at 6:00');
assert.equal(toPlainText('<script>alert(1)</script>Hi'), 'alert(1)Hi'); // tags dropped; the text renders escaped
assert.deepEqual(linkify('Zoom: https://zoom.example.org/j/1. See you!'), [
  { text: 'Zoom: ' },
  { url: 'https://zoom.example.org/j/1' },
  { text: '. See you!' },
]);
assert.deepEqual(linkify('javascript:alert(1)'), [{ text: 'javascript:alert(1)' }]);

// A link shows its address without the scheme.
assert.equal(linkText('https://zoom.example.org/j/1?pwd=a'), 'zoom.example.org/j/1?pwd=a');
assert.equal(linkText('http://example.org/?next=https://example.com'), 'example.org/?next=https://example.com');

// The feed address from an embed address, whether the calendar ID is plain or base64.
const feed = 'https://calendar.google.com/calendar/ical/team%40group.calendar.google.com/public/basic.ics';
assert.equal(feedUrlFromEmbed('https://calendar.google.com/calendar/embed?src=team%40group.calendar.google.com'), feed);
assert.equal(feedUrlFromEmbed(`https://calendar.google.com/calendar/embed?src=${btoa('team@group.calendar.google.com')}`), feed);
assert.equal(feedUrlFromEmbed('https://calendar.google.com/calendar/embed?height=600'), null);
assert.equal(feedUrlFromEmbed(''), null);

console.log('test-calendar: ok');
