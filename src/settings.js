export const SETTINGS_KEY = 'echo-shift-settings-v1';

export const ACTIONS = [
  { id: 'up', label: 'Move Up', category: 'movement' },
  { id: 'down', label: 'Move Down', category: 'movement' },
  { id: 'left', label: 'Move Left', category: 'movement' },
  { id: 'right', label: 'Move Right', category: 'movement' },
  { id: 'record', label: 'Record Echo', category: 'action' },
  { id: 'replay', label: 'Replay Echo', category: 'action' },
  { id: 'restart', label: 'Restart Level', category: 'action' },
  { id: 'pause', label: 'Pause Game', category: 'action' },
];

const MOVEMENT_ACTIONS = ['up', 'down', 'left', 'right'];
const LAYOUTS = ['qwerty', 'azerty', 'custom'];
const BASE_BINDINGS = {
  up: 'w',
  down: 's',
  left: 'a',
  right: 'd',
  record: 'r',
  replay: 'e',
  restart: 'Backspace',
  pause: 'Escape',
};

export function normalizeKey(key) {
  if (typeof key !== 'string' || !key) return '';
  if (key === ' ') return 'Space';
  if (key.length === 1) return key.toLocaleLowerCase('en-US');
  if (key === 'Esc') return 'Escape';
  return key;
}

export function formatKey(key) {
  if (key === ' ') return 'SPACE';
  if (key === 'Space') return 'SPACE';
  if (key === 'Escape') return 'ESC';
  if (key === 'Backspace') return 'BACKSPACE';
  if (key.startsWith('Arrow')) return key.slice(5).toUpperCase();
  return key.length === 1 ? key.toUpperCase() : key.toUpperCase();
}

export function createDefaultSettings(layout = 'qwerty') {
  const settings = {
    layout: LAYOUTS.includes(layout) ? layout : 'qwerty',
    bindings: { ...BASE_BINDINGS },
    soundEnabled: true,
    volume: 0.5,
  };
  if (settings.layout === 'azerty') {
    settings.bindings.up = 'z';
    settings.bindings.left = 'q';
  }
  return settings;
}

function isValidBindingSet(bindings) {
  const values = ACTIONS.map(({ id }) => normalizeKey(bindings[id]));
  return values.every(Boolean) && new Set(values).size === values.length;
}

export function loadSettings(storage = globalThis.localStorage) {
  const fallback = createDefaultSettings();
  try {
    const saved = JSON.parse(storage?.getItem(SETTINGS_KEY) || 'null');
    if (!saved || typeof saved !== 'object') return fallback;
    const layout = LAYOUTS.includes(saved.layout) ? saved.layout : 'qwerty';
    const bindings = { ...fallback.bindings };
    if (saved.bindings && typeof saved.bindings === 'object') {
      for (const { id } of ACTIONS) {
        if (typeof saved.bindings[id] === 'string') bindings[id] = normalizeKey(saved.bindings[id]);
      }
    }

    if (layout === 'qwerty') {
      bindings.up = 'w';
      bindings.down = 's';
      bindings.left = 'a';
      bindings.right = 'd';
    } else if (layout === 'azerty') {
      bindings.up = 'z';
      bindings.down = 's';
      bindings.left = 'q';
      bindings.right = 'd';
    }

    const settings = {
      layout,
      bindings,
      soundEnabled: typeof saved.soundEnabled === 'boolean' ? saved.soundEnabled : true,
      volume: Number.isFinite(saved.volume) ? Math.min(1, Math.max(0, saved.volume)) : 0.5,
    };
    return isValidBindingSet(settings.bindings) ? settings : fallback;
  } catch {
    return fallback;
  }
}

export function saveSettings(settings, storage = globalThis.localStorage) {
  try {
    storage?.setItem(SETTINGS_KEY, JSON.stringify(settings));
  } catch (error) {
    console.error('Unable to save Echo Shift settings.', error);
  }
}

export function selectLayout(settings, layout) {
  if (!LAYOUTS.includes(layout)) return settings;
  const next = {
    ...settings,
    layout,
    bindings: { ...settings.bindings },
  };
  if (layout !== 'custom') {
    const preset = createDefaultSettings(layout).bindings;
    for (const action of MOVEMENT_ACTIONS) next.bindings[action] = preset[action];
  }
  return next;
}

export function assignKey(settings, action, key) {
  const normalized = normalizeKey(key);
  if (!ACTIONS.some(({ id }) => id === action) || !normalized) {
    return { settings, conflict: null, assigned: false };
  }
  const conflict = ACTIONS.find(({ id }) => id !== action && settings.bindings[id] === normalized);
  if (conflict) return { settings, conflict: conflict.id, assigned: false };

  const next = selectLayout({
    ...settings,
    bindings: { ...settings.bindings, [action]: normalized },
  }, 'custom');
  return { settings: next, conflict: null, assigned: true };
}

export function reassignConflictingKey(settings, action, key, conflictingAction) {
  const normalized = normalizeKey(key);
  const currentConflict = ACTIONS.find(({ id }) => id !== action && settings.bindings[id] === normalized);
  if (!currentConflict || currentConflict.id !== conflictingAction || !settings.bindings[action]) return settings;

  const bindings = { ...settings.bindings };
  const previousKey = bindings[action];
  bindings[action] = normalized;
  bindings[conflictingAction] = previousKey;
  return selectLayout({ ...settings, bindings }, 'custom');
}

export function isMovementKeyDown(heldKeys, settings, action, arrowKeys) {
  return heldKeys.has(settings.bindings[action]) || arrowKeys.some((key) => heldKeys.has(key));
}
