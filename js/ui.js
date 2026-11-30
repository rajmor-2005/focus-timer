// UI: the only module that reads or writes the page for the timer.
// app.js decides WHAT to show; this file decides HOW it appears.
import { formatTime, getRemaining, getProgress } from './timer.js';

export const MODE_LABELS = { focus: 'Focus', short: 'Short break', long: 'Long break' };

// Length of the ring's circle (2πr with r = 54 in the SVG). Setting
// stroke-dasharray to this makes one dash as long as the whole circle;
// sliding it with stroke-dashoffset reveals the ring bit by bit.
const RING_LENGTH = 2 * Math.PI * 54;
const APP_TITLE = document.title;

const root = document.documentElement;
const els = {
  timer: document.getElementById('timer'),
  readout: document.getElementById('readout'),
  time: document.getElementById('time'),
  status: document.getElementById('status'),
  ring: document.getElementById('ring-progress'),
  dots: document.getElementById('dots'),
  startBtn: document.getElementById('start-btn'),
  modeButtons: document.querySelectorAll('.mode-btn'),
  muteBtn: document.getElementById('mute-btn'),
  announcer: document.getElementById('announcer'),
  today: document.getElementById('today'),
  todayMin: document.getElementById('stat-today-min'),
  todaySessions: document.getElementById('stat-today-sessions'),
  weekMin: document.getElementById('stat-week-min'),
  chart: document.getElementById('week-chart'),
  chartEmpty: document.getElementById('chart-empty'),
};

const themeColorMeta = document.querySelector('meta[name="theme-color"]');
const systemPrefersLight = window.matchMedia('(prefers-color-scheme: light)');

let lastMode = null;
let lastRingOffset = null;

// render() runs 4 times a second, so we only touch the page when something
// actually changed. Writing identical values would still make the browser do work.
function setText(el, text) {
  if (el.textContent !== text) el.textContent = text;
}

function setData(key, value) {
  if (root.dataset[key] !== value) root.dataset[key] = value;
}

function setAttr(el, name, value) {
  if (el.getAttribute(name) !== value) el.setAttribute(name, value);
}

/** Replay a CSS animation: remove the class, force the browser to notice, add it back. */
function restartAnimation(el, className) {
  el.classList.remove(className);
  void el.offsetWidth; // reading layout "flushes" the removal
  el.classList.add(className);
}

function statusText(timer) {
  if (timer.status === 'paused') return 'Paused';
  if (timer.status === 'idle') return 'Ready';
  return timer.mode === 'focus' ? 'Stay focused' : 'Take a breather';
}

function renderDots(timer, interval) {
  if (els.dots.children.length !== interval) {
    els.dots.replaceChildren(...Array.from({ length: interval }, () => {
      const dot = document.createElement('span');
      dot.className = 'dot';
      return dot;
    }));
  }
  const done = Math.min(timer.cycleCount, interval);
  [...els.dots.children].forEach((dot, i) => {
    dot.classList.toggle('is-done', i < done);
    dot.classList.toggle('is-current', timer.mode === 'focus' && i === done);
  });
  setAttr(els.dots, 'aria-label', `${done} of ${interval} focus sessions done before the long break`);
}

/** Draw the timer. The data-* attributes on <html> let CSS restyle per mode and status. */
export function renderTimer(timer, now, settings) {
  const time = formatTime(getRemaining(timer, now));

  setData('mode', timer.mode);
  setData('status', timer.status);
  setText(els.time, time);
  setText(els.status, statusText(timer));
  setText(els.startBtn, { idle: 'Start', running: 'Pause', paused: 'Resume' }[timer.status]);
  for (const btn of els.modeButtons) setAttr(btn, 'aria-pressed', String(btn.dataset.mode === timer.mode));

  const offset = (RING_LENGTH * (1 - getProgress(timer, now))).toFixed(2);
  if (offset !== lastRingOffset) {
    els.ring.style.strokeDashoffset = offset;
    lastRingOffset = offset;
  }

  // The tab title shows the countdown, so you can see it from another tab.
  const title = timer.status === 'idle'
    ? APP_TITLE
    : `${timer.status === 'paused' ? '⏸ ' : ''}${time} · ${MODE_LABELS[timer.mode]}`;
  if (document.title !== title) document.title = title;

  renderDots(timer, settings.longBreakInterval);

  if (lastMode !== timer.mode) {
    // A soft fade-in of the numbers whenever the mode changes (not on first load).
    if (lastMode) restartAnimation(els.readout, 'is-entering');
    updateThemeColor();
    lastMode = timer.mode;
  }
}

/** Tint the phone's status bar / browser toolbar to match the current background. */
function updateThemeColor() {
  // --bg is a plain (unregistered) variable, so this gives the final color
  // straight away, not an in-between color from the fade.
  themeColorMeta.content = getComputedStyle(root).getPropertyValue('--bg').trim();
}

/** theme: 'dark' | 'light' | 'system'. "system" follows the device setting. */
export function applyTheme(theme) {
  const resolved = theme === 'system' ? (systemPrefersLight.matches ? 'light' : 'dark') : theme;
  setData('theme', resolved);
  updateThemeColor();
}

/** Run `callback` when the device switches between light and dark (e.g. at sunset). */
export function onSystemThemeChange(callback) {
  systemPrefersLight.addEventListener('change', callback);
}

/** A gentle "well done" pulse when a session finishes. */
export function celebrate() {
  restartAnimation(els.timer, 'is-celebrating');
}

/** The small line under the timer, and the numbers in the stats panel. */
export function renderToday(sessions, minutes) {
  setText(els.today, `Today · ${sessions} ${sessions === 1 ? 'session' : 'sessions'} · ${minutes} min focused`);
  setText(els.todayMin, String(minutes));
  setText(els.todaySessions, String(sessions));
}

/**
 * The 7-day bar chart. `days` is oldest first, so the last one is today.
 * Each bar's height is a CSS variable (--h, from 0 to 1) relative to the best day.
 */
export function renderWeek(days, totalMinutes) {
  setText(els.weekMin, String(totalMinutes));
  const best = Math.max(...days.map((day) => day.minutes));
  els.chartEmpty.hidden = best > 0;

  els.chart.replaceChildren(...days.map((day, i) => {
    const col = document.createElement('li');
    col.className = i === days.length - 1 ? 'chart-col is-today' : 'chart-col';
    col.style.setProperty('--h', best ? day.minutes / best : 0);
    col.style.setProperty('--i', i); // staggers the grow-in animation
    const shortName = day.date.toLocaleDateString(undefined, { weekday: 'short' });
    const fullName = day.date.toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' });
    col.innerHTML = `
      <span class="chart-value" aria-hidden="true">${day.minutes || ''}</span>
      <span class="chart-track" aria-hidden="true"><span class="chart-bar"></span></span>
      <span class="chart-day" aria-hidden="true">${shortName}</span>
      <span class="visually-hidden">${fullName}: ${day.minutes} minutes, ${day.sessions} ${day.sessions === 1 ? 'session' : 'sessions'}</span>`;
    return col;
  }));
}

export function renderSound(settings) {
  setAttr(els.muteBtn, 'aria-pressed', String(!settings.sound));
}

/** Say something to screen-reader users through the aria-live region. */
export function announce(message) {
  // Clearing first makes sure the same sentence is read again if it repeats.
  els.announcer.textContent = '';
  setTimeout(() => { els.announcer.textContent = message; }, 100);
}

/**
 * Close a <dialog> when you click the dimmed area around it.
 * Keyboard-triggered clicks report position (0, 0), so we only treat a click
 * as "outside" when it landed on the dialog element itself, not a child.
 */
export function closeOnBackdropClick(dialog) {
  dialog.addEventListener('click', (event) => {
    if (event.target.closest('[data-close]')) return dialog.close();
    if (event.target !== dialog) return;
    const box = dialog.getBoundingClientRect();
    const inside = event.clientX >= box.left && event.clientX <= box.right
      && event.clientY >= box.top && event.clientY <= box.bottom;
    if (!inside) dialog.close();
  });
}
