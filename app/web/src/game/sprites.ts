import type { EmotionFruitType, SnakeThemePalette } from '../types/domain';
import type { GameState, Point, SnakeSegmentColor } from './engine';

export type SpriteStyle = 'lcd' | 'mint' | 'night' | 'vintage' | 'molt';

export interface SpriteOptions {
  style: SpriteStyle;
  nowMs: number;
  /** Fraction of the last committed step, from previousSnake to state.snake. */
  progress?: number;
  previousSnake?: readonly Point[];
  /** Times since the corresponding events. Leave undefined while idle. */
  eatMs?: number;
  crashMs?: number;
  palette?: SnakeThemePalette;
  reducedMotion?: boolean;
}

type SpriteState = Pick<GameState, 'snake' | 'direction' | 'segmentColors' | 'apple' | 'signalFruit'>;
type Rect = (x: number, y: number, w: number, h: number, color: string) => void;

const TILE = 16;
const BOARD = TILE * 16;

// Ink, underside, scales, light, chin, scarf, cheek. LCD reserves the paper
// tone for cut-outs, the glint in a fruit and the slits between scales.
const LCD = {
  ink: '#173D32',
  shade: '#173D32',
  skin: '#173D32',
  light: '#8EAE64',
  chin: '#8EAE64',
  scarf: '#C4D88B',
  cheek: '#C4D88B',
  eye: '#C4D88B',
};
const SKINS = {
  lcd: LCD,
  vintage: {
    ink: '#372F27',
    shade: '#372F27',
    skin: '#372F27',
    light: '#B6A57E',
    chin: '#B6A57E',
    scarf: '#E8D9B4',
    cheek: '#E8D9B4',
    eye: '#E8D9B4',
  },
  mint: {
    ink: '#243F3C',
    shade: '#309574',
    skin: '#66D8A0',
    light: '#B6F2A4',
    chin: '#FFF6CD',
    scarf: '#FFAC37',
    cheek: '#FE9168',
    eye: '#163339',
  },
  night: {
    ink: '#211F42',
    shade: '#DE734C',
    skin: '#FFCE66',
    light: '#FFF093',
    chin: '#FFF2CE',
    scarf: '#E47E9C',
    cheek: '#F17E79',
    eye: '#211F42',
  },
};

function skinFor({ style, palette }: SpriteOptions) {
  if (style !== 'molt') return SKINS[style];
  if (!palette) return SKINS.mint;
  return {
    ...SKINS.mint,
    ink: palette.wall,
    shade: palette.wall,
    skin: palette.tail,
    light: palette.leaf,
    chin: palette.goldLeaf,
    scarf: palette.gold,
  };
}

// One spare row gives the fruit a one-pixel bob within its occupied square.
const FRUITS = {
  happy_apple: [
    '.........###....',
    '.....##.#ll#....',
    '......###l#.....',
    '.......###......',
    '...####.####....',
    '..#bbbb#bbbb#...',
    '.#bwwbbbbbbbb#..',
    '.#bwbbbbbbbbb#..',
    '.#bbbbbbbbbbb#..',
    '.#bbbbbbbbbbd#..',
    '.#bbbbbbbbbbd#..',
    '..#bbbbbbbbd#...',
    '..#dbbbdbbdd#...',
    '...#ddd#ddd#....',
    '....###.###.....',
  ],
  calm_dew: [
    '....###.........',
    '....#ll#..##....',
    '.....#ll###.....',
    '......###.......',
    '....###.####....',
    '..##bbb#bbbb##..',
    '.#bwwbbbbbbbbd#.',
    '.#bwbbbbbbbbbd#.',
    '.#bbbbbbbbbbbd#.',
    '.#bbbbbbbbbbbd#.',
    '.#bbbbbbbbbbdd#.',
    '..#bbbbbbbbdd#..',
    '...#bbdbbbdd#...',
    '....#dd#ddd#....',
    '.....##.###.....',
  ],
  evening_wind: [
    '.........####...',
    '......#.#ll#....',
    '......###l#.....',
    '.......###......',
    '...####.####....',
    '..#bbbb#bbbb#...',
    '.#bwwbbbbbbbb#..',
    '.#bwbbbbbbbbd#..',
    '.#bbbbbbbbbbd#..',
    '..#bbbbbbbbd#...',
    '..#bbbbbbbbd#...',
    '..#dbbbdbbbd#...',
    '...#bbdddbd#....',
    '...#dd#.#dd#....',
    '....##...##.....',
  ],
  amber_pinecone: [
    '.....##.........',
    '.....#l##.......',
    '......#ll#.#....',
    '.......####.....',
    '.....###.###....',
    '...##bbb#bbb#...',
    '..#bwwbbbbbbb#..',
    '..#bwbbbbbbbd#..',
    '.#bbbbbbbbbbbd#.',
    '.#bbbbbbbbbbbd#.',
    '.#bbbbbbbbbbdd#.',
    '..#bbbbbbbbdd#..',
    '...#bbbbbbdd#...',
    '....#ddd#dd#....',
    '.....###.##.....',
  ],
  signal: [
    '.......##.......',
    '......#ww#......',
    '......#wb#......',
    '.....#wwbb#.....',
    '.....#wbbb#.....',
    '.####wbbbbb####.',
    '#wwwwbbbbbbbbbd#',
    '.#wwbbbbbbbbdd#.',
    '..#wbbbbbbbdd#..',
    '...#bbbbbbdd#...',
    '...#bbbbbbbd#...',
    '..#bbbbbdbbbd#..',
    '..#bbbd##dbbd#..',
    '..#bd##..##dd#..',
    '..###......###..',
  ],
} as const;

const FRUIT_INK = {
  happy_apple: ['#F65147', '#BE3242', '#72BB53'],
  calm_dew: ['#A2CD56', '#52843D', '#9EDD63'],
  evening_wind: ['#B33E51', '#7F2439', '#7CC96E'],
  amber_pinecone: ['#F3C64A', '#B56B25', '#79B457'],
  signal: ['#FFD547', '#F58A37', '#FFE896'],
};

function pixels(rect: Rect, rows: readonly string[], colors: Record<string, string>) {
  rows.forEach((row, y) => {
    let x = 0;
    while (x < row.length) {
      const mark = row[x];
      let end = x + 1;
      while (row[end] === mark) end++;
      if (mark !== '.') rect(x, y, end - x, 1, colors[mark]);
      x = end;
    }
  });
}

function paint(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, color: string) {
  ctx.fillStyle = color;
  ctx.fillRect(x, y, w, h);
}

export function drawFruit(
  ctx: CanvasRenderingContext2D,
  cell: Point,
  fruit: EmotionFruitType | 'signal',
  options: SpriteOptions,
) {
  const mono = options.style === 'lcd' || options.style === 'vintage';
  const night = options.style === 'night';
  const star = fruit === 'signal';
  const skin = skinFor(options);
  const [base, shade, leaf] = FRUIT_INK[fruit];
  const phase = options.reducedMotion ? 0 : Math.floor(options.nowMs / (star ? 105 : 175));
  const glint = phase % (star ? 6 : 10);
  const x = cell.x * TILE;
  // The last row of a signal fruit cell belongs to its countdown.
  const y = cell.y * TILE + (!star && phase % 6 >= 4 ? 1 : 0);
  const rect: Rect = (a, b, w, h, color) => paint(ctx, x + a, y + b, w, h, color);
  const fill = night && fruit === 'happy_apple' ? '#FF7797' : base;
  const colors = mono
    ? { '#': skin.ink, l: skin.ink, b: star ? skin.ink : skin.light, d: skin.ink, w: skin.eye }
    : { '#': night ? '#FFF5CE' : '#5A2C3D', l: leaf, b: fill, d: shade, w: '#FFFAE2' };
  if (night && star) {
    // Reserve gold for the night snake. The star has a white rim, a pink
    // core and a darker underside, even at its quietest point in the cycle.
    colors['#'] = '#FFFBFA';
    colors.b = '#FF75C2';
    colors.d = '#BF509F';
    colors.w = '#FFC3E4';
  }
  pixels(rect, FRUITS[fruit], colors);
  if (night && star) {
    rect(6, 7, 4, 2, '#FFE2F2');
    rect(7, 6, 2, 4, '#FFE2F2');
  }
  if (glint === 1 || glint === 2) {
    const a = star ? 12 : 14;
    rect(a, 0, 1, 3, mono ? skin.ink : night ? skin.chin : shade);
    rect(a - 1, 1, 3, 1, mono ? skin.ink : night ? skin.chin : shade);
  }
}

const SIDE = [
  '.....######.....',
  '...##llllll##...',
  '..#llssssssss#..',
  '.#llssssssssss#.',
  '.#lsssssssssss#.',
  '#ssssssssssssss#',
  '#ssssssssssssss#',
  '#ssssssssssssss#',
  '#sssssssssssss##',
  '#dssssssssss##c#',
  '#ddsssssscccccc#',
  '.#ddsscccccccc#.',
  '..##dcccccccc#..',
  '....#########...',
];
const FRONT = [
  '.....######.....',
  '...##ssssss##...',
  '..#llssssssss#..',
  '.#llssssssssss#.',
  '.#lsssssssssss#.',
  '#lsssssssssssss#',
  '#ssssssssssssss#',
  '#ssssssssssssss#',
  '#ssssssssssssss#',
  '#ssssssssssssss#',
  '#dssssssssssssd#',
  '.#dsccccccccsd#.',
  '.#dccccccccccd#.',
  '..#cccccccccc#..',
  '...##cccccc##...',
  '.....######.....',
];

// Coordinates are in the head's local frame. A mirrored profile keeps the chin
// below the eye when facing left. Vertical poses have a separate paired gaze.
function drawFace(plot: Rect, head: Point, dir: Point, skin: typeof LCD, options: SpriteOptions) {
  const { style, reducedMotion, crashMs, eatMs } = options;
  const mono = style === 'lcd' || style === 'vintage';
  const clock = reducedMotion ? 0 : options.nowMs;
  const crash = crashMs !== undefined && Number.isFinite(crashMs) && crashMs >= 0;
  const shove = !reducedMotion && crash && crashMs < 150 ? (crashMs < 60 ? 1 : -2) : 0;
  const eating = eatMs !== undefined && eatMs >= 0 && eatMs < 200;
  const blink = clock % 2730 > 2625 || eating;
  const flick = clock % 1750;
  const tongue = !crash && !eating && flick > 1490 ? (flick > 1550 && flick < 1690 ? 4 : 2) : 0;
  const x = head.x - 8 + dir.x * shove;
  const y = head.y - 8 + dir.y * shove;
  const rect: Rect = (a, b, w, h, color) => {
    plot(x + (dir.x < 0 ? TILE - a - w : a), y + (dir.y < 0 ? TILE - b - h : b), w, h, color);
  };
  const side = !!dir.x;
  const { ink, light, chin, cheek, eye, shade, scarf } = skin;
  const colors = { '#': ink, l: light, c: chin, d: shade, s: skin.skin };
  const eyeAt = (a: number, b: number) => {
    if (crash) {
      rect(a, b, 1, 1, eye);
      rect(a + 2, b, 1, 1, eye);
      rect(a + 1, b + 1, 1, 1, eye);
      rect(a, b + 2, 1, 1, eye);
      rect(a + 2, b + 2, 1, 1, eye);
    } else if (blink) {
      rect(a, b + 2, 3, 1, eye);
      if (eating) rect(a + 1, b + 1, 1, 1, eye);
    } else {
      rect(a, b, 3, 4, eye);
      rect(a, b, 1, 1, mono ? ink : '#FFFFFF');
    }
  };

  if (side) {
    pixels((a, b, w, h, c) => rect(a, b + 1, w, h, c), SIDE, colors);
    eyeAt(9, 5);
    if (!mono) rect(6, 9, 3, 2, cheek);
    rect(14, 8, 1, 1, mono ? light : ink);
    if (tongue) {
      rect(15, 10, tongue, 1, mono ? ink : '#E95169');
      rect(15 + tongue, 9, 1, 1, mono ? ink : '#E95169');
      rect(15 + tongue, 11, 1, 1, mono ? ink : '#E95169');
    }
    if (eating && eatMs < 115) {
      rect(12, 10, 4, 2, ink);
      rect(13, 11, 2, 1, cheek);
    }
  } else {
    if (dir.y < 0) {
      // Back of the head and two forward-looking eyes, not an inverted face.
      pixels(rect, FRONT, { ...colors, c: skin.skin, l: shade });
      rect(5, 14, 6, 1, light);
      rect(3, 13, 2, 1, light);
      eyeAt(2, 8);
      eyeAt(11, 8);
      rect(5, 5, 5, 2, light);
    } else {
      pixels(rect, FRONT, colors);
      eyeAt(3, 6);
      eyeAt(10, 6);
      if (!mono) {
        rect(2, 10, 3, 1, cheek);
        rect(11, 10, 3, 1, cheek);
      }
      rect(6, 12, 4, eating && eatMs < 115 ? 2 : 1, ink);
    }
    if (tongue) {
      rect(8, 13, 1, tongue + 2, mono ? ink : '#E95169');
      rect(7, 15 + tongue, 1, 1, mono ? ink : '#E95169');
      rect(9, 15 + tongue, 1, 1, mono ? ink : '#E95169');
    }
  }

  // The day courier wears a knotted kerchief. At night the same attachment
  // becomes two swept-back rosy fins. Both sit behind the gaze.
  const neck: Rect = (a, b, w, h, c) => (side ? rect(a, b, w, h, c) : rect(b, a, h, w, c));
  if (style === 'night') {
    for (const offset of [0, 1]) {
      const fin: Rect = (a, b, w, h, c) => neck(a, offset ? 16 - b - h : b, w, h, c);
      fin(-2, 1, 5, 2, ink);
      fin(-1, 3, 5, 2, ink);
      fin(1, 5, 3, 1, ink);
      fin(-1, 2, 3, 1, scarf);
      fin(0, 3, 3, 1, scarf);
      fin(1, 4, 2, 1, cheek);
    }
  } else if (!mono) {
    const flutter = clock % 560 > 280 ? 1 : 0;
    neck(-5, 11 + flutter, 6, 3, ink);
    neck(-4, 12 + flutter, 5, 1, scarf);
    neck(-2, 3, 4, 10, ink);
    neck(-1, 3, 2, 10, scarf);
    neck(-1, 4, 2, 2, chin);
    neck(-2, 10, 4, 3, ink);
    neck(-1, 10, 2, 2, scarf);
  }
}

const center = ({ x, y }: Point): Point => ({ x: x * TILE + 8, y: y * TILE + 8 });
const mod = (value: number) => (value + BOARD) % BOARD;
const distance = (value: number) =>
  value > BOARD / 2 ? value - BOARD : value < -BOARD / 2 ? value + BOARD : value;

// Collapse only adjacent board seams. A portal is a cut in the path, not a
// very long segment running through unrelated squares.
function link(from: Point, to: Point) {
  const x = distance(to.x - from.x);
  const y = distance(to.y - from.y);
  return (x && y) || Math.abs(x) + Math.abs(y) > TILE ? null : { x, y };
}

function slide(from: Point, to: Point, amount: number): Point {
  const delta = link(from, to);
  if (!delta) return to;
  return {
    x: mod(from.x + Math.round(delta.x * amount)),
    y: mod(from.y + Math.round(delta.y * amount)),
  };
}

const dyed = (skin: typeof LCD, color: SnakeSegmentColor = 'base') =>
  color === 'base' ? skin : { ...skin, skin: FRUIT_INK[color][0], shade: FRUIT_INK[color][1] };

function drawBody(ctx: CanvasRenderingContext2D, state: SpriteState, options: SpriteOptions) {
  if (!state.snake.length) return;
  const { style, previousSnake: prev, reducedMotion } = options;
  const skin = skinFor(options);
  const mono = style === 'lcd' || style === 'vintage';
  const radius = mono ? 4 : 6;
  const t = !reducedMotion && prev ? Math.min(1, Math.max(0, options.progress ?? 1)) : 1;
  const nodes = state.snake.map(center);
  const head = t < 1 && prev?.length ? slide(center(prev[0]), nodes[0], t) : nodes[0];
  const path = nodes.slice();
  path[0] = head;
  const last = nodes.length - 1;
  if (t < 1 && prev?.length === nodes.length) {
    const tail = slide(center(prev[last]), nodes[last], t);
    if (tail.x !== nodes[last].x || tail.y !== nodes[last].y) path.push(tail);
  }

  // Trim the uniform tube before drawing the tapered, waving end. Walk the
  // path from the back so the taper follows a turn between two movement ticks.
  const tip = path[path.length - 1];
  const toward = path.length > 1 && link(tip, path[path.length - 2]);
  const taper: { x: number; y: number; r: number }[] = [];
  if (toward) {
    const dx = Math.sign(toward.x);
    const dy = Math.sign(toward.y);
    const wag = !reducedMotion && options.nowMs % 540 < 240 ? 1 : 0;
    const reach = Math.min(8, Math.abs(toward.x) + Math.abs(toward.y));
    path[path.length - 1] = { x: mod(tip.x + dx * reach), y: mod(tip.y + dy * reach) };
    for (let step = -7; step < reach; step += 2) {
      const lift = step < -4 ? 2 + wag : step < -2 ? 1 : 0;
      taper.push({
        x: mod(tip.x + dx * step - Math.abs(dy) * lift),
        y: mod(tip.y + dy * step - Math.abs(dx) * lift),
        r: Math.round(1 + ((step + 7) * (radius - 1)) / 15),
      });
    }
  }

  // A tongue or a scarf can touch the frame without the snake crossing it.
  const crosses = (chain: readonly Point[] | undefined, axis: keyof Point) =>
    chain?.some((p, i) => i > 0 && Math.abs(p[axis] - chain[i - 1][axis]) === 15);
  const wrapX = crosses(state.snake, 'x') || (t < 1 && crosses(prev, 'x'));
  const wrapY = crosses(state.snake, 'y') || (t < 1 && crosses(prev, 'y'));
  let lastInk: string;
  const clipped = (x: number, y: number, w: number, h: number) => {
    const left = Math.max(x, 0),
      top = Math.max(y, 0);
    const right = Math.min(BOARD, x + w),
      bottom = Math.min(BOARD, y + h);
    if (right > left && bottom > top) ctx.fillRect(left, top, right - left, bottom - top);
  };
  const plot: Rect = (x, y, w, h, color) => {
    if (lastInk !== color) ctx.fillStyle = lastInk = color;
    clipped(x, y, w, h);
    if (wrapX && (x < 0 || x + w > BOARD)) clipped(x < 0 ? x + BOARD : x - BOARD, y, w, h);
    if (wrapY && (y < 0 || y + h > BOARD)) clipped(x, y < 0 ? y + BOARD : y - BOARD, w, h);
  };
  // Paint all contours, then all interiors. Per-cell outlines would leave
  // seams at a bend. Each cap uses stepped corners, never anti-aliased arcs.
  function band(r: number, offset: number, color: string) {
    for (const cap of taper) {
      const size = cap.r - (radius - r);
      if (size < 1) continue;
      const { x, y } = cap;
      if (size === 1) {
        plot(x - 1, y - 1, 2, 2, color);
      } else {
        plot(x - size, y - size + 1 + offset, 2 * size, 2 * size - 2, color);
        plot(x - size + 1, y - size + offset, 2 * size - 2, 2 * size, color);
      }
    }
    path.forEach((point, i) => {
      const x = point.x;
      const y = point.y + offset;
      const cut = r > 4 ? 3 : 2;
      plot(x - r + cut, y - r, (r - cut) * 2, 2 * r, color);
      plot(x - r, y - r + cut, 2 * r, (r - cut) * 2, color);
      plot(x - r + 1, y - r + 1, 2 * r - 2, 2 * r - 2, color);
      const delta = path[i + 1] && link(point, path[i + 1]);
      if (delta?.x) plot(Math.min(x, x + delta.x), y - r, Math.abs(delta.x), 2 * r, color);
      if (delta?.y) plot(x - r, Math.min(y, y + delta.y), 2 * r, Math.abs(delta.y), color);
      const back = i > 0 && link(point, path[i - 1]);
      if (back && delta) {
        const dx = back.x || delta.x;
        const dy = back.y || delta.y;
        if (Math.abs(dx) >= 8 && Math.abs(dy) >= 8) {
          // A small fillet on the inside of each elbow.
          plot(x + (dx > 0 ? r : -r - 2), y + (dy > 0 ? r : -r - 1), 2, 1, color);
          plot(x + (dx > 0 ? r : -r - 1), y + (dy > 0 ? r : -r - 2), 1, 2, color);
        }
      }
    });
  }

  band(radius, 0, skin.ink);
  if (!mono) {
    band(radius - 1, 0, skin.shade);
    band(radius - 2, -1, skin.skin);
  }
  for (let i = 1; i < last; i++) {
    const marker = t < 1 && prev?.[i] ? slide(center(prev[i]), nodes[i], t) : nodes[i];
    const { x, y } = marker;
    const cellSkin = style === 'molt' ? dyed(skin, state.segmentColors[i]) : skin;
    if (cellSkin !== skin) {
      plot(x - 4, y - 4, 8, 8, cellSkin.skin);
      plot(x - 3, y + 2, 6, 2, cellSkin.shade);
    }
    if (mono) {
      plot(x - 2, y - 2, 4, 1, skin.light);
    } else if (style === 'night') {
      plot(x - 2, y - 1, 5, 1, skin.chin);
      plot(x, y - 3, 1, 5, skin.chin);
    } else {
      plot(x - 2, y - 3, 4, 2, skin.light);
      plot(x + 2, y, 2, 2, cellSkin.shade);
    }
  }
  const faceSkin = style === 'molt' ? dyed(skin, state.segmentColors[0]) : skin;
  drawFace(plot, head, state.direction, faceSkin, options);
}

/** Draw in 256×256 board space. The caller owns the backdrop and effects. */
export function drawSprites(ctx: CanvasRenderingContext2D, state: SpriteState, options: SpriteOptions) {
  if (state.apple) drawFruit(ctx, state.apple, state.apple.fruitType, options);
  if (state.signalFruit) drawFruit(ctx, state.signalFruit, 'signal', options);
  drawBody(ctx, state, options);
}
