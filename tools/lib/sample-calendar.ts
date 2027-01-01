// A made-up Google Calendar feed for the tests, with dates relative to `now` so the smoke test always has upcoming events.
// It covers what the committee's real feed has: Arizona-time and UTC times, all-day events, a weekly meeting with a skipped,
// a moved and a cancelled week, a cancelled one-off, a past event, an HTML description and a location that's a web address.

const DAY = 24 * 60 * 60 * 1000;

export const CALENDAR = {
  weekly: 'Sample weekly meeting',
  moved: 'Sample weekly meeting (moved)',
  happyHour: 'Sample happy hour',
  fair: 'Sample volunteer fair',
  online: 'Sample online forum',
  onlineUrl: 'https://meet.example.org/sample-forum',
  cancelled: 'Sample cancelled event',
  past: 'Sample past event',
  location: 'North Tempe Multi-Generational Center, 1555 N Bridalwreath St, Tempe, AZ 85288',
  zoomUrl: 'https://zoom.example.org/j/123456',
  signup: { text: 'Register for the sample meeting', url: 'https://signup.example.org/?meeting=1&from=calendar' },
} as const;

/** The Arizona calendar date `days` after `now`, as YYYYMMDD. */
export function arizonaDate(now: Date, days: number): string {
  const shifted = new Date(now.getTime() + days * DAY - 7 * 60 * 60 * 1000); // Arizona is UTC-7 all year
  return shifted.toISOString().slice(0, 10).replaceAll('-', '');
}

export function sampleCalendar(now: Date): string {
  const at = (days: number, time: string) => `${arizonaDate(now, days)}T${time}`;
  const utcStamp = (date: Date) => `${date.toISOString().replaceAll(/[-:]/g, '').slice(0, 15)}Z`;
  // Tomorrow at 5:30 PM Arizona time, given in UTC (00:30 the next day).
  const tomorrow = arizonaDate(now, 1);
  const year = Number(tomorrow.slice(0, 4));
  const month = Number(tomorrow.slice(4, 6));
  const day = Number(tomorrow.slice(6, 8));
  const happyHour = new Date(Date.UTC(year, month - 1, day, 17 + 7, 30));

  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Google Inc//Google Calendar 70.9054//EN',
    'X-WR-TIMEZONE:America/Phoenix',
    'BEGIN:VTIMEZONE',
    'TZID:America/Phoenix',
    'BEGIN:STANDARD',
    'TZOFFSETFROM:-0700',
    'TZOFFSETTO:-0700',
    'TZNAME:MST',
    'DTSTART:19700101T000000',
    'END:STANDARD',
    'END:VTIMEZONE',
    // Weekly, from four weeks ago. Week +14 is skipped, week +21 moves to 6:00 PM, week +28 is cancelled.
    'BEGIN:VEVENT',
    `DTSTART;TZID=America/Phoenix:${at(-28, '190000')}`,
    `DTEND;TZID=America/Phoenix:${at(-28, '203000')}`,
    'RRULE:FREQ=WEEKLY',
    `EXDATE;TZID=America/Phoenix:${at(14, '190000')}`,
    'UID:weekly@example.org',
    `SUMMARY:${CALENDAR.weekly}`,
    `LOCATION:${CALENDAR.location.replaceAll(',', '\\,')}`,
    `DESCRIPTION:Updates from the board &amp; PCs.<br>Join by Zoom: ${CALENDAR.zoomUrl}<br><b><a href="${CALENDAR.signup.url.replace('&', '&amp\\;')}">${CALENDAR.signup.text}</a></b>`,
    'END:VEVENT',
    'BEGIN:VEVENT',
    `RECURRENCE-ID;TZID=America/Phoenix:${at(21, '190000')}`,
    `DTSTART;TZID=America/Phoenix:${at(21, '180000')}`,
    `DTEND;TZID=America/Phoenix:${at(21, '193000')}`,
    'UID:weekly@example.org',
    `SUMMARY:${CALENDAR.moved}`,
    'END:VEVENT',
    'BEGIN:VEVENT',
    `RECURRENCE-ID;TZID=America/Phoenix:${at(28, '190000')}`,
    `DTSTART;TZID=America/Phoenix:${at(28, '190000')}`,
    `DTEND;TZID=America/Phoenix:${at(28, '203000')}`,
    'UID:weekly@example.org',
    'STATUS:CANCELLED',
    `SUMMARY:${CALENDAR.weekly}`,
    'END:VEVENT',
    'BEGIN:VEVENT',
    `DTSTART:${utcStamp(happyHour)}`,
    `DTEND:${utcStamp(new Date(happyHour.getTime() + 2 * 60 * 60 * 1000))}`,
    'UID:happy-hour@example.org',
    `SUMMARY:${CALENDAR.happyHour}`,
    'LOCATION:Night Owl Tempe',
    'END:VEVENT',
    // All-day, two days long: the end date is exclusive.
    'BEGIN:VEVENT',
    `DTSTART;VALUE=DATE:${arizonaDate(now, 20)}`,
    `DTEND;VALUE=DATE:${arizonaDate(now, 22)}`,
    'UID:fair@example.org',
    `SUMMARY:${CALENDAR.fair}`,
    'END:VEVENT',
    'BEGIN:VEVENT',
    `DTSTART;TZID=America/Phoenix:${at(3, '120000')}`,
    `DTEND;TZID=America/Phoenix:${at(3, '130000')}`,
    'UID:online@example.org',
    `SUMMARY:${CALENDAR.online}`,
    `LOCATION:${CALENDAR.onlineUrl}`,
    'END:VEVENT',
    'BEGIN:VEVENT',
    `DTSTART;TZID=America/Phoenix:${at(5, '190000')}`,
    `DTEND;TZID=America/Phoenix:${at(5, '200000')}`,
    'UID:cancelled@example.org',
    'STATUS:CANCELLED',
    `SUMMARY:${CALENDAR.cancelled}`,
    'END:VEVENT',
    'BEGIN:VEVENT',
    `DTSTART;TZID=America/Phoenix:${at(-10, '190000')}`,
    `DTEND;TZID=America/Phoenix:${at(-10, '200000')}`,
    'UID:past@example.org',
    `SUMMARY:${CALENDAR.past}`,
    'END:VEVENT',
    'END:VCALENDAR',
  ];
  return `${lines.join('\r\n')}\r\n`;
}
