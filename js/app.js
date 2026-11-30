// App: the conductor. It holds the current state, reacts to clicks and keys,
// and tells the other modules what to do. The logic itself lives elsewhere:
// timer.js does the maths, ui.js draws the page, audio.js makes sounds,
// storage.js remembers things between visits.
import * as T from './timer.js';
import { sanitizeSettings, fillForm, readForm } from './settings.js';
import { load, save } from './storage.js';
import { sanitizeStats, recordFocusSession, getDay, lastDays, toMinutes } from './stats.js';
import {
  renderTimer, renderSound, renderToday, renderWeek, celebrate, announce, closeOnBackdropClick,
  applyTheme, onSystemThemeChange, MODE_LABELS,
} from './ui.js';
import { unlockAudio, playChime, playTick } from './audio.js';
import { notificationPermission, requestNotificationPermission, showNotification } from './notifications.js';

const $ = (id) => document.getElementById(id);

// --- State (restored from the last visit when possible) --------------------

let settings = sanitizeSettings(load('settings', null));
let timer = T.sanitizeTimer(load('timer', null)) ?? T.createTimer(settings);
// A timer that hasn't started yet should use the current durations.
if (timer.status === 'idle') timer = T.reset(timer, settings);
let stats = sanitizeStats(load('stats', null));

let tickInterval = null;
let endTimeout = null;
let lastSecond = null; // for the optional tick sound

/** Every state change goes through here, so saving, scheduling and drawing never get out of sync. */
function setTimer(next) {
  timer = next;
  lastSecond = null;
  save('timer', timer);
  schedule();
  render();
}

function render(now = Date.now()) {
  renderTimer(timer, now, settings);
}

// While running, we refresh the screen 4 times a second. That's only for display:
// the real time always comes from endsAt - now, so a late refresh can't cause drift.
// Background tabs may slow setInterval down to once a minute, so we also set one
// setTimeout for the exact end moment. Browsers delay a single timeout much less.
function schedule() {
  clearInterval(tickInterval);
  clearTimeout(endTimeout);
  if (timer.status !== 'running') return;
  tickInterval = setInterval(tick, 250);
  endTimeout = setTimeout(tick, T.getRemaining(timer, Date.now()) + 50);
}

function tick() {
  const now = Date.now();
  if (T.isFinished(timer, now)) return completeSession();

  const second = Math.ceil(T.getRemaining(timer, now) / 1000);
  if (settings.sound && settings.tick && !document.hidden && lastSecond !== null && second !== lastSecond) {
    playTick(settings.volume);
  }
  lastSecond = second;
  render(now);
}

function completionMessage(finishedMode, next) {
  const minutes = Math.round(next.durationMs / 60_000);
  if (finishedMode !== 'focus') {
    return { title: 'Break is over', body: `Ready to focus? ${minutes} minutes on the clock.` };
  }
  const task = $('task-input').value.trim();
  return {
    title: 'Focus session complete',
    body: `${task ? `Nice work on “${task}”. ` : ''}Time for a ${MODE_LABELS[next.mode].toLowerCase()} (${minutes} min).`,
  };
}

/**
 * A session reached 00:00.
 * quiet = true when it finished while the page was closed: we still move on,
 * but we don't chime or auto-start for something that happened a while ago.
 */
function completeSession({ quiet = false } = {}) {
  const finishedMode = timer.mode;
  if (finishedMode === 'focus') {
    // Credit the day the session actually ended (endsAt), even if we only notice later.
    stats = recordFocusSession(stats, timer.endsAt, timer.durationMs);
    save('stats', stats);
    renderStats();
  }
  const next = T.advance(timer, settings, { completed: true });
  const autoStart = next.mode === 'focus' ? settings.autoStartFocus : settings.autoStartBreaks;
  setTimer(autoStart && !quiet ? T.start(next, Date.now()) : next);
  if (quiet) return;

  const { title, body } = completionMessage(finishedMode, timer);
  celebrate();
  if (settings.sound) playChime(settings.volume);
  if (settings.notifications) showNotification(title, body);
  announce(`${title}. ${body}`);
}

function announceMode() {
  announce(`${MODE_LABELS[timer.mode]}, ${Math.round(timer.durationMs / 60_000)} minutes.`);
}

// --- User actions --------------------------------------------------------

function toggleStart() {
  unlockAudio(); // a click is our chance to get permission to play sound later
  // Ask for notifications politely: only the first time you ever press Start, not on page load.
  if (settings.notifications && !load('askedNotifications', false)) {
    save('askedNotifications', true);
    requestNotificationPermission().then(renderNotificationHint);
  }
  const now = Date.now();
  setTimer(timer.status === 'running' ? T.pause(timer, now) : T.start(timer, now));
}

function resetTimer() {
  setTimer(T.reset(timer, settings));
}

function skip() {
  setTimer(T.advance(timer, settings, { completed: false }));
  announceMode();
}

function switchMode(mode) {
  if (mode === timer.mode) return;
  setTimer(T.switchMode(timer, mode, settings));
  announceMode();
}

function applySettings(next) {
  const turnedOnNotifications = next.notifications && !settings.notifications;
  settings = next;
  save('settings', settings);

  // A running or paused session keeps its length (no sudden jumps);
  // an idle one picks up new durations right away.
  if (timer.status === 'idle') setTimer(T.reset(timer, settings));
  else render();

  renderSound(settings);
  applyTheme(settings.theme);
  if (settings.sound) unlockAudio();
  // Switching notifications on is a clear "yes", so it's a polite moment to ask.
  if (turnedOnNotifications) requestNotificationPermission().then(renderNotificationHint);
  renderNotificationHint();
}

function toggleSound() {
  applySettings({ ...settings, sound: !settings.sound });
}

// --- Stats ---------------------------------------------------------------

const statsDialog = $('stats-dialog');

// "Today" is worked out from the clock every time we draw, so after midnight
// the numbers reset by themselves; nothing needs to be cleared.
function renderStats() {
  const now = Date.now();
  const today = getDay(stats, now);
  renderToday(today.sessions, toMinutes(today.focusMs));
  if (statsDialog.open) {
    const days = lastDays(stats, now).map((day) => ({ ...day, minutes: toMinutes(day.focusMs) }));
    renderWeek(days, toMinutes(days.reduce((sum, day) => sum + day.focusMs, 0)));
  }
}

$('stats-btn').addEventListener('click', () => {
  statsDialog.showModal();
  renderStats();
});
closeOnBackdropClick(statsDialog);

// --- Settings panel ------------------------------------------------------

const settingsDialog = $('settings-dialog');
const settingsForm = $('settings-form');

function renderVolume() {
  $('volume-output').value = `${settingsForm.elements.volume.value}%`;
}

function renderNotificationHint() {
  const hint = $('notify-hint');
  const permission = notificationPermission();
  hint.hidden = !settings.notifications || (permission !== 'denied' && permission !== 'unsupported');
  hint.textContent = permission === 'unsupported'
    ? 'This browser doesn’t support notifications.'
    : 'Notifications are blocked. You can allow them in your browser’s site settings.';
}

function openSettings() {
  fillForm(settingsForm, settings);
  renderVolume();
  renderNotificationHint();
  settingsDialog.showModal();
}

function saveSettingsForm() {
  applySettings(readForm(settingsForm, settings));
  fillForm(settingsForm, settings); // show the cleaned-up values (e.g. 0 → 1)
  renderVolume();
}

// "change" fires when a field is committed (blur, Enter, toggle, slider released).
settingsForm.addEventListener('change', saveSettingsForm);
settingsForm.addEventListener('input', renderVolume);
settingsDialog.addEventListener('close', saveSettingsForm);
closeOnBackdropClick(settingsDialog);
$('settings-btn').addEventListener('click', openSettings);

// --- Wiring --------------------------------------------------------------

$('start-btn').addEventListener('click', toggleStart);
$('reset-btn').addEventListener('click', resetTimer);
$('skip-btn').addEventListener('click', skip);
$('mute-btn').addEventListener('click', toggleSound);
for (const btn of document.querySelectorAll('.mode-btn')) {
  btn.addEventListener('click', () => switchMode(btn.dataset.mode));
}

const shortcutsDialog = $('shortcuts-dialog');
closeOnBackdropClick(shortcutsDialog);
$('help-btn').addEventListener('click', () => shortcutsDialog.showModal());

const taskInput = $('task-input');
const savedTask = load('task', '');
taskInput.value = typeof savedTask === 'string' ? savedTask : '';
taskInput.addEventListener('input', () => save('task', taskInput.value));
// Enter or Esc in the task box hands the keyboard back to the shortcuts.
taskInput.addEventListener('keydown', (event) => {
  if (event.key === 'Enter' || event.key === 'Escape') taskInput.blur();
});

// Remember which button got focus from a mouse/touch press, so Space can tell
// "keyboard user pressing this button" apart from "mouse user who just clicked it".
let pointerFocusedButton = null;
document.addEventListener('pointerdown', (event) => {
  pointerFocusedButton = event.target.closest('button');
});
document.addEventListener('focusin', (event) => {
  if (event.target !== pointerFocusedButton) pointerFocusedButton = null;
});

const SHORTCUTS = {
  ' ': toggleStart,
  r: resetTimer,
  s: skip,
  1: () => switchMode('focus'),
  2: () => switchMode('short'),
  3: () => switchMode('long'),
  '?': () => shortcutsDialog.showModal(),
};

document.addEventListener('keydown', (event) => {
  // Leave browser shortcuts (Ctrl+R, Cmd+S…) alone, and ignore a held-down key.
  if (event.ctrlKey || event.metaKey || event.altKey || event.repeat) return;
  // An open dialog handles its own keys; Esc closes it natively.
  if (document.querySelector('dialog[open]')) return;
  // Typing in a text box should type, not trigger shortcuts.
  if (event.target.closest('input, textarea, select, [contenteditable]')) return;

  const key = event.key.toLowerCase();
  if (!Object.hasOwn(SHORTCUTS, key)) return;
  // If you Tabbed to a button, Space presses THAT button (standard keyboard behaviour).
  // After a mouse click the button keeps focus invisibly; then Space should still mean start/pause.
  if (key === ' ' && event.target.closest('button')) {
    if (event.target !== pointerFocusedButton) return;
    // Drop the leftover focus, or the browser would also "press" that button when Space is released.
    event.target.blur();
  }
  event.preventDefault(); // e.g. stop Space from scrolling the page
  unlockAudio();
  SHORTCUTS[key]();
});

// Browsers only allow sound after an interaction. After a refresh with a
// running timer, the first click anywhere re-enables the end chime.
document.addEventListener('pointerdown', unlockAudio);

// Coming back to the tab? Update right away instead of waiting for the next tick.
document.addEventListener('visibilitychange', () => {
  if (document.hidden) return;
  tick();
  renderStats(); // maybe it's a new day now
});

// Midnight rollover while the page sits open: re-check "today" every minute.
setInterval(renderStats, 60_000);

onSystemThemeChange(() => applyTheme(settings.theme));

// Offline support + "install as an app". Service workers need a real web
// address (https or localhost), so we skip this when opened as a file.
// Registering after "load" keeps it from slowing down the first visit.
if ('serviceWorker' in navigator && location.protocol !== 'file:') {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('sw.js').catch(() => {
      // No offline mode this time; the app itself still works.
    });
  });
}

// --- Start up ------------------------------------------------------------

applyTheme(settings.theme);
renderSound(settings);
renderStats();
fillForm(settingsForm, settings); // the form always mirrors the settings, so closing it can never save blanks
if (T.isFinished(timer, Date.now())) {
  completeSession({ quiet: true }); // it ended while the page was closed
} else {
  schedule(); // resume a running timer after a refresh
  render();
}
