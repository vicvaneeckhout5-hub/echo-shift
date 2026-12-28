import test from 'node:test';
import assert from 'node:assert/strict';
import {
  assignKey,
  createDefaultSettings,
  isMovementKeyDown,
  loadSettings,
  normalizeKey,
  reassignConflictingKey,
  saveSettings,
  selectLayout,
  SETTINGS_KEY,
} from '../src/settings.js';

function memoryStorage(initial = {}) {
  const values = new Map(Object.entries(initial));
  return {
    getItem: (key) => values.get(key) ?? null,
    setItem: (key, value) => values.set(key, value),
  };
}

test('QWERTY and AZERTY presets use the intended movement keys', () => {
  const qwerty = createDefaultSettings('qwerty');
  const azerty = selectLayout(qwerty, 'azerty');
  assert.deepEqual(
    [qwerty.bindings.up, qwerty.bindings.left, qwerty.bindings.down, qwerty.bindings.right],
    ['w', 'a', 's', 'd'],
  );
  assert.deepEqual(
    [azerty.bindings.up, azerty.bindings.left, azerty.bindings.down, azerty.bindings.right],
    ['z', 'q', 's', 'd'],
  );
  assert.equal(azerty.bindings.record, 'r');
});

test('character keys normalize case and movement keeps arrow alternatives', () => {
  const settings = createDefaultSettings('azerty');
  assert.equal(normalizeKey('Z'), 'z');
  assert.equal(isMovementKeyDown(new Set(['z']), settings, 'up', ['ArrowUp']), true);
  assert.equal(isMovementKeyDown(new Set(['ArrowUp']), settings, 'up', ['ArrowUp']), true);
  assert.equal(isMovementKeyDown(new Set(['w']), settings, 'up', ['ArrowUp']), false);
});

test('custom key bindings save and reload without changing the level save key', () => {
  const storage = memoryStorage({ 'echo-shift-save-v1': '{"unlocked":3,"completed":[0,1,2]}' });
  let settings = createDefaultSettings();
  const result = assignKey(settings, 'up', 'i');
  assert.equal(result.assigned, true);
  settings = result.settings;
  saveSettings(settings, storage);
  const loaded = loadSettings(storage);
  assert.equal(loaded.layout, 'custom');
  assert.equal(loaded.bindings.up, 'i');
  assert.deepEqual(JSON.parse(storage.getItem('echo-shift-save-v1')), {
    unlocked: 3,
    completed: [0, 1, 2],
  });
  assert.ok(storage.getItem(SETTINGS_KEY));
});

test('conflicting bindings require confirmation and swap atomically', () => {
  const settings = createDefaultSettings();
  const result = assignKey(settings, 'left', 'w');
  assert.equal(result.assigned, false);
  assert.equal(result.conflict, 'up');
  const swapped = reassignConflictingKey(settings, 'left', 'w', 'up');
  assert.equal(swapped.bindings.left, 'w');
  assert.equal(swapped.bindings.up, 'a');
  assert.equal(new Set(Object.values(swapped.bindings)).size, 8);
});

test('invalid saved bindings fall back safely, preserving usable defaults', () => {
  const storage = memoryStorage({
    [SETTINGS_KEY]: JSON.stringify({
      layout: 'custom',
      bindings: { up: 'x', down: 'x' },
    }),
  });
  const settings = loadSettings(storage);
  assert.equal(settings.layout, 'qwerty');
  assert.equal(settings.bindings.up, 'w');
  assert.equal(settings.bindings.down, 's');
});
