// Settings: the user's preferences, plus the default values.

// The defaults are used the first time the app opens, and as a safe
// fallback whenever a saved value is missing or broken.
export const DEFAULT_SETTINGS = Object.freeze({
  focusMin: 25,
  shortMin: 5,
  longMin: 15,
  longBreakInterval: 4, // a long break comes after this many focus sessions
  sound: true,
  tick: false,
  volume: 60, // 0–100
  notifications: true,
});
