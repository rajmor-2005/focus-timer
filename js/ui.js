// UI: the only module that reads or writes the page for the timer.
// app.js decides WHAT to show; this file decides HOW it appears.
import { formatTime } from './timer.js';

export const MODE_LABELS = { focus: 'Focus', short: 'Short break', long: 'Long break' };

const root = document.documentElement;
const els = {
  time: document.getElementById('time'),
  status: document.getElementById('status'),
  startBtn: document.getElementById('start-btn'),
  modeButtons: document.querySelectorAll('.mode-btn'),
};

// render() runs 4 times a second, so we only touch the page when something
// actually changed. Writing identical values would still make the browser do work.
function setText(el, text) {
  if (el.textContent !== text) el.textContent = text;
}

function setData(key, value) {
  if (root.dataset[key] !== value) root.dataset[key] = value;
}

function statusText(timer) {
  if (timer.status === 'paused') return 'Paused';
  if (timer.status === 'idle') return 'Ready';
  return timer.mode === 'focus' ? 'Stay focused' : 'Take a breather';
}

/** Draw the timer. The data-* attributes on <html> let CSS restyle per mode and status. */
export function renderTimer(timer, remainingMs) {
  setData('mode', timer.mode);
  setData('status', timer.status);
  setText(els.time, formatTime(remainingMs));
  setText(els.status, statusText(timer));
  setText(els.startBtn, { idle: 'Start', running: 'Pause', paused: 'Resume' }[timer.status]);
  for (const btn of els.modeButtons) {
    const pressed = String(btn.dataset.mode === timer.mode);
    if (btn.getAttribute('aria-pressed') !== pressed) btn.setAttribute('aria-pressed', pressed);
  }
}
