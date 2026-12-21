import { getGateStep } from './levels';
import { LEVELS, wallKey, type GameState, type PixelRipple, type Point } from './engine';
import { drawSprites, type SpriteOptions } from './sprites';
import { box, oval, star, type Inks } from './scenery';

type Context = CanvasRenderingContext2D;
export interface BoardFrame extends SpriteOptions {
  solid: boolean;
  waves?: PixelRipple[];
  flashes?: { cell: Point; age: number }[];
}

function hedge(
  c: Context,
  p: Inks,
  walls: Set<string>,
  x: number,
  y: number,
  gate: number,
  region: number,
  style: SpriteOptions['style'],
) {
  const up = walls.has(wallKey(x, y - 1)),
    down = walls.has(wallKey(x, y + 1));
  const left = walls.has(wallKey(x - 1, y)),
    right = walls.has(wallKey(x + 1, y));
  const a = 16 * x,
    b = 16 * y;
  function slab(inset: number, ink: string, shade: number) {
    const l = left ? 0 : inset,
      r = right ? 0 : inset;
    const t = up ? 0 : inset,
      d = down ? 0 : inset + shade;
    box(c, ink, a + l, b + inset + 2, 16 - l - r, 12 - 2 * inset - shade);
    box(c, ink, a + inset + 2, b + t, 12 - 2 * inset, 16 - t - d);
    box(c, ink, a + l + 1, b + t + 1, 14 - l - r, 14 - t - d);
  }
  slab(0, p.side, 0);
  slab(1, p.wall, 2);
  if (!up) box(c, p.top, a + (left ? 0 : 3), b + 1, 16 - (right ? 0 : 3) - (left ? 0 : 3), 2);
  if (!left) box(c, p.top, a + 1, b + (up ? 0 : 3), 1, down ? 13 : 8);
  if (gate) {
    box(c, p.ink, a + 2, b + 1, 12, 14);
    box(c, p.wood, a + 3, b + 2, 10, 12);
    if (region === 0) {
      for (const [dx, dy] of [
        [0, 3],
        [3, 0],
        [0, -3],
        [-3, 0],
      ])
        oval(c, p.light, a + 8 + dx, b + 8 + dy, 2, 2);
      box(c, p.fruit, a + 6, b + 6, 4, 4);
    } else {
      const digit = [
        [2, 6, 2, 2, 7],
        [7, 1, 7, 4, 7],
        [7, 1, 7, 1, 7],
      ][gate - 1];
      digit.forEach((bits, row) => {
        for (let i = 0; i < 3; i++)
          if ((4 >> i) & bits) box(c, p.light, a + 5 + 2 * i, b + 3 + 2 * row, 2, 2);
      });
    }
  } else if (region === 1) {
    // Foam along the top of a lock.
    box(c, p.top, a + 3, b + 6, 4);
    box(c, p.top, a + 7, b + 5, 5);
    box(c, p.side, a + 6, b + 10, 4);
  } else if (region === 2) {
    box(c, p.top, a + 3, b + 4, 5, 2);
    box(c, p.top, a + 4, b + 6, 2);
    box(c, p.side, a + 10, b + 8, 3, 2);
    box(c, p.side, a + 8, b + 10, 3, 1);
  } else if (style === 'mint' || style === 'molt') {
    // Paired leaves break the silhouette of long stretches without creating decoy fruit.
    const j = (x + 3 * y) % 4;
    box(c, p.top, a + 4 + j, b + 6, 3, 2);
    box(c, p.top, a + 6 + j, b + 7, 2, 2);
    box(c, p.side, a + 8 - j, b + 10, 3, 1);
    box(c, p.side, a + 10 - j, b + 8, 2, 2);
  } else if (style === 'night') {
    box(c, p.side, a + 6, b + 9, 6);
    box(c, p.side, a + 10, b + 7, 2, 2);
    box(c, p.top, a + 4, b + 5, 3);
  } else {
    box(c, p.board, a + 5, b + 6, 6, 2);
  }
}

export function chapterColors(p: Inks, style: SpriteOptions['style'], index: number): Inks {
  if (style !== 'mint') return p;
  if (index >= 8)
    return {
      ...p,
      sky: '#b7c9ee',
      haze: '#ffdfad',
      far: '#a89dc5',
      near: '#776f9f',
      board: '#eee7da',
      field: '#d0c3bb',
      wall: '#8885a6',
      top: '#fdf5ec',
      side: '#575372',
    };
  if (index >= 4)
    return {
      ...p,
      sky: '#8ad8f0',
      haze: '#ffe7ab',
      far: '#79b8c2',
      near: '#518a9a',
      board: '#d9ede2',
      field: '#aacfc7',
      wall: '#5f99b7',
      top: '#bbf1f2',
      side: '#375575',
    };
  return p;
}

function tunnel(c: Context, p: Inks, point: Point, frame: BoardFrame) {
  const x = point.x * 16 + 8,
    y = point.y * 16 + 8;
  const ink = frame.style === 'mint' || frame.style === 'molt' ? '#7961b8' : p.side;
  oval(c, p.ink, x, y, 7, 7);
  oval(c, ink, x, y, 6, 6);
  oval(c, p.ink, x, y, 4, 4);
  const n = Math.floor(frame.nowMs / 165) % 8;
  for (let i = 0; i < 2; i++) {
    const a = ((n + i * 4) * Math.PI) / 4;
    box(c, p.light, x + 5 * Math.cos(a) - 1, y + 5 * Math.sin(a) - 1, 3, 3);
  }
  box(c, p.light, x - 1, y - 1, 2, 2);
}

function ripple(c: Context, p: Inks, wave: PixelRipple, mono: boolean) {
  const t = wave.elapsedMs / wave.durationMs;
  if (t >= 1) return;
  const cx = wave.origin.x * 16 + 8,
    cy = wave.origin.y * 16 + 8;
  const color = mono ? p.side : wave.color;
  const range = t * wave.maxRadiusCells;
  // A faint pulse underneath the fruit. Even the ring's outer edge is drawn in steps.
  for (let i = -5; i <= 5; i++)
    for (let j = -5; j <= 5; j++) {
      const strength = Math.max(0, 1 - Math.abs(Math.hypot(i, j) - range));
      if (!strength) continue;
      c.globalAlpha = 0.18 * strength * (1 - t);
      box(c, color, cx + 16 * i - 8, cy + 16 * j - 8, 16, 16);
    }
  for (let k = 0; k < wave.rings; k++) {
    const r = Math.floor(range * 8) - k * 5;
    if (r < 1) continue;
    c.globalAlpha = 0.62 * (1 - t);
    for (let j = -r; j <= r; j++) {
      const w = Math.floor(Math.sqrt(r * r - j * j));
      const inner = Math.sqrt(Math.max(0, (r - 1) * (r - 1) - j * j));
      for (let i = Math.ceil(inner); i <= w; i++) {
        const ink = k ? (mono ? p.wall : (wave.secondaryColor ?? color)) : color;
        box(c, ink, cx - i * 2, cy + j * 2, 2, 2);
        box(c, ink, cx + i * 2, cy + j * 2, 2, 2);
      }
    }
  }
  c.globalAlpha = 1;
}

export function drawBoard(c: Context, state: GameState, p: Inks, frame: BoardFrame) {
  const level = LEVELS[state.levelIndex];
  const mono = frame.style === 'lcd' || frame.style === 'vintage';
  const night = frame.style === 'night';
  box(c, p.board, 0, 0, 256, 256);
  if (!mono) {
    c.globalAlpha = 0.16;
    for (let i = 0; i < 16; i++) for (let j = i % 2; j < 16; j += 2) box(c, p.field, i * 16, j * 16, 16, 16);
    c.globalAlpha = 1;
  }
  for (let i = 1; i < 16; i++)
    for (let j = 1; j < 16; j++) {
      box(c, p.field, i * 16 - 1, j * 16 - 1, 2, 2);
    }
  // Inlaid edge ticks underline each lane. Only a solid edge is a continuous rail.
  for (let i = 0; i < 4; i++) {
    c.save();
    c.translate(128, 128);
    c.rotate((i * Math.PI) / 2);
    if (frame.solid) box(c, night ? p.fruit : p.wood, -128, -128, 256, 2);
    else for (let j = -8; j < 8; j++) box(c, p.field, j * 16 + 5, -128, 6, 2);
    c.restore();
  }
  if (!frame.reducedMotion) for (const wave of frame.waves ?? []) ripple(c, p, wave, mono);
  for (const key of state.activeWalls) {
    const [x, y] = key.split(',').map(Number);
    const gate = getGateStep(level, { x, y });
    hedge(c, p, state.activeWalls, x, y, gate, Math.floor(state.levelIndex / 4), frame.style);
  }
  for (const point of level.portals ?? []) tunnel(c, p, point, frame);
  if (state.signalFruit) {
    const { x, y } = state.signalFruit;
    box(c, p.field, x * 16, y * 16 + 15, 16);
    box(c, mono ? p.ink : night ? p.sun : p.wood, x * 16, y * 16 + 15, state.signalMovesLeft);
  }
  drawSprites(c, state, frame);
  if (frame.reducedMotion) return;
  for (const { cell, age } of frame.flashes ?? []) {
    const t = age / 380;
    if (t < 0 || t >= 1) continue;
    for (let i = 0; i < 6; i++) {
      const a = (Math.PI * i) / 3 + 0.3,
        r = 9 + t * (i % 2 === 0 ? 18 : 12);
      star(
        c,
        mono ? p.ink : i % 2 === 0 ? p.fruit : p.sun,
        cell.x * 16 + 8 + Math.round(Math.cos(a) * r),
        cell.y * 16 + 8 + Math.round(Math.sin(a) * r - 6 * t),
        Math.ceil(2 * (1 - t)),
      );
    }
  }
}
