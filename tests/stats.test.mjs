// Tests for the stats logic. Dates are built with new Date(year, monthIndex, day, hour, minute),
// which uses the computer's LOCAL time zone, the same way the app does.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as S from '../js/stats.js';

const MIN = 60_000;
const at = (day, hour = 10, minute = 0) => new Date(2026, 10, day, hour, minute).getTime(); // November 2026
const empty = () => S.sanitizeStats(null);

test('dateKey uses the local calendar date', () => {
  assert.equal(S.dateKey(at(30, 9)), '2026-11-30');
  assert.equal(S.dateKey(new Date(2026, 0, 5).getTime()), '2026-01-05');
});

test('recording a session adds to today', () => {
  let stats = S.recordFocusSession(empty(), at(30, 9), 25 * MIN);
  stats = S.recordFocusSession(stats, at(30, 11), 25 * MIN);
  assert.deepEqual(S.getDay(stats, at(30, 18)), { sessions: 2, focusMs: 50 * MIN });
});

test('midnight rollover: a new day starts at zero', () => {
  const stats = S.recordFocusSession(empty(), at(29, 23, 50), 25 * MIN);
  assert.equal(S.getDay(stats, at(29, 23, 59)).sessions, 1);
  assert.equal(S.getDay(stats, at(30, 0, 5)).sessions, 0, 'just after midnight is a new day');
});

test('lastDays returns 7 days, oldest first, ending today, with empty days filled in', () => {
  const stats = S.recordFocusSession(empty(), at(28), 50 * MIN);
  const days = S.lastDays(stats, at(30));
  assert.equal(days.length, 7);
  assert.equal(days[0].key, '2026-11-24');
  assert.equal(days[6].key, '2026-11-30');
  assert.equal(days[4].focusMs, 50 * MIN); // the 28th
  assert.equal(days[5].focusMs, 0);
});

test('lastDays works across a month boundary', () => {
  const days = S.lastDays(empty(), new Date(2026, 11, 2).getTime()); // 2 December
  assert.equal(days[0].key, '2026-11-26');
  assert.equal(days[6].key, '2026-12-02');
});

test('days older than the 7-day window are dropped when recording', () => {
  let stats = S.recordFocusSession(empty(), at(1), 25 * MIN);
  stats = S.recordFocusSession(stats, at(30), 25 * MIN);
  assert.deepEqual(Object.keys(stats.days), ['2026-11-30']);
});

test('recording does not change the original object', () => {
  const before = empty();
  S.recordFocusSession(before, at(30), 25 * MIN);
  assert.deepEqual(before, { days: {} });
});

test('sanitizeStats survives empty or corrupted storage', () => {
  assert.deepEqual(S.sanitizeStats(undefined), { days: {} });
  assert.deepEqual(S.sanitizeStats('nonsense'), { days: {} });
  assert.deepEqual(S.sanitizeStats({ days: null }), { days: {} });
  const mixed = S.sanitizeStats({
    days: {
      '2026-11-30': { sessions: 2, focusMs: 50 * MIN },
      '2026-11-29': { sessions: -1, focusMs: 10 },
      'yesterday': { sessions: 1, focusMs: 10 },
      '2026-11-28': { sessions: 1.5, focusMs: 'lots' },
      '2026-11-27': null,
    },
  });
  assert.deepEqual(mixed, { days: { '2026-11-30': { sessions: 2, focusMs: 50 * MIN } } });
});

test('toMinutes rounds to whole minutes', () => {
  assert.equal(S.toMinutes(75 * MIN), 75);
  assert.equal(S.toMinutes(89_000), 1);
  assert.equal(S.toMinutes(0), 0);
});
