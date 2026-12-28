import test from 'node:test';
import assert from 'node:assert/strict';
import { LEVELS, WORLDS } from '../src/levels.js';

const key = ([x, y]) => `${x},${y}`;

function distances(level, openDoors = new Set(), revealHiddenPaths = false) {
  const rows = level.map.length;
  const cols = level.map[0].length;
  const blockedDoors = new Set(level.doors
    .filter((_, index) => !openDoors.has(index))
    .map(({ at }) => key(at)));
  const hidden = revealHiddenPaths ? new Set() : new Set(level.hiddenPaths.map(({ at }) => key(at)));
  const portals = new Map(level.portals.map((portal) => [key(portal.at), key(
    level.portals.find((candidate) => candidate.id === portal.link).at,
  )]));
  const canEnter = ([x, y]) =>
    x >= 0 && y >= 0 && x < cols && y < rows
    && level.map[y][x] === '.'
    && !blockedDoors.has(key([x, y]))
    && !hidden.has(key([x, y]));
  const seen = new Map([[key(level.start), 0]]);
  const queue = [level.start];
  for (let cursor = 0; cursor < queue.length; cursor += 1) {
    const [x, y] = queue[cursor];
    const distance = seen.get(key([x, y]));
    const portalDestination = portals.get(key([x, y]));
    if (portalDestination && !seen.has(portalDestination)) {
      const [portalX, portalY] = portalDestination.split(',').map(Number);
      if (canEnter([portalX, portalY])) {
        seen.set(portalDestination, distance + 1);
        queue.push([portalX, portalY]);
      }
    }
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const next = [x + dx, y + dy];
      const nextKey = key(next);
      if (canEnter(next) && !seen.has(nextKey)) {
        seen.set(nextKey, distance + 1);
        queue.push(next);
      }
    }
  }
  return seen;
}

function reachable(level, openDoors = new Set(), revealHiddenPaths = false) {
  return new Set(distances(level, openDoors, revealHiddenPaths).keys());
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

    const tiles = reachable(level, new Set(level.doors.map((_, index) => index)));
    assert.ok(tiles.has(key(level.exit)), `${level.id} exit is unreachable with doors open`);
    for (const sw of level.switches) {
      assert.ok(tiles.has(key(sw.at)), `${level.id} switch ${sw.id} is unreachable`);
    }
  }
});

test('every gate is an unavoidable separator and requires reachable echo switches', () => {
  for (const level of LEVELS) {
    assert.ok(level.doors.length, `${level.id} needs a mandatory gate`);
    const gateOrder = level.doors
      .map((door, index) => ({ door, index }))
      .sort((a, b) => a.door.at[0] - b.door.at[0] || a.door.at[1] - b.door.at[1]);
    const allOpen = new Set(level.doors.map((_, index) => index));
    const horizontal = level.map[0].length > level.map.length;

    assert.equal(
      reachable(level, new Set(), true).has(key(level.exit)),
      false,
      `${level.id} has an exit route with all gates closed, even with secrets and portals available`,
    );

    for (const { index, door } of gateOrder) {
      assert.ok(door.requires.length, `${level.id} gate ${index + 1} has no puzzle requirement`);
      const axisPosition = horizontal ? door.at[0] : door.at[1];
      const gatePosition = key(door.at);
      for (let offset = 0; offset < (horizontal ? level.map.length : level.map[0].length); offset += 1) {
        const wallCell = horizontal ? [axisPosition, offset] : [offset, axisPosition];
        assert.equal(
          level.map[wallCell[1]][wallCell[0]],
          key(wallCell) === gatePosition ? '.' : '#',
          `${level.id} gate ${index + 1} needs a visible wall with one gate opening`,
        );
      }

      const allOtherGatesOpen = new Set([...allOpen].filter((candidate) => candidate !== index));
      assert.equal(
        reachable(level, allOtherGatesOpen, true).has(key(level.exit)),
        false,
        `${level.id} can bypass mandatory gate ${index + 1}`,
      );
      if (!door.requires.every((id) => level.sequence?.includes(id))) {
        assert.ok(
          new Set(door.requires).size <= (level.maxEchoes || 1),
          `${level.id} gate ${index + 1} needs more simultaneous echoes than the level allows`,
        );
      }
      for (const id of door.requires) {
        const switchObject = level.switches.find((item) => item.id === id);
        assert.equal(switchObject.mode, 'echo', `${level.id} gate ${index + 1} is not echo-activated`);
        const earlierGatesOpen = new Set(gateOrder
          .slice(0, gateOrder.findIndex((entry) => entry.index === index))
          .map((entry) => entry.index));
        assert.ok(
          reachable(level, earlierGatesOpen).has(key(switchObject.at)),
          `${level.id} gate ${index + 1} requires an inaccessible switch ${id}`,
        );
        const steps = distances(level, earlierGatesOpen).get(key(switchObject.at));
        assert.ok(
          steps <= 19,
          `${level.id} switch ${id} is ${steps} steps away; echo recording is limited to five seconds`,
        );
      }
    }

    assert.ok(reachable(level, allOpen).has(key(level.exit)), `${level.id} exit stays blocked after solving gates`);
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
