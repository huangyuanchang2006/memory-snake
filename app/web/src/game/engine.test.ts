import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  ARCADE_FRUIT_STYLE,
  BASE_TICK,
  GRID,
  LEVELS,
  MIN_TICK,
  SIGNAL_MOVES,
  START_HEAD,
  TOTAL_LEVELS,
  SnakeAudioController,
  clearSignalFruit,
  createFruitRipple,
  getTickRate,
  loadArcadePrefs,
  pickFruitType,
  queueDirection,
  saveArcadePref,
  saveBestScore,
  spawnSignalFruit,
  startLevelState,
  stepGame,
  wallKey,
} from './engine';
import type { GameState } from './engine';

const START_CLEARANCE = 8;
const firstChoice = () => 0;

function start(levelIndex = 0): GameState {
  return startLevelState(levelIndex, 0, 'solid', firstChoice);
}

function withAppleAhead(state: GameState): GameState {
  const head = state.snake[0];
  return {
    ...state,
    apple: {
      x: head.x + state.queuedDirection.x,
      y: head.y + state.queuedDirection.y,
      fruitType: 'happy_apple',
    },
  };
}

describe('campaign layout', () => {
  it('identifies every level by a distinct title with a short hint', () => {
    expect(TOTAL_LEVELS).toBe(12);
    expect(LEVELS).toHaveLength(TOTAL_LEVELS);
    expect(new Set(LEVELS.map((level) => level.title)).size).toBe(TOTAL_LEVELS);
    expect(LEVELS.every((level) => level.hint && level.steps > 0 && level.target > 0)).toBe(true);
  });

  it.each(LEVELS.map((_, i) => i))('keeps the opening lane clear on level index %i', (levelIndex) => {
    const state = start(levelIndex);
    expect(state.snake[0]).toEqual(START_HEAD);
    for (let offset = 1; offset <= START_CLEARANCE; offset += 1) {
      expect(state.activeWalls.has(wallKey(START_HEAD.x + offset, START_HEAD.y))).toBe(false);
    }
  });

  it('adjusts tick rate for pace and level while enforcing the minimum', () => {
    expect(getTickRate(0, 0.75)).toBe(BASE_TICK / 0.75);
    expect(getTickRate(3, 1)).toBe(BASE_TICK - 3 * 7);
    expect(getTickRate(3, 1.5)).toBe((BASE_TICK - 3 * 7) / 1.5);
    expect(getTickRate(11, 1)).toBe(175);
    expect(getTickRate(11, 2)).toBe(MIN_TICK);
    expect(MIN_TICK).toBe(95);
  });
});

describe('queueDirection', () => {
  it('allows two-step turns and ignores reversal against the planned direction', () => {
    const state = start();
    expect(queueDirection(state, { x: -1, y: 0 })).toBe(state);

    const turned = queueDirection(state, { x: 0, y: -1 });
    expect(turned.queuedDirection).toEqual({ x: 0, y: -1 });
    expect(turned.directionQueue).toEqual([{ x: 0, y: -1 }]);
    expect(turned.direction).toEqual({ x: 1, y: 0 });

    // Reversing against the queued direction (down while queued up) is ignored,
    // while a perpendicular second step (left) is buffered cleanly.
    expect(queueDirection(turned, { x: 0, y: 1 })).toBe(turned);
    const doubleTurn = queueDirection(turned, { x: -1, y: 0 });
    expect(doubleTurn.directionQueue).toEqual([
      { x: 0, y: -1 },
      { x: -1, y: 0 },
    ]);
    expect(state.queuedDirection).toEqual({ x: 1, y: 0 });
  });
});

describe('stepGame', () => {
  it('moves in the queued direction and removes the tail', () => {
    const initial = queueDirection(start(), { x: 0, y: 1 });
    const result = stepGame(initial, 'solid', 0, firstChoice);

    expect(result.events).toEqual([]);
    expect(result.state.direction).toEqual({ x: 0, y: 1 });
    expect(result.state.snake).toEqual([{ x: 2, y: 9 }, ...initial.snake.slice(0, -1)]);
    expect(initial.snake[0]).toEqual(START_HEAD);
  });

  it('awards 10 points, grows, colors the new segment, and emits fruit effects on an apple', () => {
    const initial = withAppleAhead(start());
    const { state, events } = stepGame(initial, 'solid', 0, firstChoice);

    expect(state).toMatchObject({
      score: 10,
      levelScore: 10,
      applesOnLevel: 1,
      lastEatenFruit: 'happy_apple',
    });
    expect(state.snake).toEqual([{ x: initial.apple!.x, y: initial.apple!.y }, ...initial.snake]);
    expect(state.segmentColors).toEqual(['happy_apple', 'base', 'base', 'base']);
    expect(state.apple).toMatchObject(LEVELS[0].orchards[1][0]);
    expect(state.signalFruit).toBeNull();
    expect(events).toContainEqual({ type: 'tone', kind: 'eat', fruitType: 'happy_apple' });
    expect(events).toContainEqual(
      expect.objectContaining({ type: 'particles', cell: { x: 3, y: 8 }, count: 8 }),
    );
    expect(events).toContainEqual({ type: 'ripple', cell: { x: 3, y: 8 }, fruitType: 'happy_apple' });
    expect(initial.score).toBe(0);
    expect(initial.snake).toHaveLength(3);
  });

  it('samples fruit types proportionally to recent mood weights', () => {
    expect(pickFruitType({ evening_wind: 5 }, () => 0.2)).toBe('evening_wind');
    expect(pickFruitType({ happy_apple: 1, calm_dew: 3 }, () => 0.1)).toBe('happy_apple');
    expect(pickFruitType({ happy_apple: 1, calm_dew: 3 }, () => 0.5)).toBe('calm_dew');
  });

  it.each([
    { levelIndex: 0, applesOnLevel: 1 },
    ...LEVELS.flatMap(({ target }, levelIndex) => (target >= 5 ? [{ levelIndex, applesOnLevel: 3 }] : [])),
  ])(
    'requests a Signal Fruit from $applesOnLevel apples on level index $levelIndex',
    ({ levelIndex, applesOnLevel }) => {
      const initial = withAppleAhead({ ...start(levelIndex), applesOnLevel });
      const { state, events } = stepGame(initial, 'solid', 0, firstChoice);

      expect(events).toContainEqual({ type: 'spawn_signal' });
      expect(state.signalFruit).toBeNull();
      const signal = spawnSignalFruit(state, firstChoice, 'solid');
      expect(signal).toMatchObject({
        signalMovesLeft: SIGNAL_MOVES,
        signalStatus: 'signal fruit live',
      });
      expect(signal.signalFruit).not.toBeNull();
      expect(state.apple).not.toMatchObject(signal.signalFruit!);
      expect(spawnSignalFruit(signal, firstChoice, 'solid')).toBe(signal);
    },
  );

  it('clears the level at its target and records a new best', () => {
    const initial = withAppleAhead({
      ...start(),
      applesOnLevel: LEVELS[0].target - 1,
      signalFruit: { x: 8, y: 8 },
      signalMovesLeft: 8,
      score: 20,
    });
    const { state, events } = stepGame(initial, 'solid', 20, firstChoice);

    expect(state).toMatchObject({ phase: 'levelTransition', score: 30, isNewBest: true, signalFruit: null });
    expect(events).toContainEqual({ type: 'clear_signal' });
    expect(events).toContainEqual({ type: 'tone', kind: 'level' });
    expect(events).toContainEqual({ type: 'level_cleared' });
  });

  it('clears the campaign when the last level reaches its target', () => {
    const levelIndex = TOTAL_LEVELS - 1;
    const initial = withAppleAhead({
      ...start(levelIndex),
      snake: [
        { x: 0, y: 0 },
        { x: 0, y: 1 },
        { x: 0, y: 2 },
      ],
      applesOnLevel: LEVELS[levelIndex].target - 1,
      score: 500,
    });
    const { state, events } = stepGame(initial, 'solid', 600, firstChoice);

    expect(state).toMatchObject({ phase: 'complete', score: 510, isNewBest: false });
    expect(events).toContainEqual({ type: 'campaign_cleared' });
    expect(events).not.toContainEqual({ type: 'level_cleared' });
  });

  it('hits a solid edge and wraps across the same edge in wrap mode', () => {
    const initial = {
      ...start(0),
      snake: [
        { x: GRID - 1, y: 8 },
        { x: GRID - 2, y: 8 },
        { x: GRID - 3, y: 8 },
      ],
    };
    const solid = stepGame(initial, 'solid', 0, firstChoice);
    expect(solid.state).toMatchObject({ phase: 'over', endReason: 'EDGE' });
    expect(solid.events).toContainEqual({ type: 'game_over', reason: 'EDGE' });

    const wrap = stepGame(initial, 'wrap', 0, firstChoice);
    expect(wrap.state.phase).toBe('playing');
    expect(wrap.state.snake[0]).toEqual({ x: 0, y: 8 });
    expect(wrap.events).toEqual([]);
  });

  it('reports WALL on a maze wall even in wrap mode', () => {
    const initial = {
      ...start(1),
      snake: [
        { x: 2, y: 4 },
        { x: 1, y: 4 },
        { x: 0, y: 4 },
      ],
    };
    const { state, events } = stepGame(initial, 'wrap', 0, firstChoice);

    expect(state).toMatchObject({ phase: 'over', endReason: 'WALL', snake: initial.snake });
    expect(events).toContainEqual({ type: 'game_over', reason: 'WALL' });
  });

  const tail = { x: 3, y: 8 };
  const tailChaseState = () => ({
    ...start(),
    snake: [START_HEAD, { x: 2, y: 9 }, { x: 3, y: 9 }, tail],
  });

  it('allows the head to enter the tail cell as the tail moves away', () => {
    const initial = tailChaseState();
    const { state, events } = stepGame(initial, 'solid', 0, firstChoice);

    expect(state.phase).toBe('playing');
    expect(state.snake).toEqual([tail, ...initial.snake.slice(0, -1)]);
    expect(events).toEqual([]);
  });

  it.each(['apple', 'signalFruit'] as const)(
    'blocks a tail chase when eating %s would cause growth',
    (fruit) => {
      const initial = { ...tailChaseState(), [fruit]: tail };
      const { state, events } = stepGame(initial, 'solid', 0, firstChoice);

      expect(state).toMatchObject({ phase: 'over', endReason: 'SELF', snake: initial.snake, score: 0 });
      expect(events).toContainEqual({ type: 'game_over', reason: 'SELF' });
    },
  );

  it('awards 25 points and grows on Signal Fruit without increasing the apple count', () => {
    const initial = { ...start(), signalFruit: { x: 3, y: 8 }, applesOnLevel: 2 };
    const { state, events } = stepGame(initial, 'solid', 0, firstChoice);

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
    expect(events).toContainEqual({ type: 'ripple', cell: { x: 3, y: 8 }, isSignal: true });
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

describe('move budget', () => {
  it('takes one step per move and ends at zero regardless of pace', () => {
    const initial = {
      ...start(),
      stepsLeft: 2,
      score: 50,
      signalFruit: { x: 9, y: 9 },
      signalMovesLeft: SIGNAL_MOVES,
    };
    const first = stepGame(initial, 'solid', 40);
    expect(first.state).toMatchObject({ stepsLeft: 1, phase: 'playing', signalMovesLeft: SIGNAL_MOVES - 1 });
    expect(first.events).toEqual([]);

    const expired = stepGame(first.state, 'solid', 40);
    expect(expired.state).toMatchObject({
      stepsLeft: 0,
      phase: 'over',
      endReason: 'STEPS',
      isNewBest: true,
      signalFruit: null,
      signalMovesLeft: 0,
    });
    expect(expired.events).toContainEqual({ type: 'game_over', reason: 'STEPS' });
    expect(initial.stepsLeft).toBe(2);
  });

  it('lets the target fruit win on the very last move', () => {
    const final = withAppleAhead({ ...start(), applesOnLevel: LEVELS[0].target - 1, stepsLeft: 1 });
    const result = stepGame(final, 'solid', 0);
    expect(result.state).toMatchObject({ phase: 'levelTransition', stepsLeft: 0, score: 10 });
    expect(result.events).toContainEqual({ type: 'level_cleared' });
    expect(result.events.some((e) => e.type === 'game_over')).toBe(false);
  });

  it('scores a non-final catch before expiry without spawning a late bonus', () => {
    const initial = withAppleAhead({ ...start(), applesOnLevel: 1, stepsLeft: 1, score: 10 });
    const result = stepGame(initial, 'solid', 10);
    expect(result.state).toMatchObject({
      phase: 'over',
      endReason: 'STEPS',
      score: 20,
      applesOnLevel: 2,
      isNewBest: true,
    });
    expect(result.events).not.toContainEqual({ type: 'spawn_signal' });
  });

  it('leaves a paused game alone', () => {
    const paused: GameState = { ...start(), phase: 'paused' };
    expect(stepGame(paused, 'solid', 0, firstChoice)).toEqual({ state: paused, events: [] });
  });
});

describe('createFruitRipple', () => {
  const origin = { x: 5, y: 3 };

  it.each([
    ['happy_apple', 450, 2, 4.5],
    ['calm_dew', 650, 1, 5],
    ['evening_wind', 650, 1, 4.5],
    ['amber_pinecone', 550, 1, 4.5],
  ] as const)('uses the %s color and timing', (fruitType, durationMs, rings, maxRadiusCells) => {
    expect(createFruitRipple(origin, fruitType)).toEqual({
      origin,
      color: ARCADE_FRUIT_STYLE[fruitType].fill,
      durationMs,
      elapsedMs: 0,
      rings,
      maxRadiusCells,
    });
  });

  it('creates a longer, wider two-color ripple for Signal Fruit', () => {
    const ripple = createFruitRipple(origin, undefined, true);
    expect(ripple).toEqual({
      origin,
      color: '#D1A63D',
      secondaryColor: '#F4DF8B',
      durationMs: 750,
      elapsedMs: 0,
      rings: 2,
      maxRadiusCells: 6,
    });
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
    saveArcadePref('themeMode', 'vintage');
    expect(saveBestScore(70)).toBe(70);
    expect(saveBestScore(30)).toBe(70);
    expect(loadArcadePrefs()).toEqual({
      bestScore: 70,
      speedMultiplier: 1.5,
      boundaryMode: 'wrap',
      themeMode: 'vintage',
    });
    expect([...storage.keys()].filter((key) => !key.startsWith('snake6230-'))).toEqual(['journal']);
    expect(storage.get('journal')).toBe('untouched');
  });

  it('falls back to the legacy flag only when the new theme key is absent', () => {
    const storage = new Map<string, string>([['snake6230-molt-palette', 'true']]);
    vi.stubGlobal('localStorage', {
      getItem: (key: string) => storage.get(key) ?? null,
      setItem: (key: string, value: string) => storage.set(key, value),
    });

    expect(loadArcadePrefs().themeMode).toBe('molt');
    for (const theme of ['classic', 'vintage', 'molt', 'mint', 'night'] as const) {
      saveArcadePref('themeMode', theme);
      expect(storage.get('snake6230-theme')).toBe(theme);
      expect(loadArcadePrefs().themeMode).toBe(theme);
    }
    expect(storage.get('snake6230-molt-palette')).toBe('true');
    storage.set('snake6230-theme', 'invalid');
    expect(loadArcadePrefs().themeMode).toBe('mint');
    storage.delete('snake6230-theme');
    storage.set('snake6230-molt-palette', 'false');
    expect(loadArcadePrefs().themeMode).toBe('mint');
  });

  it('uses defaults when storage is absent or denied', () => {
    const denied = () => {
      throw new Error('Storage denied');
    };
    for (const storage of [undefined, { getItem: denied, setItem: denied }]) {
      vi.stubGlobal('localStorage', storage);
      expect(loadArcadePrefs()).toEqual({
        bestScore: 0,
        speedMultiplier: 1,
        boundaryMode: 'wrap',
        themeMode: 'mint',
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
