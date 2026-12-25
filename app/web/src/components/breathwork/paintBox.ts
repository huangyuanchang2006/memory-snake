import type { EmotionFruitType } from '../../types/domain';
import {
  BOX_PIXEL_CENTER, BOX_PIXEL_CORNER_INDICES, BOX_PIXEL_GRID, BOX_PIXEL_LOOP,
  getBoxPixelHeadIndex, quantizeFullness, type getPracticeSnapshot,
} from '../../lib/breathwork';

const PIXEL_CELL = 7;
const moonBody = ['#8ba5bb', '#98b3c6', '#a8c2cf', '#b4ccd5', '#c0d4de', '#cbdbe2'];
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
  moon = false,
) {
  if (snap.boxLapProgress === null) return;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const pal = BOX_PIXEL_PALETTES[fruit];
  const turning = !still && snap.elapsed > snap.phaseElapsedMs;
  const edge = still ? 0 : snap.phaseIndex;
  const breath = quantizeFullness(still ? 0.45 : snap.fullness);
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
        fillCell(gx, gy, moon ? "#243657" : pal.haloCore, 0);
      } else if (dist <= midR) {
        fillCell(gx, gy, moon ? "#304566" : pal.haloMid, 0);
      } else if (dist <= outerR) {
        const petalWave = Math.cos(Math.atan2(dy, dx) * 4);
        const threshold = outerR - (1 - Math.abs(petalWave)) * 0.65;
        if (dist <= threshold) {
          fillCell(gx, gy, moon ? "#273a5a" : pal.haloOuter, 0);
        }
      }
    }
  }

  const headIdx = getBoxPixelHeadIndex(still ? 0 : snap.boxLapProgress);
  const edgeStart = BOX_PIXEL_CORNER_INDICES[edge];
  const edgeEnd = BOX_PIXEL_CORNER_INDICES[edge + 1] ?? BOX_PIXEL_LOOP.length;
  const track = moon
    ? { inactive: '#526880', active: '#70869e', traveled: '#91a9bf' }
    : { inactive: '#dcd1bd', active: '#cbbda6', traveled: '#b8a88e' };
  BOX_PIXEL_LOOP.forEach(([gx, gy], index) => {
    const active = index >= edgeStart && index < edgeEnd;
    const color = !active ? track.inactive : index < headIdx ? track.traveled : track.active;
    fillCell(gx, gy, color, active && index < headIdx ? 1.5 : 2);
  });

  const nextCornerIdx = BOX_PIXEL_CORNER_INDICES[(edge + 1) % 4];
  const [fx, fy] = BOX_PIXEL_LOOP[nextCornerIdx];
  fillCell(fx, fy, pal.fruitGlow, 0);
  fillCell(fx, fy, pal.fruit, 1);
  ctx.fillStyle = '#FAF5EB';
  ctx.fillRect(fx * PIXEL_CELL + 2, fy * PIXEL_CELL + 2, 1.5, 1.5);

  if (turning && snap.phaseElapsedMs < 480) {
    const [cx, cy] = BOX_PIXEL_LOOP[BOX_PIXEL_CORNER_INDICES[edge]];
    const step = Math.floor(snap.phaseElapsedMs / 160);
    const radius = [1, 1.5, 2][step];
    const alpha = [0.18, 0.11, 0.05][step];
    for (let dy = -2; dy <= 2; dy++) {
      for (let dx = -2; dx <= 2; dx++) {
        const distance = Math.hypot(dx, dy);
        if (distance <= 2.2 && Math.abs(distance - radius) < 0.45) {
          fillCell(cx + dx, cy + dy, `rgba(${pal.rippleRgb}, ${alpha})`, 1);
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
      fillCell(gx, gy, moon ? '#7189a8' : pal.head, 0);
      const eyeHeight = turning && snap.phaseElapsedMs < 260 ? 1 : 2;
      ctx.fillStyle = '#FAF5EB';
      if (edge === 0) {
        ctx.fillRect(gx * PIXEL_CELL + 1, gy * PIXEL_CELL + 4, 2, eyeHeight);
        ctx.fillRect(gx * PIXEL_CELL + 4, gy * PIXEL_CELL + 4, 2, eyeHeight);
      } else if (edge === 1) {
        ctx.fillRect(gx * PIXEL_CELL + 1, gy * PIXEL_CELL + 1, 2, eyeHeight);
        ctx.fillRect(gx * PIXEL_CELL + 1, gy * PIXEL_CELL + 4, 2, eyeHeight);
      } else if (edge === 2) {
        ctx.fillRect(gx * PIXEL_CELL + 1, gy * PIXEL_CELL + 1, 2, eyeHeight);
        ctx.fillRect(gx * PIXEL_CELL + 4, gy * PIXEL_CELL + 1, 2, eyeHeight);
      } else {
        ctx.fillRect(gx * PIXEL_CELL + 4, gy * PIXEL_CELL + 1, 2, eyeHeight);
        ctx.fillRect(gx * PIXEL_CELL + 4, gy * PIXEL_CELL + 4, 2, eyeHeight);
      }
    } else {
      const inset = s >= 5 ? 2 : s >= 3 ? 1 : 0.5;
      fillCell(gx, gy, (moon ? moonBody : pal.body)[s - 1], inset);
    }
  }
}
