export const WORLDS = [
  { id: 0, name: 'NEON AWAKENING', theme: 'Electric cyan laboratory · pressure plates and timed gates' },
  { id: 1, name: 'QUANTUM LABYRINTH', theme: 'Purple dimension · portals, hidden paths, and chambers' },
  { id: 2, name: 'GLITCH DIMENSION', theme: 'Red and pink corruption · lasers and moving hazards' },
  { id: 3, name: 'ECHO PARADOX', theme: 'Fractured green time · simultaneous and sequential echoes' },
  { id: 4, name: 'THE FINAL SINGULARITY', theme: 'Gold and cosmic violet · combined mechanics' },
];

function sealMandatoryGates(level) {
  const map = level.map.map((row) => row.split(''));
  const width = map[0].length;
  const height = map.length;
  const horizontal = width > height;
  const axis = ([x, y]) => (horizontal ? x : y);
  const cuts = level.doors.map(({ at }) => axis(at)).sort((a, b) => a - b);
  if (new Set(cuts).size !== cuts.length) {
    throw new Error(`${level.id} has multiple gates on one wall line`);
  }

  for (const door of level.doors) {
    if (horizontal) {
      for (let y = 0; y < height; y += 1) map[y][door.at[0]] = '#';
      map[door.at[1]][door.at[0] - 1] = '.';
      map[door.at[1]][door.at[0] + 1] = '.';
    } else {
      map[door.at[1]] = Array(width).fill('#');
      map[door.at[1] - 1][door.at[0]] = '.';
      map[door.at[1] + 1][door.at[0]] = '.';
    }
  }
  for (const door of level.doors) map[door.at[1]][door.at[0]] = '.';

  const direction = Math.sign(axis(level.exit) - axis(level.start));
  const regionAtAxis = (coordinate) => cuts.filter((cut) => direction * (coordinate - cut) > 0).length;
  const regionAt = (at) => regionAtAxis(axis(at));
  const used = new Set([
    level.start,
    level.exit,
    ...level.doors.map(({ at }) => at),
  ].map(([x, y]) => `${x},${y}`));

  function claim(at, region) {
    const [x, y] = at;
    const position = `${x},${y}`;
    if (map[y]?.[x] === '.' && regionAt(at) === region && !used.has(position)) {
      used.add(position);
      return [...at];
    }

    const candidates = [];
    for (let cy = 0; cy < height; cy += 1) {
      for (let cx = 0; cx < width; cx += 1) {
        const key = `${cx},${cy}`;
        if (map[cy][cx] !== '.' || used.has(key) || regionAt([cx, cy]) !== region) continue;
        candidates.push([cx, cy]);
      }
    }
    candidates.sort((a, b) =>
      Math.abs(a[0] - x) + Math.abs(a[1] - y) - (Math.abs(b[0] - x) + Math.abs(b[1] - y)));
    if (!candidates.length) throw new Error(`${level.id} cannot relocate an object into gate region ${region}`);
    used.add(`${candidates[0][0]},${candidates[0][1]}`);
    return candidates[0];
  }

  const requiredBy = new Map();
  for (const [doorIndex, door] of level.doors.entries()) {
    for (const id of door.requires) {
      requiredBy.set(id, Math.min(requiredBy.get(id) ?? doorIndex, doorIndex));
    }
  }

  const switches = level.switches.map((item) => {
    const maxRegion = requiredBy.get(item.id);
    const region = Math.min(regionAt(item.at), maxRegion ?? Number.POSITIVE_INFINITY);
    return {
      ...item,
      at: claim(item.at, region),
      mode: requiredBy.has(item.id) ? 'echo' : item.mode,
    };
  });

  const portals = [];
  const visitedPortals = new Set();
  for (const portal of level.portals) {
    if (visitedPortals.has(portal.id)) continue;
    const linked = level.portals.find((candidate) => candidate.id === portal.link);
    if (!linked) throw new Error(`${level.id} portal ${portal.id} has no destination`);
    const region = Math.min(regionAt(portal.at), regionAt(linked.at));
    portals.push({ ...portal, at: claim(portal.at, region) });
    portals.push({ ...linked, at: claim(linked.at, region) });
    visitedPortals.add(portal.id);
    visitedPortals.add(linked.id);
  }

  const doors = level.doors.map((door) => ({ ...door, at: [...door.at] }));
  const movingWalls = level.movingWalls.map((item) => {
    const region = regionAt(item.path[0]);
    return { ...item, path: item.path.map((at) => claim(at, region)) };
  });
  const lasers = level.lasers.map((item) => ({ ...item, at: claim(item.at, regionAt(item.at)) }));
  const crystals = level.crystals.map((at) => claim(at, regionAt(at)));
  const hiddenPaths = level.hiddenPaths.map((item) => ({
    ...item,
    at: claim(item.at, regionAt(item.at)),
  }));

  return {
    ...level,
    map: map.map((row) => row.join('')),
    start: [...level.start],
    exit: [...level.exit],
    switches,
    doors,
    portals,
    movingWalls,
    lasers,
    crystals,
    hiddenPaths,
  };
}

function reshapeLevel(level, index) {
  const map = level.map.map((row) => row.split(''));
  const occupied = new Set([
    level.start,
    level.exit,
    ...level.switches.map(({ at }) => at),
    ...level.doors.map(({ at }) => at),
    ...level.portals.map(({ at }) => at),
    ...level.movingWalls.flatMap(({ path }) => path),
    ...level.lasers.map(({ at }) => at),
    ...level.crystals,
    ...level.hiddenPaths.map(({ at }) => at),
  ].map(([x, y]) => `${x},${y}`));
  const detourRows = index % 2 === 0 ? [3, 5] : [5, 3];
  const detour = detourRows.flatMap((routeRow) => {
    for (let x = 4; x <= 11; x += 1) {
      const cells = [
        [x, 4], [x, routeRow], [x - 1, routeRow], [x + 1, routeRow],
      ];
      if (cells.some(([cx, cy]) => occupied.has(`${cx},${cy}`))) continue;
      return [{ x, routeRow }];
    }
    return [];
  })[0];

  if (!detour) throw new Error(`No safe corridor detour for ${level.id}`);
  map[4][detour.x] = '#';
  for (const x of [detour.x - 1, detour.x, detour.x + 1]) {
    map[detour.routeRow][x] = '.';
  }

  const shaped = {
    ...level,
    map: map.map((row) => row.join('')),
    start: [...level.start],
    exit: [...level.exit],
    switches: level.switches.map((item) => ({ ...item, at: [...item.at] })),
    doors: level.doors.map((item) => ({ ...item, at: [...item.at] })),
    portals: level.portals.map((item) => ({ ...item, at: [...item.at] })),
    movingWalls: level.movingWalls.map((item) => ({ ...item, path: item.path.map((at) => [...at]) })),
    lasers: level.lasers.map((item) => ({ ...item, at: [...item.at] })),
    crystals: level.crystals.map((at) => [...at]),
    hiddenPaths: level.hiddenPaths.map((item) => ({ ...item, at: [...item.at] })),
  };

  let oriented = shaped;
  if (index % 3 === 1) {
    const transpose = ([x, y]) => [y, x];
    oriented = {
      ...shaped,
      map: Array.from({ length: shaped.map[0].length }, (_, x) =>
        shaped.map.map((row) => row[x]).join('')),
      start: transpose(shaped.start),
      exit: transpose(shaped.exit),
      switches: shaped.switches.map((item) => ({ ...item, at: transpose(item.at) })),
      doors: shaped.doors.map((item) => ({ ...item, at: transpose(item.at) })),
      portals: shaped.portals.map((item) => ({ ...item, at: transpose(item.at) })),
      movingWalls: shaped.movingWalls.map((item) => ({ ...item, path: item.path.map(transpose) })),
      lasers: shaped.lasers.map((item) => ({ ...item, at: transpose(item.at) })),
      crystals: shaped.crystals.map(transpose),
      hiddenPaths: shaped.hiddenPaths.map((item) => ({ ...item, at: transpose(item.at) })),
    };
  }
  return sealMandatoryGates(oriented);
}

const LEVEL_DATA = [
  {
    id: 'neon-01', number: 1, world: 0, name: 'Cold Start', hint: 'Record an echo on the plate, then cross the lit gate.',
    map: ['###############', '#...#...#.....#', '#...#...#.....#', '#.............#', '#.............#', '#...#...#...#.#', '#...#...#...#.#', '#.....#.......#', '###############'],
    start: [1, 4], exit: [13, 4],
    switches: [{ id: 'plate-a', at: [4, 4], mode: 'pressure' }],
    doors: [{ at: [8, 4], requires: ['plate-a'] }],
    portals: [], movingWalls: [], lasers: [], crystals: [[2, 1], [12, 7]], hiddenPaths: [],
  },
  {
    id: 'neon-02', number: 2, world: 0, name: 'Split Circuit', hint: 'A moving wall patrols the center lane.',
    map: ['###############', '#.....#.......#', '#.###.#.#####.#', '#.............#', '#.............#', '#.#####.#.###.#', '#.......#.....#', '#.###...#.....#', '###############'],
    start: [1, 4], exit: [13, 4],
    switches: [{ id: 'plate-b', at: [3, 4], mode: 'pressure' }],
    doors: [{ at: [10, 4], requires: ['plate-b'] }],
    portals: [], movingWalls: [{ path: [[6, 3], [7, 3], [8, 3]], speed: 1.4 }], lasers: [],
    crystals: [[2, 1], [12, 1], [12, 7]], hiddenPaths: [],
  },
  {
    id: 'neon-03', number: 3, world: 0, name: 'Capacitor Row', hint: 'The gate only stays open briefly; keep moving.',
    map: ['###############', '#...#.........#', '#...#.#####...#', '#.............#', '#.............#', '#.###...#####.#', '#.....#.......#', '#.....#...#...#', '###############'],
    start: [1, 4], exit: [13, 4],
    switches: [{ id: 'charge-c', at: [3, 4], mode: 'pressure' }],
    doors: [{ at: [9, 4], requires: ['charge-c'], timedMs: 1800 }],
    portals: [], movingWalls: [{ path: [[5, 5], [6, 5]], speed: 1.1 }], lasers: [],
    crystals: [[2, 1], [11, 1], [12, 7]], hiddenPaths: [],
  },
  {
    id: 'neon-04', number: 4, world: 0, name: 'Prism Hall', hint: 'Collect the side crystals before the lane is sealed.',
    map: ['###############', '#.............#', '###.###.###.###', '#.............#', '#.............#', '#...###.###...#', '#.............#', '#.####...##...#', '###############'],
    start: [1, 4], exit: [13, 4],
    switches: [{ id: 'plate-d', at: [5, 4], mode: 'pressure' }],
    doors: [{ at: [11, 4], requires: ['plate-d'] }],
    portals: [], movingWalls: [{ path: [[7, 3], [8, 3], [9, 3]], speed: 1.7 }], lasers: [],
    crystals: [[2, 1], [12, 1], [2, 6], [11, 6]], hiddenPaths: [],
  },
  {
    id: 'neon-05', number: 5, world: 0, name: 'Latchkey', hint: 'Record an echo on the latch; it stays active after playback.',
    map: ['###############', '#...#.........#', '#...#.###.###.#', '#.............#', '#.............#', '#.###.#...###.#', '#.....#.......#', '#.....#####...#', '###############'],
    start: [1, 4], exit: [13, 4],
    switches: [{ id: 'latch-e', at: [4, 4], mode: 'latch' }],
    doors: [{ at: [9, 4], requires: ['latch-e'] }],
    portals: [], movingWalls: [{ path: [[6, 3], [7, 3]], speed: 1.8 }], lasers: [],
    crystals: [[2, 1], [12, 1], [12, 7]], hiddenPaths: [],
  },
  {
    id: 'neon-06', number: 6, world: 0, name: 'Overload Bay', hint: 'Echo-hold the plate, dodge the patrol, and time the gate.',
    map: ['###############', '#.............#', '#.###.#####.#.#', '#.............#', '#.............#', '#.#.#####.###.#', '#.............#', '#.........#...#', '###############'],
    start: [1, 4], exit: [13, 4],
    switches: [{ id: 'plate-f', at: [4, 4], mode: 'pressure' }],
    doors: [{ at: [10, 4], requires: ['plate-f'], timedMs: 1300 }],
    portals: [], movingWalls: [{ path: [[6, 3], [7, 3], [8, 3]], speed: 2.1 }], lasers: [],
    crystals: [[2, 1], [12, 1], [2, 7], [12, 7]], hiddenPaths: [],
  },
  {
    id: 'maze-01', number: 1, world: 1, name: 'Violet Entrance', hint: 'A paired portal links the two chamber mouths.',
    map: ['###############', '#.....#.......#', '#.###.#.#####.#', '#.............#', '#.............#', '#.#####.###.#.#', '#.......#...#.#', '#.###...#.....#', '###############'],
    start: [1, 4], exit: [13, 4],
    switches: [{ id: 'violet-a', at: [3, 4], mode: 'pressure' }],
    doors: [{ at: [11, 4], requires: ['violet-a'] }],
    portals: [{ id: 'west', at: [2, 3], link: 'east' }, { id: 'east', at: [11, 5], link: 'west' }],
    movingWalls: [], lasers: [], crystals: [[4, 1], [10, 7]],
    hiddenPaths: [{ at: [7, 2], revealSwitchId: 'violet-a' }],
  },
  {
    id: 'maze-02', number: 2, world: 1, name: 'Room by Room', hint: 'Trace the branches; the hidden passage skips a turn.',
    map: ['###############', '#...#.....#...#', '#...#.###.#...#', '#.............#', '#.............#', '#.###.#.#####.#', '#.....#.......#', '#.....###.....#', '###############'],
    start: [1, 4], exit: [13, 4],
    switches: [{ id: 'room-b', at: [5, 4], mode: 'latch' }],
    doors: [{ at: [9, 4], requires: ['room-b'] }],
    portals: [{ id: 'north-door', at: [3, 2], link: 'south-door' }, { id: 'south-door', at: [11, 6], link: 'north-door' }],
    movingWalls: [], lasers: [], crystals: [[2, 1], [12, 1], [12, 7]],
    hiddenPaths: [{ at: [9, 2], revealSwitchId: 'room-b' }],
  },
  {
    id: 'maze-03', number: 3, world: 1, name: 'The Crooked Key', hint: 'Echo the latch, then use the portal pair to backtrack.',
    map: ['###############', '#.............#', '#.#####.#####.#', '#.............#', '#.............#', '#.#.#####.##..#', '#.#.........#.#', '#...###.......#', '###############'],
    start: [1, 4], exit: [13, 4],
    switches: [{ id: 'key-c', at: [4, 4], mode: 'latch' }],
    doors: [{ at: [10, 4], requires: ['key-c'] }],
    portals: [{ id: 'arch-a', at: [1, 6], link: 'arch-b' }, { id: 'arch-b', at: [13, 2], link: 'arch-a' }],
    movingWalls: [], lasers: [], crystals: [[5, 1], [9, 7]],
    hiddenPaths: [{ at: [7, 2], revealSwitchId: 'key-c' }],
  },
  {
    id: 'maze-04', number: 4, world: 1, name: 'False Wall Gallery', hint: 'Echo the switch to reveal the hidden passage.',
    map: ['###############', '#...#.........#', '#...#.#######.#', '#.............#', '#.............#', '#.#####.###...#', '#.....#.......#', '#.###...#####.#', '###############'],
    start: [1, 4], exit: [13, 4],
    switches: [{ id: 'gallery-d', at: [3, 4], mode: 'pressure' }],
    doors: [{ at: [11, 4], requires: ['gallery-d'] }],
    portals: [{ id: 'gallery-in', at: [2, 1], link: 'gallery-out' }, { id: 'gallery-out', at: [13, 7], link: 'gallery-in' }],
    movingWalls: [], lasers: [], crystals: [[5, 1], [10, 6]],
    hiddenPaths: [{ at: [1, 2], revealSwitchId: 'gallery-d' }, { at: [7, 6], revealSwitchId: 'gallery-d' }],
  },
  {
    id: 'maze-05', number: 5, world: 1, name: 'Linked Chambers', hint: 'The portals connect distant rooms; the exit route stays open.',
    map: ['###############', '#.....#.......#', '#.###.#.###.#.#', '#.............#', '#.............#', '#.#.#####.#...#', '#.#.........#.#', '#.......###...#', '###############'],
    start: [1, 4], exit: [13, 4],
    switches: [{ id: 'chamber-e', at: [6, 4], mode: 'latch' }],
    doors: [{ at: [9, 4], requires: ['chamber-e'] }],
    portals: [{ id: 'one', at: [5, 2], link: 'two' }, { id: 'two', at: [11, 6], link: 'one' }],
    movingWalls: [], lasers: [], crystals: [[2, 1], [12, 1], [3, 1], [11, 1]],
    hiddenPaths: [{ at: [7, 2], revealSwitchId: 'chamber-e' }],
  },
  {
    id: 'maze-06', number: 6, world: 1, name: 'Labyrinth Crown', hint: 'Record the central-room switch, then take the long exit hall.',
    map: ['###############', '#.............#', '###.###.###.###', '#.............#', '#.............#', '#...###.###...#', '#.............#', '#.#####...###.#', '###############'],
    start: [1, 4], exit: [13, 4],
    switches: [{ id: 'crown-f', at: [7, 4], mode: 'pressure' }],
    doors: [{ at: [11, 4], requires: ['crown-f'] }],
    portals: [{ id: 'crown-west', at: [3, 2], link: 'crown-east' }, { id: 'crown-east', at: [12, 6], link: 'crown-west' }],
    movingWalls: [], lasers: [], crystals: [[2, 1], [12, 1], [4, 1], [10, 1]],
    hiddenPaths: [{ at: [11, 2], revealSwitchId: 'crown-f' }],
  },
  {
    id: 'glitch-01', number: 1, world: 2, name: 'Flicker Step', hint: 'Watch the laser rhythm before crossing its lane.',
    map: ['###############', '#...#.........#', '#...#.###.###.#', '#.............#', '#.............#', '#.###.###.#...#', '#.........#...#', '#...#.....#...#', '###############'],
    start: [1, 4], exit: [13, 4],
    switches: [{ id: 'glitch-a', at: [3, 4], mode: 'pressure' }],
    doors: [{ at: [11, 4], requires: ['glitch-a'] }],
    portals: [], movingWalls: [{ path: [[7, 3], [8, 3], [9, 3]], speed: 1.9, hazard: true }],
    lasers: [{ at: [6, 3], periodMs: 1800, activeMs: 650, phaseMs: 0 }],
    crystals: [[2, 1], [12, 7]], hiddenPaths: [],
  },
  {
    id: 'glitch-02', number: 2, world: 2, name: 'Phase Offset', hint: 'The two beams cycle out of sync.',
    map: ['###############', '#.............#', '#.###.#####.#.#', '#.............#', '#.............#', '#.#.#####.###.#', '#.............#', '#...#...#.....#', '###############'],
    start: [1, 4], exit: [13, 4],
    switches: [{ id: 'glitch-b', at: [4, 4], mode: 'latch' }],
    doors: [{ at: [10, 4], requires: ['glitch-b'] }],
    portals: [], movingWalls: [{ path: [[5, 3], [6, 3]], speed: 2.2, hazard: true }],
    lasers: [
      { at: [8, 3], periodMs: 2100, activeMs: 700, phaseMs: 0 },
      { at: [11, 3], periodMs: 2100, activeMs: 700, phaseMs: 1050 },
    ],
    crystals: [[2, 1], [12, 1], [12, 7]], hiddenPaths: [],
  },
  {
    id: 'glitch-03', number: 3, world: 2, name: 'Broken Timing', hint: 'Cross the upper beam during its dark interval.',
    map: ['###############', '#.....#.......#', '#.###.#.#####.#', '#.............#', '#.............#', '#.#####.###...#', '#.............#', '#...###.......#', '###############'],
    start: [1, 4], exit: [13, 4],
    switches: [{ id: 'glitch-c', at: [3, 4], mode: 'pressure' }],
    doors: [{ at: [9, 4], requires: ['glitch-c'], timedMs: 2200 }],
    portals: [],     movingWalls: [{ path: [[6, 3], [7, 3], [8, 3]], speed: 2.7, hazard: true }],
    lasers: [{ at: [10, 1], periodMs: 1600, activeMs: 500, phaseMs: 350 }],
    crystals: [[2, 1], [12, 7]], hiddenPaths: [],
  },
  {
    id: 'glitch-04', number: 4, world: 2, name: 'Redline Circuit', hint: 'Both patrols are dangerous; use the gaps between cycles.',
    map: ['###############', '#...#.........#', '#...#.#####.#.#', '#.............#', '#.............#', '#.###.#.#####.#', '#.....#.......#', '#.....#...#...#', '###############'],
    start: [1, 4], exit: [13, 4],
    switches: [{ id: 'glitch-d', at: [5, 4], mode: 'latch' }],
    doors: [{ at: [11, 4], requires: ['glitch-d'] }],
    portals: [], movingWalls: [
      { path: [[6, 3], [7, 3], [8, 3]], speed: 2.5, hazard: true },
      { path: [[7, 6], [8, 6]], speed: 1.8, hazard: true },
    ],
    lasers: [{ at: [3, 2], periodMs: 1900, activeMs: 900, phaseMs: 400 }],
    crystals: [[2, 1], [12, 1], [12, 7]], hiddenPaths: [],
  },
  {
    id: 'glitch-05', number: 5, world: 2, name: 'Narrow Window', hint: 'A short gate timer rewards a clean run through the beam.',
    map: ['###############', '#.............#', '#.###.###.###.#', '#.............#', '#.............#', '#.###.###.###.#', '#.............#', '#...#.....#...#', '###############'],
    start: [1, 4], exit: [13, 4],
    switches: [{ id: 'glitch-e', at: [3, 4], mode: 'pressure' }],
    doors: [{ at: [9, 4], requires: ['glitch-e'], timedMs: 1200 }],
    portals: [], movingWalls: [{ path: [[6, 3], [7, 3], [8, 3]], speed: 3.1, hazard: true }],
    lasers: [
      { at: [5, 5], periodMs: 1450, activeMs: 500, phaseMs: 200 },
      { at: [11, 3], periodMs: 1700, activeMs: 550, phaseMs: 850 },
    ],
    crystals: [[2, 1], [12, 1], [12, 7]], hiddenPaths: [],
  },
  {
    id: 'glitch-06', number: 6, world: 2, name: 'Unstable Core', hint: 'Read the alternating beams, then sprint past the moving hazard.',
    map: ['###############', '#.....#.......#', '#.###.#.###.#.#', '#.............#', '#.............#', '#.#.###.#####.#', '#.............#', '#...#.........#', '###############'],
    start: [1, 4], exit: [13, 4],
    switches: [{ id: 'glitch-f', at: [4, 4], mode: 'latch' }],
    doors: [{ at: [10, 4], requires: ['glitch-f'], timedMs: 1500 }],
    portals: [], movingWalls: [
      { path: [[5, 3], [6, 3], [7, 3]], speed: 3.4, hazard: true },
      { path: [[8, 3], [9, 3]], speed: 2.4, hazard: true },
    ],
    lasers: [
      { at: [3, 1], periodMs: 1400, activeMs: 620, phaseMs: 0 },
      { at: [12, 6], periodMs: 1900, activeMs: 750, phaseMs: 950 },
    ],
    crystals: [[2, 1], [12, 1], [2, 7], [12, 7]], hiddenPaths: [],
  },
  {
    id: 'paradox-01', number: 1, world: 3, name: 'Echo Lesson', hint: 'Record a route to the echo-only switch.',
    map: ['###############', '#.....#.......#', '#.###.#.#####.#', '#.............#', '#.............#', '#.#####.###...#', '#.............#', '#...#.....#...#', '###############'],
    start: [1, 4], exit: [13, 4],
    switches: [{ id: 'echo-a', at: [3, 4], mode: 'echo' }],
    doors: [{ at: [9, 4], requires: ['echo-a'] }],
    portals: [], movingWalls: [], lasers: [], crystals: [[2, 1], [12, 7]], hiddenPaths: [], maxEchoes: 2,
  },
  {
    id: 'paradox-02', number: 2, world: 3, name: 'Two Memories', hint: 'Leave one echo on each switch at the same time.',
    map: ['###############', '#.............#', '#.###.#####.#.#', '#.............#', '#.............#', '#.#.#####.###.#', '#.............#', '#.....#.......#', '###############'],
    start: [1, 4], exit: [13, 4],
    switches: [{ id: 'echo-b1', at: [3, 4], mode: 'echo' }, { id: 'echo-b2', at: [7, 4], mode: 'echo' }],
    doors: [{ at: [10, 4], requires: ['echo-b1', 'echo-b2'] }],
    portals: [], movingWalls: [], lasers: [], crystals: [[2, 1], [12, 1], [12, 7]], hiddenPaths: [],
    sequence: ['echo-b1', 'echo-b2'], maxEchoes: 2,
  },
  {
    id: 'paradox-03', number: 3, world: 3, name: 'Order of Silence', hint: 'Activate the echo marks in sequence: first, second, final.',
    map: ['###############', '#...#.........#', '#...#.###.###.#', '#.............#', '#.............#', '#.###.#####...#', '#.............#', '#...#...#.....#', '###############'],
    start: [1, 4], exit: [13, 4],
    switches: [
      { id: 'echo-c1', at: [3, 4], mode: 'echo' },
      { id: 'echo-c2', at: [7, 4], mode: 'echo' },
      { id: 'echo-c3', at: [11, 4], mode: 'echo' },
    ],
    doors: [{ at: [12, 4], requires: ['echo-c1', 'echo-c2', 'echo-c3'] }],
    portals: [], movingWalls: [], lasers: [], crystals: [[2, 1], [12, 7]], hiddenPaths: [],
    sequence: ['echo-c1', 'echo-c2', 'echo-c3'], maxEchoes: 3,
  },
  {
    id: 'paradox-04', number: 4, world: 3, name: 'Parallax Rooms', hint: 'A three-echo sequence opens the far door.',
    map: ['###############', '#.............#', '###.###.###.###', '#.............#', '#.............#', '#.#.#####.#...#', '#.............#', '#...###.......#', '###############'],
    start: [1, 4], exit: [13, 4],
    switches: [{ id: 'echo-d1', at: [2, 4], mode: 'echo' }, { id: 'echo-d2', at: [6, 4], mode: 'echo' }, { id: 'echo-d3', at: [10, 4], mode: 'echo' }],
    doors: [{ at: [12, 4], requires: ['echo-d1', 'echo-d2', 'echo-d3'] }],
    portals: [], movingWalls: [], lasers: [], crystals: [[2, 1], [12, 1], [12, 7]], hiddenPaths: [],
    sequence: ['echo-d2', 'echo-d1', 'echo-d3'], maxEchoes: 3,
  },
  {
    id: 'paradox-05', number: 5, world: 3, name: 'Remembered Switches', hint: 'The switches stay active only while their echoes remain.',
    map: ['###############', '#.....#.......#', '#.###.#.#####.#', '#.............#', '#.............#', '#.#####.#.###.#', '#.......#.....#', '#...#.........#', '###############'],
    start: [1, 4], exit: [13, 4],
    switches: [{ id: 'echo-e1', at: [4, 4], mode: 'echo' }, { id: 'echo-e2', at: [8, 4], mode: 'echo' }],
    doors: [{ at: [11, 4], requires: ['echo-e1', 'echo-e2'] }],
    portals: [], movingWalls: [], lasers: [], crystals: [[2, 1], [12, 1], [2, 7], [12, 7]], hiddenPaths: [],
    sequence: ['echo-e1', 'echo-e2'], maxEchoes: 2,
  },
  {
    id: 'paradox-06', number: 6, world: 3, name: 'The Unwritten Path', hint: 'Three echoes, one order, no room for a mistaken memory.',
    map: ['###############', '#.............#', '#.###.###.###.#', '#.............#', '#.............#', '#.###.#.#####.#', '#.............#', '#.....#...#...#', '###############'],
    start: [1, 4], exit: [13, 4],
    switches: [{ id: 'echo-f1', at: [3, 4], mode: 'echo' }, { id: 'echo-f2', at: [7, 4], mode: 'echo' }, { id: 'echo-f3', at: [11, 4], mode: 'echo' }],
    doors: [{ at: [12, 4], requires: ['echo-f1', 'echo-f2', 'echo-f3'] }],
    portals: [], movingWalls: [], lasers: [], crystals: [[2, 1], [12, 7]], hiddenPaths: [],
    sequence: ['echo-f3', 'echo-f1', 'echo-f2'], maxEchoes: 3,
  },
  {
    id: 'singularity-01', number: 1, world: 4, name: 'Gravity Well', hint: 'Record an echo on the latch, then cross the timed gate and patrol.',
    map: ['###############', '#.....#.......#', '#.###.#.#####.#', '#.............#', '#.............#', '#.#.#####.###.#', '#.............#', '#...#.........#', '###############'],
    start: [1, 4], exit: [13, 4],
    switches: [{ id: 'well-a', at: [3, 4], mode: 'latch' }],
    doors: [{ at: [9, 4], requires: ['well-a'], timedMs: 2400 }],
    portals: [{ id: 'well-west', at: [1, 2], link: 'well-east' }, { id: 'well-east', at: [12, 6], link: 'well-west' }],
    movingWalls: [{ path: [[6, 3], [7, 3]], speed: 2.2 }],     lasers: [{ at: [10, 3], periodMs: 1900, activeMs: 700, phaseMs: 250 }],
    crystals: [[2, 1], [12, 1], [12, 7]], hiddenPaths: [],
  },
  {
    id: 'singularity-02', number: 2, world: 4, name: 'Orbiting Rooms', hint: 'Reveal a shortcut, then use both echoes at once.',
    map: ['###############', '#.............#', '#.###.#####.#.#', '#.............#', '#.............#', '#.#####.###...#', '#.............#', '#...#...#.....#', '###############'],
    start: [1, 4], exit: [13, 4],
    switches: [{ id: 'orbit-b1', at: [3, 4], mode: 'echo' }, { id: 'orbit-b2', at: [7, 4], mode: 'echo' }],
    doors: [{ at: [11, 4], requires: ['orbit-b1', 'orbit-b2'] }],
    portals: [{ id: 'orbit-a', at: [2, 1], link: 'orbit-b' }, { id: 'orbit-b', at: [12, 7], link: 'orbit-a' }],
    movingWalls: [{ path: [[5, 3], [6, 3]], speed: 2.4 }], lasers: [],
    crystals: [[4, 1], [10, 7]], hiddenPaths: [{ at: [11, 2], revealSwitchId: 'orbit-b1' }], maxEchoes: 2,
  },
  {
    id: 'singularity-03', number: 3, world: 4, name: 'Event Horizon', hint: 'The beams alternate while the hazard patrols the lower chamber.',
    map: ['###############', '#...#.........#', '#...#.#####.#.#', '#.............#', '#.............#', '#.###.###.###.#', '#.............#', '#.....#.......#', '###############'],
    start: [1, 4], exit: [13, 4],
    switches: [{ id: 'horizon-c', at: [4, 4], mode: 'pressure' }],
    doors: [{ at: [10, 4], requires: ['horizon-c'], timedMs: 1750 }],
    portals: [], movingWalls: [{ path: [[6, 3], [7, 3], [8, 3]], speed: 2.8, hazard: true }],
    lasers: [
      { at: [3, 2], periodMs: 1600, activeMs: 600, phaseMs: 0 },
      { at: [11, 2], periodMs: 1600, activeMs: 600, phaseMs: 800 },
    ],
    crystals: [[2, 1], [12, 1], [12, 7]], hiddenPaths: [],
  },
  {
    id: 'singularity-04', number: 4, world: 4, name: 'Convergent Memory', hint: 'Follow the required echo order while keeping the portal route in mind.',
    map: ['###############', '#.............#', '###.###.###.###', '#.............#', '#.............#', '#.#.#####.###.#', '#.............#', '#...###...#...#', '###############'],
    start: [1, 4], exit: [13, 4],
    switches: [{ id: 'memory-d1', at: [3, 4], mode: 'echo' }, { id: 'memory-d2', at: [7, 4], mode: 'echo' }, { id: 'memory-d3', at: [11, 4], mode: 'echo' }],
    doors: [{ at: [12, 4], requires: ['memory-d1', 'memory-d2', 'memory-d3'] }],
    portals: [{ id: 'memory-n', at: [2, 1], link: 'memory-s' }, { id: 'memory-s', at: [12, 7], link: 'memory-n' }],
    movingWalls: [{ path: [[5, 3], [6, 3]], speed: 2.6 }], lasers: [{ at: [9, 5], periodMs: 1700, activeMs: 650, phaseMs: 500 }],
    crystals: [[4, 1], [10, 1]], hiddenPaths: [{ at: [7, 2], revealSwitchId: 'memory-d1' }],
    sequence: ['memory-d2', 'memory-d1', 'memory-d3'], maxEchoes: 3,
  },
  {
    id: 'singularity-05', number: 5, world: 4, name: 'Collapse Sequence', hint: 'Echo the first latch; then solve the later gates in sequence.',
    map: ['###############', '#.....#.......#', '#.###.#.###.#.#', '#.............#', '#.............#', '#.#####.#####.#', '#.............#', '#...#.........#', '###############'],
    start: [1, 4], exit: [13, 4],
    switches: [{ id: 'collapse-e1', at: [3, 4], mode: 'latch' }, { id: 'collapse-e2', at: [7, 4], mode: 'echo' }, { id: 'collapse-e3', at: [10, 4], mode: 'echo' }],
    doors: [{ at: [5, 4], requires: ['collapse-e1'] }, { at: [12, 4], requires: ['collapse-e2', 'collapse-e3'], timedMs: 2100 }],
    portals: [{ id: 'collapse-west', at: [1, 2], link: 'collapse-east' }, { id: 'collapse-east', at: [12, 6], link: 'collapse-west' }],
    movingWalls: [{ path: [[6, 3], [7, 3], [8, 3]], speed: 3.1, hazard: true }],
    lasers: [{ at: [9, 3], periodMs: 1500, activeMs: 500, phaseMs: 300 }],
    crystals: [[2, 1], [12, 1], [2, 7], [11, 7]], hiddenPaths: [{ at: [7, 2], revealSwitchId: 'collapse-e1' }],
    sequence: ['collapse-e2', 'collapse-e3'], maxEchoes: 2,
  },
  {
    id: 'singularity-06', number: 6, world: 4, name: 'Singularity', hint: 'One last sequence: hold the echoes, outrun the hazard, and escape.',
    map: ['###############', '#.............#', '#.###.###.###.#', '#.............#', '#.............#', '#.#.#####.#...#', '#.............#', '#.....#.......#', '###############'],
    start: [1, 4], exit: [13, 4],
    switches: [
      { id: 'final-1', at: [3, 4], mode: 'echo' },
      { id: 'final-2', at: [7, 4], mode: 'echo' },
      { id: 'final-3', at: [10, 4], mode: 'latch' },
    ],
    doors: [{ at: [5, 4], requires: ['final-1'] }, { at: [12, 4], requires: ['final-2', 'final-3'], timedMs: 1600 }],
    portals: [{ id: 'final-alpha', at: [2, 1], link: 'final-omega' }, { id: 'final-omega', at: [12, 7], link: 'final-alpha' }],
    movingWalls: [
      { path: [[6, 3], [7, 3], [8, 3]], speed: 3.5, hazard: true },
      { path: [[9, 3], [10, 3]], speed: 2.8, hazard: true },
    ],
    lasers: [
      { at: [4, 1], periodMs: 1450, activeMs: 620, phaseMs: 0 },
      { at: [11, 1], periodMs: 1850, activeMs: 700, phaseMs: 925 },
    ],
    crystals: [[2, 7], [12, 1]], hiddenPaths: [{ at: [5, 2], revealSwitchId: 'final-3' }],
    sequence: ['final-1', 'final-2'], maxEchoes: 3,
  },
];

export const LEVELS = LEVEL_DATA.map(reshapeLevel);
