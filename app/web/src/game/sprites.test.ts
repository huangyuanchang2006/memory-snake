import { describe, expect, it } from 'vitest';
import type { Point } from './engine';
import { drawFruit, drawSprites, type SpriteOptions, type SpriteStyle } from './sprites';

const styles: SpriteStyle[] = ['lcd', 'vintage', 'mint', 'night', 'molt'];
const right = { x: 1, y: 0 };
const points = (...pairs: [number, number][]) => pairs.map(([x, y]) => ({ x, y }));

// A tiny in-memory rasterizer lets tests inspect the actual coverage of
// painted pixels, including occlusion, without depending on browser antialiasing.
function raster() {
  const pixels = new Map<number, string>();
  const ctx = {
    fillStyle: '',
    fillRect(x: number, y: number, width: number, height: number) {
      if (
        ![x, y, width, height].every(Number.isInteger) ||
        !this.fillStyle ||
        x < 0 ||
        y < 0 ||
        width <= 0 ||
        height <= 0 ||
        x + width > 256 ||
        y + height > 256
      ) {
        throw new Error(`Invalid pixel span: ${x},${y} ${width}×${height} ${this.fillStyle}`);
      }
      for (let i = x; i < x + width; i++) {
        for (let j = y; j < y + height; j++) pixels.set(j * 256 + i, this.fillStyle);
      }
    },
  };
  return { pixels, ctx: ctx as unknown as CanvasRenderingContext2D };
}

function render(snake: Point[], options: Partial<SpriteOptions> = {}, direction = right) {
  const { pixels, ctx } = raster();
  drawSprites(
    ctx,
    { snake, direction, segmentColors: [], apple: null, signalFruit: null },
    { style: 'mint', nowMs: 300, ...options },
  );
  return pixels;
}

describe('cabinet pixel art', () => {
  it.each(styles)('keeps all five %s pickups distinct, legible and contained', (style) => {
    const silhouettes = new Set<string>();
    for (const fruit of ['happy_apple', 'calm_dew', 'evening_wind', 'amber_pinecone', 'signal'] as const) {
      for (const nowMs of [0, 200, 450, 800]) {
        const { ctx, pixels } = raster();
        drawFruit(ctx, { x: 15, y: 15 }, fruit, { style, nowMs });
        if (nowMs === 0) silhouettes.add([...pixels.keys()].sort().join(','));
        expect(pixels.size).toBeGreaterThan(75);
        expect([...pixels.keys()].every((k) => k % 256 >= 240 && k >= 240 * 256)).toBe(true);
        if (fruit === 'signal') expect(Math.max(...pixels.keys())).toBeLessThan(255 * 256);
      }
    }
    expect(silhouettes.size).toBe(5);
  });

  it('reserves gold for the night snake and keeps a pale pink star core inside a white rim', () => {
    const { ctx, pixels } = raster();
    drawFruit(ctx, { x: 0, y: 0 }, 'signal', { style: 'night', nowMs: 0 });
    const snake = render(points([2, 2], [1, 2], [0, 2]), { style: 'night' });
    expect(pixels.get(7)).toBe('#FFFBFA');
    expect(pixels.get(7 * 256 + 7)).toBe('#FFE2F2');
    expect([...pixels.values()]).toContain('#FF75C2');
    expect([...pixels.values()]).not.toContain(snake.get(40 * 256 + 24));
  });

  it('keeps the inside of a moving elbow connected and the shortcut empty', () => {
    const previousSnake = points([6, 6], [5, 6], [4, 6], [3, 6]);
    const snake = points([6, 5], [6, 6], [5, 6], [4, 6]);
    for (const progress of [0, 0.25, 0.5, 0.75, 1]) {
      const pixels = render(snake, { previousSnake, progress }, { x: 0, y: -1 });
      for (let x = 72; x <= 104; x++) expect(pixels.has(104 * 256 + x)).toBe(true);
      for (let y = 104 - 16 * progress; y <= 104; y++) expect(pixels.has(y * 256 + 104)).toBe(true);
      expect(pixels.has(94 * 256 + 94)).toBe(false);
    }
  });

  it.each([true, false])('interpolates a wrap only along the board seam (vertical = %s)', (vertical) => {
    const chain = (coords: number[]) => coords.map((n) => (vertical ? { x: 5, y: n } : { x: n, y: 5 }));
    const pixels = render(
      chain([0, 15, 14]),
      { previousSnake: chain([15, 14, 13]), progress: 0.5 },
      vertical ? { x: 0, y: 1 } : right,
    );
    const positions = [...pixels.keys()].map((k) => (vertical ? Math.floor(k / 256) : k % 256));
    expect(positions).toContain(0);
    expect(positions).toContain(255);
    expect(positions.some((x) => x > 8 && x < 216)).toBe(false);
  });

  it('never paints an interpolated stripe between distant tunnel endpoints', () => {
    const previousSnake = points([5, 6], [4, 6], [3, 6]);
    const snake = points([12, 12], [5, 6], [4, 6]);
    for (const progress of [0, 0.25, 0.5, 0.75, 1]) {
      const pixels = render(snake, { previousSnake, progress });
      expect(pixels.has(200 * 256 + 200)).toBe(true);
      expect(pixels.has(104 * 256 + 88)).toBe(true);
      expect([...pixels.keys()].some((k) => k % 256 > 96 && k % 256 < 185)).toBe(false);
    }
  });

  it('anchors the tail when growing, and skips the travel frames in reduced motion', () => {
    const previousSnake = points([2, 8], [1, 8], [0, 8]);
    const grown = [{ x: 3, y: 8 }, ...previousSnake];
    for (const progress of [0, 0.25, 0.5, 0.75, 1]) {
      const pixels = render(grown, { previousSnake, progress });
      expect([...pixels.keys()].some((k) => k % 256 === 0)).toBe(true);
    }
    const reduced = { previousSnake, progress: 0.25, reducedMotion: true };
    expect(render(grown, { ...reduced, nowMs: 1600 })).toEqual(
      render(grown, { ...reduced, nowMs: 2700, progress: 1 }),
    );
  });

  it('gives each direction and reaction a different face', () => {
    const snake = points([6, 6]);
    const poses = [
      render(snake),
      render(snake, {}, { x: -1, y: 0 }),
      render(snake, {}, { x: 0, y: -1 }),
      render(snake, {}, { x: 0, y: 1 }),
      render(snake, { nowMs: 2700 }),
      render(snake, { nowMs: 1600 }),
      render(snake, { eatMs: 60 }),
      render(snake, { crashMs: 200 }),
    ];
    expect(new Set(poses.map((pose) => JSON.stringify([...pose.entries()].sort()))).size).toBe(poses.length);
  });
});
