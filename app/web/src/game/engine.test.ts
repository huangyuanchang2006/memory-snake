import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  BASE_TICK,
  GRID,
  LEVELS,
  MIN_TICK,
  START_HEAD,
  TOTAL_LEVELS,
  SnakeAudioController,
  clearSignalFruit,
  getTickRate,
  loadArcadePrefs,
  queueDirection,
  saveArcadePref,
  saveBestScore,
  spawnSignalFruit,
  startLevelState,
  stepGame,
  tickClock,
  wallKey,
} from './engine';
import type { GameState } from './engine';

const START_CLEARANCE = 8;
const firstFreeCell = () => 0;

function start(levelIndex = 0): GameState {
  return startLevelState(levelIndex, 0, 'solid', firstFreeCell);
}

function withAppleAhead(state: GameState): GameState {
  const head = state.snake[0];
  return {
    ...state,
    apple: { x: head.x + state.queuedDirection.x, y: head.y + state.queuedDirection.y },
  };
}

describe('campaign layout', () => {
  it('has all 12 levels in legacy order', () => {
    expect(TOTAL_LEVELS).toBe(12);
    expect(LEVELS.map(({ name }) => name)).toEqual([
      'OPEN FIELD', 'CROSS SIGNAL', 'FOUR PILLARS', 'SLOW ZIGZAG', 'QUIET COURTYARD',
      'WRAP AROUND', 'THREE GATES', 'GREEN ROOMS', 'NIGHT BRIDGE', 'SIGNAL LOOP',
      'LAST TUNNEL', 'THE DEEP END',
    ]);
  });

  it.each([1, 2, 3, 4, 5])('keeps an eight-cell opening lane on level %i', (levelNumber) => {
    const state = start(levelNumber - 1);
    expect(state.snake[0]).toEqual(START_HEAD);
    for (let offset = 1; offset <= START_CLEARANCE; offset += 1) {
      expect(state.activeWalls.has(wallKey(START_HEAD.x + offset, START_HEAD.y))).toBe(false);
    }
  });

  it('adjusts tick rate for pace and level while enforcing the minimum', () => {
    expect(getTickRate(0, 0.75)).toBe(BASE_TICK / 0.75);
    expect(getTickRate(3, 1)).toBe(148);
    expect(getTickRate(3, 1.5)).toBe(148 / 1.5);
    expect(getTickRate(11, 2)).toBe(MIN_TICK);
  });
});

describe('queueDirection', () => {
  it('allows turns and ignores reversal against the current direction', () => {
    const state = start();
    expect(queueDirection(state, { x: -1, y: 0 })).toBe(state);

    const turned = queueDirection(state, { x: 0, y: -1 });
    expect(turned.queuedDirection).toEqual({ x: 0, y: -1 });
    expect(turned.direction).toEqual({ x: 1, y: 0 });
    expect(queueDirection(turned, { x: -1, y: 0 })).toBe(turned);
    expect(state.queuedDirection).toEqual({ x: 1, y: 0 });
  });
});

describe('stepGame', () => {
  it('moves in the queued direction and removes the tail', () => {
    const initial = queueDirection(start(), { x: 0, y: 1 });
    const result = stepGame(initial, 'solid', 0, firstFreeCell);

    expect(result.events).toEqual([]);
    expect(result.state.direction).toEqual({ x: 0, y: 1 });
    expect(result.state.snake).toEqual([{ x: 2, y: 9 }, ...initial.snake.slice(0, -1)]);
    expect(initial.snake[0]).toEqual(START_HEAD);
  });

  it('awards 10 points, grows, and plays the eat tone on an apple', () => {
    const initial = withAppleAhead(start());
    const { state, events } = stepGame(initial, 'solid', 0, firstFreeCell);

    expect(state).toMatchObject({ score: 10, levelScore: 10, applesOnLevel: 1 });
    expect(state.snake).toEqual([initial.apple, ...initial.snake]);
    expect(state.apple).toEqual({ x: 0, y: 0 });
    expect(state.signalFruit).toBeNull();
    expect(events).toEqual([
      { type: 'tone', kind: 'eat' },
      { type: 'toast', message: '+10 · +1 segment · length 4' },
    ]);
    expect(initial.score).toBe(0);
    expect(initial.snake).toHaveLength(3);
  });

  it.each([
    { levelIndex: 0, applesOnLevel: 1 },
    { levelIndex: 8, applesOnLevel: 3 },
  ])('requests a Signal Fruit from $applesOnLevel apples on level index $levelIndex', ({
    levelIndex,
    applesOnLevel,
  }) => {
    const initial = withAppleAhead({ ...start(levelIndex), applesOnLevel });
    const { state, events } = stepGame(initial, 'solid', 0, firstFreeCell);

    expect(events).toContainEqual({ type: 'spawn_signal' });
    expect(state.signalFruit).toBeNull();
    expect(spawnSignalFruit(state, firstFreeCell)).toMatchObject({
      signalFruit: { x: 1, y: 0 },
      signalStatus: 'signal fruit live',
    });
  });

  it('clears the level at its target and records a new best', () => {
    const initial = withAppleAhead({
      ...start(),
      applesOnLevel: LEVELS[0].target - 1,
      signalFruit: { x: 8, y: 8 },
      score: 20,
    });
    const { state, events } = stepGame(initial, 'solid', 20, firstFreeCell);

    expect(state).toMatchObject({ phase: 'levelTransition', score: 30, isNewBest: true, signalFruit: null });
    expect(events).toContainEqual({ type: 'clear_signal' });
    expect(events).toContainEqual({ type: 'tone', kind: 'level' });
    expect(events).toContainEqual({ type: 'level_cleared' });
  });

  it('clears the campaign when the last level reaches its target', () => {
    const levelIndex = TOTAL_LEVELS - 1;
    const initial = withAppleAhead({
      ...start(levelIndex),
      snake: [{ x: 0, y: 0 }, { x: 0, y: 1 }, { x: 0, y: 2 }],
      applesOnLevel: LEVELS[levelIndex].target - 1,
      score: 500,
    });
    const { state, events } = stepGame(initial, 'solid', 600, firstFreeCell);

    expect(state).toMatchObject({ phase: 'complete', score: 510, isNewBest: false });
    expect(events).toContainEqual({ type: 'campaign_cleared' });
    expect(events).not.toContainEqual({ type: 'level_cleared' });
  });

  it('hits a solid edge and wraps across the same edge in wrap mode', () => {
    const initial = {
      ...start(5),
      snake: [{ x: GRID - 1, y: 8 }, { x: GRID - 2, y: 8 }, { x: GRID - 3, y: 8 }],
    };
    const solid = stepGame(initial, 'solid', 0, firstFreeCell);
    expect(solid.state).toMatchObject({ phase: 'over', endReason: 'GAME OVER' });
    expect(solid.events).toContainEqual({ type: 'game_over', reason: 'GAME OVER' });

    const wrap = stepGame(initial, 'wrap', 0, firstFreeCell);
    expect(wrap.state.phase).toBe('playing');
    expect(wrap.state.snake[0]).toEqual({ x: 0, y: 8 });
    expect(wrap.events).toEqual([]);
  });

  it('reports SIGNAL LOST on a maze wall even in wrap mode', () => {
    const initial = {
      ...start(1),
      snake: [{ x: 2, y: 4 }, { x: 1, y: 4 }, { x: 0, y: 4 }],
    };
    const { state, events } = stepGame(initial, 'wrap', 0, firstFreeCell);

    expect(state).toMatchObject({ phase: 'over', endReason: 'SIGNAL LOST', snake: initial.snake });
    expect(events).toContainEqual({ type: 'game_over', reason: 'SIGNAL LOST' });
  });

  const tail = { x: 3, y: 8 };
  const tailChaseState = () => ({
    ...start(),
    snake: [START_HEAD, { x: 2, y: 9 }, { x: 3, y: 9 }, tail],
  });

  it('allows the head to enter the tail cell as the tail moves away', () => {
    const initial = tailChaseState();
    const { state, events } = stepGame(initial, 'solid', 0, firstFreeCell);

    expect(state.phase).toBe('playing');
    expect(state.snake).toEqual([tail, ...initial.snake.slice(0, -1)]);
    expect(events).toEqual([]);
  });

  it.each(['apple', 'signalFruit'] as const)('blocks a tail chase when eating %s would cause growth', (fruit) => {
    const initial = { ...tailChaseState(), [fruit]: tail };
    const { state, events } = stepGame(initial, 'solid', 0, firstFreeCell);

    expect(state).toMatchObject({ phase: 'over', endReason: 'GAME OVER', snake: initial.snake, score: 0 });
    expect(events).toContainEqual({ type: 'game_over', reason: 'GAME OVER' });
  });

  it('awards 25 points and grows on Signal Fruit without increasing the apple count', () => {
    const initial = { ...start(), signalFruit: { x: 3, y: 8 }, applesOnLevel: 2 };
    const { state, events } = stepGame(initial, 'solid', 0, firstFreeCell);

    expect(state).toMatchObject({
      score: 25,
      levelScore: 25,
      applesOnLevel: 2,
      signalFruit: null,
      signalStatus: 'signal received',
    });
    expect(state.snake).toEqual([initial.signalFruit, ...initial.snake]);
    expect(state.apple).toBe(initial.apple);
    expect(events).toContainEqual({ type: 'tone', kind: 'signal' });
    expect(events).toContainEqual({ type: 'clear_signal' });
  });

  it('restores the boundary indicator when Signal Fruit expires', () => {
    const initial = { ...start(), signalFruit: { x: 3, y: 8 }, signalStatus: 'signal fruit live' };

    expect(clearSignalFruit(initial, 'wrap')).toMatchObject({
      signalFruit: null,
      signalStatus: 'wraparound on',
    });
    expect(initial.signalFruit).not.toBeNull();
  });
});

describe('tickClock', () => {
  it('decrements the time and ends the game at zero', () => {
    const initial = { ...start(), timeLeft: 2, score: 50, signalFruit: { x: 3, y: 8 } };
    const first = tickClock(initial, 40);
    expect(first.state).toMatchObject({ timeLeft: 1, phase: 'playing' });
    expect(first.events).toEqual([]);

    const expired = tickClock(first.state, 40);
    expect(expired.state).toMatchObject({
      timeLeft: 0,
      phase: 'over',
      endReason: 'TIME OUT',
      isNewBest: true,
      signalFruit: null,
    });
    expect(expired.events).toContainEqual({ type: 'game_over', reason: 'TIME OUT' });
    expect(initial.timeLeft).toBe(2);
  });

  it('leaves a paused game alone', () => {
    const paused: GameState = { ...start(), phase: 'paused' };
    expect(tickClock(paused, 0)).toEqual({ state: paused, events: [] });
    expect(stepGame(paused, 'solid', 0, firstFreeCell)).toEqual({ state: paused, events: [] });
  });
});

describe('arcade preferences', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('round-trips preferences and retains the highest score using arcade keys', () => {
    const storage = new Map<string, string>([['journal', 'untouched']]);
    vi.stubGlobal('localStorage', {
      getItem: (key: string) => storage.get(key) ?? null,
      setItem: (key: string, value: string) => storage.set(key, value),
    });

    saveArcadePref('speedMultiplier', 1.5);
    saveArcadePref('boundaryMode', 'wrap');
    saveArcadePref('useMoltPalette', true);
    expect(saveBestScore(70)).toBe(70);
    expect(saveBestScore(30)).toBe(70);
    expect(loadArcadePrefs()).toEqual({
      bestScore: 70,
      speedMultiplier: 1.5,
      boundaryMode: 'wrap',
      useMoltPalette: true,
    });
    expect([...storage.keys()].filter((key) => !key.startsWith('snake6230-'))).toEqual(['journal']);
    expect(storage.get('journal')).toBe('untouched');
  });

  it('uses defaults when storage is absent or denied', () => {
    const denied = () => { throw new Error('Storage denied'); };
    for (const storage of [undefined, { getItem: denied, setItem: denied }]) {
      vi.stubGlobal('localStorage', storage);
      expect(loadArcadePrefs()).toEqual({
        bestScore: 0,
        speedMultiplier: 1,
        boundaryMode: 'solid',
        useMoltPalette: false,
      });
      expect(() => saveArcadePref('boundaryMode', 'wrap')).not.toThrow();
      expect(() => saveBestScore(10)).not.toThrow();
    }
  });
});

describe('SnakeAudioController', () => {
  it('can unlock, play, and dispose repeatedly in Node without Web Audio', () => {
    const audio = new SnakeAudioController();
    expect(audio.isEnabled()).toBe(true);
    expect(() => {
      audio.unlock();
      audio.play('start');
      audio.dispose();
      audio.dispose();
    }).not.toThrow();
    audio.setEnabled(false);
    expect(audio.isEnabled()).toBe(false);
  });
});
