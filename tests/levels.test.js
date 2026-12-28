import test from 'node:test';
import assert from 'node:assert/strict';
import { LEVELS, WORLDS } from '../src/levels.js';

const key = ([x, y]) => `${x},${y}`;

function reachable(map, start) {
  const rows = map.length;
  const cols = map[0].length;
  const seen = new Set([key(start)]);
  const queue = [start];
  for (let cursor = 0; cursor < queue.length; cursor += 1) {
    const [x, y] = queue[cursor];
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const next = [x + dx, y + dy];
      if (next[0] < 0 || next[1] < 0 || next[0] >= cols || next[1] >= rows) continue;
      const nextKey = key(next);
      if (map[next[1]][next[0]] === '.' && !seen.has(nextKey)) {
        seen.add(nextKey);
        queue.push(next);
      }
    }
  }
  return seen;
}

test('contains five worlds and exactly six levels in each world', () => {
  assert.equal(WORLDS.length, 5);
  assert.deepEqual(WORLDS.map(({ id }) => id), [0, 1, 2, 3, 4]);
  assert.equal(LEVELS.length, 30);
  for (let world = 0; world < WORLDS.length; world += 1) {
    const members = LEVELS.filter((level) => level.world === world);
    assert.equal(members.length, 6, `world ${world} should contain six levels`);
    assert.deepEqual(members.map(({ number }) => number), [1, 2, 3, 4, 5, 6]);
  }
});

test('all levels use distinct, rectangular maps and valid floor coordinates', () => {
  assert.equal(new Set(LEVELS.map(({ map }) => map.join('\n'))).size, 30);
  assert.deepEqual(new Set(LEVELS.map(({ map }) => `${map[0].length}x${map.length}`)), new Set(['15x9', '9x15']));
  assert.ok(new Set(LEVELS.map(({ start }) => key(start))).size > 1, 'entrance positions should vary');
  const ids = new Set();
  for (const level of LEVELS) {
    assert.ok(level.id && !ids.has(level.id), `duplicate or missing level id: ${level.id}`);
    ids.add(level.id);
    assert.ok(level.map.length > 0, `${level.id} has no map rows`);
    const width = level.map[0].length;
    assert.ok(width > 0, `${level.id} has empty map rows`);
    for (const row of level.map) {
      assert.equal(row.length, width, `${level.id} has inconsistent row widths`);
      assert.match(row, /^[#. ]+$/, `${level.id} has unsupported map characters`);
    }

    const floor = (at, label) => {
      assert.ok(Array.isArray(at) && at.length === 2, `${level.id} ${label} must be [x,y]`);
      const [x, y] = at;
      assert.ok(Number.isInteger(x) && Number.isInteger(y), `${level.id} ${label} must use integer coordinates`);
      assert.ok(y >= 0 && y < level.map.length && x >= 0 && x < width, `${level.id} ${label} is out of bounds`);
      assert.equal(level.map[y][x], '.', `${level.id} ${label} must be on floor`);
    };

    floor(level.start, 'start');
    floor(level.exit, 'exit');
    for (const sw of level.switches) floor(sw.at, `switch ${sw.id}`);
    for (const door of level.doors) floor(door.at, 'door');
    for (const portal of level.portals) floor(portal.at, `portal ${portal.id}`);
    for (const wall of level.movingWalls) {
      assert.ok(wall.path.length >= 2, `${level.id} moving walls need a path`);
      for (const at of wall.path) floor(at, 'moving wall path');
    }
    for (const laser of level.lasers) floor(laser.at, 'laser');
    for (const at of level.crystals) floor(at, 'crystal');
    for (const hidden of level.hiddenPaths) floor(hidden.at, 'hidden path');
  }
});

test('all portals link reciprocally and entities do not occupy conflicting tiles', () => {
  for (const level of LEVELS) {
    const portalsById = new Map(level.portals.map((portal) => [portal.id, portal]));
    assert.equal(portalsById.size, level.portals.length, `${level.id} has duplicate portal ids`);
    for (const portal of level.portals) {
      const linked = portalsById.get(portal.link);
      assert.ok(linked, `${level.id} portal ${portal.id} has no link target`);
      assert.equal(linked.link, portal.id, `${level.id} portal ${portal.id} is not reciprocal`);
    }

    const occupied = new Map();
    const add = (at, label) => {
      const position = key(at);
      assert.ok(!occupied.has(position), `${level.id} ${label} conflicts with ${occupied.get(position)} at ${position}`);
      occupied.set(position, label);
    };
    add(level.start, 'start');
    add(level.exit, 'exit');
    for (const sw of level.switches) add(sw.at, `switch ${sw.id}`);
    for (const door of level.doors) add(door.at, 'door');
    for (const portal of level.portals) add(portal.at, `portal ${portal.id}`);
    for (let index = 0; index < level.movingWalls.length; index += 1) {
      for (const at of level.movingWalls[index].path) add(at, `moving wall ${index}`);
    }
    for (const laser of level.lasers) add(laser.at, 'laser');
    for (const at of level.crystals) add(at, 'crystal');
    for (const hidden of level.hiddenPaths) add(hidden.at, 'hidden path');
  }
});

test('switch dependencies are valid and every objective is reachable with doors open', () => {
  for (const level of LEVELS) {
    const switchIds = new Set();
    for (const sw of level.switches) {
      assert.ok(['pressure', 'echo', 'latch'].includes(sw.mode), `${level.id} has invalid switch mode`);
      assert.ok(sw.id && !switchIds.has(sw.id), `${level.id} has duplicate switch id ${sw.id}`);
      switchIds.add(sw.id);
    }
    for (const door of level.doors) {
      assert.ok(Array.isArray(door.requires), `${level.id} door requires must be an array`);
      for (const id of door.requires) assert.ok(switchIds.has(id), `${level.id} door references unknown switch ${id}`);
      if (door.timedMs !== undefined) assert.ok(door.timedMs > 0, `${level.id} has invalid gate timer`);
    }
    for (const hidden of level.hiddenPaths) {
      assert.ok(switchIds.has(hidden.revealSwitchId), `${level.id} hidden path references unknown switch`);
    }
    if (level.sequence) {
      assert.ok(level.sequence.every((id) => switchIds.has(id)), `${level.id} sequence references unknown switch`);
    }
    for (const wall of level.movingWalls) assert.ok(wall.speed > 0, `${level.id} has invalid moving wall speed`);
    for (const laser of level.lasers) {
      assert.ok(laser.periodMs > 0 && laser.activeMs > 0 && laser.activeMs <= laser.periodMs, `${level.id} has invalid laser timing`);
    }

    const tiles = reachable(level.map, level.start);
    assert.ok(tiles.has(key(level.exit)), `${level.id} exit is unreachable with doors open`);
    for (const sw of level.switches) {
      assert.ok(tiles.has(key(sw.at)), `${level.id} switch ${sw.id} is unreachable`);
    }
  }
});

test('glitch and singularity worlds include reset-on-contact moving hazards', () => {
  for (const world of [2, 4]) {
    assert.ok(
      LEVELS.filter((level) => level.world === world)
        .some((level) => level.movingWalls.some((wall) => wall.hazard === true)),
      `world ${world} should include a moving hazard`,
    );
  }
});
