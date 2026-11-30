// Tests for storage.js. Node has no localStorage, so each test installs a small
// fake one, including fakes that throw like a browser with storage blocked or full.
import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { load, save } from '../js/storage.js';

function installStorage(storage) {
  Object.defineProperty(globalThis, 'localStorage', { value: storage, configurable: true, writable: true });
}

function memoryStorage() {
  const data = new Map();
  return {
    data,
    getItem: (key) => (data.has(key) ? data.get(key) : null),
    setItem: (key, value) => data.set(key, String(value)),
  };
}

beforeEach(() => installStorage(memoryStorage()));

test('save then load gives the value back', () => {
  save('settings', { focusMin: 30 });
  assert.deepEqual(load('settings', null), { focusMin: 30 });
});

test('keys are prefixed so they cannot clash with other apps on the same site', () => {
  save('task', 'Write report');
  assert.equal(localStorage.data.get('focus-timer:task'), '"Write report"');
});

test('a missing key returns the fallback', () => {
  assert.equal(load('nothing-here', 'fallback'), 'fallback');
});

test('corrupted JSON returns the fallback instead of crashing', () => {
  localStorage.setItem('focus-timer:stats', '{not json');
  assert.equal(load('stats', 'fallback'), 'fallback');
});

test('blocked storage (every call throws) never crashes the app', () => {
  const blocked = () => { throw new Error('SecurityError: storage is disabled'); };
  installStorage({ getItem: blocked, setItem: blocked });
  assert.equal(load('settings', 'fallback'), 'fallback');
  assert.doesNotThrow(() => save('settings', { a: 1 }));
});

test('no localStorage at all (e.g. some embedded browsers) is handled too', () => {
  installStorage(undefined);
  assert.equal(load('settings', 'fallback'), 'fallback');
  assert.doesNotThrow(() => save('settings', { a: 1 }));
});
