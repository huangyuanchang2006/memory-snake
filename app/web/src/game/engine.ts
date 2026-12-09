import type { EmotionFruitType, SnakeThemePalette } from '../types/domain';

export type Point = { x: number; y: number };
export type Direction = Point;
export type SpeedMultiplier = 0.75 | 1 | 1.5 | 2;
export type BoundaryMode = 'solid' | 'wrap';
export type ArcadeThemeMode = 'classic' | 'vintage' | 'molt';
export type SnakeSegmentColor = EmotionFruitType | 'signal' | 'base';
export type MoodWeights = Partial<Record<EmotionFruitType, number>>;
export type AppleItem = Point & { fruitType: EmotionFruitType };
export type PixelParticle = {
  x: number;
  y: number;
  vx: number;
  vy: number;
  color: string;
  life: number;
  maxLife: number;
};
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
export type ToneKind = 'start' | 'turn' | 'eat' | 'signal' | 'level' | 'over';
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
  timeLeft: number;
  endReason: string | null;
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
  | { type: 'game_over'; reason: string };
export type StepResult = { state: GameState; events: GameEvent[] };
export type PersistedArcadePrefs = {
  bestScore: number;
  speedMultiplier: SpeedMultiplier;
  boundaryMode: BoundaryMode;
  themeMode: ArcadeThemeMode;
};

export const GRID = 16;
export const BASE_TICK = 350;
export const MIN_TICK = 75;
export const TOTAL_LEVELS = 12;
export const START_HEAD = { x: 2, y: 8 };
export const SIGNAL_DURATION_MS = 6000;
const SIGNAL_FRUIT_COLOR = '#D1A63D';

export const EMOTION_FRUITS: EmotionFruitType[] = [
  'happy_apple',
  'calm_dew',
  'evening_wind',
  'amber_pinecone',
];

export const ARCADE_FRUIT_STYLE: Record<
  EmotionFruitType,
  { fill: string; leaf: string; label: string }
> = {
  happy_apple: { fill: '#D95847', leaf: '#F6E7B8', label: '暖焰红果' },
  calm_dew: { fill: '#4F9A8F', leaf: '#E3F4EF', label: '青露梅子' },
  evening_wind: { fill: '#5E7FA8', leaf: '#E7EEF7', label: '晚风蓝莓' },
  amber_pinecone: { fill: '#D18A3B', leaf: '#FAF0D9', label: '琥珀松果' },
};

// Each mark paints a 2×2 pixel square in the cabinet's 20×20 cells.
const MOOD_FRUIT_SPRITES: Record<EmotionFruitType, readonly string[]> = {
  happy_apple: [
    '.....++..',
    '....s++..',
    '....s....',
    '.###.###.',
    '#########',
    '#########',
    '#########',
    '.#######.',
    '..##.##..',
  ],
  calm_dew: [
    '....#....',
    '...###...',
    '...###...',
    '..#+###..',
    '.#######.',
    '.#######.',
    '.#######.',
    '..#####..',
    '...###...',
  ],
  evening_wind: [
    '.....ss..',
    '....s.s..',
    '..###.s..',
    '.#####...',
    '.#+##s##.',
    '.####s+##',
    '..##s####',
    '....#####',
    '.....###.',
  ],
  amber_pinecone: [
    '....#....',
    '...###...',
    '..##+##..',
    '.###s###.',
    '.#+###+#.',
    '.##s#s##.',
    '..##+##..',
    '...###...',
    '....#....',
  ],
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
  return Math.max(MIN_TICK, (BASE_TICK - levelIndex * 14) / speedMultiplier);
}

function readySignalStatus(boundaryMode: BoundaryMode): string {
  return boundaryMode === 'wrap' ? 'wraparound on' : 'signal ready';
}

export function pickFruitType(
  moodWeights?: MoodWeights,
  rng: () => number = Math.random,
): EmotionFruitType {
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
    timeLeft: LEVELS[0].time,
    endReason: null,
    isNewBest: false,
    signalStatus: readySignalStatus(boundaryMode),
    lastEatenFruit: null,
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

function spawnApple(
  state: GameState,
  rng: () => number,
  moodWeights?: MoodWeights,
): AppleItem | null {
  const cell = emptyCell(state, rng);
  if (!cell) return null;
  return { ...cell, fruitType: pickFruitType(moodWeights, rng) };
}

export function startLevelState(
  levelIndex: number,
  prevScore: number,
  boundaryMode: BoundaryMode,
  rng: () => number = Math.random,
  moodWeights?: MoodWeights,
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
    segmentColors: ['base', 'base', 'base'],
    activeWalls: new Set(level.walls.map(({ x, y }) => wallKey(x, y))),
    score: prevScore,
    timeLeft: level.time,
  };
  return { ...state, apple: spawnApple(state, rng, moodWeights) };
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
  moodWeights?: MoodWeights,
): StepResult {
  if (state.phase !== 'playing') return { state, events: [] };

  const [queuedFirst, ...remainingQueue] = state.directionQueue;
  const direction = queuedFirst ?? state.queuedDirection ?? state.direction;
  const nextQueuedDirection = remainingQueue[0] ?? direction;
  const { snake, segmentColors } = state;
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
    return endGame(
      { ...state, direction, directionQueue: [], queuedDirection: direction },
      bestScore,
      hitsMaze ? 'SIGNAL LOST' : 'GAME OVER',
    );
  }

  let moved: GameState = {
    ...state,
    direction,
    directionQueue: remainingQueue,
    queuedDirection: nextQueuedDirection,
    snake: [nextHead, ...snake],
  };

  if (ateApple && state.apple) {
    const eatenFruit = state.apple.fruitType;
    const applesOnLevel = state.applesOnLevel + 1;
    const level = LEVELS[state.levelIndex];
    moved = {
      ...moved,
      segmentColors: [eatenFruit, ...segmentColors],
      score: state.score + 10,
      levelScore: state.levelScore + 10,
      applesOnLevel,
      apple: spawnApple(moved, rng, moodWeights),
      lastEatenFruit: eatenFruit,
    };
    const fruitStyle = ARCADE_FRUIT_STYLE[eatenFruit];
    const events: GameEvent[] = [
      { type: 'tone', kind: 'eat', fruitType: eatenFruit },
      { type: 'particles', cell: nextHead, color: fruitStyle.fill, count: 8 },
      { type: 'ripple', cell: nextHead, fruitType: eatenFruit },
      { type: 'toast', message: `+10 · ${fruitStyle.label} · length ${moved.snake.length}` },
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
        segmentColors: ['signal', ...segmentColors],
        score: state.score + 25,
        levelScore: state.levelScore + 25,
        lastEatenFruit: 'signal',
      },
      events: [
        { type: 'clear_signal' },
        { type: 'tone', kind: 'signal' },
        { type: 'particles', cell: nextHead, color: SIGNAL_FRUIT_COLOR, count: 10 },
        { type: 'ripple', cell: nextHead, isSignal: true },
        { type: 'toast', message: `+25 · 金色火花 · length ${moved.snake.length}` },
      ],
    };
  }

  moved.snake.pop();
  moved.segmentColors = segmentColors.length > 0 ? segmentColors : snake.map(() => 'base');
  return { state: moved, events: [] };
}

export function tickClock(state: GameState, bestScore: number): StepResult {
  if (state.phase !== 'playing') return { state, events: [] };

  const next = { ...state, timeLeft: Math.max(0, state.timeLeft - 1) };
  if (next.timeLeft === 0) return endGame(next, bestScore, 'TIME OUT');
  return { state: next, events: [] };
}

export function createFruitParticles(
  cell: Point,
  color: string,
  canvasWidth: number,
  canvasHeight: number,
  count = 8,
): PixelParticle[] {
  const cellW = canvasWidth / GRID;
  const cellH = canvasHeight / GRID;
  const cx = cell.x * cellW + cellW / 2;
  const cy = cell.y * cellH + cellH / 2;
  return Array.from({ length: count }, (_, idx) => {
    const angle = (Math.PI * 2 * idx) / count + (idx % 2 === 0 ? 0.2 : -0.15);
    const speed = 1.4 + (idx % 3) * 0.65;
    return {
      x: cx,
      y: cy,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed,
      color,
      life: 14,
      maxLife: 14,
    };
  });
}

const FRUIT_RIPPLE_PRESETS: Record<EmotionFruitType, Pick<PixelRipple, 'durationMs' | 'rings' | 'maxRadiusCells'>> = {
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

function drawPixelRing(
  ctx: CanvasRenderingContext2D,
  centerX: number,
  centerY: number,
  radiusPx: number,
): void {
  const pixelSize = 4;
  const radius = Math.round(radiusPx / pixelSize);
  const innerRadius = radius - 1;
  const left = Math.round(centerX - pixelSize / 2);
  const top = Math.round(centerY - pixelSize / 2);

  for (let y = -radius; y <= radius; y += 1) {
    const outerX = Math.floor(Math.sqrt(radius * radius - y * y));
    const innerX = Math.abs(y) <= innerRadius
      ? Math.floor(Math.sqrt(innerRadius * innerRadius - y * y))
      : -1;
    for (let x = -outerX; x <= outerX; x += 1) {
      if (Math.abs(x) <= innerX) continue;
      ctx.fillRect(left + x * pixelSize, top + y * pixelSize, pixelSize, pixelSize);
    }
  }
}

export function renderSnakeBoard(
  ctx: CanvasRenderingContext2D,
  canvasWidth: number,
  canvasHeight: number,
  state: GameState,
  palette: SnakeThemePalette,
  options?: { useMoodFruits?: boolean; particles?: PixelParticle[]; ripples?: PixelRipple[] },
): void {
  const useMoodFruits = options?.useMoodFruits ?? false;
  const monochrome = palette.id === 'classic' || palette.id === 'vintage';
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

  for (const ripple of options?.ripples ?? []) drawRipple(ripple);

  for (const key of state.activeWalls) {
    const [x, y] = key.split(',').map(Number);
    ctx.fillStyle = palette.wall;
    ctx.fillRect(x * cellWidth + 1, y * cellHeight + 1, cellWidth - 2, cellHeight - 2);
    ctx.fillStyle = palette.highlight;
    ctx.fillRect(x * cellWidth + 3, y * cellHeight + 3, cellWidth - 7, 2);
  }

  if (state.apple) {
    if (useMoodFruits) drawMoodFruit(state.apple);
    else drawApple(state.apple, false);
  }
  if (state.signalFruit) drawApple(state.signalFruit, true);

  const { snake, direction, segmentColors } = state;
  for (let index = snake.length - 1; index >= 0; index -= 1) {
    const part = snake[index];
    const isTail = index === snake.length - 1;
    const inset = isTail ? 5 : 3;
    const x = part.x * cellWidth;
    const y = part.y * cellHeight;
    const segColorKey = segmentColors[index] ?? 'base';
    let fillColor = isTail ? palette.tail : palette.wall;
    if (useMoodFruits && segColorKey !== 'base') {
      fillColor = segColorKey === 'signal' ? palette.gold : ARCADE_FRUIT_STYLE[segColorKey].fill;
    }
    ctx.fillStyle = fillColor;
    ctx.fillRect(x + inset, y + inset, cellWidth - inset * 2, cellHeight - inset * 2);
    if (index === 0) {
      ctx.fillStyle = palette.leaf;
      const eyeX = x + (direction.x > 0 ? 12 : direction.x < 0 ? 5 : 9);
      const eyeY = y + (direction.y > 0 ? 12 : direction.y < 0 ? 5 : 9);
      ctx.fillRect(eyeX, eyeY, 3, 3);
    }
  }

  if (options?.particles?.length) {
    for (const p of options.particles) {
      const alpha = Math.max(0, p.life / p.maxLife);
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.fillStyle = monochrome ? palette.tail : p.color;
      ctx.fillRect(Math.round(p.x) - 2, Math.round(p.y) - 2, 4, 4);
      ctx.restore();
    }
  }

  function drawRipple(ripple: PixelRipple): void {
    const progress = ripple.elapsedMs / ripple.durationMs;
    if (progress >= 1) return;
    const fade = 1 - progress;
    const radius = progress * ripple.maxRadiusCells;
    const { x, y } = ripple.origin;
    const bandWidth = 1.1;
    const bounds = Math.ceil(radius + bandWidth);

    ctx.save();
    ctx.fillStyle = monochrome ? palette.tail : ripple.color;
    for (let row = Math.max(0, y - bounds); row <= Math.min(GRID - 1, y + bounds); row += 1) {
      for (let col = Math.max(0, x - bounds); col <= Math.min(GRID - 1, x + bounds); col += 1) {
        const distance = Math.hypot(col - x, row - y);
        const strength = 1 - Math.abs(distance - radius) / bandWidth;
        if (strength <= 0) continue;
        ctx.globalAlpha = 0.18 * fade * strength;
        ctx.fillRect(col * cellWidth + 1, row * cellHeight + 1, cellWidth - 2, cellHeight - 2);
      }
    }

    const centerX = (x + 0.5) * cellWidth;
    const centerY = (y + 0.5) * cellHeight;
    const cellSize = Math.min(cellWidth, cellHeight);
    ctx.globalAlpha = 0.75 * fade;
    ctx.fillStyle = monochrome ? palette.wall : ripple.color;
    drawPixelRing(ctx, centerX, centerY, radius * cellSize);

    const innerRadius = radius - 0.85;
    if (ripple.rings === 2 && innerRadius > 0) {
      ctx.globalAlpha = 0.6 * fade;
      ctx.fillStyle = monochrome ? palette.highlight : ripple.secondaryColor ?? ripple.color;
      drawPixelRing(ctx, centerX, centerY, innerRadius * cellSize);
    }
    ctx.restore();
  }

  function drawMoodFruit({ x, y, fruitType }: AppleItem): void {
    const rows = MOOD_FRUIT_SPRITES[fruitType];
    const { fill, leaf } = ARCADE_FRUIT_STYLE[fruitType];
    const colors: Record<string, string | undefined> = { '#': fill, '+': leaf, s: palette.wall };
    const pixelWidth = cellWidth / 10;
    const pixelHeight = cellHeight / 10;
    const left = x * cellWidth + pixelWidth / 2;
    const top = y * cellHeight + pixelHeight / 2;

    for (const [row, pixels] of rows.entries()) {
      for (let column = 0; column < pixels.length; column += 1) {
        const color = colors[pixels[column]];
        if (!color) continue;
        ctx.fillStyle = color;
        ctx.fillRect(left + column * pixelWidth, top + row * pixelHeight, pixelWidth, pixelHeight);
      }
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

export function loadArcadePrefs(): PersistedArcadePrefs {
  const speed = Number(readPref('speedMultiplier'));
  const theme = readPref('themeMode');
  const themeMode = theme === 'vintage' || theme === 'molt' || theme === 'classic'
    ? theme
    : theme === null && readPref('legacyMoltPalette') === 'true' ? 'molt' : 'classic';
  return {
    bestScore: loadBestScore(),
    speedMultiplier: Object.hasOwn(PACE_OPTIONS, speed) ? speed as SpeedMultiplier : 1,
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
  start: [[440, 0.07], [660, 0.1]],
  turn: [[290, 0.018]],
  eat: [[520, 0.05], [760, 0.08]],
  signal: [[620, 0.05], [880, 0.06], [1120, 0.1]],
  level: [[440, 0.05], [660, 0.05], [880, 0.12]],
  over: [[330, 0.1], [220, 0.17]],
};

const FRUIT_TONE_PRESETS: Record<EmotionFruitType, [frequency: number, duration: number][]> = {
  happy_apple: [[523, 0.045], [784, 0.08]],
  calm_dew: [[440, 0.05], [659, 0.08]],
  evening_wind: [[349, 0.055], [523, 0.09]],
  amber_pinecone: [[494, 0.05], [740, 0.08]],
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
        kind === 'over' || (kind === 'eat' && fruitType === 'evening_wind')
          ? 'triangle'
          : 'square';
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
