// Stats: how much you focused each day. Pure functions, just like timer.js.
//
// Shape of the data:  { days: { '2026-11-30': { sessions: 3, focusMs: 4500000 } } }
// Days are keyed by the LOCAL calendar date, so "today" rolls over at your
// own midnight. We only keep the last 7 days; that's all the chart needs.

export const HISTORY_DAYS = 7;
const EMPTY_DAY = Object.freeze({ sessions: 0, focusMs: 0 });

/** A moment in time → its local date, e.g. '2026-11-30'. */
export function dateKey(time) {
  const d = new Date(time);
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${d.getFullYear()}-${month}-${day}`;
}

/** The last `count` calendar days, oldest first. */
function recentDates(now, count) {
  const dates = [];
  for (let i = count - 1; i >= 0; i--) {
    const date = new Date(now);
    date.setHours(12, 0, 0, 0); // noon is safe from daylight-saving clock jumps
    date.setDate(date.getDate() - i);
    dates.push(date);
  }
  return dates;
}

export function getDay(stats, time) {
  return stats.days[dateKey(time)] ?? EMPTY_DAY;
}

/** The last 7 days for the chart, oldest first, with empty days filled in. */
export function lastDays(stats, now, count = HISTORY_DAYS) {
  return recentDates(now, count).map((date) => ({ key: dateKey(date), date, ...getDay(stats, date) }));
}

/** Count one finished focus session, and drop days that fell out of the 7-day window. */
export function recordFocusSession(stats, completedAt, focusMs) {
  const days = {};
  for (const date of recentDates(completedAt, HISTORY_DAYS)) {
    const key = dateKey(date);
    if (stats.days[key]) days[key] = stats.days[key];
  }
  const today = getDay(stats, completedAt);
  days[dateKey(completedAt)] = { sessions: today.sessions + 1, focusMs: today.focusMs + focusMs };
  return { days };
}

/** Make stored stats safe to use: anything malformed is dropped. */
export function sanitizeStats(raw) {
  const clean = { days: {} };
  if (!raw || typeof raw.days !== 'object' || raw.days === null) return clean;
  for (const [key, day] of Object.entries(raw.days)) {
    const valid = /^\d{4}-\d{2}-\d{2}$/.test(key) && day
      && Number.isInteger(day.sessions) && day.sessions >= 0
      && Number.isFinite(day.focusMs) && day.focusMs >= 0;
    if (valid) clean.days[key] = { sessions: day.sessions, focusMs: day.focusMs };
  }
  return clean;
}

/** 4_500_000 ms → 75 */
export function toMinutes(ms) {
  return Math.round(ms / 60_000);
}
