import { box, oval, skyline, star, type Inks } from './scenery';
import type { SpriteStyle } from './sprites';

type Context = CanvasRenderingContext2D;

// Custom 7×9 lettering. Ink and a short offset cast are built from the same mask.
const letters = {
  S: ['0111110', '1111111', '1100011', '1110000', '0111110', '0000111', '1100011', '1111111', '0111110'],
  N: ['1100011', '1110011', '1110011', '1111011', '1111111', '1101111', '1100111', '1100111', '1100011'],
  A: ['0011100', '0111110', '1110111', '1100011', '1100011', '1111111', '1111111', '1100011', '1100011'],
  C: ['0111110', '1111111', '1100011', '1100000', '1100000', '1100000', '1100011', '1111111', '0111110'],
  K: ['1100011', '1100111', '1101110', '1111100', '1111000', '1111100', '1101110', '1100111', '1100011'],
  E: ['1111111', '1111111', '1100000', '1100000', '1111110', '1100000', '1100000', '1111111', '1111111'],
};

function logo(c: Context, p: Inks, word: 'SNACK' | 'SNAKE', y: number, mono: boolean) {
  const second = word === 'SNAKE';
  const pixels: [number, number, number][] = [];
  for (let i = 0; i < word.length; i++) {
    letters[word[i] as keyof typeof letters].forEach((line, row) => {
      for (let j = 0; j < 7; j++)
        if (line[j] === '1')
          pixels.push([
            47 + (second ? 4 : -2) + 33 * i + 4 * j + Math.floor((9 - row) / 3),
            y + 4 * row + [3, 1, 0, 1, 3][i],
            row,
          ]);
    });
  }
  for (const [x, top] of pixels) box(c, p.outline, x - 3, top, 10, 12);
  for (const [x, top] of pixels) box(c, mono ? p.leaf : p.wood, x - 1, top + 3, 7, 6);
  for (const [x, top] of pixels) box(c, p.outline, x - 2, top - 2, 8, 8);
  for (const [x, top, row] of pixels) {
    const color = second
      ? row < 2
        ? p.light
        : row < 7
          ? p.sun
          : mono
            ? p.grass
            : '#ff9f42'
      : row < 7
        ? p.cloud
        : mono
          ? p.grass
          : '#ffdf94';
    box(c, color, x, top, 4, 4);
    if (!row) box(c, mono ? p.light : '#fffdf0', x, top, 4, 1);
  }
}

function snack(c: Context, p: Inks, x: number, y: number) {
  const dark = p.outline;
  box(c, dark, x - 1, y - 16, 3, 11);
  for (let i = 0; i < 4; i++) box(c, dark, x - i - 1, y - 14 - i, 3, 3);
  oval(c, dark, x + 6, y - 15, 6, 4);
  oval(c, p.green, x + 6, y - 15, 5, 3);
  box(c, p.deep, x + 2, y - 14, 5, 1);
  for (const dx of [-5, 5]) {
    oval(c, dark, x + dx, y, 9, 11);
    oval(c, dark, x + dx - 2 * Math.sign(dx), y + 5, 8, 8);
  }
  for (const dx of [-5, 5]) {
    oval(c, p.wood, x + dx, y, 7, 9);
    oval(c, p.wood, x + dx - 2 * Math.sign(dx), y + 5, 6, 6);
  }
  for (const dx of [-5, 5]) {
    oval(c, p.fruit, x + dx, y - 1, 7, 8);
    oval(c, p.fruit, x + dx - 2 * Math.sign(dx), y + 4, 6, 5);
  }
  box(c, p.light, x - 8, y - 6, 5, 3);
  box(c, p.light, x - 9, y - 4, 3, 4);
}

function mascot(c: Context, p: Inks, time: number, mono: boolean, night: boolean) {
  const bob = 2 + Math.round(Math.sin(time * 0.0036) * 2);
  const tilt = Math.round(Math.cos(time * 0.004) * 3);
  const dark = p.ink;
  const scarf = night ? p.fruit : p.sun;
  const mouth = mono ? p.deep : night ? '#ff6995' : '#e54b58';
  oval(c, p.green, 120, 168, 47, 5);
  oval(c, p.green, 181, 166, 13, 3);
  // Tail and coil. The same cross-sections are painted from the outside in.
  const tail = [
    [68, 145 + tilt, 2],
    [71, 149 + tilt, 4],
    [74, 155 + tilt, 6],
    [80, 159 + tilt, 8],
    [88, 161, 9],
    [96, 161, 10],
    [105, 158, 12],
    [120, 157, 13],
    [131, 156, 12],
    [136, 155, 11],
  ];
  for (const [n, ink] of [dark, p.shade, p.face].entries()) {
    for (const [x, y, r] of tail) {
      if (r <= n * 2) continue;
      oval(c, ink, x, y - (n === 2 ? 2 : 0), r - n * 2, r - n * 2);
    }
  }
  oval(c, dark, 102, 157, 24, 14);
  oval(c, p.shade, 102, 157, 22, 12);
  oval(c, p.face, 102, 155, 22, 10);
  oval(c, p.shine, 100, 151, 10, 3);
  box(c, p.shade, 83, 158, 7, 3);
  box(c, p.shade, 87, 161, 8, 2);
  oval(c, dark, 122, 145, 17, 23);
  oval(c, p.shade, 122, 145, 15, 21);
  oval(c, p.face, 123, 143, 14, 20);
  oval(c, p.light, 129, 150, 9, 14);
  for (const y of [150, 156]) box(c, mono ? p.green : '#e5c983', 121, y, 16, 1);
  // A kerchief knot moves independently of the head.
  for (const [x, y] of [
    [99, 144 - tilt],
    [94, 138 - tilt],
  ]) {
    oval(c, dark, x, y, 11, 5);
    oval(c, scarf, x, y, 9, 3);
  }
  oval(c, dark, 120, 140 + bob, 20, 7);
  oval(c, scarf, 120, 140 + bob, 18, 5);
  box(c, p.light, 122, 142 + bob, 11, 2);
  oval(c, dark, 103, 141 + bob, 6, 6);
  oval(c, scarf, 103, 141 + bob, 4, 4);
  c.save();
  c.translate(0, bob);
  if (night) {
    for (const [x, y] of [
      [93, 110],
      [92, 121],
      [100, 104],
    ]) {
      oval(c, dark, x, y, 8, 6);
      oval(c, scarf, x, y, 6, 4);
    }
  }
  // Profile with a distinct lower jaw and an open, forked tongue.
  for (const [n, ink] of [dark, p.shade, p.face].entries()) {
    oval(c, ink, 120, 116, 28 - n * 2, 24 - n * 2);
    oval(c, ink, 134, 122, 23 - n * 2, 18 - n * 2);
    oval(c, ink, 127, 131, 24 - n * 2, 10 - n * 2);
  }
  oval(c, p.face, 120, 114, 26, 20);
  oval(c, p.face, 137, 120, 18, 14);
  oval(c, p.light, 131, 131, 19, 8);
  oval(c, p.light, 143, 127, 11, 6);
  oval(c, p.shine, 110, 101, 7, 3);
  box(c, p.shine, 100, 105, 6, 4);
  box(c, p.shade, 99, 118, 4, 3);
  box(c, p.shade, 104, 114, 4, 3);
  box(c, p.shade, 106, 121, 3, 3);
  const blink = time % 3280 > 3130;
  if (blink) {
    box(c, dark, 119, 114, 12, 3);
    box(c, dark, 122, 112, 6, 3);
  } else {
    oval(c, dark, 125, 112, 5, 7);
    box(c, p.light, 123, 107, 4, 4);
    box(c, p.light, 127, 114, 2, 2);
  }
  oval(c, mono ? p.shade : '#ff9981', 116, 124, 6, 3);
  box(c, dark, 148, 117, 3, 3);
  box(c, dark, 135, 126, 5, 2);
  box(c, dark, 139, 128, 14, 2);
  const flick = time % 1780;
  if (flick > 930) {
    const w = flick > 1100 && flick < 1580 ? 13 : 7;
    box(c, mouth, 148, 128, w, 3);
    box(c, mouth, 148 + w, 126, 4, 2);
    box(c, mouth, 148 + w, 131, 4, 2);
  }
  c.restore();
  snack(c, p, 183, 129 - tilt);
  star(c, p.light, 165, 103, Math.floor(time / 320) % 2 === 0 ? 4 : 2);
  star(c, p.light, 202, 134, Math.floor(time / 320) % 2 === 0 ? 2 : 4);
}

export function drawTitle(c: Context, p: Inks, style: SpriteStyle, time: number) {
  const mono = style === 'lcd' || style === 'vintage';
  skyline(c, p, style, time, 183);
  logo(c, p, 'SNACK', 8, mono);
  logo(c, p, 'SNAKE', 46, mono);
  mascot(c, p, time, mono, style === 'night');
}
