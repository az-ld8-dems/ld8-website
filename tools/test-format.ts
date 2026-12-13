// Checks the date formatting in src/lib/format.ts: everything shows in Arizona time (the Worker runs in UTC), and a bare calendar date
// never slips a day.
import assert from 'node:assert/strict';
import { eventTypeLabels, formatDate, isoDate } from '../src/lib/format.ts';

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

assert.equal(eventTypeLabels['monthly-meeting'], 'Monthly meeting');
console.log('test-format: ok');
