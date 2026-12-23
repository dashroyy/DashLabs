import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseAway, isClosed, announceFrom, dayOf } from '../src/data/lab.ts';
import { shipWindow, formatWindow, addWorkingDays } from '../src/lib/shipdate.ts';

const xmas = { from: '2026-12-24', until: '2027-01-03' };
const closed = (d: Date) => isClosed(d, xmas);

test('time off covers both its first and last day', () => {
  assert.equal(closed(new Date(2026, 11, 23, 23, 59)), false);
  assert.equal(closed(new Date(2026, 11, 24, 0, 1)), true);
  assert.equal(closed(new Date(2027, 0, 3, 23, 59)), true);
  assert.equal(closed(new Date(2027, 0, 4, 0, 1)), false);
  assert.equal(isClosed(new Date(2026, 11, 28), null), false);
});

test('public holidays do not count as working days', () => {
  assert.equal(isClosed(new Date(2026, 11, 25), null), true);
  assert.equal(isClosed(new Date(2026, 11, 25), null, []), false);
  // Wed 23 Dec, 3 to 7 working days: Thu 24, (Fri 25 off), Mon 28, Tue 29, Wed 30, Thu 31, (Fri 1 off), Mon 4, Tue 5
  assert.equal(formatWindow(shipWindow(new Date(2026, 11, 23), [3, 7], (d) => isClosed(d, null))), 'Tue 29 Dec – Tue 5 Jan');
});

test('ship dates skip time off, also when ordering before or during it', () => {
  // Tue 22 Dec, 3 working days: Wed 23, then closed until Mon 4 Jan
  assert.equal(addWorkingDays(new Date(2026, 11, 22), 3, closed).toDateString(), 'Tue Jan 05 2027');
  assert.equal(formatWindow(shipWindow(new Date(2026, 11, 28), [3, 7], closed)), 'Wed 6 – Tue 12 Jan');
  assert.equal(formatWindow(shipWindow(new Date(2026, 11, 28), [3, 7])), 'Thu 31 Dec – Wed 6 Jan'); // without it
});

test('time off is announced a week ahead', () => {
  assert.equal(announceFrom(xmas), '2026-12-17');
  assert.equal(dayOf('2027-01-03').getDate(), 3);
});

test('PUBLIC_AWAY: dates are read, blanks ignored, mistakes stop the build', () => {
  assert.deepEqual(parseAway('2026-12-24..2027-01-03'), xmas);
  assert.equal(parseAway(''), null);
  assert.equal(parseAway(undefined), null);
  for (const bad of ['24 Dec - 3 Jan', '2027-01-03..2026-12-24', '2026-13-01..2026-13-02', '2026-02-30..2026-03-02']) assert.throws(() => parseAway(bad), /should look like/, bad);
});
