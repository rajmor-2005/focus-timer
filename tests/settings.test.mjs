// Tests for settings validation: whatever is in storage (or typed in the form),
// the app must end up with sensible settings.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { sanitizeSettings, DEFAULT_SETTINGS } from '../js/settings.js';

test('missing or broken settings fall back to the defaults', () => {
  assert.deepEqual(sanitizeSettings(null), DEFAULT_SETTINGS);
  assert.deepEqual(sanitizeSettings(undefined), DEFAULT_SETTINGS);
  assert.deepEqual(sanitizeSettings('{broken'), DEFAULT_SETTINGS);
  assert.deepEqual(sanitizeSettings(42), DEFAULT_SETTINGS);
});

test('valid values are kept', () => {
  const custom = { ...DEFAULT_SETTINGS, focusMin: 50, shortMin: 10, autoStartBreaks: true, volume: 30, theme: 'system' };
  assert.deepEqual(sanitizeSettings(custom), custom);
});

test('numbers are clamped into range and rounded', () => {
  const s = sanitizeSettings({ focusMin: 0, shortMin: 999, longMin: 14.6, longBreakInterval: 1, volume: -20 });
  assert.equal(s.focusMin, 1);
  assert.equal(s.shortMin, 60);
  assert.equal(s.longMin, 15);
  assert.equal(s.longBreakInterval, 2);
  assert.equal(s.volume, 0);
});

test('form values arrive as strings and are converted', () => {
  const s = sanitizeSettings({ focusMin: '45', volume: '80' });
  assert.equal(s.focusMin, 45);
  assert.equal(s.volume, 80);
});

test('empty or non-numeric values keep the default', () => {
  const s = sanitizeSettings({ focusMin: '', shortMin: 'abc', longMin: null, volume: true, longBreakInterval: NaN });
  assert.equal(s.focusMin, DEFAULT_SETTINGS.focusMin);
  assert.equal(s.shortMin, DEFAULT_SETTINGS.shortMin);
  assert.equal(s.longMin, DEFAULT_SETTINGS.longMin);
  assert.equal(s.volume, DEFAULT_SETTINGS.volume);
  assert.equal(s.longBreakInterval, DEFAULT_SETTINGS.longBreakInterval);
});

test('switches must be real booleans, theme must be a known word', () => {
  const s = sanitizeSettings({ sound: 'false', notifications: 0, theme: 'neon' });
  assert.equal(s.sound, DEFAULT_SETTINGS.sound);
  assert.equal(s.notifications, DEFAULT_SETTINGS.notifications);
  assert.equal(s.theme, DEFAULT_SETTINGS.theme);
});

test('unknown keys are dropped', () => {
  const s = sanitizeSettings({ hacker: true, focusMin: 30 });
  assert.equal('hacker' in s, false);
  assert.equal(s.focusMin, 30);
});
