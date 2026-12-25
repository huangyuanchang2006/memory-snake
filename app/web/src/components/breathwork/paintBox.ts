import type { EmotionFruitType } from '../../types/domain';
import {
  BOX_PIXEL_CENTER, BOX_PIXEL_CORNER_INDICES, BOX_PIXEL_GRID, BOX_PIXEL_LOOP,
  getBoxPixelHeadIndex, type getPracticeSnapshot,
} from '../../lib/breathwork';

const PIXEL_CELL = 7;
export const PIXEL_CANVAS_SIZE = BOX_PIXEL_GRID * PIXEL_CELL;

interface BoxPixelPalette {
  head: string;
  body: readonly string[];
  haloCore: string;
  haloMid: string;
  haloOuter: string;
  fruit: string;
  fruitGlow: string;
  rippleRgb: string;
}

const BOX_PIXEL_PALETTES: Record<EmotionFruitType, BoxPixelPalette> = {
  calm_dew: {
    head: '#2A4D50',
    body: ['#3D6A6B', '#4F7E7B', '#67978F', '#82B0A0', '#9CC4B2', '#B7D4C5'],
    haloCore: 'rgba(250, 245, 235, 0.86)',
    haloMid: 'rgba(143, 185, 164, 0.42)',
    haloOuter: 'rgba(79, 126, 123, 0.16)',
    fruit: '#4F7E7B',
    fruitGlow: 'rgba(143, 185, 164, 0.55)',
    rippleRgb: '79, 126, 123',
  },
  happy_apple: {
    head: '#8F382E',
    body: ['#A94B3E', '#C96458', '#D47B6A', '#DF9887', '#E8B5A7', '#F0CFC4'],
    haloCore: 'rgba(250, 245, 235, 0.86)',
    haloMid: 'rgba(212, 116, 99, 0.34)',
    haloOuter: 'rgba(201, 100, 88, 0.14)',
    fruit: '#C96458',
    fruitGlow: 'rgba(227, 164, 148, 0.6)',
    rippleRgb: '201, 100, 88',
  },
  evening_wind: {
    head: '#304359',
    body: ['#455C76', '#5A738E', '#6C849E', '#899EB5', '#A7B8CA', '#C3CFDC'],
    haloCore: 'rgba(250, 245, 235, 0.86)',
    haloMid: 'rgba(146, 142, 184, 0.34)',
    haloOuter: 'rgba(108, 132, 158, 0.15)',
    fruit: '#6C849E',
    fruitGlow: 'rgba(166, 181, 200, 0.55)',
    rippleRgb: '108, 132, 158',
  },
  amber_pinecone: {
    head: '#523B26',
    body: ['#755537', '#966E48', '#B98B5B', '#C9A173', '#D9B992', '#E7D1B4'],
    haloCore: 'rgba(250, 245, 235, 0.86)',
    haloMid: 'rgba(197, 150, 99, 0.34)',
    haloOuter: 'rgba(185, 139, 91, 0.14)',
    fruit: '#B98B5B',
    fruitGlow: 'rgba(216, 186, 146, 0.6)',
    rippleRgb: '158, 115, 73',
  },
};

// The practice clock is the only source of motion, including the corner ripples.
// Pausing, resuming or skipping frames never starts an independent animation.
export function paintBox(
  canvas: HTMLCanvasElement,
  snap: ReturnType<typeof getPracticeSnapshot>,
  fruit: EmotionFruitType,
  still: boolean,
) {
  if (snap.boxLapProgress === null) return;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const pal = BOX_PIXEL_PALETTES[fruit];
  const nowMs = still ? 0 : snap.elapsed;
  const edge = still ? 0 : snap.phaseIndex;
  const breath = still ? 0.45 : snap.fullness;
  ctx.clearRect(0, 0, PIXEL_CANVAS_SIZE, PIXEL_CANVAS_SIZE);

  const fillCell = (gx: number, gy: number, color: string, inset = 0) => {
    if (gx < 0 || gx >= BOX_PIXEL_GRID || gy < 0 || gy >= BOX_PIXEL_GRID) return;
    ctx.fillStyle = color;
    ctx.fillRect(
      gx * PIXEL_CELL + inset,
      gy * PIXEL_CELL + inset,
      PIXEL_CELL - inset * 2,
      PIXEL_CELL - inset * 2,
    );
  };

  const outerR = 4.6 + breath * 3.4;
  const midR = 3.2 + breath * 2.6;
  const coreR = 2.6 + breath * 1.1;

  // 1. Strictly centered layered pixel lotus / circular breath halo around (16, 16)
  for (let gy = BOX_PIXEL_CENTER - 9; gy <= BOX_PIXEL_CENTER + 9; gy += 1) {
    for (let gx = BOX_PIXEL_CENTER - 9; gx <= BOX_PIXEL_CENTER + 9; gx += 1) {
      const dx = gx - BOX_PIXEL_CENTER;
      const dy = gy - BOX_PIXEL_CENTER;
      const dist = Math.hypot(dx, dy);
      if (dist <= coreR) {
        fillCell(gx, gy, pal.haloCore, 0);
      } else if (dist <= midR) {
        fillCell(gx, gy, pal.haloMid, 0);
      } else if (dist <= outerR) {
        const petalWave = Math.cos(Math.atan2(dy, dx) * 4);
        const threshold = outerR - (1 - Math.abs(petalWave)) * 0.65;
        if (dist <= threshold) {
          fillCell(gx, gy, pal.haloOuter, 0);
        }
      }
    }
  }

  // 2. Delicate cardinal & diagonal lotus tips + symmetrical floating pixel motes
  const twinkle = !still ? 0.55 + 0.45 * Math.sin(nowMs / 360) : 0.75;
  if (breath > 0.2) {
    const alpha = (0.15 + 0.3 * breath * twinkle).toFixed(2);
    const col = `rgba(${pal.rippleRgb}, ${alpha})`;
    const petalDist = Math.round(outerR + 0.4);
    for (const [dx, dy] of [
      [0, -1],
      [1, 0],
      [0, 1],
      [-1, 0],
    ] as const) {
      fillCell(BOX_PIXEL_CENTER + dx * petalDist, BOX_PIXEL_CENTER + dy * petalDist, col, 1);
    }
    if (breath > 0.55) {
      const diagDist = Math.round((outerR - 0.3) * 0.72);
      for (const [dx, dy] of [
        [1, -1],
        [1, 1],
        [-1, 1],
        [-1, -1],
      ] as const) {
        fillCell(BOX_PIXEL_CENTER + dx * diagDist, BOX_PIXEL_CENTER + dy * diagDist, col, 2);
      }
    }
  }

  const moteLift = Math.round(breath * 2.2);
  const moteAlpha = (
    0.14 +
    0.24 * breath * (!still ? 0.6 + 0.4 * Math.sin(nowMs / 480) : 0.7)
  ).toFixed(2);
  const moteCol = `rgba(${pal.rippleRgb}, ${moteAlpha})`;
  fillCell(BOX_PIXEL_CENTER - 6, BOX_PIXEL_CENTER - 5 - moteLift, moteCol, 2);
  fillCell(BOX_PIXEL_CENTER + 6, BOX_PIXEL_CENTER - 5 - moteLift, moteCol, 2);
  fillCell(BOX_PIXEL_CENTER - 6, BOX_PIXEL_CENTER + 5 + moteLift, moteCol, 2);
  fillCell(BOX_PIXEL_CENTER + 6, BOX_PIXEL_CENTER + 5 + moteLift, moteCol, 2);

  // 3. Soft chamfered pixel track (no outer sharp corner vertex dots)
  for (const [gx, gy] of BOX_PIXEL_LOOP) {
    fillCell(gx, gy, 'rgba(61, 47, 38, 0.12)', 2);
  }

  // 4. Upcoming corner micro dew-fruit target & corner eating ripple
  const headIdx = getBoxPixelHeadIndex(still ? 0 : snap.boxLapProgress);
  const nextCornerIdx = BOX_PIXEL_CORNER_INDICES[(edge + 1) % 4];
  const [fx, fy] = BOX_PIXEL_LOOP[nextCornerIdx];
  const fruitPulse = !still && Math.sin(nowMs / 280) > 0 ? 0 : 1;
  fillCell(fx, fy, pal.fruitGlow, 0);
  fillCell(fx, fy, pal.fruit, 1 + fruitPulse * 0.5);
  ctx.fillStyle = '#FAF5EB';
  ctx.fillRect(fx * PIXEL_CELL + 2, fy * PIXEL_CELL + 2, 1.5, 1.5);

  const age = snap.phaseElapsedMs / 900;
  if (!still && snap.elapsed > snap.phaseElapsedMs && age < 1) {
    const [cx, cy] = BOX_PIXEL_LOOP[BOX_PIXEL_CORNER_INDICES[edge]];
    const rad = 1 + age * 3.2;
    const alpha = ((1 - age) * 0.42).toFixed(2);
    const col = `rgba(${pal.rippleRgb}, ${alpha})`;
    const rInt = Math.round(rad);
    for (let dy = -rInt; dy <= rInt; dy += 1) {
      for (let dx = -rInt; dx <= rInt; dx += 1) {
        if (Math.abs(Math.hypot(dx, dy) - rad) < 0.55) {
          fillCell(cx + dx, cy + dy, col, 1);
        }
      }
    }
  }

  // 5. Cozy 7-segment minimalist pixel snake gliding clockwise from top-right
  const loopLen = BOX_PIXEL_LOOP.length;
  const segLen = 7;
  for (let s = segLen - 1; s >= 0; s -= 1) {
    const idx = (headIdx - s + loopLen) % loopLen;
    const [gx, gy] = BOX_PIXEL_LOOP[idx];
    if (s === 0) {
      fillCell(gx, gy, pal.head, 0);
      ctx.fillStyle = '#FAF5EB';
      if (edge === 0) {
        ctx.fillRect(gx * PIXEL_CELL + 1, gy * PIXEL_CELL + 4, 2, 2);
        ctx.fillRect(gx * PIXEL_CELL + 4, gy * PIXEL_CELL + 4, 2, 2);
      } else if (edge === 1) {
        ctx.fillRect(gx * PIXEL_CELL + 1, gy * PIXEL_CELL + 1, 2, 2);
        ctx.fillRect(gx * PIXEL_CELL + 1, gy * PIXEL_CELL + 4, 2, 2);
      } else if (edge === 2) {
        ctx.fillRect(gx * PIXEL_CELL + 1, gy * PIXEL_CELL + 1, 2, 2);
        ctx.fillRect(gx * PIXEL_CELL + 4, gy * PIXEL_CELL + 1, 2, 2);
      } else {
        ctx.fillRect(gx * PIXEL_CELL + 4, gy * PIXEL_CELL + 1, 2, 2);
        ctx.fillRect(gx * PIXEL_CELL + 4, gy * PIXEL_CELL + 4, 2, 2);
      }
    } else {
      const inset = s >= 5 ? 2 : s >= 3 ? 1 : 0.5;
      fillCell(gx, gy, pal.body[s - 1], inset);
    }
  }
}
