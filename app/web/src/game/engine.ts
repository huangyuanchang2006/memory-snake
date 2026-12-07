import type { SnakeThemePalette } from '../types/domain';

export type Point = { x: number; y: number };
export type Direction = Point;
export type SpeedMultiplier = 0.75 | 1 | 1.5 | 2;
export type BoundaryMode = 'solid' | 'wrap';
export type GamePhase =
  | 'home'
  | 'mode'
  | 'settings'
  | 'playing'
  | 'paused'
  | 'levelTransition'
  | 'over'
  | 'complete';
export type ToneKind = 'start' | 'eat' | 'signal' | 'level' | 'over';
export type LevelDefinition = {
  name: string;
  time: number;
  target: number;
  walls: Point[];
  wrap: boolean;
};
export type GameState = {
  phase: GamePhase;
  levelIndex: number;
  snake: Point[];
  direction: Direction;
  queuedDirection: Direction;
  apple: Point | null;
  signalFruit: Point | null;
  activeWalls: Set<string>;
  score: number;
  levelScore: number;
  applesOnLevel: number;
  timeLeft: number;
  endReason: string | null;
  isNewBest: boolean;
  signalStatus: string;
};
export type GameEvent =
  | { type: 'tone'; kind: ToneKind }
  | { type: 'toast'; message: string }
  | { type: 'spawn_signal' }
  | { type: 'clear_signal' }
  | { type: 'level_cleared' }
  | { type: 'campaign_cleared' }
  | { type: 'game_over'; reason: string };
export type StepResult = { state: GameState; events: GameEvent[] };
export type PersistedArcadePrefs = {
  bestScore: number;
  speedMultiplier: SpeedMultiplier;
  boundaryMode: BoundaryMode;
  useMoltPalette: boolean;
};

export const GRID = 16;
export const BASE_TICK = 175;
export const MIN_TICK = 42;
export const TOTAL_LEVELS = 12;
export const START_HEAD = { x: 2, y: 8 };
export const SIGNAL_DURATION_MS = 6000;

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

const h = (y: number, start: number, end: number): Point[] => {
  const cells: Point[] = [];
  for (let x = start; x <= end; x += 1) cells.push({ x, y });
  return cells;
};
const v = (x: number, start: number, end: number): Point[] => {
  const cells: Point[] = [];
  for (let y = start; y <= end; y += 1) cells.push({ x, y });
  return cells;
};
const dots = (...points: [number, number][]): Point[] => points.map(([x, y]) => ({ x, y }));
const makeWalls = (...segments: Point[][]): Point[] => segments.flat();

export const LEVELS: LevelDefinition[] = [
  { name: 'OPEN FIELD', time: 30, target: 3, walls: [], wrap: false },
  { name: 'CROSS SIGNAL', time: 30, target: 3, walls: makeWalls(h(4, 3, 6), h(4, 8, 12), h(11, 3, 7), h(11, 9, 12), v(4, 4, 6), v(4, 9, 11), v(11, 4, 7), v(11, 9, 11)), wrap: false },
  { name: 'FOUR PILLARS', time: 32, target: 3, walls: makeWalls(v(4, 2, 6), v(4, 9, 13), v(11, 2, 6), v(11, 9, 13), h(5, 5, 7), h(5, 9, 10), h(10, 5, 7), h(10, 9, 10)), wrap: false },
  { name: 'SLOW ZIGZAG', time: 32, target: 4, walls: makeWalls(h(3, 2, 10), h(6, 5, 13), h(9, 2, 10), h(12, 5, 13)), wrap: false },
  { name: 'QUIET COURTYARD', time: 34, target: 4, walls: makeWalls(h(4, 4, 8), h(4, 10, 11), h(11, 4, 8), h(11, 10, 11), v(4, 5, 7), v(4, 9, 10), v(11, 5, 7), v(11, 9, 10)), wrap: false },
  { name: 'WRAP AROUND', time: 30, target: 4, walls: makeWalls(v(5, 3, 6), v(5, 9, 12), v(10, 3, 6), v(10, 9, 12), h(6, 6, 9), h(9, 6, 9)), wrap: true },
  { name: 'THREE GATES', time: 35, target: 4, walls: makeWalls(h(3, 2, 5), h(3, 8, 13), h(6, 2, 11), h(6, 13, 13), h(10, 2, 4), h(10, 7, 13), h(13, 2, 9), h(13, 11, 13)), wrap: false },
  { name: 'GREEN ROOMS', time: 36, target: 4, walls: makeWalls(h(4, 2, 5), h(4, 8, 13), h(11, 2, 5), h(11, 8, 13), v(6, 2, 4), v(6, 7, 11), v(9, 4, 8), v(9, 11, 13)), wrap: false },
  { name: 'NIGHT BRIDGE', time: 36, target: 5, walls: makeWalls(h(3, 3, 12), h(12, 3, 12), v(3, 4, 7), v(3, 9, 12), v(12, 4, 6), v(12, 8, 12), dots([7, 6], [8, 6], [7, 9], [8, 9])), wrap: true },
  { name: 'SIGNAL LOOP', time: 38, target: 5, walls: makeWalls(h(3, 2, 6), h(3, 9, 13), h(12, 2, 6), h(12, 9, 13), v(3, 4, 8), v(3, 10, 12), v(12, 3, 6), v(12, 9, 11), h(7, 5, 10)), wrap: false },
  { name: 'LAST TUNNEL', time: 40, target: 5, walls: makeWalls(h(2, 2, 5), h(2, 7, 12), h(5, 3, 12), h(8, 2, 8), h(8, 10, 13), h(11, 3, 12), h(14, 4, 11), v(5, 3, 4), v(9, 5, 7), v(8, 9, 11), v(12, 12, 13)), wrap: true },
  { name: 'THE DEEP END', time: 44, target: 6, walls: makeWalls(h(2, 2, 5), h(2, 8, 13), h(5, 2, 10), h(5, 12, 13), h(8, 4, 11), h(11, 2, 6), h(11, 9, 13), h(14, 3, 12), v(6, 3, 5), v(11, 2, 4), v(3, 6, 10), v(8, 9, 13), v(12, 11, 13)), wrap: false },
];

export function wallKey(x: number, y: number): string {
  return `${x},${y}`;
}

export function padScore(value: number, length = 4): string {
  return String(value).padStart(length, '0');
}

export function getTickRate(levelIndex: number, speedMultiplier: SpeedMultiplier): number {
  return Math.max(MIN_TICK, (BASE_TICK - levelIndex * 9) / speedMultiplier);
}

function readySignalStatus(boundaryMode: BoundaryMode): string {
  return boundaryMode === 'wrap' ? 'wraparound on' : 'signal ready';
}

export function createHomeState(boundaryMode: BoundaryMode = 'solid'): GameState {
  return {
    phase: 'home',
    levelIndex: 0,
    snake: [],
    direction: { x: 1, y: 0 },
    queuedDirection: { x: 1, y: 0 },
    apple: null,
    signalFruit: null,
    activeWalls: new Set(),
    score: 0,
    levelScore: 0,
    applesOnLevel: 0,
    timeLeft: LEVELS[0].time,
    endReason: null,
    isNewBest: false,
    signalStatus: readySignalStatus(boundaryMode),
  };
}

function emptyCell(state: GameState, rng: () => number): Point | null {
  const occupied = new Set(state.snake.map(({ x, y }) => wallKey(x, y)));
  if (state.apple) occupied.add(wallKey(state.apple.x, state.apple.y));
  if (state.signalFruit) occupied.add(wallKey(state.signalFruit.x, state.signalFruit.y));

  const available: Point[] = [];
  for (let y = 0; y < GRID; y += 1) {
    for (let x = 0; x < GRID; x += 1) {
      const key = wallKey(x, y);
      if (!occupied.has(key) && !state.activeWalls.has(key)) available.push({ x, y });
    }
  }
  return available[Math.floor(rng() * available.length)] ?? null;
}

export function startLevelState(
  levelIndex: number,
  prevScore: number,
  boundaryMode: BoundaryMode,
  rng: () => number = Math.random,
): GameState {
  const level = LEVELS[levelIndex];
  const state: GameState = {
    ...createHomeState(boundaryMode),
    phase: 'playing',
    levelIndex,
    snake: [
      { ...START_HEAD },
      { x: START_HEAD.x - 1, y: START_HEAD.y },
      { x: START_HEAD.x - 2, y: START_HEAD.y },
    ],
    activeWalls: new Set(level.walls.map(({ x, y }) => wallKey(x, y))),
    score: prevScore,
    timeLeft: level.time,
  };
  return { ...state, apple: emptyCell(state, rng) };
}

export function queueDirection(state: GameState, next: Direction): GameState {
  if (next.x + state.direction.x === 0 && next.y + state.direction.y === 0) return state;
  return { ...state, queuedDirection: { ...next } };
}

export function spawnSignalFruit(state: GameState, rng: () => number = Math.random): GameState {
  const signalFruit = emptyCell({ ...state, signalFruit: null }, rng);
  if (!signalFruit) return state;
  return { ...state, signalFruit, signalStatus: 'signal fruit live' };
}

export function clearSignalFruit(
  state: GameState,
  boundaryMode: BoundaryMode,
  received = false,
): GameState {
  return {
    ...state,
    signalFruit: null,
    signalStatus: received ? 'signal received' : readySignalStatus(boundaryMode),
  };
}

function samePoint(a: Point, b: Point | null): boolean {
  return b !== null && a.x === b.x && a.y === b.y;
}

function endGame(state: GameState, bestScore: number, reason: string): StepResult {
  return {
    state: {
      ...state,
      phase: 'over',
      signalFruit: null,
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
): StepResult {
  if (state.phase !== 'playing') return { state, events: [] };

  const { queuedDirection: direction, snake } = state;
  const head = snake[0];
  const wrap = boundaryMode === 'wrap';
  let nextHead = { x: head.x + direction.x, y: head.y + direction.y };
  if (wrap) nextHead = { x: (nextHead.x + GRID) % GRID, y: (nextHead.y + GRID) % GRID };

  const { x, y } = nextHead;
  const hitsWall = !wrap && (x < 0 || x >= GRID || y < 0 || y >= GRID);
  const hitsMaze = state.activeWalls.has(wallKey(x, y));
  const ateApple = samePoint(nextHead, state.apple);
  const ateSignal = samePoint(nextHead, state.signalFruit);
  // The tail vacates its cell on the same tick unless the snake grows.
  const hitsBody = snake.some((part, index) => (
    (ateApple || ateSignal || index !== snake.length - 1) && samePoint(nextHead, part)
  ));
  if (hitsWall || hitsMaze || hitsBody) {
    return endGame({ ...state, direction }, bestScore, hitsMaze ? 'SIGNAL LOST' : 'GAME OVER');
  }

  let moved: GameState = { ...state, direction, snake: [nextHead, ...snake] };
  if (ateApple) {
    const applesOnLevel = state.applesOnLevel + 1;
    const level = LEVELS[state.levelIndex];
    moved = {
      ...moved,
      score: state.score + 10,
      levelScore: state.levelScore + 10,
      applesOnLevel,
      apple: emptyCell(moved, rng),
    };
    const events: GameEvent[] = [
      { type: 'tone', kind: 'eat' },
      { type: 'toast', message: `+10 · +1 segment · length ${moved.snake.length}` },
    ];

    if (applesOnLevel === 2 || (level.target >= 5 && applesOnLevel === 4)) {
      events.push({ type: 'spawn_signal' });
    }

    if (applesOnLevel >= level.target) {
      const campaignCleared = state.levelIndex >= TOTAL_LEVELS - 1;
      moved = {
        ...clearSignalFruit(moved, boundaryMode),
        phase: campaignCleared ? 'complete' : 'levelTransition',
        isNewBest: moved.score > bestScore,
      };
      events.push(
        { type: 'clear_signal' },
        { type: 'tone', kind: 'level' },
        { type: campaignCleared ? 'campaign_cleared' : 'level_cleared' },
      );
    }
    return { state: moved, events };
  }

  if (ateSignal) {
    return {
      state: {
        ...clearSignalFruit(moved, boundaryMode, true),
        score: state.score + 25,
        levelScore: state.levelScore + 25,
      },
      events: [
        { type: 'clear_signal' },
        { type: 'tone', kind: 'signal' },
        { type: 'toast', message: `+25 · +1 segment · length ${moved.snake.length}` },
      ],
    };
  }

  moved.snake.pop();
  return { state: moved, events: [] };
}

export function tickClock(state: GameState, bestScore: number): StepResult {
  if (state.phase !== 'playing') return { state, events: [] };

  const next = { ...state, timeLeft: Math.max(0, state.timeLeft - 1) };
  if (next.timeLeft === 0) return endGame(next, bestScore, 'TIME OUT');
  return { state: next, events: [] };
}

export function renderSnakeBoard(
  ctx: CanvasRenderingContext2D,
  canvasWidth: number,
  canvasHeight: number,
  state: GameState,
  palette: SnakeThemePalette,
): void {
  const cellWidth = canvasWidth / GRID;
  const cellHeight = canvasHeight / GRID;
  ctx.clearRect(0, 0, canvasWidth, canvasHeight);
  ctx.fillStyle = palette.screen;
  ctx.fillRect(0, 0, canvasWidth, canvasHeight);
  ctx.strokeStyle = palette.grid;
  ctx.lineWidth = 1;
  for (let i = 1; i < GRID; i += 1) {
    ctx.beginPath();
    ctx.moveTo(i * cellWidth + 0.5, 0);
    ctx.lineTo(i * cellWidth + 0.5, canvasHeight);
    ctx.moveTo(0, i * cellHeight + 0.5);
    ctx.lineTo(canvasWidth, i * cellHeight + 0.5);
    ctx.stroke();
  }

  for (const key of state.activeWalls) {
    const [x, y] = key.split(',').map(Number);
    ctx.fillStyle = palette.wall;
    ctx.fillRect(x * cellWidth + 1, y * cellHeight + 1, cellWidth - 2, cellHeight - 2);
    ctx.fillStyle = palette.highlight;
    ctx.fillRect(x * cellWidth + 3, y * cellHeight + 3, cellWidth - 7, 2);
  }

  if (state.apple) drawApple(state.apple, false);
  if (state.signalFruit) drawApple(state.signalFruit, true);

  const { snake, direction } = state;
  for (let index = snake.length - 1; index >= 0; index -= 1) {
    const part = snake[index];
    const isTail = index === snake.length - 1;
    const inset = isTail ? 5 : 3;
    const x = part.x * cellWidth;
    const y = part.y * cellHeight;
    ctx.fillStyle = isTail ? palette.tail : palette.wall;
    ctx.fillRect(x + inset, y + inset, cellWidth - inset * 2, cellHeight - inset * 2);
    if (index === 0) {
      ctx.fillStyle = palette.leaf;
      const eyeX = x + (direction.x > 0 ? 12 : direction.x < 0 ? 5 : 9);
      const eyeY = y + (direction.y > 0 ? 12 : direction.y < 0 ? 5 : 9);
      ctx.fillRect(eyeX, eyeY, 3, 3);
    }
  }

  function drawApple(part: Point, signal: boolean): void {
    const centerX = part.x * cellWidth + cellWidth / 2;
    const centerY = part.y * cellHeight + cellHeight / 2 + 2;
    ctx.fillStyle = signal ? palette.gold : palette.apple;
    ctx.beginPath();
    ctx.arc(centerX - 4, centerY, 6, 0, Math.PI * 2);
    ctx.arc(centerX + 4, centerY, 6, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = palette.wall;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(centerX, centerY - 5);
    ctx.lineTo(centerX + 1, centerY - 11);
    ctx.stroke();
    ctx.fillStyle = signal ? palette.goldLeaf : palette.leaf;
    ctx.fillRect(centerX + 2, centerY - 11, 5, 3);
  }
}

const PREF_KEYS = {
  bestScore: 'snake6230-best',
  speedMultiplier: 'snake6230-speed',
  boundaryMode: 'snake6230-boundary',
  useMoltPalette: 'snake6230-molt-palette',
} as const;

function readPref(key: keyof PersistedArcadePrefs): string | null {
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

export function loadArcadePrefs(): PersistedArcadePrefs {
  const speed = Number(readPref('speedMultiplier'));
  return {
    bestScore: loadBestScore(),
    speedMultiplier: Object.hasOwn(PACE_OPTIONS, speed) ? speed as SpeedMultiplier : 1,
    boundaryMode: readPref('boundaryMode') === 'wrap' ? 'wrap' : 'solid',
    useMoltPalette: readPref('useMoltPalette') === 'true',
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
  start: [[440, 0.07], [660, 0.1]],
  eat: [[520, 0.05], [760, 0.08]],
  signal: [[620, 0.05], [880, 0.06], [1120, 0.1]],
  level: [[440, 0.05], [660, 0.05], [880, 0.12]],
  over: [[330, 0.1], [220, 0.17]],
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
        const AudioContextClass = window.AudioContext
          || (window as Window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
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

  play(kind: ToneKind): void {
    this.unlock();
    const audioContext = this.audioContext;
    if (!this.enabled || !audioContext) return;

    let offset = 0;
    const startTime = audioContext.currentTime;
    for (const [frequency, duration] of TONE_PRESETS[kind]) {
      const oscillator = audioContext.createOscillator();
      const gain = audioContext.createGain();
      const noteTime = startTime + offset;
      oscillator.type = kind === 'over' ? 'triangle' : 'square';
      oscillator.frequency.value = frequency;
      gain.gain.setValueAtTime(0.0001, noteTime);
      gain.gain.exponentialRampToValueAtTime(0.045, noteTime + 0.008);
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
