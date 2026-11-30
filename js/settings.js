// Settings: the user's preferences, the defaults, and the settings form.

// The defaults are used the first time the app opens, and as a safe
// fallback whenever a saved value is missing or broken.
export const DEFAULT_SETTINGS = Object.freeze({
  focusMin: 25,
  shortMin: 5,
  longMin: 15,
  longBreakInterval: 4, // a long break comes after this many focus sessions
  autoStartBreaks: false,
  autoStartFocus: false,
  sound: true,
  tick: false,
  volume: 60, // 0–100
  notifications: true,
  theme: 'dark', // 'dark' | 'light' | 'system' (follow the device)
});

// Settings that must be one of a fixed list of words.
const CHOICES = {
  theme: ['dark', 'light', 'system'],
};

// Allowed range for each number. Anything outside is pulled back inside.
const NUMBER_LIMITS = {
  focusMin: [1, 120],
  shortMin: [1, 60],
  longMin: [1, 60],
  longBreakInterval: [2, 10],
  volume: [0, 100],
};

/**
 * Turn anything (saved JSON, form values, garbage) into valid settings.
 * Unknown keys are dropped; missing or invalid ones get their default.
 * Never trust stored data: it might be from an old version or edited by hand.
 */
export function sanitizeSettings(raw) {
  const clean = { ...DEFAULT_SETTINGS };
  if (!raw || typeof raw !== 'object') return clean;

  for (const [key, fallback] of Object.entries(DEFAULT_SETTINGS)) {
    const value = raw[key];
    if (key in NUMBER_LIMITS) {
      const isNumberLike = typeof value === 'number' || (typeof value === 'string' && value.trim() !== '');
      const number = Number(value);
      if (isNumberLike && Number.isFinite(number)) {
        const [min, max] = NUMBER_LIMITS[key];
        clean[key] = Math.min(max, Math.max(min, Math.round(number)));
      }
    } else if (key in CHOICES) {
      if (CHOICES[key].includes(value)) clean[key] = value;
    } else if (typeof fallback === 'boolean' && typeof value === 'boolean') {
      clean[key] = value;
    }
  }
  return clean;
}

// --- The settings form (only runs in the browser) ---------------------------
// Every form field's `name` matches a settings key, e.g. name="focusMin".

export function fillForm(form, settings) {
  for (const [key, value] of Object.entries(settings)) {
    const field = form.elements[key];
    if (!field) continue;
    if (field.type === 'checkbox') field.checked = value;
    else field.value = String(value);
  }
}

export function readForm(form, current) {
  const values = {};
  for (const key of Object.keys(DEFAULT_SETTINGS)) {
    const field = form.elements[key];
    if (field) values[key] = field.type === 'checkbox' ? field.checked : field.value;
  }
  return sanitizeSettings({ ...current, ...values });
}
