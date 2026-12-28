import Phaser from 'phaser';
import './style.css';
import {
  ACTIONS,
  assignKey,
  createDefaultSettings,
  formatKey,
  isMovementKeyDown,
  loadSettings,
  normalizeKey,
  reassignConflictingKey,
  saveSettings,
  selectLayout,
} from './settings.js';
import { LEVELS, WORLDS } from './levels.js';

const TILE = 48;
const WIDTH = 960;
const HEIGHT = 624;
const SAVE_KEY = 'echo-shift-save-v1';
const heldKeys = new Set();
let activeScene = null;
let pendingBinding = null;
const WORLD_STYLES = [
  { background: 0x07141d, floor: 0x101f2a, alternate: 0x132732, wall: 0x1d3946, accent: 0x62f4e2, gate: 0x3cd9ca },
  { background: 0x100b1f, floor: 0x1a1430, alternate: 0x211a39, wall: 0x3b2a57, accent: 0xc49aff, gate: 0xa579f5 },
  { background: 0x180b17, floor: 0x29121f, alternate: 0x321522, wall: 0x51202e, accent: 0xff6a86, gate: 0xff466e },
  { background: 0x081919, floor: 0x102724, alternate: 0x14302d, wall: 0x21443d, accent: 0x76f2c7, gate: 0x43d9b2 },
  { background: 0x171323, floor: 0x211d32, alternate: 0x29233c, wall: 0x403853, accent: 0xffdf8a, gate: 0xd4aaff },
];

const mobile = { up: false, down: false, left: false, right: false, record: false, replay: false };

const settingsPanel = document.querySelector('#settings-panel');
const bindingList = document.querySelector('#binding-list');
const bindingButtons = new Map();
for (const action of ACTIONS) {
  const row = document.createElement('div');
  row.className = 'binding-row';
  const label = document.createElement('span');
  label.textContent = action.label;
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'bind-key';
  button.dataset.action = action.id;
  button.addEventListener('click', () => activeScene?.beginBinding(action.id));
  row.append(label, button);
  bindingList.append(row);
  bindingButtons.set(action.id, button);
}

function syncSettingsPanel(scene) {
  for (const option of settingsPanel.querySelectorAll('[data-layout]')) {
    const active = option.dataset.layout === scene.settings.layout;
    option.classList.toggle('active', active);
    option.setAttribute('aria-pressed', String(active));
  }
  for (const { id } of ACTIONS) {
    const button = bindingButtons.get(id);
    const listening = scene.captureAction === id;
    button.textContent = listening ? 'PRESS KEY…' : formatKey(scene.settings.bindings[id]);
    button.classList.toggle('listening', listening);
    button.setAttribute('aria-label', `${ACTIONS.find((action) => action.id === id).label}: ${listening ? 'press a key' : formatKey(scene.settings.bindings[id])}`);
  }
  document.querySelector('#sound-enabled').checked = scene.settings.soundEnabled;
  const volume = document.querySelector('#sound-volume');
  volume.value = String(scene.settings.volume);
  document.querySelector('#sound-volume-value').value = `${Math.round(scene.settings.volume * 100)}%`;
  document.querySelector('#settings-back').textContent = scene.settingsReturnMode === 'paused' ? 'BACK TO PAUSE' : 'BACK TO MAIN MENU';
  document.querySelector('#cancel-binding').hidden = !scene.captureAction;
}

function setSettingsFeedback(message = '', type = '') {
  const feedback = document.querySelector('#settings-feedback');
  feedback.textContent = message;
  feedback.className = `settings-feedback${type ? ` ${type}` : ''}`;
}

function saveSceneSettings(scene, message = '') {
  saveSettings(scene.settings);
  syncSettingsPanel(scene);
  if (message) setSettingsFeedback(message, 'success');
}

document.querySelectorAll('[data-layout]').forEach((button) => {
  button.addEventListener('click', () => {
    if (!activeScene) return;
    pendingBinding = null;
    document.querySelector('#binding-confirm').hidden = true;
    activeScene.cancelBinding();
    const nextSettings = selectLayout(activeScene.settings, button.dataset.layout);
    if (new Set(Object.values(nextSettings.bindings)).size !== ACTIONS.length) {
      setSettingsFeedback('That preset conflicts with one of your action keys. Rebind the conflict first.', 'error');
      return;
    }
    activeScene.settings = nextSettings;
    saveSceneSettings(activeScene, `${button.dataset.layout.toUpperCase()} layout selected.`);
  });
});

document.querySelector('#reset-settings').addEventListener('click', () => {
  if (!activeScene) return;
  activeScene.cancelBinding();
  activeScene.settings = createDefaultSettings();
  pendingBinding = null;
  document.querySelector('#binding-confirm').hidden = true;
  saveSceneSettings(activeScene, 'Default QWERTY controls restored.');
});

document.querySelector('#settings-back').addEventListener('click', () => activeScene?.closeSettings());
document.querySelector('#cancel-binding').addEventListener('click', () => activeScene?.cancelBinding());
document.querySelector('#cancel-rebind').addEventListener('click', () => {
  pendingBinding = null;
  document.querySelector('#binding-confirm').hidden = true;
  setSettingsFeedback('Key change cancelled.');
});
document.querySelector('#confirm-rebind').addEventListener('click', () => {
  if (!activeScene || !pendingBinding) return;
  const { action, key, conflict } = pendingBinding;
  activeScene.settings = reassignConflictingKey(activeScene.settings, action, key, conflict);
  pendingBinding = null;
  document.querySelector('#binding-confirm').hidden = true;
  saveSceneSettings(activeScene, 'Keys swapped and saved.');
});
document.querySelector('#sound-enabled').addEventListener('change', (event) => {
  if (!activeScene) return;
  activeScene.settings.soundEnabled = event.target.checked;
  saveSceneSettings(activeScene, `Sound effects ${event.target.checked ? 'on' : 'off'}.`);
  if (event.target.checked) playUiTone(600, 0.07);
});
document.querySelector('#sound-volume').addEventListener('input', (event) => {
  if (!activeScene) return;
  activeScene.settings.volume = Number(event.target.value);
  saveSettings(activeScene.settings);
  document.querySelector('#sound-volume-value').value = `${Math.round(activeScene.settings.volume * 100)}%`;
});

function isEditableTarget(target) {
  return target instanceof Element && Boolean(target.closest('input, textarea, select, [contenteditable="true"]'));
}

window.addEventListener('keydown', (event) => {
  if (!activeScene || isEditableTarget(event.target)) return;
  const key = normalizeKey(event.key);
  if (activeScene.mode === 'settings' && activeScene.captureAction) {
    event.preventDefault();
    activeScene.captureBindingKey(key);
    return;
  }
  if (activeScene.mode === 'game' && (key.startsWith('Arrow') || key === 'Space')) event.preventDefault();
  heldKeys.add(key);
}, true);

window.addEventListener('keyup', (event) => {
  heldKeys.delete(normalizeKey(event.key));
}, true);

window.addEventListener('blur', () => heldKeys.clear());

function playUiTone(frequency, duration) {
  if (!activeScene?.settings.soundEnabled || activeScene.settings.volume <= 0) return;
  const AudioContextClass = window.AudioContext || window.webkitAudioContext;
  if (!AudioContextClass) return;
  const context = playUiTone.context || (playUiTone.context = new AudioContextClass());
  const oscillator = context.createOscillator();
  const gain = context.createGain();
  const now = context.currentTime;
  oscillator.type = 'sine';
  oscillator.frequency.setValueAtTime(frequency, now);
  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.exponentialRampToValueAtTime(Math.max(0.0001, activeScene.settings.volume * 0.035), now + 0.012);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
  oscillator.connect(gain);
  gain.connect(context.destination);
  oscillator.start(now);
  oscillator.stop(now + duration);
}

document.querySelectorAll('[data-control]').forEach((button) => {
  const control = button.dataset.control;
  const press = (event) => {
    event.preventDefault();
    if (control === 'replay') mobile.replay = true;
    else mobile[control] = true;
    button.setPointerCapture?.(event.pointerId);
  };
  const release = (event) => {
    event.preventDefault();
    if (control !== 'replay') mobile[control] = false;
  };
  button.addEventListener('pointerdown', press);
  button.addEventListener('pointerup', release);
  button.addEventListener('pointercancel', release);
  button.addEventListener('lostpointercapture', release);
});

function clearScene(scene) {
  scene.physics.world.colliders.destroy();
  scene.tweens.killAll();
  scene.children.removeAll(true);
}

function readProgress() {
  try {
    const saved = JSON.parse(localStorage.getItem(SAVE_KEY) || '{}');
    return {
      unlocked: Phaser.Math.Clamp(Number(saved.unlocked) || 0, 0, 29),
      completed: Array.isArray(saved.completed) ? saved.completed.filter((n) => Number.isInteger(n) && n >= 0 && n < LEVELS.length) : [],
      crystals: Array.isArray(saved.crystals) ? saved.crystals.filter((key) => typeof key === 'string') : [],
    };
  } catch {
    return { unlocked: 0, completed: [] };
  }
}

function saveProgress(progress) {
  localStorage.setItem(SAVE_KEY, JSON.stringify(progress));
}

class EchoScene extends Phaser.Scene {
  constructor() {
    super('EchoScene');
  }

  create(data = {}) {
    activeScene = this;
    this.settings = loadSettings();
    this.actionWasDown = Object.fromEntries(ACTIONS.map(({ id }) => [id, false]));
    this.mode = 'menu';
    this.progress = readProgress();

    if (Number.isInteger(data.level)) this.startLevel(data.level);
    else this.showMenu();
  }

  addText(x, y, text, size, color = '#eaf2ff', options = {}) {
    return this.add.text(x, y, text, {
      fontFamily: 'DM Mono, monospace',
      fontSize: `${size}px`,
      color,
      align: 'center',
      ...options,
    }).setOrigin(0.5);
  }

  makeButton(x, y, label, action, width = 270) {
    const plate = this.add.rectangle(x, y, width, 48, 0x142334, 0.96)
      .setStrokeStyle(1, 0x61d9c5, 0.75)
      .setInteractive({ useHandCursor: true });
    const text = this.addText(x, y, label, 14, '#a4f5e4', { fontStyle: 'bold' });
    plate.on('pointerover', () => plate.setFillStyle(0x1c3548, 1));
    plate.on('pointerout', () => plate.setFillStyle(0x142334, 0.96));
    const activate = () => {
      playUiTone(520, 0.075);
      action();
    };
    plate.on('pointerdown', activate);
    text.setInteractive();
    text.on('pointerdown', activate);
    plate.echoText = text;
    return plate;
  }

  showMenu() {
    this.mode = 'menu';
    this.settingsReturnMode = 'menu';
    settingsPanel.hidden = true;
    document.querySelector('.mobile-controls').classList.remove('visible');
    heldKeys.clear();
    clearScene(this);
    this.cameras.main.setBackgroundColor('#0a101d');
    this.add.rectangle(WIDTH / 2, HEIGHT / 2, WIDTH, HEIGHT, 0x0a101d);
    const grid = this.add.graphics();
    grid.lineStyle(1, 0x26374a, 0.36);
    for (let x = 0; x <= WIDTH; x += TILE) grid.lineBetween(x, 0, x, HEIGHT);
    for (let y = 0; y <= HEIGHT; y += TILE) grid.lineBetween(0, y, WIDTH, y);
    this.addText(WIDTH / 2, 118, 'ECHO SHIFT', 54, '#eff8ff', { fontFamily: 'Space Grotesk, sans-serif', fontStyle: 'bold' });
    this.addText(WIDTH / 2, 168, 'THE FRACTURED DIMENSIONS', 14, '#8ef0da', { letterSpacing: 4 });
    this.addText(WIDTH / 2, 218, 'RECORD YOUR PAST. LET EVERY ECHO CHANGE THE FUTURE.', 12, '#8999ad');
    this.addText(WIDTH / 2, 241, 'FIVE WORLDS · THIRTY MEMORIES · ONE WAY HOME', 11, '#75859b');
    this.makeButton(WIDTH / 2, 314, '▶   CONTINUE', () => this.startLevel(this.progress.unlocked));
    this.makeButton(WIDTH / 2, 374, 'EXPLORE WORLDS', () => this.showLevelSelect(), 220);
    this.makeButton(WIDTH / 2, 434, 'SETTINGS', () => this.openSettings(), 220);
    this.addText(WIDTH / 2, 503, `${this.progress.completed.length} / ${LEVELS.length} MEMORIES RESTORED`, 11, '#75859b');
    const movementKeys = this.settings.layout === 'custom'
      ? 'CUSTOM KEYS'
      : this.settings.layout === 'azerty' ? 'ZQSD' : 'WASD';
    this.addText(
      WIDTH / 2,
      571,
      `MOVE  ${movementKeys} / ARROWS     RECORD  ${formatKey(this.settings.bindings.record)}     REPLAY  ${formatKey(this.settings.bindings.replay)}`,
      9,
      '#607187',
    );
  }

  showLevelSelect() {
    this.mode = 'menu';
    settingsPanel.hidden = true;
    document.querySelector('.mobile-controls').classList.remove('visible');
    clearScene(this);
    this.add.rectangle(WIDTH / 2, HEIGHT / 2, WIDTH, HEIGHT, 0x0a101d);
    this.addText(WIDTH / 2, 42, 'FIVE FRACTURED WORLDS', 25, '#eff8ff', { fontFamily: 'Space Grotesk, sans-serif', fontStyle: 'bold' });
    this.addText(WIDTH / 2, 68, 'RESTORE MEMORIES TO OPEN THE NEXT PATH', 9, '#7e92aa', { letterSpacing: 2 });
    WORLDS.forEach((world, worldIndex) => {
      const firstLevel = worldIndex * 6;
      const completedCount = this.progress.completed.filter((index) => index >= firstLevel && index < firstLevel + 6).length;
      const open = this.progress.unlocked >= firstLevel;
      const y = 124 + worldIndex * 91;
      const style = WORLD_STYLES[worldIndex];
      this.add.rectangle(WIDTH / 2, y, 872, 78, open ? 0x111d2a : 0x0d131e, open ? 0.94 : 0.76)
        .setStrokeStyle(1, style.accent, open ? 0.36 : 0.13);
      this.add.rectangle(65, y, 3, 54, style.accent, open ? 0.9 : 0.23);
      this.addText(96, y - 10, `WORLD ${worldIndex + 1}`, 8, open ? '#8fa3b9' : '#59697d', { originX: 0 });
      this.addText(96, y + 8, world.name, 12, open ? '#e3efff' : '#66748a', {
        originX: 0,
        fontFamily: 'Space Grotesk, sans-serif',
        fontStyle: 'bold',
      });
      this.addText(96, y + 27, `${completedCount}/6 CLEARED${open ? '' : ' · LOCKED'}`, 8, open ? '#6cbfb7' : '#59697d', { originX: 0 });
      for (let localIndex = 0; localIndex < 6; localIndex++) {
        this.makeLevelButton(firstLevel + localIndex, 440 + localIndex * 58, y, open);
      }
    });
    this.makeButton(WIDTH / 2, 594, '←   BACK TO TITLE', () => this.showMenu(), 220);
  }

  makeLevelButton(levelIndex, x, y, worldOpen) {
    const level = LEVELS[levelIndex];
    const unlocked = worldOpen && levelIndex <= this.progress.unlocked;
    const completed = this.progress.completed.includes(levelIndex);
    const style = WORLD_STYLES[level.world];
    const button = this.add.rectangle(x, y, 44, 42, completed ? 0x17433f : unlocked ? 0x172638 : 0x111722, 0.98)
      .setStrokeStyle(1, completed ? style.accent : unlocked ? 0x56728b : 0x364252, completed ? 0.9 : 0.55);
    const text = this.addText(x, y, String(level.number).padStart(2, '0'), 10, completed ? '#a4f5e4' : unlocked ? '#d2e0f0' : '#657184');
    if (unlocked) {
      button.setInteractive({ useHandCursor: true });
      const openLevel = () => {
        playUiTone(520, 0.075);
        this.startLevel(levelIndex);
      };
      button.on('pointerover', () => button.setStrokeStyle(2, style.accent, 1));
      button.on('pointerout', () => button.setStrokeStyle(1, completed ? style.accent : 0x56728b, completed ? 0.9 : 0.55));
      button.on('pointerdown', openLevel);
      text.setInteractive();
      text.on('pointerdown', openLevel);
    }
  }

  openSettings() {
    if (this.mode !== 'menu' && this.mode !== 'paused') return;
    this.settingsReturnMode = this.mode;
    this.mode = 'settings';
    document.querySelector('.mobile-controls').classList.remove('visible');
    pendingBinding = null;
    document.querySelector('#binding-confirm').hidden = true;
    this.cancelBinding();
    settingsPanel.hidden = false;
    setSettingsFeedback('');
    syncSettingsPanel(this);
    bindingButtons.get('up').focus();
  }

  closeSettings() {
    if (this.mode !== 'settings') return;
    this.cancelBinding();
    pendingBinding = null;
    document.querySelector('#binding-confirm').hidden = true;
    settingsPanel.hidden = true;
    this.mode = this.settingsReturnMode;
    if (this.mode === 'paused') document.querySelector('.mobile-controls').classList.remove('visible');
  }

  beginBinding(action) {
    if (this.mode !== 'settings' || !ACTIONS.some((entry) => entry.id === action)) return;
    pendingBinding = null;
    document.querySelector('#binding-confirm').hidden = true;
    this.captureAction = action;
    setSettingsFeedback(`Press a key for ${ACTIONS.find((entry) => entry.id === action).label}, or cancel.`);
    syncSettingsPanel(this);
  }

  cancelBinding() {
    this.captureAction = null;
    syncSettingsPanel(this);
  }

  captureBindingKey(key) {
    if (!this.captureAction || !key || key === 'Dead' || key === 'Unidentified') {
      setSettingsFeedback('That key cannot be assigned. Try another key.', 'error');
      return;
    }
    if (key.startsWith('Arrow')) {
      this.cancelBinding();
      setSettingsFeedback('Arrow keys are reserved as movement alternatives.', 'error');
      return;
    }
    const action = this.captureAction;
    const result = assignKey(this.settings, action, key);
    this.captureAction = null;
    if (result.conflict) {
      pendingBinding = { action, key, conflict: result.conflict };
      document.querySelector('#binding-conflict-message').textContent =
        `${formatKey(key)} is already assigned to ${ACTIONS.find((entry) => entry.id === result.conflict).label}. Swap?`;
      document.querySelector('#binding-confirm').hidden = false;
      setSettingsFeedback('Confirm the swap or cancel; bindings will not collide.', 'error');
      syncSettingsPanel(this);
      return;
    }
    this.settings = result.settings;
    playUiTone(740, 0.1);
    saveSceneSettings(this, `${ACTIONS.find((entry) => entry.id === action).label} set to ${formatKey(key)}.`);
  }

  isActionDown(action) {
    return heldKeys.has(this.settings.bindings[action]);
  }

  showPause() {
    if (this.mode !== 'game') return;
    if (this.recording) this.stopRecording();
    document.querySelector('.mobile-controls').classList.remove('visible');
    this.player.body.setVelocity(0, 0);
    this.mode = 'paused';
    this.pauseObjects = [];
    const overlay = this.add.rectangle(WIDTH / 2, HEIGHT / 2, WIDTH, HEIGHT, 0x070c16, 0.82).setDepth(30);
    this.pauseObjects.push(overlay);
    const title = this.addText(WIDTH / 2, 174, 'PAUSED', 34, '#eff8ff', {
      fontFamily: 'Space Grotesk, sans-serif',
      fontStyle: 'bold',
    }).setDepth(31);
    const subtitle = this.addText(WIDTH / 2, 216, 'MEMORY TEMPORARILY SUSPENDED', 10, '#8ef0da').setDepth(31);
    this.pauseObjects.push(title, subtitle);
    this.addPauseButton(274, 'RESUME', () => this.resumeGame());
    this.addPauseButton(336, 'SETTINGS', () => this.openSettings());
    this.addPauseButton(398, 'RESTART LEVEL', () => this.startLevel(this.levelIndex));
    this.addPauseButton(460, 'MAIN MENU', () => this.showMenu());
  }

  addPauseButton(y, label, action) {
    const button = this.makeButton(WIDTH / 2, y, label, action, 250);
    button.setDepth(32);
    button.echoText.setDepth(33);
    this.pauseObjects.push(button, button.echoText);
  }

  resumeGame() {
    if (this.mode !== 'paused') return;
    this.pauseObjects?.forEach((object) => object.destroy());
    this.pauseObjects = [];
    this.mode = 'game';
    this.actionWasDown.pause = this.isActionDown('pause');
    document.querySelector('.mobile-controls').classList.add('visible');
  }

  startLevel(levelIndex) {
    const level = LEVELS[levelIndex];
    if (!level) return this.showMenu();
    settingsPanel.hidden = true;
    document.querySelector('.mobile-controls').classList.add('visible');
    heldKeys.clear();
    this.actionWasDown = Object.fromEntries(ACTIONS.map(({ id }) => [id, heldKeys.has(this.settings.bindings[id])]));
    Object.keys(mobile).forEach((control) => { mobile[control] = false; });
    clearScene(this);
    this.mode = 'game';
    this.levelIndex = levelIndex;
    this.level = level;
    this.recording = false;
    this.recordElapsed = 0;
    this.recordSampleElapsed = 0;
    this.recorded = [];
    this.echoes = [];
    this.levelElapsed = 0;
    this.portalCooldown = 0;
    this.hazardCooldown = 0;
    this.sequencedIndex = 0;
    this.worldStyle = WORLD_STYLES[level.world];
    this.mapWidth = level.map[0].length;
    this.mapHeight = level.map.length;
    this.originX = Math.floor((WIDTH - this.mapWidth * TILE) / 2);
    this.originY = Math.floor((HEIGHT - this.mapHeight * TILE) / 2);
    this.floorCells = new Set();
    this.cameras.main.setBackgroundColor(this.worldStyle.background);

    const floor = this.add.graphics();
    floor.fillStyle(this.worldStyle.background, 1).fillRect(0, 0, WIDTH, HEIGHT);
    floor.lineStyle(1, this.worldStyle.accent, 0.055);
    this.physics.world.setBounds(
      this.originX,
      this.originY,
      this.mapWidth * TILE,
      this.mapHeight * TILE,
    );
    this.walls = this.physics.add.staticGroup();
    for (let row = 0; row < this.mapHeight; row++) {
      for (let col = 0; col < this.mapWidth; col++) {
        const tile = level.map[row][col] ?? ' ';
        const x = this.tileX(col);
        const y = this.tileY(row);
        if (tile === '.') {
          this.floorCells.add(`${col},${row}`);
          const shade = ((col * 7 + row * 11 + level.number) % 4) === 0
            ? this.worldStyle.alternate
            : this.worldStyle.floor;
          floor.fillStyle(shade, 1).fillRect(x - TILE / 2, y - TILE / 2, TILE, TILE);
          floor.lineStyle(1, this.worldStyle.accent, 0.075)
            .strokeRect(x - TILE / 2 + 0.5, y - TILE / 2 + 0.5, TILE - 1, TILE - 1);
          if ((col + row + level.number) % 7 === 0) {
            floor.fillStyle(this.worldStyle.accent, 0.11)
              .fillRect(x - TILE / 2 + 7, y - TILE / 2 + 7, 2, 2);
          }
          continue;
        }
        const wall = this.add.rectangle(x, y, TILE, TILE, this.worldStyle.wall, tile === '#' ? 1 : 0);
        if (tile === '#') {
          wall.setStrokeStyle(1, this.worldStyle.accent, 0.28);
          this.add.rectangle(x, y - TILE / 2 + 2, TILE - 8, 2, this.worldStyle.accent, 0.22);
        } else {
          wall.setVisible(false);
        }
        this.physics.add.existing(wall, true);
        this.walls.add(wall);
      }
    }

    this.doors = level.doors.map((doorData) => this.createDoor(doorData));
    this.hiddenWalls = (level.hiddenPaths || []).map((hidden) => this.createHiddenPath(hidden));
    this.switches = new Map();
    level.switches.forEach((switchData) => this.createSwitch(switchData));

    this.portals = new Map();
    (level.portals || []).forEach((portalData) => this.createPortal(portalData));

    this.movingWalls = (level.movingWalls || []).map((wallData) => this.createMovingWall(wallData));
    this.lasers = (level.lasers || []).map((laserData) => this.createLaser(laserData));
    this.crystals = (level.crystals || []).map((cell, index) => this.createCrystal(cell, index));

    const exitPoint = this.tilePosition(level.exit);
    this.exit = this.add.rectangle(exitPoint.x, exitPoint.y, 31, 36, this.worldStyle.accent, 0.19)
      .setStrokeStyle(2, this.worldStyle.accent, 0.95);
    this.exitMark = this.addText(exitPoint.x, exitPoint.y - 1, '✦', 22, '#f4fbff');
    this.tweens.add({ targets: [this.exit, this.exitMark], alpha: { from: 0.62, to: 1 }, duration: 900, yoyo: true, repeat: -1 });

    const startPoint = this.tilePosition(level.start);
    this.player = this.add.rectangle(startPoint.x, startPoint.y, 26, 30, 0xf0f6ff)
      .setStrokeStyle(2, this.worldStyle.accent, 1);
    this.physics.add.existing(this.player);
    this.player.body.setCollideWorldBounds(true);
    this.player.body.setSize(23, 26);
    this.physics.add.collider(this.player, this.walls);
    this.doors.forEach((door) => this.physics.add.collider(this.player, door.solid));
    this.movingWalls.forEach((moving) => this.physics.add.collider(this.player, moving.object));
    this.startPoint = startPoint;
    this.playerInvulnerable = 0;
    this.addWorldAtmosphere();

    this.hud = this.addText(WIDTH / 2, 20, '', 11, '#d2deed', { backgroundColor: '#0b1321', padding: { x: 12, y: 7 } }).setDepth(20);
    this.status = this.addText(WIDTH / 2, HEIGHT - 23, '', 10, '#90a5bb', { backgroundColor: '#0b1321', padding: { x: 9, y: 5 } }).setDepth(20);
    this.addText(22, 21, `${String(level.number).padStart(2, '0')} / 30`, 11, '#91f3df', { originX: 0 }).setDepth(20);
    this.addText(WIDTH - 22, 21, `${formatKey(this.settings.bindings.pause)}  PAUSE`, 10, '#8b9bb1', { originX: 1 }).setDepth(20);
    this.setStatus(level.hint);
    this.updateHud();
    const accent = this.worldStyle.accent;
    this.cameras.main.flash(180, (accent >> 16) & 255, (accent >> 8) & 255, accent & 255, true);
  }

  tileX(col) {
    return this.originX + col * TILE + TILE / 2;
  }

  tileY(row) {
    return this.originY + row * TILE + TILE / 2;
  }

  tilePosition([col, row]) {
    return { x: this.tileX(col), y: this.tileY(row) };
  }

  addWorldAtmosphere() {
    const graphics = this.add.graphics().setDepth(2);
    graphics.lineStyle(1, this.worldStyle.accent, 0.14);
    for (let row = 0; row < this.mapHeight; row++) {
      for (let col = 0; col < this.mapWidth; col++) {
        if (!this.floorCells.has(`${col},${row}`)) continue;
        const x = this.tileX(col);
        const y = this.tileY(row);
        if ((col + row + this.level.number) % 5 === 0) {
          graphics.lineBetween(x - 15, y + 15, x + 15, y + 15);
        }
      }
    }
    if (!this.textures.exists('echo-particle')) {
      const particleTexture = this.make.graphics({ x: 0, y: 0, add: false });
      particleTexture.fillStyle(0xffffff, 1).fillCircle(3, 3, 3);
      particleTexture.generateTexture('echo-particle', 6, 6);
      particleTexture.destroy();
    }
    this.add.particles(0, 0, 'echo-particle', {
      frequency: 800,
      lifespan: 2300,
      speed: { min: 4, max: 14 },
      scale: { start: 0.1, end: 0 },
      alpha: { start: 0.45, end: 0 },
      tint: this.worldStyle.accent,
      emitZone: { type: 'random', source: new Phaser.Geom.Rectangle(this.originX, this.originY, this.mapWidth * TILE, this.mapHeight * TILE) },
    }).setDepth(1);
  }

  createDoor(data) {
    const point = this.tilePosition(data.at);
    const solid = this.add.rectangle(point.x, point.y, TILE - 4, TILE - 4, this.worldStyle.gate, 0.72)
      .setStrokeStyle(2, this.worldStyle.accent, 0.95);
    this.physics.add.existing(solid, true);
    const mark = this.addText(point.x, point.y, '║', 21, '#f8f6ff').setDepth(3);
    return { ...data, solid, mark, timer: 0, isOpen: false, qualified: false };
  }

  createSwitch(data) {
    const point = this.tilePosition(data.at);
    const color = data.mode === 'echo' ? 0xc49aff : this.worldStyle.accent;
    const visual = this.add.rectangle(point.x, point.y, 28, 28, color, 0.19)
      .setStrokeStyle(2, color, 0.9);
    const mark = this.addText(point.x, point.y, data.mode === 'echo' ? '◇' : '◎', 18, `#${color.toString(16).padStart(6, '0')}`);
    this.switches.set(data.id, {
      ...data,
      visual,
      mark,
      active: false,
      occupied: false,
    });
  }

  createHiddenPath(data) {
    const point = this.tilePosition(data.at);
    const wall = this.add.rectangle(point.x, point.y, TILE, TILE, this.worldStyle.wall, 0.94)
      .setStrokeStyle(1, this.worldStyle.accent, 0.18);
    this.physics.add.existing(wall, true);
    this.walls.add(wall);
    return { ...data, wall, revealed: false };
  }

  createPortal(data) {
    const point = this.tilePosition(data.at);
    const color = this.worldStyle.accent;
    const glyphColor = `#${color.toString(16).padStart(6, '0')}`;
    const visual = this.add.ellipse(point.x, point.y, 34, 41, color, 0.11)
      .setStrokeStyle(3, color, 0.92);
    const glyph = this.addText(point.x, point.y, '◉', 20, glyphColor);
    this.tweens.add({ targets: visual, angle: 360, duration: 3200 + data.at[0] * 40, repeat: -1 });
    this.tweens.add({ targets: glyph, alpha: { from: 0.6, to: 1 }, duration: 650, yoyo: true, repeat: -1 });
    this.portals.set(data.id, { ...data, visual, glyph });
  }

  createMovingWall(data) {
    const point = this.tilePosition(data.path[0]);
    const object = this.add.rectangle(point.x, point.y, TILE - 7, TILE - 7, data.hazard ? 0xff4b76 : this.worldStyle.gate, 0.9)
      .setStrokeStyle(2, data.hazard ? 0xffb1c6 : this.worldStyle.accent, 0.95);
    this.physics.add.existing(object);
    object.body.setImmovable(true);
    object.body.setAllowGravity(false);
    return { ...data, object, waypoint: data.path.length > 1 ? 1 : 0 };
  }

  createLaser(data) {
    const point = this.tilePosition(data.at);
    const visual = this.add.rectangle(point.x, point.y, TILE - 2, 5, 0xff426f, 0.25)
      .setStrokeStyle(1, 0xff87a5, 0.4);
    const ends = this.add.graphics().setDepth(3);
    ends.fillStyle(0xff5177, 0.28);
    ends.fillCircle(point.x - 19, point.y, 4);
    ends.fillCircle(point.x + 19, point.y, 4);
    return { ...data, visual, active: false, elapsed: data.phaseMs || 0 };
  }

  createCrystal(cell, index) {
    const key = `${this.levelIndex}:${index}`;
    if (this.progress.crystals.includes(key)) return null;
    const point = this.tilePosition(cell);
    const visual = this.add.star(point.x, point.y, 4, 5, 14, 0xffdf8a, 0.88)
      .setStrokeStyle(1, 0xfff2c1, 1);
    this.tweens.add({ targets: visual, angle: 90, scale: { from: 0.9, to: 1.14 }, duration: 850, yoyo: true, repeat: -1 });
    return { key, visual, at: point };
  }

  setStatus(message) {
    if (this.status?.active) this.status.setText(message);
  }

  startRecording() {
    if (this.mode !== 'game' || this.recording) return;
    this.recorded = [{ x: this.player.x, y: this.player.y, t: 0 }];
    this.recordElapsed = 0;
    this.recordSampleElapsed = 0;
    this.recording = true;
    playUiTone(660, 0.12);
    this.setStatus('RECORDING… move to a switch (5 seconds max)');
  }

  stopRecording() {
    if (!this.recording) return;
    this.recording = false;
    if (this.recorded.length < 2) {
      this.recorded = [];
      this.setStatus('Move while holding R to record an echo.');
      return;
    }
    const lastSample = this.recorded[this.recorded.length - 1];
    if (this.recordElapsed - lastSample.t > 1) {
      this.recorded.push({ x: this.player.x, y: this.player.y, t: this.recordElapsed });
    }
    this.setStatus(`ECHO SAVED · ${(this.recordElapsed / 1000).toFixed(1)}s · press ${formatKey(this.settings.bindings.replay)} to replay`);
  }

  playEcho() {
    if (this.mode !== 'game' || this.recording || this.recorded.length < 2) {
      if (this.mode === 'game' && !this.recorded.length) {
        this.setStatus(`Record a movement first: hold ${formatKey(this.settings.bindings.record)}, then press ${formatKey(this.settings.bindings.replay)}.`);
      }
      return;
    }
    const maxEchoes = Phaser.Math.Clamp(this.level.maxEchoes || 1, 1, 3);
    if (this.echoes.length >= maxEchoes) {
      const oldest = this.echoes.shift();
      oldest.view.destroy();
      oldest.trail.destroy();
    }
    const first = this.recorded[0];
    const view = this.add.rectangle(first.x, first.y, 25, 29, this.worldStyle.accent, 0.42)
      .setStrokeStyle(2, 0xb9fff5, 0.95)
      .setDepth(7);
    const trail = this.add.graphics().setDepth(6);
    this.echoes.push({
      samples: this.recorded.map(({ x, y, t }) => ({ x, y, t })),
      duration: this.recordElapsed,
      elapsed: 0,
      x: first.x,
      y: first.y,
      view,
      trail,
      playing: true,
    });
    playUiTone(880, 0.16);
    this.setStatus(`ECHO PLAYING · ${this.echoes.length}/${maxEchoes} echoes active`);
  }

  update(_time, delta) {
    const pauseDown = this.isActionDown('pause');
    if (this.mode === 'paused') {
      if (pauseDown && !this.actionWasDown.pause) this.resumeGame();
      this.actionWasDown.pause = pauseDown;
      return;
    }
    if (this.mode !== 'game') {
      this.actionWasDown.pause = pauseDown;
      return;
    }

    if (pauseDown && !this.actionWasDown.pause) {
      this.showPause();
      this.actionWasDown.pause = true;
      return;
    }
    this.actionWasDown.pause = pauseDown;

    const restartDown = this.isActionDown('restart');
    if (restartDown && !this.actionWasDown.restart) {
      this.startLevel(this.levelIndex);
      this.actionWasDown.restart = true;
      return;
    }
    this.actionWasDown.restart = restartDown;

    const recordDown = this.isActionDown('record') || mobile.record;
    if (recordDown && !this.actionWasDown.record) this.startRecording();
    if (!recordDown && this.actionWasDown.record) this.stopRecording();
    this.actionWasDown.record = recordDown;

    const replayDown = this.isActionDown('replay') || mobile.replay;
    if (replayDown && !this.actionWasDown.replay) this.playEcho();
    this.actionWasDown.replay = replayDown;
    mobile.replay = false;

    const body = this.player.body;
    const left = isMovementKeyDown(heldKeys, this.settings, 'left', ['ArrowLeft']) || mobile.left;
    const right = isMovementKeyDown(heldKeys, this.settings, 'right', ['ArrowRight']) || mobile.right;
    const up = isMovementKeyDown(heldKeys, this.settings, 'up', ['ArrowUp']) || mobile.up;
    const down = isMovementKeyDown(heldKeys, this.settings, 'down', ['ArrowDown']) || mobile.down;
    const dx = Number(right) - Number(left);
    const dy = Number(down) - Number(up);
    const vector = new Phaser.Math.Vector2(dx, dy).normalize().scale(190);
    body.setVelocity(vector.x, vector.y);

    if (this.recording) {
      const recordDelta = Math.min(delta, 5000 - this.recordElapsed);
      this.recordElapsed += recordDelta;
      this.recordSampleElapsed += recordDelta;
      while (this.recordSampleElapsed >= 40) {
        this.recordSampleElapsed -= 40;
        this.recorded.push({
          x: this.player.x,
          y: this.player.y,
          t: this.recordElapsed - this.recordSampleElapsed,
        });
      }
      if (this.recordElapsed >= 5000) this.stopRecording();
    }

    this.levelElapsed += delta;
    this.playerInvulnerable = Math.max(0, this.playerInvulnerable - delta);
    this.portalCooldown = Math.max(0, this.portalCooldown - delta);
    this.updateEchoes(delta);
    this.updateMovingWalls(delta);
    this.updateSwitches();
    this.updateDoors(delta);
    this.updateHiddenPaths();
    this.updatePortals();
    this.updateLasers(delta);
    this.updateCrystals();

    const exitDistance = Phaser.Math.Distance.Between(this.player.x, this.player.y, this.exit.x, this.exit.y);
    if (exitDistance < 25) {
      this.completeLevel();
    }

    this.updateHud();
  }

  updateEchoes(delta) {
    for (const echo of this.echoes) {
      if (echo.playing) {
        echo.elapsed = Math.min(echo.duration, echo.elapsed + delta);
        const time = echo.elapsed;
        let nextIndex = echo.samples.findIndex((sample) => sample.t >= time);
        if (nextIndex < 0) nextIndex = echo.samples.length - 1;
        const previousIndex = Math.max(0, nextIndex - 1);
        const previous = echo.samples[previousIndex];
        const next = echo.samples[nextIndex];
        const span = Math.max(1, next.t - previous.t);
        const amount = Phaser.Math.Clamp((time - previous.t) / span, 0, 1);
        echo.x = Phaser.Math.Clamp(
          Phaser.Math.Linear(previous.x, next.x, amount),
          this.originX + TILE / 2,
          this.originX + this.mapWidth * TILE - TILE / 2,
        );
        echo.y = Phaser.Math.Clamp(
          Phaser.Math.Linear(previous.y, next.y, amount),
          this.originY + TILE / 2,
          this.originY + this.mapHeight * TILE - TILE / 2,
        );
        if (time >= echo.duration) {
          echo.playing = false;
          this.setStatus('ECHO HOLDING · record another path or move to the exit');
        }
      }
      echo.view.setPosition(echo.x, echo.y);
      echo.trail.clear();
      echo.trail.lineStyle(2, this.worldStyle.accent, 0.33);
      const currentIndex = echo.samples.findIndex((sample) => sample.t >= echo.elapsed);
      const startIndex = Math.max(0, (currentIndex < 0 ? echo.samples.length : currentIndex) - 12);
      for (let index = startIndex + 1; index < Math.min(echo.samples.length, startIndex + 13); index++) {
        echo.trail.lineBetween(echo.samples[index - 1].x, echo.samples[index - 1].y, echo.samples[index].x, echo.samples[index].y);
      }
    }
  }

  updateMovingWalls(delta) {
    const speedScale = delta / 1000;
    for (const moving of this.movingWalls) {
      if (moving.path.length < 2) continue;
      const target = this.tilePosition(moving.path[moving.waypoint]);
      const dx = target.x - moving.object.x;
      const dy = target.y - moving.object.y;
      const distance = Math.hypot(dx, dy);
      const step = Math.max(0, moving.speed) * TILE * speedScale;
      if (distance <= step || distance < 1) {
        moving.object.setPosition(target.x, target.y);
        moving.waypoint += moving.direction || 1;
        if (moving.waypoint >= moving.path.length || moving.waypoint < 0) {
          moving.direction = -(moving.direction || 1);
          moving.waypoint += moving.direction * 2;
        }
      } else {
        moving.object.setPosition(
          moving.object.x + (dx / distance) * step,
          moving.object.y + (dy / distance) * step,
        );
      }
      if (moving.hazard && this.playerInvulnerable <= 0
        && Phaser.Math.Distance.Between(this.player.x, this.player.y, moving.object.x, moving.object.y) < 25) {
        this.resetAfterHazard('A moving anomaly rewound you to the entrance.');
      }
    }
  }

  updateSwitches() {
    for (const [id, switchObject] of this.switches) {
      const playerOn = Phaser.Math.Distance.Between(this.player.x, this.player.y, switchObject.visual.x, switchObject.visual.y) < 23;
      const echoOn = this.echoes.some((echo) => Phaser.Math.Distance.Between(echo.x, echo.y, switchObject.visual.x, switchObject.visual.y) < 23);
      const occupied = switchObject.mode === 'echo' ? echoOn : playerOn || echoOn;

      if (this.level.sequence?.includes(id)) {
        if (occupied && !switchObject.occupied) {
          if (this.level.sequence[this.sequencedIndex] === id) {
            switchObject.active = true;
            this.sequencedIndex++;
            this.setStatus(`SEQUENCE ${this.sequencedIndex}/${this.level.sequence.length} SYNCHRONIZED`);
          } else {
            this.level.sequence.forEach((sequenceId) => {
              const reset = this.switches.get(sequenceId);
              if (reset) reset.active = false;
            });
            this.sequencedIndex = 0;
            this.setStatus('SEQUENCE RESET · activate the first echo switch again');
          }
        }
      } else if (switchObject.mode === 'latch') {
        if (occupied && !switchObject.occupied) {
          switchObject.active = true;
        }
      } else {
        switchObject.active = occupied;
      }
      switchObject.occupied = occupied;
      switchObject.visual.setFillStyle(switchObject.active ? this.worldStyle.accent : switchObject.mode === 'echo' ? 0xc49aff : this.worldStyle.accent, switchObject.active ? 0.62 : 0.19);
      switchObject.visual.setStrokeStyle(2, switchObject.active ? 0xf2fff9 : switchObject.mode === 'echo' ? 0xc49aff : this.worldStyle.accent, 0.95);
      switchObject.mark.setAlpha(switchObject.active ? 1 : 0.62);
    }
  }

  updateDoors(delta) {
    for (const door of this.doors) {
      const qualified = door.requires.every((id) => this.switches.get(id)?.active);
      let shouldOpen = qualified;
      if (door.timedMs) {
        if (qualified && !door.qualified) door.timer = door.timedMs;
        door.qualified = qualified;
        door.timer = Math.max(0, door.timer - delta);
        shouldOpen = door.timer > 0;
      }
      if (shouldOpen === door.isOpen) continue;
      door.isOpen = shouldOpen;
      door.solid.body.enable = !shouldOpen;
      if (!shouldOpen) door.solid.body.updateFromGameObject();
      door.mark.setText(shouldOpen ? '·' : '║');
      door.mark.setColor(shouldOpen ? '#a9ffe9' : '#f8f6ff');
      this.tweens.add({
        targets: [door.solid, door.mark],
        alpha: shouldOpen ? 0.16 : 0.82,
        duration: 180,
      });
      if (shouldOpen) this.setStatus(door.timedMs ? `TIMED GATE · ${(door.timer / 1000).toFixed(1)}s` : 'DIMENSION GATE OPEN');
    }
  }

  updateHiddenPaths() {
    for (const hidden of this.hiddenWalls) {
      if (hidden.revealed || !this.switches.get(hidden.revealSwitchId)?.active) continue;
      hidden.revealed = true;
      this.walls.remove(hidden.wall, true, true);
      const point = this.tilePosition(hidden.at);
      this.add.rectangle(point.x, point.y, TILE, TILE, this.worldStyle.accent, 0.17)
        .setStrokeStyle(1, this.worldStyle.accent, 0.75);
      this.setStatus('HIDDEN PATHWAY REVEALED');
    }
  }

  updatePortals() {
    if (this.portalCooldown > 0) return;
    for (const portal of this.portals.values()) {
      const point = this.tilePosition(portal.at);
      if (Phaser.Math.Distance.Between(this.player.x, this.player.y, point.x, point.y) >= 20) continue;
      const destination = this.portals.get(portal.link);
      if (!destination) continue;
      const target = this.tilePosition(destination.at);
      this.player.body.reset(target.x, target.y);
      this.player.setPosition(target.x, target.y);
      this.portalCooldown = 750;
      this.setStatus('PORTAL SHIFT · linked chamber reached');
      break;
    }
  }

  updateLasers(delta) {
    for (const laser of this.lasers) {
      laser.elapsed += delta;
      const phase = laser.elapsed % laser.periodMs;
      laser.active = phase < laser.activeMs;
      laser.visual.setFillStyle(laser.active ? 0xff416e : 0xff8ea8, laser.active ? 0.95 : 0.15);
      laser.visual.setStrokeStyle(1, laser.active ? 0xffcad6 : 0xff8ea8, laser.active ? 1 : 0.25);
      if (laser.active && this.playerInvulnerable <= 0) {
        const point = this.tilePosition(laser.at);
        if (Phaser.Math.Distance.Between(this.player.x, this.player.y, point.x, point.y) < 21) {
          this.resetAfterHazard('LASER CONTACT · timeline restored');
        }
      }
    }
  }

  resetAfterHazard(message) {
    this.player.body.reset(this.startPoint.x, this.startPoint.y);
    this.player.setPosition(this.startPoint.x, this.startPoint.y);
    this.player.body.setVelocity(0, 0);
    this.playerInvulnerable = 900;
    this.setStatus(message);
  }

  updateCrystals() {
    for (const crystal of this.crystals) {
      if (!crystal || !crystal.visual.active) continue;
      if (Phaser.Math.Distance.Between(this.player.x, this.player.y, crystal.at.x, crystal.at.y) >= 22) continue;
      crystal.visual.destroy();
      this.progress.crystals.push(crystal.key);
      this.progress.crystals = [...new Set(this.progress.crystals)];
      saveProgress(this.progress);
      this.setStatus(`ENERGY CRYSTAL RECOVERED · ${this.progress.crystals.length} TOTAL`);
    }
  }

  updateHud() {
    const duration = this.recording
      ? `${Math.min(5, this.recordElapsed / 1000).toFixed(1)} / 5.0s`
      : this.recorded.length ? `${(this.recordElapsed / 1000).toFixed(1)}s READY` : 'NO ECHO';
    const activeSwitches = [...this.switches.values()].filter((item) => item.active).length;
    const crystalCount = this.progress.crystals.length;
    this.hud.setText(
      `${WORLDS[this.level.world].name} · ${this.level.name}   |   ECHO ${duration} · ${this.echoes.length}/${this.level.maxEchoes || 1}   |   SWITCH ${activeSwitches}/${this.switches.size} · ◆ ${crystalCount}`,
    );
  }

  completeLevel() {
    if (this.mode !== 'game') return;
    this.mode = 'complete';
    playUiTone(1040, 0.3);
    document.querySelector('.mobile-controls').classList.remove('visible');
    this.player.body.setVelocity(0, 0);
    this.progress.completed = [...new Set([...this.progress.completed, this.levelIndex])];
    this.progress.unlocked = Math.max(this.progress.unlocked, Math.min(this.levelIndex + 1, LEVELS.length - 1));
    saveProgress(this.progress);

    this.add.rectangle(WIDTH / 2, HEIGHT / 2, WIDTH, HEIGHT, 0x070c16, 0.82).setDepth(30);
    const victory = this.levelIndex === LEVELS.length - 1;
    this.addText(
      WIDTH / 2,
      225,
      victory ? 'SINGULARITY STABILIZED' : 'LEVEL COMPLETE!',
      victory ? 29 : 36,
      '#f8f2d8',
      { fontFamily: 'Space Grotesk, sans-serif', fontStyle: 'bold' },
    ).setDepth(31);
    this.addText(WIDTH / 2, 274, victory ? 'ALL 30 MEMORIES RESTORED' : `WORLD ${this.level.world + 1}  ·  ${this.level.name}`, 12, '#9debd9').setDepth(31);
    if (victory) {
      this.addText(WIDTH / 2, 306, 'THE FRACTURED DIMENSIONS ARE WHOLE AGAIN.', 10, '#b9a2ef').setDepth(31);
    }
    this.addCompleteButton(369, 'NEXT LEVEL   →', () => this.startLevel(this.levelIndex + 1), 270, !victory);
    this.addCompleteButton(429, 'REPLAY LEVEL', () => this.startLevel(this.levelIndex), 270);
    this.addCompleteButton(489, 'MAIN MENU', () => this.showMenu(), 270);
  }

  addCompleteButton(y, label, action, width = 270, enabled = true) {
    const button = this.makeButton(WIDTH / 2, y, label, action, width);
    if (!enabled) {
      button.disableInteractive();
      button.setAlpha(0.35);
      button.echoText.setAlpha(0.45);
    }
    button.setDepth(32);
    button.echoText.setDepth(33);
    return button;
  }
}

const game = new Phaser.Game({
  type: Phaser.AUTO,
  parent: 'game-container',
  width: WIDTH,
  height: HEIGHT,
  backgroundColor: '#0a101d',
  render: { antialias: true, pixelArt: false },
  physics: { default: 'arcade', arcade: { debug: false } },
  scale: { mode: Phaser.Scale.FIT, autoCenter: Phaser.Scale.CENTER_BOTH },
  scene: [EchoScene],
});

if (import.meta.env.DEV) window.__echoShiftGame = game;

window.addEventListener('beforeunload', () => {
  game.destroy(true);
});
