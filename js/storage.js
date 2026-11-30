// Saving data in the browser with localStorage.
//
// localStorage can fail: private browsing, a full disk, or cookies being
// blocked all make it throw an error. Saved data can also be broken (edited
// by hand, or from an older version). So every read and write is wrapped in
// try/catch, and callers always pass a fallback. If storage doesn't work, the
// app still runs: it just won't remember things after a refresh.

// All your github.io projects share ONE localStorage (same origin),
// so we prefix our keys to avoid clashing with your other apps.
const PREFIX = 'focus-timer:';

export function load(key, fallback) {
  try {
    const raw = localStorage.getItem(PREFIX + key);
    return raw === null ? fallback : JSON.parse(raw);
  } catch {
    return fallback;
  }
}

export function save(key, value) {
  try {
    localStorage.setItem(PREFIX + key, JSON.stringify(value));
  } catch {
    // Storage unavailable or full: keep working in memory.
  }
}
