import Phaser from 'phaser';
import './style.css';

const TILE = 48;
const COLS = 20;
const ROWS = 13;
const WIDTH = TILE * COLS;
const HEIGHT = TILE * ROWS;
const SAVE_KEY = 'echo-shift-save-v1';
const LEVELS = [
  { name: 'FIRST IMPRESSION', start: [3, 6], plate: [9, 6], gateY: 6, exit: [16, 6], hint: 'Your echo remembers where you have been.' },
  { name: 'CROSSING PATHS', start: [3, 9], plate: [9, 4], gateY: 4, exit: [16, 9], hint: 'Record a route to the plate, then replay it.' },
  { name: 'THE LONG WAY', start: [3, 3], plate: [10, 9], gateY: 9, exit: [16, 3], hint: 'A lingering echo can hold a switch for you.' },
  { name: 'DOUBLE TAKE', start: [3, 9], plate: [9, 3], gateY: 3, exit: [16, 9], hint: 'The gate opens only while the echo holds the plate.' },
  { name: 'THE LAST MOMENT', start: [3, 6], plate: [10, 6], gateY: 6, exit: [16, 6], hint: 'Five seconds. One echo. Find your way through.' },
];

const mobile = { up: false, down: false, left: false, right: false, record: false, replay: false };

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
  scene.children.removeAll(true);
}

function readProgress() {
  try {
    const saved = JSON.parse(localStorage.getItem(SAVE_KEY) || '{}');
    return {
      unlocked: Phaser.Math.Clamp(Number(saved.unlocked) || 0, 0, LEVELS.length - 1),
      completed: Array.isArray(saved.completed) ? saved.completed.filter((n) => Number.isInteger(n) && n >= 0 && n < LEVELS.length) : [],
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
    this.keys = this.input.keyboard.addKeys({
      up: 'UP', down: 'DOWN', left: 'LEFT', right: 'RIGHT',
      w: 'W', a: 'A', s: 'S', d: 'D',
      record: 'R', replay: 'E', escape: 'ESC', restart: 'BACKSPACE',
    });
    this.recordWasDown = false;
    this.replayWasDown = false;
    this.escapeWasDown = false;
    this.restartWasDown = false;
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
    plate.on('pointerdown', action);
    text.setInteractive();
    text.on('pointerdown', action);
    return plate;
  }

  showMenu() {
    this.mode = 'menu';
    document.querySelector('.mobile-controls').classList.remove('visible');
    clearScene(this);
    this.cameras.main.setBackgroundColor('#0a101d');
    this.add.rectangle(WIDTH / 2, HEIGHT / 2, WIDTH, HEIGHT, 0x0a101d);
    const grid = this.add.graphics();
    grid.lineStyle(1, 0x26374a, 0.36);
    for (let x = 0; x <= WIDTH; x += TILE) grid.lineBetween(x, 0, x, HEIGHT);
    for (let y = 0; y <= HEIGHT; y += TILE) grid.lineBetween(0, y, WIDTH, y);
    this.addText(WIDTH / 2, 146, 'ECHO SHIFT', 56, '#eff8ff', { fontFamily: 'Space Grotesk, sans-serif', fontStyle: 'bold' });
    this.addText(WIDTH / 2, 198, 'YOUR PAST IS YOUR GREATEST WEAPON', 14, '#8ef0da', { letterSpacing: 4 });
    this.addText(WIDTH / 2, 252, 'RECORD FIVE SECONDS. REPLAY YOUR MOVEMENT.', 12, '#8999ad');
    this.addText(WIDTH / 2, 274, 'LET YOUR ECHO HOLD THE SWITCH WHILE YOU ESCAPE.', 12, '#8999ad');
    this.makeButton(WIDTH / 2, 350, '▶   CONTINUE', () => this.startLevel(this.progress.unlocked));
    this.makeButton(WIDTH / 2, 414, 'CHOOSE A LEVEL', () => this.showLevelSelect(), 220);
    this.addText(WIDTH / 2, 504, `${this.progress.completed.length} / ${LEVELS.length} LEVELS CLEARED`, 11, '#75859b');
    this.addText(WIDTH / 2, 568, 'MOVE  WASD / ARROWS     RECORD  HOLD R     REPLAY  E', 10, '#607187');
  }

  showLevelSelect() {
    this.mode = 'menu';
    document.querySelector('.mobile-controls').classList.remove('visible');
    clearScene(this);
    this.add.rectangle(WIDTH / 2, HEIGHT / 2, WIDTH, HEIGHT, 0x0a101d);
    this.addText(WIDTH / 2, 92, 'SELECT A MEMORY', 28, '#eff8ff', { fontFamily: 'Space Grotesk, sans-serif', fontStyle: 'bold' });
    LEVELS.forEach((level, index) => {
      const unlocked = index <= this.progress.unlocked;
      const status = this.progress.completed.includes(index) ? '✓' : unlocked ? '›' : '·';
      this.makeButton(WIDTH / 2, 173 + index * 64, `${status}   ${String(index + 1).padStart(2, '0')}   ${level.name}`, () => {
        if (unlocked) this.startLevel(index);
      }, 360);
    });
    this.makeButton(WIDTH / 2, 548, '←   BACK TO TITLE', () => this.showMenu(), 240);
  }

  startLevel(levelIndex) {
    const level = LEVELS[levelIndex];
    if (!level) return this.showMenu();
    document.querySelector('.mobile-controls').classList.add('visible');
    clearScene(this);
    this.mode = 'game';
    this.levelIndex = levelIndex;
    this.level = level;
    this.recording = false;
    this.recordElapsed = 0;
    this.recordSampleElapsed = 0;
    this.recorded = [];
    this.echo = null;
    this.echoPlaying = false;
    this.echoElapsed = 0;
    this.gateOpen = false;
    this.cameras.main.setBackgroundColor('#101827');

    const floor = this.add.graphics();
    floor.fillStyle(0x111c2c, 1).fillRect(0, 0, WIDTH, HEIGHT);
    floor.lineStyle(1, 0x243449, 0.42);
    for (let x = 0; x <= WIDTH; x += TILE) floor.lineBetween(x, 0, x, HEIGHT);
    for (let y = 0; y <= HEIGHT; y += TILE) floor.lineBetween(0, y, WIDTH, y);

    this.physics.world.setBounds(0, 0, WIDTH, HEIGHT);
    this.walls = this.physics.add.staticGroup();
    for (let col = 0; col < COLS; col++) {
      this.addWall(col, 0);
      this.addWall(col, ROWS - 1);
    }
    for (let row = 1; row < ROWS - 1; row++) {
      this.addWall(0, row);
      this.addWall(COLS - 1, row);
    }
    for (let row = 1; row < ROWS - 1; row++) {
      if (row !== level.gateY) this.addWall(12, row);
    }
    this.gate = this.addWall(12, level.gateY, true);

    this.plate = this.add.rectangle(this.center(level.plate[0]), this.center(level.plate[1]), 31, 31, 0x143e47)
      .setStrokeStyle(2, 0x71e9d2, 1);
    this.addText(this.center(level.plate[0]), this.center(level.plate[1]), '◇', 20, '#8ef0da');

    this.exit = this.add.rectangle(this.center(level.exit[0]), this.center(level.exit[1]), 33, 38, 0x183e3c)
      .setStrokeStyle(2, 0x78e5b3, 0.85);
    this.addText(this.center(level.exit[0]), this.center(level.exit[1]) - 1, '↗', 22, '#9df2c7');

    this.player = this.add.rectangle(this.center(level.start[0]), this.center(level.start[1]), 26, 30, 0xeff4ff)
      .setStrokeStyle(2, 0x77b8ff, 1);
    this.physics.add.existing(this.player);
    this.player.body.setCollideWorldBounds(true);
    this.player.body.setSize(23, 26);
    this.physics.add.collider(this.player, this.walls);
    this.physics.add.collider(this.player, this.gate);

    this.hud = this.addText(WIDTH / 2, 20, '', 11, '#d2deed', { backgroundColor: '#0b1321', padding: { x: 12, y: 7 } }).setDepth(20);
    this.status = this.addText(WIDTH / 2, HEIGHT - 23, '', 10, '#90a5bb', { backgroundColor: '#0b1321', padding: { x: 9, y: 5 } }).setDepth(20);
    this.addText(22, 21, `${String(levelIndex + 1).padStart(2, '0')} / 05`, 11, '#91f3df', { originX: 0 }).setDepth(20);
    this.addText(WIDTH - 22, 21, 'ESC  MENU', 10, '#8b9bb1', { originX: 1 }).setDepth(20);
    this.setStatus(level.hint);
    this.updateHud();
  }

  center(tile) {
    return tile * TILE + TILE / 2;
  }

  addWall(col, row, gate = false) {
    const wall = this.add.rectangle(this.center(col), this.center(row), TILE, TILE, gate ? 0x633f5a : 0x27354a)
      .setStrokeStyle(1, gate ? 0xff7992 : 0x3e536b, 0.8);
    this.physics.add.existing(wall, true);
    this.walls.add(wall);
    if (gate) {
      wall.setFillStyle(0x783c58, 0.9);
      wall.setStrokeStyle(2, 0xff7792, 0.95);
      this.gateMark = this.addText(wall.x, wall.y, '×', 27, '#ff9bb0');
    }
    return wall;
  }

  setStatus(message) {
    if (this.status?.active) this.status.setText(message);
  }

  startRecording() {
    if (this.mode !== 'game' || this.recording) return;
    this.recorded = [{ x: this.player.x, y: this.player.y }];
    this.recordElapsed = 0;
    this.recordSampleElapsed = 0;
    this.recording = true;
    this.setStatus('RECORDING… move to the switch (5 seconds max)');
  }

  stopRecording() {
    if (!this.recording) return;
    this.recording = false;
    if (this.recorded.length < 2) {
      this.recorded = [];
      this.setStatus('Move while holding R to record an echo.');
      return;
    }
    this.setStatus(`ECHO SAVED · ${(this.recordElapsed / 1000).toFixed(1)}s · press E to replay`);
  }

  playEcho() {
    if (this.mode !== 'game' || this.recording || this.recorded.length < 2) {
      if (this.mode === 'game' && !this.recorded.length) this.setStatus('Record a movement first: hold R, then press E.');
      return;
    }
    if (!this.echo) {
      this.echo = this.add.rectangle(this.recorded[0].x, this.recorded[0].y, 25, 29, 0x69e9dc, 0.5)
        .setStrokeStyle(2, 0x8fffee, 0.85)
        .setDepth(5);
    } else {
      this.echo.setPosition(this.recorded[0].x, this.recorded[0].y);
    }
    this.echoPlaying = true;
    this.echoElapsed = 0;
    this.setStatus('ECHO PLAYING · your past is moving');
  }

  update(_time, delta) {
    if (this.mode !== 'game') return;

    const escapeDown = this.keys.escape.isDown;
    if (escapeDown && !this.escapeWasDown) return this.scene.restart();
    this.escapeWasDown = escapeDown;

    const restartDown = this.keys.restart.isDown;
    if (restartDown && !this.restartWasDown) return this.startLevel(this.levelIndex);
    this.restartWasDown = restartDown;

    const recordDown = this.keys.record.isDown || mobile.record;
    if (recordDown && !this.recordWasDown) this.startRecording();
    if (!recordDown && this.recordWasDown) this.stopRecording();
    this.recordWasDown = recordDown;

    const replayDown = this.keys.replay.isDown || mobile.replay;
    if (replayDown && !this.replayWasDown) this.playEcho();
    this.replayWasDown = replayDown;
    mobile.replay = false;

    const body = this.player.body;
    const left = this.keys.left.isDown || this.keys.a.isDown || mobile.left;
    const right = this.keys.right.isDown || this.keys.d.isDown || mobile.right;
    const up = this.keys.up.isDown || this.keys.w.isDown || mobile.up;
    const down = this.keys.down.isDown || this.keys.s.isDown || mobile.down;
    const dx = Number(right) - Number(left);
    const dy = Number(down) - Number(up);
    const vector = new Phaser.Math.Vector2(dx, dy).normalize().scale(190);
    body.setVelocity(vector.x, vector.y);

    if (this.recording) {
      this.recordElapsed = Math.min(5000, this.recordElapsed + delta);
      this.recordSampleElapsed += delta;
      while (this.recordSampleElapsed >= 40) {
        this.recordSampleElapsed -= 40;
        this.recorded.push({ x: this.player.x, y: this.player.y });
      }
      if (this.recordElapsed >= 5000) this.stopRecording();
    }

    if (this.echoPlaying && this.echo) {
      this.echoElapsed += delta;
      const progress = Phaser.Math.Clamp(this.echoElapsed / Math.max(this.recordElapsed, 1), 0, 1);
      const position = progress * (this.recorded.length - 1);
      const index = Math.floor(position);
      const next = Math.min(index + 1, this.recorded.length - 1);
      const fraction = position - index;
      this.echo.x = Phaser.Math.Linear(this.recorded[index].x, this.recorded[next].x, fraction);
      this.echo.y = Phaser.Math.Linear(this.recorded[index].y, this.recorded[next].y, fraction);
      if (progress >= 1) {
        this.echoPlaying = false;
        this.setStatus('ECHO HOLDING · move through the open gate to the exit');
      }
    }

    const plateX = this.center(this.level.plate[0]);
    const plateY = this.center(this.level.plate[1]);
    const echoOnPlate = this.echo && Phaser.Math.Distance.Between(this.echo.x, this.echo.y, plateX, plateY) < 25;
    const playerOnPlate = Phaser.Math.Distance.Between(this.player.x, this.player.y, plateX, plateY) < 25;
    const active = Boolean(echoOnPlate || playerOnPlate);
    this.plate.setFillStyle(active ? 0x67d9c3 : 0x143e47, active ? 0.9 : 1);
    this.plate.setStrokeStyle(2, active ? 0xc3fff3 : 0x71e9d2, 1);

    if (active && !this.gateOpen) {
      this.gateOpen = true;
      this.gate.destroy();
      this.gateMark.destroy();
    } else if (!active && this.gateOpen) {
      this.gateOpen = false;
      this.gate = this.addWall(12, this.level.gateY, true);
      this.physics.add.collider(this.player, this.gate);
    }

    if (Phaser.Math.Distance.Between(this.player.x, this.player.y, this.exit.x, this.exit.y) < 27) {
      this.completeLevel();
    }

    if (this.recording) this.updateHud();
  }

  updateHud() {
    const duration = this.recording
      ? `${Math.min(5, this.recordElapsed / 1000).toFixed(1)} / 5.0s`
      : this.recorded.length ? `${(this.recordElapsed / 1000).toFixed(1)}s READY` : 'NO ECHO';
    this.hud.setText(`${this.level.name}     ·     ECHO: ${duration}     ·     ${this.gateOpen ? 'GATE OPEN' : 'GATE SEALED'}`);
  }

  completeLevel() {
    if (this.mode !== 'game') return;
    this.mode = 'complete';
    document.querySelector('.mobile-controls').classList.remove('visible');
    this.player.body.setVelocity(0, 0);
    this.progress.completed = [...new Set([...this.progress.completed, this.levelIndex])];
    this.progress.unlocked = Math.max(this.progress.unlocked, Math.min(this.levelIndex + 1, LEVELS.length - 1));
    saveProgress(this.progress);

    this.add.rectangle(WIDTH / 2, HEIGHT / 2, WIDTH, HEIGHT, 0x070c16, 0.78).setDepth(30);
    this.addText(WIDTH / 2, 246, 'MEMORY RESTORED', 32, '#dffcf5', { fontFamily: 'Space Grotesk, sans-serif', fontStyle: 'bold' }).setDepth(31);
    this.addText(WIDTH / 2, 292, `${this.level.name}  ·  COMPLETE`, 12, '#8ef0da').setDepth(31);
    if (this.levelIndex < LEVELS.length - 1) {
      this.makeButton(WIDTH / 2, 365, 'NEXT LEVEL   →', () => this.startLevel(this.levelIndex + 1)).setDepth(32);
    } else {
      this.makeButton(WIDTH / 2, 365, 'ALL MEMORIES RESTORED', () => this.showMenu()).setDepth(32);
    }
    this.makeButton(WIDTH / 2, 425, 'LEVEL SELECT', () => this.showLevelSelect(), 220).setDepth(32);
    this.makeButton(WIDTH / 2, 485, 'TITLE SCREEN', () => this.showMenu(), 220).setDepth(32);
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
