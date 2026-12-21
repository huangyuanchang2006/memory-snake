import { describe, expect, it } from 'vitest';
import { chapterColors, drawBoard } from './board';
import { createFruitRipple, LEVELS, startLevelState } from './engine';
import { colors } from './scenery';
import { MOLT_SNAKE_PALETTES } from './palettes';
import type { SpriteStyle } from './sprites';

const palette = MOLT_SNAKE_PALETTES.calm_dew;
const frame = { style: 'mint' as SpriteStyle, nowMs: 350, solid: false, palette };
function canvas() {
  const pixels = new Map<string, string>();
  const ctx = {
    fillStyle: '',
    globalAlpha: 1,
    save() {},
    restore() {},
    rotate() {},
    translate() {},
    fillRect(this: { fillStyle: string; globalAlpha: number }, x: number, y: number, w: number, h: number) {
      if (!this.fillStyle || ![x, y, w, h].every(Number.isInteger) || w <= 0 || h <= 0)
        throw Error('Invalid pixel span ' + [x, y, w, h]);
      if (this.globalAlpha !== 1 || w >= 256) return;
      for (let dx = 0; dx < w; dx++)
        for (let dy = 0; dy < h; dy++) pixels.set([x + dx, y + dy].join(','), this.fillStyle);
    },
  } as unknown as CanvasRenderingContext2D;
  return { pixels, ctx };
}
describe('board composition', () => {
  it.each(['lcd', 'mint', 'night', 'vintage', 'molt'] as const)(
    'draws every %s map in integer spans and restores opacity',
    (style) => {
      LEVELS.forEach((_, i) => {
        const { ctx } = canvas();
        const wave = createFruitRipple({ x: 0, y: 0 }, undefined, true);
        wave.elapsedMs = 300;
        drawBoard(ctx, startLevelState(i, 0, 'solid'), chapterColors(colors(style, palette), style, i), {
          ...frame,
          style,
          solid: true,
          waves: [wave],
        });
        expect(ctx.globalAlpha).toBe(1);
      });
    },
  );
  it('renders three distinct numbered locks until each is opened', () => {
    const i = 5;
    const game = startLevelState(i, 0, 'solid');
    const paletteForChapter = chapterColors(colors('mint', palette), 'mint', i);
    const digits = LEVELS[i].gates!.map(({ x, y }) => {
      const { ctx, pixels } = canvas();
      drawBoard(ctx, game, paletteForChapter, frame);
      const area = Array.from({ length: 256 }, (_, k) =>
        [x * 16 + (k % 16), y * 16 + Math.floor(k / 16)].join(','),
      );
      return area.map((pos) => (pixels.get(pos) === paletteForChapter.light ? '1' : '0')).join('');
    });
    expect(new Set(digits).size).toBe(3);
  });
  it('keeps reduced-motion frames clear of the burst and rings', () => {
    const state = startLevelState(0, 0, 'wrap');
    const wave = createFruitRipple(state.snake[0]);
    wave.elapsedMs = 200;
    const left = canvas(),
      right = canvas(),
      inks = colors('mint', palette);
    drawBoard(left.ctx, state, inks, { ...frame, reducedMotion: true });
    drawBoard(right.ctx, state, inks, {
      ...frame,
      reducedMotion: true,
      waves: [wave],
      flashes: [{ age: 90, cell: state.snake[0] }],
    });
    expect(left.pixels).toEqual(right.pixels);
  });
});
