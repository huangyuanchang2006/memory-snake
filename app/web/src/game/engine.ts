import { FRUIT_META } from './palettes';
import type { EmotionFruitType } from '../types/domain';
import { LEVELS, TOTAL_LEVELS } from './levels';
export { getGateStep, LEVELS, TOTAL_LEVELS, type LevelDefinition } from './levels';

export type Point = { x: number; y: number };
export type Direction = Point;
export type SpeedMultiplier = 0.75 | 1 | 1.5 | 2;
export type BoundaryMode = 'solid' | 'wrap';
export type ArcadeThemeMode = 'classic' | 'vintage' | 'molt' | 'mint' | 'night';
export type SnakeSegmentColor = EmotionFruitType | 'signal' | 'base';
export type MoodWeights = Partial<Record<EmotionFruitType, number>>;
export type AppleItem = Point & { fruitType: EmotionFruitType };
export type PixelRipple = {
  origin: Point;
  color: string;
  secondaryColor?: string;
  durationMs: number;
  elapsedMs: number;
  maxRadiusCells: number;
  rings: 1 | 2;
};
export type GamePhase =
  | 'home'
  | 'mode'
  | 'settings'
  | 'playing'
  | 'paused'
  | 'levelTransition'
  | 'over'
  | 'complete';
export type ToneKind = 'start' | 'turn' | 'eat' | 'signal' | 'level' | 'over' | 'portal' | 'open';
export type EndReason = 'EDGE' | 'WALL' | 'SELF' | 'STEPS';
export type GameState = {
  phase: GamePhase;
  levelIndex: number;
  snake: Point[];
  segmentColors: SnakeSegmentColor[];
  direction: Direction;
  queuedDirection: Direction;
  directionQueue: Direction[];
  apple: AppleItem | null;
  signalFruit: Point | null;
  activeWalls: Set<string>;
  score: number;
  levelScore: number;
  applesOnLevel: number;
  endless: boolean;
  stepsLeft: number;
  signalMovesLeft: number;
  endReason: EndReason | null;
  isNewBest: boolean;
  signalStatus: string;
  lastEatenFruit: EmotionFruitType | 'signal' | null;
};
export type GameEvent =
  | { type: 'tone'; kind: ToneKind; fruitType?: EmotionFruitType }
  | { type: 'toast'; message: string }
  | { type: 'particles'; cell: Point; color: string; count: number }
  | { type: 'ripple'; cell: Point; fruitType?: EmotionFruitType; isSignal?: boolean }
  | { type: 'spawn_signal' }
  | { type: 'clear_signal' }
  | { type: 'level_cleared' }
  | { type: 'campaign_cleared' }
  | { type: 'portal'; from: Point; to: Point }
  | { type: 'open_gates'; cells: Point[] }
  | { type: 'game_over'; reason: EndReason };
export type StepResult = { state: GameState; events: GameEvent[] };
export type PersistedArcadePrefs = {
  bestScore: number;
  speedMultiplier: SpeedMultiplier;
  boundaryMode: BoundaryMode;
  themeMode: ArcadeThemeMode;
};

export const GRID = 16;
export const BASE_TICK = 252;
export const MIN_TICK = 95;
export const START_HEAD = { x: 2, y: 8 };
export const SIGNAL_MOVES = 16;
const SIGNAL_FRUIT_COLOR = '#D1A63D';

export const EMOTION_FRUITS: EmotionFruitType[] = [
  'happy_apple',
  'calm_dew',
  'evening_wind',
  'amber_pinecone',
];

export const ARCADE_FRUIT_STYLE: Record<EmotionFruitType, { fill: string; leaf: string; label: string }> = {
  happy_apple: { fill: FRUIT_META.happy_apple.fruitColor, leaf: '#F6E7B8', label: FRUIT_META.happy_apple.name },
  calm_dew: { fill: FRUIT_META.calm_dew.fruitColor, leaf: '#E3F4EF', label: FRUIT_META.calm_dew.name },
  evening_wind: { fill: FRUIT_META.evening_wind.fruitColor, leaf: '#E7EEF7', label: FRUIT_META.evening_wind.name },
  amber_pinecone: { fill: FRUIT_META.amber_pinecone.fruitColor, leaf: '#FAF0D9', label: FRUIT_META.amber_pinecone.name },
};

export const PACE_OPTIONS: Record<SpeedMultiplier, { label: string; zhLabel: string; lowercase: string }> = {
  0.75: { label: 'Quiet', zhLabel: '慢速', lowercase: 'quiet' },
  1: { label: 'Classic', zhLabel: '经典', lowercase: 'classic' },
  1.5: { label: 'Sharp', zhLabel: '快速', lowercase: 'sharp' },
  2: { label: 'Turbo', zhLabel: '极速', lowercase: 'turbo' },
};

export const BOUNDARY_OPTIONS: Record<BoundaryMode, { label: string; zhLabel: string; lowercase: string }> = {
  solid: { label: 'Solid Walls', zhLabel: '实墙', lowercase: 'solid' },
  wrap: { label: 'Wraparound', zhLabel: '穿墙', lowercase: 'wraparound' },
};

export function wallKey(x: number, y: number): string {
  return `${x},${y}`;
}

export function padScore(value: number, length = 4): string {
  return String(value).padStart(length, '0');
}

export function getTickRate(levelIndex: number, speedMultiplier: SpeedMultiplier): number {
  return Math.max(MIN_TICK, (BASE_TICK - levelIndex * 7) / speedMultiplier);
}

function readySignalStatus(boundaryMode: BoundaryMode): string {
  return boundaryMode === 'wrap' ? 'wraparound on' : 'signal ready';
}

export function pickFruitType(moodWeights?: MoodWeights, rng: () => number = Math.random): EmotionFruitType {
  if (moodWeights) {
    const weighted = EMOTION_FRUITS.map((fruit) => Math.max(0, moodWeights[fruit] ?? 0));
    const total = weighted.reduce((sum, count) => sum + count, 0);
    if (total > 0) {
      let roll = rng() * total;
      for (let i = 0; i < EMOTION_FRUITS.length; i += 1) {
        roll -= weighted[i];
        if (roll < 0) return EMOTION_FRUITS[i];
      }
      return EMOTION_FRUITS[EMOTION_FRUITS.length - 1];
    }
  }
  return EMOTION_FRUITS[Math.floor(rng() * EMOTION_FRUITS.length)] ?? 'happy_apple';
}

export function createHomeState(boundaryMode: BoundaryMode = 'wrap'): GameState {
  return {
    phase: 'home',
    levelIndex: 0,
    snake: [],
    segmentColors: [],
    direction: { x: 1, y: 0 },
    queuedDirection: { x: 1, y: 0 },
    directionQueue: [],
    apple: null,
    signalFruit: null,
    activeWalls: new Set(),
    score: 0,
    levelScore: 0,
    applesOnLevel: 0,
    stepsLeft: LEVELS[0].steps,
    signalMovesLeft: 0,
    endless: false,
    endReason: null,
    isNewBest: false,
    signalStatus: readySignalStatus(boundaryMode),
    lastEatenFruit: null,
  };
}

const DIRECTIONS: Direction[] = [
  { x: 1, y: 0 },
  { x: 0, y: -1 },
  { x: 0, y: 1 },
  { x: -1, y: 0 },
];

function advance(head: Point, dir: Direction, mode: BoundaryMode, portals?: [Point, Point]) {
  let x = head.x + dir.x;
  let y = head.y + dir.y;
  if (mode === 'wrap') {
    x = (x + GRID) % GRID;
    y = (y + GRID) % GRID;
  }
  const entry = { x, y };
  const exit =
    portals && (samePoint(entry, portals[0]) ? portals[1] : samePoint(entry, portals[1]) ? portals[0] : null);
  return { entry, next: exit ?? entry };
}

function outside({ x, y }: Point): boolean {
  return x < 0 || x >= GRID || y < 0 || y >= GRID;
}

function keyOf({ x, y }: Point): string {
  return wallKey(x, y);
}

// Use the actual travel rules, including the exit direction of a tunnel.
// Treat the body as stationary while looking for a guaranteed path. In
// endless mode the only remaining free squares may be behind the tail.
function emptyCell(state: GameState, mode: BoundaryMode, rng: () => number, forSignal = false): Point | null {
  const level = LEVELS[state.levelIndex];
  const occupied = new Set(state.snake.map(keyOf));
  const unavailable = new Set(occupied);
  if (state.apple) unavailable.add(keyOf(state.apple));
  if (state.signalFruit) unavailable.add(keyOf(state.signalFruit));
  for (const cell of level.portals ?? []) unavailable.add(keyOf(cell));

  const lastApple = !state.endless && state.applesOnLevel + 1 === level.target;
  const budget = state.endless ? Infinity : state.stepsLeft;
  // With a single move left, keep the authored layout instead of handing
  // the player a free win directly ahead.
  const nearFinish = lastApple && budget >= 2;
  const queue = [{ cell: state.snake[0], dir: state.direction, distance: 0 }];
  const distances = new Map<string, number>();
  for (let i = 0; i < queue.length; i++) {
    const { cell, dir, distance } = queue[i];
    if (forSignal && distance >= Math.min(10, budget)) continue;
    const buffered = state.directionQueue[distance];
    for (const nextDir of buffered ? [buffered] : DIRECTIONS) {
      if (dir.x + nextDir.x === 0 && dir.y + nextDir.y === 0) continue;
      const { entry, next } = advance(cell, nextDir, mode, level.portals);
      const key = keyOf(next);
      if (
        outside(entry) ||
        occupied.has(keyOf(entry)) ||
        occupied.has(key) ||
        distances.has(key) ||
        state.activeWalls.has(key)
      )
        continue;
      // Crossing the last apple ends the level before a bonus beyond it.
      if (forSignal && lastApple && samePoint(next, state.apple)) continue;
      distances.set(key, distance + 1);
      queue.push({ cell: next, dir: nextDir, distance: distance + 1 });
    }
  }

  // A reachable bonus can still be a trap if the body closes its only
  // exit. Leave another way out in addition to the approach square.
  const hasExit = (point: Point) => {
    let count = 0;
    for (const dir of DIRECTIONS) {
      const { entry, next } = advance(point, dir, mode, level.portals);
      if (
        !outside(entry) &&
        !occupied.has(keyOf(entry)) &&
        !occupied.has(keyOf(next)) &&
        !state.activeWalls.has(keyOf(next)) &&
        ++count >= 2
      )
        return true;
    }
    return false;
  };
  const pick = (cells: Point[]) => cells[Math.floor(rng() * cells.length)] ?? null;
  const cluster = !forSignal && !state.endless && level.orchards[state.applesOnLevel];
  if (cluster) {
    const choices = cluster.filter((p) => {
      const distance = distances.get(keyOf(p));
      return (
        !unavailable.has(keyOf(p)) &&
        distance !== undefined &&
        (!nearFinish || distance <= budget) &&
        (lastApple || hasExit(p))
      );
    });
    if (choices.length) return pick(choices);
  }
  const preferred: Point[] = [];
  const reachable: Point[] = [];
  const free: Point[] = [];
  for (let y = 0; y < GRID; y++) {
    for (let x = 0; x < GRID; x++) {
      const key = wallKey(x, y);
      if (state.activeWalls.has(key) || unavailable.has(key)) continue;
      const cell = { x, y };
      free.push(cell);
      const distance = distances.get(key);
      if (distance === undefined || (nearFinish && (distance > budget || distance < 2))) continue;
      reachable.push(cell);
      if (distance >= 4 && distance <= (forSignal ? 10 : 16) && ((lastApple && !forSignal) || hasExit(cell)))
        preferred.push(cell);
    }
  }
  if (preferred.length) return pick(preferred);
  if (forSignal) return null;
  return pick(reachable.length ? reachable : free);
}

function spawnApple(
  state: GameState,
  mode: BoundaryMode,
  rng: () => number,
  moodWeights?: MoodWeights,
): AppleItem | null {
  const cell = emptyCell(state, mode, rng);
  return cell && { ...cell, fruitType: pickFruitType(moodWeights, rng) };
}

export function startLevelState(
  levelIndex: number,
  prevScore: number,
  boundaryMode: BoundaryMode,
  rng: () => number = Math.random,
  moodWeights?: MoodWeights,
  endless = false,
): GameState {
  if (endless) levelIndex = 0;
  const level = LEVELS[levelIndex];
  const state: GameState = {
    ...createHomeState(boundaryMode),
    phase: 'playing',
    levelIndex,
    endless,
    snake: [
      { ...START_HEAD },
      { x: START_HEAD.x - 1, y: START_HEAD.y },
      { x: START_HEAD.x - 2, y: START_HEAD.y },
    ],
    segmentColors: ['base', 'base', 'base'],
    activeWalls: new Set([...level.walls, ...(level.gates ?? [])].map(keyOf)),
    score: prevScore,
    stepsLeft: endless ? 0 : level.steps,
  };
  const firstFruit: MoodWeights =
    levelIndex === 0 && !endless && !EMOTION_FRUITS.some((fruit) => (moodWeights?.[fruit] ?? 0) > 0)
      ? { happy_apple: 1 }
      : (moodWeights ?? {});
  const apple = endless
    ? {
        x: START_HEAD.x + 4 + Math.floor(rng() * 4),
        y: START_HEAD.y,
        fruitType: pickFruitType(moodWeights, rng),
      }
    : spawnApple(state, boundaryMode, rng, firstFruit);
  return { ...state, apple };
}

export function queueDirection(state: GameState, next: Direction): GameState {
  const queue = state.directionQueue;
  const lastPlanned = queue[queue.length - 1] ?? state.direction;
  if (
    (next.x === lastPlanned.x && next.y === lastPlanned.y) ||
    (next.x + lastPlanned.x === 0 && next.y + lastPlanned.y === 0) ||
    queue.length >= 2
  ) {
    return state;
  }
  const nextQueue = [...queue, { ...next }];
  return {
    ...state,
    directionQueue: nextQueue,
    queuedDirection: nextQueue[0],
  };
}

export function spawnSignalFruit(
  state: GameState,
  rng: () => number = Math.random,
  boundaryMode: BoundaryMode = 'wrap',
): GameState {
  if (state.phase !== 'playing' || state.signalFruit) return state;
  const signalFruit = emptyCell(state, boundaryMode, rng, true);
  if (!signalFruit) return state;
  return { ...state, signalFruit, signalMovesLeft: SIGNAL_MOVES, signalStatus: 'signal fruit live' };
}

export function clearSignalFruit(state: GameState, boundaryMode: BoundaryMode, received = false): GameState {
  return {
    ...state,
    signalFruit: null,
    signalMovesLeft: 0,
    signalStatus: received ? 'signal received' : readySignalStatus(boundaryMode),
  };
}

function samePoint(a: Point, b: Point | null): boolean {
  return b !== null && a.x === b.x && a.y === b.y;
}

function endGame(state: GameState, bestScore: number, reason: EndReason): StepResult {
  return {
    state: {
      ...state,
      phase: 'over',
      signalFruit: null,
      signalMovesLeft: 0,
      signalStatus: state.signalFruit ? 'signal ready' : state.signalStatus,
      endReason: reason,
      isNewBest: state.score > bestScore,
    },
    events: [{ type: 'clear_signal' }, { type: 'tone', kind: 'over' }, { type: 'game_over', reason }],
  };
}

export function stepGame(
  state: GameState,
  boundaryMode: BoundaryMode,
  bestScore: number,
  rng: () => number = Math.random,
  moodWeights?: MoodWeights,
): StepResult {
  if (state.phase !== 'playing') return { state, events: [] };

  const [queuedFirst, ...remainingQueue] = state.directionQueue;
  const direction = queuedFirst ?? state.queuedDirection ?? state.direction;
  const nextQueuedDirection = remainingQueue[0] ?? direction;
  const { snake, segmentColors } = state;
  const head = snake[0];
  const level = LEVELS[state.levelIndex];
  const { entry, next: nextHead } = advance(head, direction, boundaryMode, level.portals);
  const ateApple = samePoint(nextHead, state.apple);
  const ateSignal = samePoint(nextHead, state.signalFruit);
  // Either tunnel mouth can be blocked by the snake. The tail vacates its
  // square on this move unless the snake grows.
  const hitsBody = snake.some(
    (part, index) =>
      (ateApple || ateSignal || index !== snake.length - 1) &&
      (samePoint(nextHead, part) || samePoint(entry, part)),
  );
  const collision = outside(entry)
    ? 'EDGE'
    : state.activeWalls.has(keyOf(nextHead))
      ? 'WALL'
      : hitsBody
        ? 'SELF'
        : null;
  if (collision) {
    return endGame(
      { ...state, direction, directionQueue: [], queuedDirection: direction },
      bestScore,
      collision,
    );
  }

  const events: GameEvent[] = [];
  if (nextHead !== entry) events.push({ type: 'portal', from: entry, to: nextHead });
  let moved: GameState = {
    ...state,
    direction,
    directionQueue: remainingQueue,
    queuedDirection: nextQueuedDirection,
    snake: [nextHead, ...snake],
    stepsLeft: Math.max(0, state.stepsLeft - 1),
    signalMovesLeft: Math.max(0, state.signalMovesLeft - 1),
  };

  if (state.signalFruit && !ateSignal && !moved.signalMovesLeft) {
    moved = clearSignalFruit(moved, boundaryMode);
    events.push({ type: 'clear_signal' });
  }

  if (ateApple && state.apple) {
    const eatenFruit = state.apple.fruitType;
    const applesOnLevel = state.applesOnLevel + 1;
    moved = {
      ...moved,
      segmentColors: [eatenFruit, ...segmentColors],
      score: state.score + 10,
      levelScore: state.levelScore + 10,
      applesOnLevel,
      apple: null,
      lastEatenFruit: eatenFruit,
    };
    const fruitStyle = ARCADE_FRUIT_STYLE[eatenFruit];
    events.push(
      { type: 'tone', kind: 'eat', fruitType: eatenFruit },
      { type: 'particles', cell: nextHead, color: fruitStyle.fill, count: 8 },
      { type: 'ripple', cell: nextHead, fruitType: eatenFruit },
      { type: 'toast', message: `+10 · ${fruitStyle.label}` },
    );
    const opened = level.gates?.filter((gate) => gate.opensAt === applesOnLevel);
    if (opened?.length) {
      const walls = new Set(moved.activeWalls);
      for (const gate of opened) walls.delete(keyOf(gate));
      moved.activeWalls = walls;
      events.push({ type: 'open_gates', cells: opened });
    }

    const cleared = !state.endless && applesOnLevel >= level.target;
    if (!cleared) {
      moved.apple = spawnApple(moved, boundaryMode, rng, moodWeights);
      // A bonus must never prevent the final normal fruit from spawning.
      if (!moved.apple && moved.signalFruit) {
        moved = clearSignalFruit(moved, boundaryMode);
        events.push({ type: 'clear_signal' });
        moved.apple = spawnApple(moved, boundaryMode, rng, moodWeights);
      }
    }
    if (cleared || !moved.apple) {
      const complete = state.endless || state.levelIndex === TOTAL_LEVELS - 1;
      moved = {
        ...clearSignalFruit(moved, boundaryMode),
        phase: complete ? 'complete' : 'levelTransition',
        isNewBest: moved.score > bestScore,
      };
      events.push(
        { type: 'clear_signal' },
        { type: 'tone', kind: 'level' },
        { type: complete ? 'campaign_cleared' : 'level_cleared' },
      );
      return { state: moved, events };
    }

    const bonusDue = state.endless
      ? applesOnLevel % 3 === 0
      : applesOnLevel === 2 || (level.target >= 5 && applesOnLevel === 4);
    if (bonusDue && !moved.signalFruit && (state.endless || moved.stepsLeft > 0)) {
      events.push({ type: 'spawn_signal' });
    }
  } else if (ateSignal) {
    moved = {
      ...clearSignalFruit(moved, boundaryMode, true),
      segmentColors: ['signal', ...segmentColors],
      score: state.score + 25,
      levelScore: state.levelScore + 25,
      lastEatenFruit: 'signal',
    };
    events.push(
      { type: 'clear_signal' },
      { type: 'tone', kind: 'signal' },
      { type: 'particles', cell: nextHead, color: SIGNAL_FRUIT_COLOR, count: 10 },
      { type: 'ripple', cell: nextHead, isSignal: true },
      { type: 'toast', message: '+25 · 星果' },
    );
  } else {
    moved.snake.pop();
  }

  // Reaching the target on the last allowed move takes priority over expiry.
  if (!state.endless && moved.stepsLeft === 0) {
    const lost = endGame(moved, bestScore, 'STEPS');
    return { state: lost.state, events: [...events, ...lost.events] };
  }
  return { state: moved, events };
}

const FRUIT_RIPPLE_PRESETS: Record<
  EmotionFruitType,
  Pick<PixelRipple, 'durationMs' | 'rings' | 'maxRadiusCells'>
> = {
  happy_apple: { durationMs: 450, rings: 2, maxRadiusCells: 4.5 },
  calm_dew: { durationMs: 650, rings: 1, maxRadiusCells: 5 },
  evening_wind: { durationMs: 650, rings: 1, maxRadiusCells: 4.5 },
  amber_pinecone: { durationMs: 550, rings: 1, maxRadiusCells: 4.5 },
};

export function createFruitRipple(
  origin: Point,
  fruitType: EmotionFruitType = 'happy_apple',
  isSignal = false,
): PixelRipple {
  if (isSignal) {
    return {
      origin,
      color: SIGNAL_FRUIT_COLOR,
      secondaryColor: '#F4DF8B',
      durationMs: 750,
      elapsedMs: 0,
      maxRadiusCells: 6,
      rings: 2,
    };
  }

  return {
    origin,
    color: ARCADE_FRUIT_STYLE[fruitType].fill,
    elapsedMs: 0,
    ...FRUIT_RIPPLE_PRESETS[fruitType],
  };
}

const PREF_KEYS = {
  bestScore: 'snake6230-best',
  speedMultiplier: 'snake6230-speed',
  boundaryMode: 'snake6230-boundary',
  themeMode: 'snake6230-theme',
  legacyMoltPalette: 'snake6230-molt-palette',
} as const;

function readPref(key: keyof typeof PREF_KEYS): string | null {
  try {
    return globalThis.localStorage?.getItem(PREF_KEYS[key]) ?? null;
  } catch {
    return null;
  }
}

function writePref(key: keyof PersistedArcadePrefs, value: string): void {
  try {
    globalThis.localStorage?.setItem(PREF_KEYS[key], value);
  } catch {
    // Preferences are optional when storage is unavailable.
  }
}

function loadBestScore(): number {
  const score = Number(readPref('bestScore'));
  return Number.isFinite(score) && score > 0 ? score : 0;
}

export function loadArcadePrefs(demo = false): PersistedArcadePrefs {
  if (demo) return { bestScore: 0, speedMultiplier: 1, boundaryMode: 'wrap', themeMode: 'mint' };
  const speed = Number(readPref('speedMultiplier'));
  const theme = readPref('themeMode');
  const themeMode =
    theme === 'vintage' || theme === 'molt' || theme === 'classic' || theme === 'mint' || theme === 'night'
      ? theme
      : theme === null && readPref('legacyMoltPalette') === 'true'
        ? 'molt'
        : 'mint';
  return {
    bestScore: loadBestScore(),
    speedMultiplier: Object.hasOwn(PACE_OPTIONS, speed) ? (speed as SpeedMultiplier) : 1,
    boundaryMode: readPref('boundaryMode') === 'solid' ? 'solid' : 'wrap',
    themeMode,
  };
}

export function saveBestScore(score: number): number {
  const best = loadBestScore();
  if (Number.isFinite(score) && score > best) {
    writePref('bestScore', String(score));
    return score;
  }
  return best;
}

export function saveArcadePref<K extends keyof Omit<PersistedArcadePrefs, 'bestScore'>>(
  key: K,
  value: PersistedArcadePrefs[K],
): void {
  writePref(key, String(value));
}

const TONE_PRESETS: Record<ToneKind, [frequency: number, duration: number][]> = {
  portal: [
    [392, 0.045],
    [784, 0.06],
  ],
  open: [
    [659, 0.09],
    [988, 0.11],
  ],
  start: [
    [440, 0.07],
    [660, 0.1],
  ],
  turn: [[290, 0.018]],
  eat: [
    [520, 0.05],
    [760, 0.08],
  ],
  signal: [
    [620, 0.05],
    [880, 0.06],
    [1120, 0.1],
  ],
  level: [
    [440, 0.05],
    [660, 0.05],
    [880, 0.12],
  ],
  over: [
    [330, 0.1],
    [220, 0.17],
  ],
};

const FRUIT_TONE_PRESETS: Record<EmotionFruitType, [frequency: number, duration: number][]> = {
  happy_apple: [
    [523, 0.045],
    [784, 0.08],
  ],
  calm_dew: [
    [440, 0.05],
    [659, 0.08],
  ],
  evening_wind: [
    [349, 0.055],
    [523, 0.09],
  ],
  amber_pinecone: [
    [494, 0.05],
    [740, 0.08],
  ],
};

export class SnakeAudioController {
  private enabled: boolean;
  private audioContext: AudioContext | null = null;

  constructor(initialEnabled = true) {
    this.enabled = initialEnabled;
  }

  isEnabled(): boolean {
    return this.enabled;
  }

  setEnabled(enabled: boolean): void {
    this.enabled = enabled;
  }

  unlock(): void {
    if (!this.enabled || typeof window === 'undefined') return;

    try {
      if (!this.audioContext) {
        const AudioContextClass =
          window.AudioContext ||
          (window as Window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
        if (!AudioContextClass) return;
        this.audioContext = new AudioContextClass();
      }
      if (this.audioContext.state === 'suspended') {
        void this.audioContext.resume().catch(() => {});
      }
    } catch {
      // Audio can be unavailable or blocked by the browser.
    }
  }

  play(kind: ToneKind, fruitType?: EmotionFruitType): void {
    this.unlock();
    const audioContext = this.audioContext;
    if (!this.enabled || !audioContext) return;

    const notes = kind === 'eat' && fruitType ? FRUIT_TONE_PRESETS[fruitType] : TONE_PRESETS[kind];
    let offset = 0;
    const startTime = audioContext.currentTime;
    const peakGain = kind === 'turn' ? 0.016 : 0.045;
    for (const [frequency, duration] of notes) {
      const oscillator = audioContext.createOscillator();
      const gain = audioContext.createGain();
      const noteTime = startTime + offset;
      oscillator.type =
        kind === 'over' || (kind === 'eat' && fruitType === 'evening_wind') ? 'triangle' : 'square';
      oscillator.frequency.value = frequency;
      gain.gain.setValueAtTime(0.0001, noteTime);
      gain.gain.exponentialRampToValueAtTime(peakGain, noteTime + 0.006);
      gain.gain.exponentialRampToValueAtTime(0.0001, noteTime + duration);
      oscillator.connect(gain).connect(audioContext.destination);
      oscillator.start(noteTime);
      oscillator.stop(noteTime + duration + 0.015);
      offset += duration * 0.8;
    }
  }

  dispose(): void {
    const audioContext = this.audioContext;
    this.audioContext = null;
    if (!audioContext || audioContext.state === 'closed') return;

    try {
      void audioContext.close().catch(() => {});
    } catch {
      // The context has already been dropped even if closing fails.
    }
  }
}
