import { describe, expect, it } from 'vitest';
import {
  GRID,
  LEVELS,
  SIGNAL_MOVES,
  START_HEAD,
  getGateStep,
  getTickRate,
  queueDirection,
  spawnSignalFruit,
  startLevelState,
  stepGame,
  wallKey,
  type BoundaryMode,
  type Direction,
  type GameState,
  type Point,
} from './engine';

const modes: BoundaryMode[] = ['solid', 'wrap'];
const audit = process.env.ARCADE_ROUTE_AUDIT === '1';
const routes = modes.flatMap((mode) => [true, false].map((chaseSignal) => ({ mode, chaseSignal })));
const directions = [
  { x: 1, y: 0 },
  { x: 0, y: -1 },
  { x: 0, y: 1 },
  { x: -1, y: 0 },
];
const key = ({ x, y }: Point) => wallKey(x, y);
const inBounds = ({ x, y }: Point) => x >= 0 && y >= 0 && x < GRID && y < GRID;
const offset = (p: Point, d: Direction, amount = 1) => ({ x: p.x + amount * d.x, y: p.y + amount * d.y });

function random(seed: number) {
  let n = Math.imul(seed, 2654435761);
  return () => (n = (Math.imul(n, 1664525) + 1013904223) >>> 0) / 4294967296;
}

// Independent route finder. Replays its instructions via the actual input
// queue and simulation, rather than warping the snake onto each apple.
function route(state: GameState, mode: BoundaryMode, goal: Point): Direction[] {
  const queue = [{ cell: state.snake[0], path: [] as Direction[] }];
  const visited = new Set(state.snake.map(key));
  const portals = LEVELS[state.levelIndex].portals;
  for (const { cell, path } of queue) {
    const dir = path.at(-1) ?? state.direction;
    for (const turn of directions) {
      if (dir.x + turn.x === 0 && dir.y + turn.y === 0) continue;
      let next = offset(cell, turn);
      if (mode === 'wrap') next = { x: (next.x + GRID) % GRID, y: (next.y + GRID) % GRID };
      if (!inBounds(next) || visited.has(key(next)) || state.activeWalls.has(key(next))) continue;
      if (
        goal === state.signalFruit &&
        state.applesOnLevel + 1 === LEVELS[state.levelIndex].target &&
        key(next) === key(state.apple!)
      )
        continue;
      if (portals && portals.some((p) => key(p) === key(next))) {
        next = portals.find((p) => key(p) !== key(next))!;
        if (visited.has(key(next))) continue;
      }
      if (key(next) === key(goal)) return [...path, turn];
      visited.add(key(next));
      queue.push({ cell: next, path: [...path, turn] });
    }
  }
  throw new Error(`No route to ${key(goal)} in ${LEVELS[state.levelIndex].title} / ${mode}`);
}

describe.each(LEVELS.map((level, index) => ({ level, index })))('$level.title', ({ level, index }) => {
  it('keeps a safe opening even at 2x and allows both initial turns', () => {
    let state = startLevelState(index, 0, 'solid');
    for (const part of state.snake) expect(state.activeWalls.has(key(part))).toBe(false);
    for (const y of [-1, 1]) {
      const turn = queueDirection(state, { x: 0, y });
      expect(stepGame(turn, 'solid', 0).state.phase).toBe('playing');
    }
    for (let i = 1; i <= 12; i++) {
      state = stepGame(state, 'solid', 0).state;
      expect(state.snake[0]).toEqual(offset(START_HEAD, directions[0], i));
      expect(state.phase).toBe('playing');
    }
    expect(getTickRate(index, 2) * 12).toBeGreaterThan(1100);
  });

  it('has no enclosed fruit pockets, blind alleys or unsafe tunnel exits', () => {
    const entries = [...level.walls, ...(level.gates ?? []), ...(level.portals ?? [])];
    expect(entries.every(inBounds)).toBe(true);
    expect(new Set(entries.map(key)).size).toBe(entries.length);
    expect(level.orchards).toHaveLength(level.target);
    for (const p of level.orchards.flat()) {
      expect(inBounds(p) && entries.every((entry) => key(entry) !== key(p))).toBe(true);
    }
    const steps = new Set([0, ...(level.gates?.map((g) => g.opensAt) ?? [])]);
    for (const step of steps) {
      const gates = level.gates?.filter((g) => g.opensAt > step) ?? [];
      // Every free square should be reachable even if the player avoids tunnels.
      const blocked = new Set([...level.walls, ...gates, ...(level.portals ?? [])].map(key));
      const open = (p: Point) => inBounds(p) && !blocked.has(key(p));
      const seen = new Map([[key(START_HEAD), START_HEAD]]);
      let minDegree = 4;
      for (const p of seen.values()) {
        const neighbours = directions.map((d) => offset(p, d)).filter(open);
        minDegree = Math.min(minDegree, neighbours.length);
        for (const q of neighbours) seen.set(key(q), q);
      }
      expect(seen.size + blocked.size).toBe(GRID ** 2);
      expect(minDegree).toBeGreaterThanOrEqual(2);
      for (const p of level.portals ?? []) {
        for (const d of directions) expect([1, 2].every((n) => open(offset(p, d, n)))).toBe(true);
      }
    }
  });

  it.each(routes)('$mode, chase bonus $chaseSignal: replays turns to completion', ({ mode, chaseSignal }) => {
    const movesTaken = [];
    let bonuses = 0;
    for (let seed = 1; seed <= (audit ? 100 : 8); seed++) {
      const rng = random(seed);
      let state = startLevelState(index, 0, mode, rng);
      let tunnels = 0;
      let gates = 0;
      while (state.phase === 'playing') {
        const goal = (chaseSignal && state.signalFruit) || state.apple!;
        for (const turn of route(state, mode, goal)) {
          const result = stepGame(queueDirection(state, turn), mode, 0, rng);
          state = result.state;
          for (const event of result.events) {
            if (event.type === 'portal') tunnels++;
            if (event.type === 'tone' && event.kind === 'signal') bonuses++;
            if (event.type === 'open_gates') {
              gates++;
              for (const p of event.cells) {
                expect(getGateStep(level, p)).toBe(state.applesOnLevel);
                expect(state.activeWalls.has(key(p))).toBe(false);
              }
            }
            if (event.type === 'spawn_signal') {
              state = spawnSignalFruit(state, rng, mode);
              const moves = route(state, mode, state.signalFruit!).length;
              expect(moves).toBeGreaterThanOrEqual(4);
              expect(moves).toBeLessThanOrEqual(10);
              expect(state.signalMovesLeft).toBe(SIGNAL_MOVES);
            }
          }
          if (chaseSignal && state.signalFruit && goal !== state.signalFruit) break;
        }
      }
      expect(state.phase).toBe(index + 1 === LEVELS.length ? 'complete' : 'levelTransition');
      expect(state.applesOnLevel).toBe(level.target);
      expect(gates).toBe(new Set(level.gates?.map((g) => g.opensAt)).size);
      if (index === 2) expect(tunnels).toBeGreaterThanOrEqual(1);
      movesTaken.push(level.steps - state.stepsLeft);
    }
    if (chaseSignal) expect(bonuses).toBe(movesTaken.length * (level.target >= 5 ? 2 : 1));
    if (audit) {
      const average = movesTaken.reduce((sum, value) => sum + value, 0) / movesTaken.length;
      console.info(level.title, mode, chaseSignal ? 'bonus' : 'direct', {
        min: Math.min(...movesTaken),
        average,
        max: Math.max(...movesTaken),
        bonuses,
      });
    }
  });
});

describe('arcade mechanics', () => {
  it('eats the opening fruit without input, then asks for a turn', () => {
    let state = startLevelState(0, 0, 'solid');
    for (let i = 0; i < 5; i++) state = stepGame(state, 'solid', 0).state;
    expect(state.applesOnLevel).toBe(1);
    expect(state.apple!.y).not.toBe(START_HEAD.y);
  });

  it('starts in the orchard with a red apple, unless the molt theme supplies weights', () => {
    expect(startLevelState(0, 0, 'wrap', () => 0.9).apple?.fruitType).toBe('happy_apple');
    expect(startLevelState(0, 0, 'wrap', () => 0.9, {}).apple?.fruitType).toBe('happy_apple');
    expect(startLevelState(0, 0, 'wrap', () => 0.9, { calm_dew: 1 }).apple?.fruitType).toBe('calm_dew');
    expect(startLevelState(3, 0, 'wrap', () => 0.9).apple).toMatchObject({ x: 6, y: 7 });
  });

  it('keeps the exit direction and the buffered turn when tunnelling', () => {
    const state = startLevelState(2, 0, 'solid');
    const [from, to] = LEVELS[2].portals!;
    const before = { ...state, snake: [{ x: from.x, y: from.y + 1 }, ...state.snake.slice(1)] };
    const queued = queueDirection(queueDirection(before, directions[1]), directions[3]);
    const arrival = stepGame(queued, 'solid', 0);
    expect(arrival.events).toContainEqual({ type: 'portal', from, to });
    expect(arrival.state.direction).toEqual(directions[1]);
    expect(arrival.state.snake[0]).toEqual(to);
    expect(stepGame(arrival.state, 'solid', 0).state.snake[0]).toEqual(offset(to, directions[3]));
    for (const blocked of [from, to]) {
      const blockedRun = { ...queued, snake: [queued.snake[0], blocked, queued.snake[2]] };
      expect(stepGame(blockedRun, 'solid', 0).state.endReason).toBe('SELF');
    }
  });

  it('opens gates before the next step without mutating the previous board', () => {
    const state = startLevelState(3, 0, 'solid', () => 0);
    const gate = LEVELS[3].gates![0];
    const approach = { ...state, snake: [{ x: gate.x, y: gate.y + 2 }, ...state.snake.slice(1)] };
    const result = stepGame(queueDirection(approach, directions[1]), 'solid', 0);
    expect(state.activeWalls.has(key(gate))).toBe(true);
    expect(result.state.activeWalls.has(key(gate))).toBe(false);
    expect(stepGame(result.state, 'solid', 0).state.snake[0]).toEqual({ x: gate.x, y: gate.y });
    expect(startLevelState(3, 0, 'solid').activeWalls.has(key(gate))).toBe(true);
  });

  it('counts only completed moves, including a catch on the last signal move', () => {
    const state = spawnSignalFruit(startLevelState(0, 0, 'wrap'));
    const paused = { ...state, phase: 'paused' as const };
    expect(stepGame(paused, 'wrap', 0).state).toBe(paused);
    const last = { ...state, signalMovesLeft: 1 };
    const expired = stepGame(last, 'wrap', 0);
    expect(expired.state.signalFruit).toBeNull();
    expect(expired.state.score).toBe(0);
    const caught = stepGame({ ...last, signalFruit: { x: 3, y: 8 } }, 'wrap', 0);
    expect(caught.state.score).toBe(25);
    expect(caught.state.signalMovesLeft).toBe(0);
  });

  it('avoids a last apple beyond the remaining moves and respects a buffered turn', () => {
    const start = startLevelState(0, 0, 'solid');
    const approach = {
      ...start,
      stepsLeft: 3,
      applesOnLevel: 1,
      apple: { ...start.apple!, x: 2, y: 7 },
    };
    const queued = queueDirection(queueDirection(approach, directions[1]), directions[0]);
    const next = stepGame(queued, 'solid', 0, () => 0).state;
    expect(next.stepsLeft).toBe(2);
    expect(spawnSignalFruit(next, () => 0, 'solid')).toBe(next);
    expect(next.apple!.x).toBeGreaterThanOrEqual(3);
    expect(route(next, 'solid', next.apple!).length).toBeLessThanOrEqual(2);
    const tooLate = stepGame({ ...queued, stepsLeft: 2 }, 'solid', 0, () => 0).state;
    expect(route(tooLate, 'solid', tooLate.apple!).length).toBeGreaterThan(1);
  });

  it('keeps classic endless free of level hazards, limits and transitions', () => {
    let state = startLevelState(3, 0, 'solid', () => 0, undefined, true);
    expect(state.levelIndex).toBe(0);
    expect(state.apple!.y).toBe(START_HEAD.y);
    expect(state.apple!.x).toBeGreaterThan(START_HEAD.x);
    expect(state.activeWalls.size).toBe(0);
    for (let n = 1; n <= 6; n++) {
      const apple = { ...state.apple!, x: state.snake[0].x + 1, y: state.snake[0].y };
      const result = stepGame({ ...state, apple }, 'solid', 0);
      state = result.state;
      expect(state.phase).toBe('playing');
      expect(state.stepsLeft).toBe(0);
      expect(result.events.some((e) => e.type === 'spawn_signal')).toBe(n % 3 === 0);
    }
  });
});
