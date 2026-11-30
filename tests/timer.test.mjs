// Tests for the timer engine. Run them with:  npm test   (or: node --test)
// Because timer.js never reads the clock itself, we can pass in any "now"
// and check the results instantly, no waiting 25 minutes required.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as T from '../js/timer.js';
import { DEFAULT_SETTINGS } from '../js/settings.js';

const settings = { ...DEFAULT_SETTINGS }; // 25 / 5 / 15 min, long break every 4
const MIN = 60_000;
const t0 = 1_700_000_000_000; // an arbitrary fixed moment

test('a new timer is an idle 25-minute focus session', () => {
  const timer = T.createTimer(settings);
  assert.equal(timer.mode, 'focus');
  assert.equal(timer.status, 'idle');
  assert.equal(T.getRemaining(timer, t0), 25 * MIN);
});

test('remaining time is computed from timestamps', () => {
  const running = T.start(T.createTimer(settings), t0);
  assert.equal(T.getRemaining(running, t0 + 10 * MIN), 15 * MIN);
  assert.equal(T.getProgress(running, t0 + 10 * MIN), 0.4);
});

test('a backgrounded tab cannot drift: after a long gap the session is simply finished', () => {
  const running = T.start(T.createTimer(settings), t0);
  assert.equal(T.isFinished(running, t0 + 24 * MIN), false);
  assert.equal(T.isFinished(running, t0 + 90 * MIN), true);
  assert.equal(T.getRemaining(running, t0 + 90 * MIN), 0); // never negative
});

test('remaining time never exceeds the session length (clock moved backwards)', () => {
  const running = T.start(T.createTimer(settings), t0);
  assert.equal(T.getRemaining(running, t0 - 60 * MIN), 25 * MIN);
});

test('pause freezes the time and resume continues from it', () => {
  let timer = T.start(T.createTimer(settings), t0);
  timer = T.pause(timer, t0 + 5 * MIN);
  assert.equal(timer.status, 'paused');
  // Time spent paused doesn't count.
  assert.equal(T.getRemaining(timer, t0 + 60 * MIN), 20 * MIN);
  timer = T.start(timer, t0 + 60 * MIN);
  assert.equal(T.getRemaining(timer, t0 + 61 * MIN), 19 * MIN);
});

test('start and pause are safe to call twice', () => {
  const running = T.start(T.createTimer(settings), t0);
  assert.equal(T.start(running, t0 + MIN), running);
  const idle = T.createTimer(settings);
  assert.equal(T.pause(idle, t0), idle);
});

test('reset goes back to the full length and stops', () => {
  const timer = T.reset(T.start(T.createTimer(settings), t0), settings);
  assert.equal(timer.status, 'idle');
  assert.equal(T.getRemaining(timer, t0 + 10 * MIN), 25 * MIN);
});

test('a finished focus session leads to a short break, the 4th to a long break', () => {
  let timer = T.createTimer(settings);
  const modes = [];
  for (let i = 0; i < 8; i++) {
    timer = T.advance(timer, settings, { completed: true });
    modes.push(timer.mode);
  }
  assert.deepEqual(modes, ['short', 'focus', 'short', 'focus', 'short', 'focus', 'long', 'focus']);
  assert.equal(timer.cycleCount, 0, 'the long break starts a new cycle');
});

test('skipping a focus session does not count toward the long break', () => {
  const timer = T.advance(T.createTimer(settings), settings, { completed: false });
  assert.equal(timer.mode, 'short');
  assert.equal(timer.cycleCount, 0);
});

test('the long break interval comes from settings', () => {
  const every2 = { ...settings, longBreakInterval: 2 };
  let timer = T.createTimer(every2);
  timer = T.advance(timer, every2, { completed: true }); // short
  timer = T.advance(timer, every2, { completed: true }); // focus
  timer = T.advance(timer, every2, { completed: true });
  assert.equal(timer.mode, 'long');
});

test('switching back to focus after a full cycle starts a new cycle', () => {
  const timer = T.switchMode({ ...T.createTimer(settings, 'long'), cycleCount: 4 }, 'focus', settings);
  assert.equal(timer.cycleCount, 0);
  assert.equal(timer.status, 'idle');
  assert.equal(timer.durationMs, 25 * MIN);
});

test('a saved timer is restored as-is when valid (refresh during a running session)', () => {
  const running = T.start(T.createTimer(settings), t0);
  const restored = T.sanitizeTimer(JSON.parse(JSON.stringify(running)));
  assert.deepEqual(restored, running);
  assert.equal(T.getRemaining(restored, t0 + 5 * MIN), 20 * MIN);
});

test('a broken saved timer is rejected', () => {
  const good = T.createTimer(settings);
  const broken = [
    null, 'text', 42, {},
    { ...good, mode: 'pizza' },
    { ...good, status: 'sleeping' },
    { ...good, durationMs: 0 },
    { ...good, remainingMs: good.durationMs + 1 },
    { ...good, cycleCount: -1 },
    { ...good, cycleCount: 1.5 },
    { ...good, status: 'running', endsAt: null },
    { ...good, status: 'paused', endsAt: t0 },
  ];
  for (const value of broken) assert.equal(T.sanitizeTimer(value), null, JSON.stringify(value));
});

test('formatTime shows mm:ss and rounds up', () => {
  assert.equal(T.formatTime(25 * MIN), '25:00');
  assert.equal(T.formatTime(25 * MIN - 1), '25:00');
  assert.equal(T.formatTime(61_000), '01:01');
  assert.equal(T.formatTime(1), '00:01');
  assert.equal(T.formatTime(0), '00:00');
  assert.equal(T.formatTime(-5), '00:00');
  assert.equal(T.formatTime(120 * MIN), '120:00');
});
