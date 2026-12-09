import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  ARCADE_FRUIT_STYLE,
  BASE_TICK,
  EMOTION_FRUITS,
  GRID,
  LEVELS,
  MIN_TICK,
  START_HEAD,
  TOTAL_LEVELS,
  SnakeAudioController,
  clearSignalFruit,
  createFruitRipple,
  createHomeState,
  getTickRate,
  loadArcadePrefs,
  pickFruitType,
  queueDirection,
  renderSnakeBoard,
  saveArcadePref,
  saveBestScore,
  spawnSignalFruit,
  startLevelState,
  stepGame,
  tickClock,
  wallKey,
} from './engine';
import type { GameState } from './engine';
import { CLASSIC_SNAKE_PALETTE, MOLT_SNAKE_PALETTES, VINTAGE_MONO_PALETTE } from './palettes';

const START_CLEARANCE = 8;
const firstFreeCell = () => 0;

function start(levelIndex = 0): GameState {
  return startLevelState(levelIndex, 0, 'solid', firstFreeCell);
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
    expect(getTickRate(3, 1)).toBe(BASE_TICK - 3 * 14);
    expect(getTickRate(3, 1.5)).toBe((BASE_TICK - 3 * 14) / 1.5);
    expect(getTickRate(11, 2)).toBe((BASE_TICK - 11 * 14) / 2);
    expect(MIN_TICK).toBe(75);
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
    expect(doubleTurn.directionQueue).toEqual([{ x: 0, y: -1 }, { x: -1, y: 0 }]);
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

  it('awards 10 points, grows, colors the new segment, and emits fruit effects on an apple', () => {
    const initial = withAppleAhead(start());
    const { state, events } = stepGame(initial, 'solid', 0, firstFreeCell);

    expect(state).toMatchObject({
      score: 10,
      levelScore: 10,
      applesOnLevel: 1,
      lastEatenFruit: 'happy_apple',
    });
    expect(state.snake).toEqual([
      { x: initial.apple!.x, y: initial.apple!.y },
      ...initial.snake,
    ]);
    expect(state.segmentColors).toEqual(['happy_apple', 'base', 'base', 'base']);
    expect(state.apple).toMatchObject({ x: 0, y: 0 });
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

describe('createFruitRipple', () => {
  const origin = { x: 5, y: 3 };

  it.each([
    ['happy_apple', 450, 2, 4.5],
    ['calm_dew', 650, 1, 5],
    ['evening_wind', 650, 1, 4.5],
    ['amber_pinecone', 550, 1, 4.5],
  ] as const)('uses the %s color and timing', (fruitType, durationMs, rings, maxRadiusCells) => {
    expect(createFruitRipple(origin, fruitType)).toEqual({
      origin, color: ARCADE_FRUIT_STYLE[fruitType].fill, durationMs, elapsedMs: 0, rings, maxRadiusCells,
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

describe('renderSnakeBoard', () => {
  const canvasSize = 320;
  const cellSize = canvasSize / GRID;

  function mockContext() {
    const rectangles: { rect: number[]; color: string; alpha: number }[] = [];
    const filledPaths: string[] = [];
    const strokePositions: number[] = [];
    let savedAlpha = 1;
    const context = {
      fillStyle: '',
      globalAlpha: 1,
      clearRect() {},
      beginPath() {},
      moveTo() {},
      lineTo() {},
      stroke() {
        strokePositions.push(rectangles.length);
      },
      arc() {},
      fill() {
        filledPaths.push(this.fillStyle);
      },
      fillRect(...rect: number[]) {
        rectangles.push({ rect, color: this.fillStyle, alpha: this.globalAlpha });
      },
      save() {
        savedAlpha = this.globalAlpha;
      },
      restore() {
        this.globalAlpha = savedAlpha;
      },
    };
    return { ctx: context as unknown as CanvasRenderingContext2D, rectangles, filledPaths, strokePositions };
  }

  it('draws four distinct pixel silhouettes, colored segments, and fading particles', () => {
    const palette = MOLT_SNAKE_PALETTES.happy_apple;
    const silhouettes = new Set<string>();
    for (const fruitType of EMOTION_FRUITS) {
      const { ctx, rectangles, filledPaths } = mockContext();
      renderSnakeBoard(ctx, canvasSize, canvasSize, {
        ...start(),
        apple: { x: 4, y: 3, fruitType },
        signalFruit: { x: 5, y: 3 },
        segmentColors: ['happy_apple', 'signal', 'base'],
      }, palette, {
        useMoodFruits: true,
        particles: [{ x: 120.4, y: 82.6, vx: 0, vy: 0, color: '#123456', life: 5, maxLife: 10 }],
      });

      const sprite = rectangles.filter(({ rect: [x, y] }) =>
        x >= 4 * cellSize && x < 5 * cellSize && y >= 3 * cellSize && y < 4 * cellSize,
      );
      const { fill, leaf } = ARCADE_FRUIT_STYLE[fruitType];
      expect(sprite.map(({ color }) => color)).toEqual(expect.arrayContaining([fill, leaf]));
      for (const { rect: [x, y, width, height] } of sprite) {
        expect([width, height]).toEqual([2, 2]);
        expect([x, y].every(Number.isInteger)).toBe(true);
        expect(x + width).toBeLessThanOrEqual(5 * cellSize);
        expect(y + height).toBeLessThanOrEqual(4 * cellSize);
      }
      silhouettes.add(sprite.map(({ rect }) => rect.join(',')).sort().join('|'));
      expect(filledPaths).toEqual([palette.gold]);
      expect(rectangles).toEqual(expect.arrayContaining([
        { rect: [43, 163, 14, 14], color: ARCADE_FRUIT_STYLE.happy_apple.fill, alpha: 1 },
        { rect: [23, 163, 14, 14], color: palette.gold, alpha: 1 },
        { rect: [5, 165, 10, 10], color: palette.tail, alpha: 1 },
      ]));
      expect(rectangles.at(-1)).toEqual({ rect: [118, 81, 4, 4], color: '#123456', alpha: 0.5 });
      expect(ctx.globalAlpha).toBe(1);
    }
    expect(silhouettes.size).toBe(4);
  });

  it('keeps the classic apple and snake colors in classic mode', () => {
    const palette = CLASSIC_SNAKE_PALETTE;
    const { ctx, rectangles, filledPaths } = mockContext();
    renderSnakeBoard(ctx, canvasSize, canvasSize, {
      ...start(),
      apple: { x: 4, y: 3, fruitType: 'amber_pinecone' },
      signalFruit: { x: 5, y: 3 },
      segmentColors: ['happy_apple', 'signal', 'base'],
    }, palette, { useMoodFruits: false });

    expect(filledPaths).toEqual([palette.apple, palette.gold]);
    expect(rectangles).toContainEqual({ rect: [43, 163, 14, 14], color: palette.wall, alpha: 1 });
    expect(rectangles).toContainEqual({ rect: [23, 163, 14, 14], color: palette.wall, alpha: 1 });
  });

  it('paints the wave band and two stepped rings above the grid and below wall and snake pixels', () => {
    const { ctx, rectangles, strokePositions } = mockContext();
    const palette = MOLT_SNAKE_PALETTES.happy_apple;
    const ripple = { ...createFruitRipple({ x: 6, y: 6 }, undefined, true), elapsedMs: 375 };
    renderSnakeBoard(ctx, canvasSize, canvasSize, {
      ...start(), activeWalls: new Set([wallKey(9, 6)]),
    }, palette, { ripples: [ripple] });

    expect(strokePositions.slice(0, GRID - 1)).toEqual(Array(GRID - 1).fill(1));
    const wallIndex = rectangles.findIndex(({ color, alpha }) => color === palette.wall && alpha === 1);
    expect(wallIndex).toBeGreaterThan(1);
    expect(strokePositions[GRID - 1]).toBeGreaterThan(wallIndex);
    const effects = rectangles.slice(1, wallIndex);
    const band = effects.filter(({ rect }) => rect[2] === cellSize - 2);
    expect(band).toContainEqual({ rect: [181, 121, 18, 18], color: ripple.color, alpha: 0.09 });
    expect(band.some(({ rect: [x, y] }) => x === 121 && y === 121)).toBe(false);

    const pixels = effects.filter(({ rect }) => rect[2] === 4);
    expect(pixels).toContainEqual({ rect: [188, 128, 4, 4], color: ripple.color, alpha: 0.375 });
    expect(pixels).toContainEqual({ rect: [172, 128, 4, 4], color: ripple.secondaryColor, alpha: 0.3 });
    expect(pixels.every(({ rect: [x, y, , height] }) => x % 4 === 0 && y % 4 === 0 && height === 4)).toBe(true);
    expect(ctx.globalAlpha).toBe(1);
  });

  it('expands and fades a single ring, then skips it at its expiry', () => {
    const palette = MOLT_SNAKE_PALETTES.calm_dew;
    const ripple = createFruitRipple({ x: 6, y: 6 }, 'calm_dew');
    const ringAt = (elapsedMs: number) => {
      const { ctx, rectangles } = mockContext();
      renderSnakeBoard(ctx, canvasSize, canvasSize, createHomeState(), palette, {
        ripples: [{ ...ripple, elapsedMs }],
      });
      return rectangles.filter(({ rect }) => rect[2] === 4);
    };
    const early = ringAt(130);
    const later = ringAt(390);
    expect(early.length).toBeGreaterThan(0);
    expect(later.length).toBeGreaterThan(early.length);
    expect(later[0].alpha).toBeLessThan(early[0].alpha);
    expect(ringAt(ripple.durationMs)).toEqual([]);
  });

  it.each([CLASSIC_SNAKE_PALETTE, VINTAGE_MONO_PALETTE])(
    'uses only the $id palette colors for the ripple and burst particles',
    (palette) => {
      const { ctx, rectangles } = mockContext();
      const ripple = { ...createFruitRipple({ x: 0, y: 0 }, undefined, true), elapsedMs: 250 };
      renderSnakeBoard(ctx, canvasSize, canvasSize, createHomeState(), palette, {
        ripples: [ripple],
        particles: [{ x: 10, y: 10, vx: 0, vy: 0, color: ripple.color, life: 5, maxLife: 10 }],
      });

      expect(new Set(rectangles.slice(1).map(({ color }) => color)))
        .toEqual(new Set([palette.tail, palette.wall, palette.highlight]));
      for (const { rect: [x, y] } of rectangles.filter(({ rect }) => rect[2] === cellSize - 2)) {
        expect(x).toBeGreaterThan(0);
        expect(y).toBeGreaterThan(0);
      }
      expect(rectangles.at(-1)?.color).toBe(palette.tail);
    },
  );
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
    for (const theme of ['classic', 'vintage', 'molt'] as const) {
      saveArcadePref('themeMode', theme);
      expect(storage.get('snake6230-theme')).toBe(theme);
      expect(loadArcadePrefs().themeMode).toBe(theme);
    }
    expect(storage.get('snake6230-molt-palette')).toBe('true');
    storage.set('snake6230-theme', 'invalid');
    expect(loadArcadePrefs().themeMode).toBe('classic');
    storage.delete('snake6230-theme');
    storage.set('snake6230-molt-palette', 'false');
    expect(loadArcadePrefs().themeMode).toBe('classic');
  });

  it('uses defaults when storage is absent or denied', () => {
    const denied = () => { throw new Error('Storage denied'); };
    for (const storage of [undefined, { getItem: denied, setItem: denied }]) {
      vi.stubGlobal('localStorage', storage);
      expect(loadArcadePrefs()).toEqual({
        bestScore: 0,
        speedMultiplier: 1,
        boundaryMode: 'wrap',
        themeMode: 'classic',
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
