// Timer engine — pure logic, no DOM.
//
// Two ideas make this file easy to trust:
//
// 1. Timestamps, not counting down.
//    When you press Start we remember the moment the session will END
//    (endsAt = now + remaining). To know the time left we just compute
//    endsAt - now. Browsers slow down timers in background tabs, so a
//    "subtract 1 every second" timer drifts. Ours can't: the clock is the truth.
//
// 2. Pure functions.
//    Every function takes the current timer state (and `now` when time matters)
//    and RETURNS a new state. Nothing here reads the clock or touches the page.
//    That's why the tests can pretend any time they like.

export const MODES = ['focus', 'short', 'long'];

/** Length of a mode in milliseconds, from the settings. */
export function durationFor(mode, settings) {
  const minutes = { focus: settings.focusMin, short: settings.shortMin, long: settings.longMin }[mode];
  return minutes * 60_000;
}

/**
 * A fresh timer, waiting to start.
 * status: 'idle' (not started) | 'running' | 'paused'
 * cycleCount: focus sessions finished since the last long break (drives the dots)
 */
export function createTimer(settings, mode = 'focus') {
  const durationMs = durationFor(mode, settings);
  return { mode, status: 'idle', durationMs, remainingMs: durationMs, endsAt: null, cycleCount: 0 };
}

/** Milliseconds left. Always between 0 and the session length. */
export function getRemaining(timer, now) {
  if (timer.status !== 'running') return timer.remainingMs;
  // Clamp, so a clock change on the computer can never show negative or extra time.
  return Math.min(timer.durationMs, Math.max(0, timer.endsAt - now));
}

/** 0 at the start of a session, 1 at the end. */
export function getProgress(timer, now) {
  return 1 - getRemaining(timer, now) / timer.durationMs;
}

export function isFinished(timer, now) {
  return timer.status === 'running' && now >= timer.endsAt;
}

/** Start or resume. */
export function start(timer, now) {
  if (timer.status === 'running') return timer;
  return { ...timer, status: 'running', endsAt: now + timer.remainingMs };
}

/** Pause: freeze the time left, forget the end moment. */
export function pause(timer, now) {
  if (timer.status !== 'running') return timer;
  return { ...timer, status: 'paused', remainingMs: getRemaining(timer, now), endsAt: null };
}

/** Back to the full length of the current mode (uses the latest settings). */
export function reset(timer, settings) {
  const durationMs = durationFor(timer.mode, settings);
  return { ...timer, status: 'idle', durationMs, remainingMs: durationMs, endsAt: null };
}

/** Jump to a mode, ready to start. */
export function switchMode(timer, mode, settings) {
  let cycleCount = timer.cycleCount;
  // Starting focus after a full cycle (e.g. you skipped back from a long break) begins a new cycle.
  if (mode === 'focus' && cycleCount >= settings.longBreakInterval) cycleCount = 0;
  return reset({ ...timer, mode, cycleCount }, settings);
}

/**
 * Move on to the next session.
 * completed = true  → the session ran to zero (a focus session counts toward the long break)
 * completed = false → the user skipped it (doesn't count)
 */
export function advance(timer, settings, { completed }) {
  let cycleCount = timer.cycleCount;
  let next;
  if (timer.mode === 'focus') {
    if (completed) cycleCount += 1;
    next = cycleCount >= settings.longBreakInterval ? 'long' : 'short';
  } else {
    if (timer.mode === 'long') cycleCount = 0; // a long break closes the cycle
    next = 'focus';
  }
  return switchMode({ ...timer, cycleCount }, next, settings);
}

/**
 * Check a timer loaded from storage. Returns a clean copy, or null if
 * anything looks wrong. Then the app starts fresh instead of crashing.
 */
export function sanitizeTimer(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const { mode, status, durationMs, remainingMs, endsAt, cycleCount } = raw;
  const valid =
    MODES.includes(mode) &&
    ['idle', 'running', 'paused'].includes(status) &&
    Number.isFinite(durationMs) && durationMs > 0 &&
    Number.isFinite(remainingMs) && remainingMs >= 0 && remainingMs <= durationMs &&
    Number.isInteger(cycleCount) && cycleCount >= 0 &&
    (status === 'running' ? Number.isFinite(endsAt) : endsAt === null);
  return valid ? { mode, status, durationMs, remainingMs, endsAt, cycleCount } : null;
}

/** 1_499_000 ms → "25:00". Rounds UP, so the display hits 00:00 exactly when time is up. */
export function formatTime(ms) {
  const totalSeconds = Math.ceil(Math.max(0, ms) / 1000);
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
}
