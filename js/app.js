// App: the conductor. It holds the current state, reacts to clicks and keys,
// and tells the other modules what to do. The logic itself lives elsewhere:
// timer.js does the maths, ui.js draws the page, audio.js makes sounds.
import * as T from './timer.js';
import { DEFAULT_SETTINGS } from './settings.js';
import { renderTimer, renderSound, celebrate, announce, closeOnBackdropClick, MODE_LABELS } from './ui.js';
import { unlockAudio, playChime, playTick } from './audio.js';
import { requestNotificationPermission, showNotification } from './notifications.js';

const $ = (id) => document.getElementById(id);

let settings = { ...DEFAULT_SETTINGS };
let timer = T.createTimer(settings);
let tickInterval = null;
let endTimeout = null;
let lastSecond = null;          // for the optional tick sound
let askedForNotifications = false;

/** Every state change goes through here, so scheduling and drawing never get out of sync. */
function setTimer(next) {
  timer = next;
  lastSecond = null;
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

function completeSession() {
  const finishedMode = timer.mode;
  setTimer(T.advance(timer, settings, { completed: true }));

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
  // Ask for notifications politely: only the first time you press Start, not on page load.
  if (settings.notifications && !askedForNotifications) {
    askedForNotifications = true;
    requestNotificationPermission();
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

function toggleSound() {
  settings = { ...settings, sound: !settings.sound };
  if (settings.sound) unlockAudio();
  renderSound(settings);
}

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

// Enter or Esc in the task box hands the keyboard back to the shortcuts.
$('task-input').addEventListener('keydown', (event) => {
  if (event.key === 'Enter' || event.key === 'Escape') event.currentTarget.blur();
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

  const action = SHORTCUTS[event.key.toLowerCase()];
  if (!action) return;
  // Space on a focused button already "clicks" it. Don't do it twice.
  if (event.key === ' ' && event.target.closest('button')) return;
  event.preventDefault(); // e.g. stop Space from scrolling the page
  unlockAudio();
  action();
});

// Coming back to the tab? Update right away instead of waiting for the next tick.
document.addEventListener('visibilitychange', () => {
  if (!document.hidden) tick();
});

renderSound(settings);
render();
