// App: the conductor. It holds the current state, reacts to clicks
// and tells the other modules what to do. The logic itself lives elsewhere:
// timer.js does the maths, ui.js draws the page.
import * as T from './timer.js';
import { DEFAULT_SETTINGS } from './settings.js';
import { renderTimer, celebrate } from './ui.js';

const $ = (id) => document.getElementById(id);

const settings = { ...DEFAULT_SETTINGS };
let timer = T.createTimer(settings);
let tickInterval = null;
let endTimeout = null;

/** Every state change goes through here, so scheduling and drawing never get out of sync. */
function setTimer(next) {
  timer = next;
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
  if (T.isFinished(timer, now)) completeSession();
  else render(now);
}

function completeSession() {
  setTimer(T.advance(timer, settings, { completed: true }));
  celebrate();
}

// --- User actions --------------------------------------------------------

function toggleStart() {
  const now = Date.now();
  setTimer(timer.status === 'running' ? T.pause(timer, now) : T.start(timer, now));
}

function resetTimer() {
  setTimer(T.reset(timer, settings));
}

function skip() {
  setTimer(T.advance(timer, settings, { completed: false }));
}

function switchMode(mode) {
  if (mode !== timer.mode) setTimer(T.switchMode(timer, mode, settings));
}

$('start-btn').addEventListener('click', toggleStart);
$('reset-btn').addEventListener('click', resetTimer);
$('skip-btn').addEventListener('click', skip);
for (const btn of document.querySelectorAll('.mode-btn')) {
  btn.addEventListener('click', () => switchMode(btn.dataset.mode));
}

// Coming back to the tab? Update right away instead of waiting for the next tick.
document.addEventListener('visibilitychange', () => {
  if (!document.hidden) tick();
});

render();
