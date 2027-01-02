// Checks the date formatting in src/lib/format.ts: everything shows in Arizona time (the Worker runs in UTC), and a bare calendar date
// never slips a day.
import assert from 'node:assert/strict';
import { eventTypeLabels, formatDate, formatEventTime, isoDate, sheetDateTime } from '../src/lib/format.ts';

// 02:00 UTC is 7 pm the evening before in Arizona (UTC-7, no daylight saving time, so summer and winter agree).
assert.match(formatDate('2026-12-17T02:00:00Z', 'dateTimeFull'), /^Wednesday, December 16, 2026 at 7:00\sPM$/);
assert.match(formatDate('2026-07-17T02:00:00Z', 'dateTime'), /^Jul 16, 2026, 7:00\sPM$/);
assert.match(formatDate(new Date('2026-12-17T02:00:00Z'), 'time'), /^7:00\sPM$/);

// A bare date (a document's date) is that day, wherever the code runs.
assert.equal(formatDate('2025-03-01'), 'March 1, 2025');
assert.equal(formatDate('2025-12-31'), 'December 31, 2025');

// Missing and unreadable values.
assert.equal(formatDate(null), '');
assert.equal(formatDate(undefined), '');
assert.equal(formatDate('next Tuesday'), 'next Tuesday');

assert.equal(isoDate('2026-12-17T02:00:00Z'), '2026-12-17T02:00:00.000Z');
assert.equal(isoDate('nonsense'), undefined);
assert.equal(isoDate(null), undefined);

// Event times (the calendar feed): a same-day end shows only its time, another day in full, all-day events as days.
assert.match(
  formatEventTime('2027-01-13T02:00:00.000Z', '2027-01-13T03:30:00.000Z', false),
  /^Tuesday, January 12, 2027 at 7:00\sPM – 8:30\sPM$/,
);
assert.match(
  formatEventTime('2027-01-13T02:00:00.000Z', '2027-01-14T02:00:00.000Z', false),
  /^Tuesday, January 12, 2027 at 7:00\sPM – Wednesday, January 13, 2027 at 7:00\sPM$/,
);
assert.match(formatEventTime('2027-01-13T02:00:00.000Z', null, false), /^Tuesday, January 12, 2027 at 7:00\sPM$/);
assert.equal(formatEventTime('2027-01-25T19:00:00.000Z', '2027-01-26T07:00:00.000Z', true), 'Monday, January 25, 2027');
assert.equal(
  formatEventTime('2027-01-25T19:00:00.000Z', '2027-01-27T07:00:00.000Z', true),
  'Monday, January 25, 2027 – Tuesday, January 26, 2027',
);

// Google Sheets shows 46364.5 as December 8, 2026, 12:00 PM.
assert.equal(sheetDateTime(new Date('2026-12-08T12:00:00-07:00')), 46364.5);

assert.equal(eventTypeLabels['monthly-meeting'], 'Monthly meeting');
console.log('test-format: ok');
