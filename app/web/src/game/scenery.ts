import type { SpriteStyle } from './sprites';
import type { SnakeThemePalette } from '../types/domain';

type Context = CanvasRenderingContext2D;

// Paint in native LCD pixels. All curved silhouettes use hard, integral runs.
export function box(c: Context, color: string, x: number, y: number, w = 1, h = 1) {
  c.fillStyle = color;
  c.fillRect(Math.round(x), Math.round(y), w, h);
}

export function oval(c: Context, color: string, x: number, y: number, rx: number, ry: number) {
  c.fillStyle = color;
  for (let i = -ry; i <= ry; i++) {
    const dx = Math.floor((rx + 0.45) * Math.sqrt(1 - (i / (ry + 0.4)) ** 2));
    c.fillRect(x - dx, y + i, 2 * dx + 1, 1);
  }
}

export function star(c: Context, color: string, x: number, y: number, r: number) {
  box(c, color, x - r, y, 2 * r + 1);
  box(c, color, x, y - r, 1, r * 2 + 1);
  if (r > 2) box(c, color, x - 1, y - 1, 3, 3);
}

export function colors(style: SpriteStyle, palette: SnakeThemePalette) {
  const day = {
    ink: '#243f3c',
    sky: '#80d7e4',
    haze: '#b4e6e1',
    far: '#81bdb9',
    near: '#52958a',
    cloud: '#fff9dc',
    shadow: '#d9f1d6',
    green: '#88bf63',
    deep: '#367665',
    sun: '#ffcf64',
    grass: '#c5df79',
    leaf: '#649f51',
    fruit: '#f45845',
    light: '#fff6cd',
    board: '#f6edc7',
    field: '#d9cfa1',
    wall: '#6b9653',
    top: '#bcda6d',
    side: '#477359',
    wood: '#9f5b3c',
    outline: '#433c33',
    face: '#66d8a0',
    shade: '#309574',
    shine: '#b6f2a4',
    text: '#283f3f',
  };
  if (style === 'mint') return day;
  if (style === 'molt')
    return {
      ...day,
      ink: palette.wall,
      sky: palette.screen,
      face: palette.tail,
      shade: palette.wall,
      board: palette.screen,
      field: palette.grid,
      text: palette.wall,
      light: palette.leaf,
      wall: palette.tail,
      side: palette.wall,
    };
  if (style === 'night')
    return {
      ink: '#1e2043',
      sky: '#263361',
      haze: '#4e538c',
      far: '#796797',
      near: '#484c84',
      cloud: '#ffecae',
      shadow: '#e89e7c',
      green: '#4273a4',
      deep: '#273965',
      sun: '#ffcb62',
      grass: '#66b4b0',
      leaf: '#436697',
      fruit: '#ff7293',
      light: '#fff2ce',
      board: '#27355d',
      field: '#44547b',
      wall: '#5376a1',
      top: '#92c9d4',
      side: '#344773',
      wood: '#844369',
      outline: '#211f42',
      face: '#ffce66',
      shade: '#de734c',
      shine: '#fff093',
      text: '#fff0c8',
    };
  const [ink, mid, sage, pale, shine] =
    style === 'lcd'
      ? ['#173d32', '#477459', '#8eae64', '#c4d88b', '#e0edaa']
      : ['#372f27', '#74664b', '#b6a57e', '#e8d9b4', '#fff2cf'];
  return {
    ink,
    sky: pale,
    haze: shine,
    far: sage,
    near: mid,
    cloud: shine,
    shadow: sage,
    green: sage,
    deep: ink,
    sun: shine,
    grass: pale,
    leaf: mid,
    fruit: ink,
    light: shine,
    board: pale,
    field: sage,
    wall: mid,
    top: sage,
    side: ink,
    wood: mid,
    outline: ink,
    face: sage,
    shade: mid,
    shine: pale,
    text: ink,
  };
}
export type Inks = ReturnType<typeof colors>;

function cloud(c: Context, p: Inks, x: number, y: number, s: number) {
  for (const [dx, dy, w, h] of [
    [-13, 0, 29, 2],
    [-10, -2, 23, 3],
    [-7, -5, 9, 4],
    [-4, -7, 5, 3],
    [3, -4, 6, 4],
  ]) {
    box(c, p.cloud, x + dx * s, y + dy * s, w * s, h * s);
  }
  box(c, p.shadow, x - 11 * s, y + 2 * s, 24 * s, s);
  box(c, p.cloud, x + 20 * s, y + s, 4 * s, s);
}

function pine(c: Context, p: Inks, x: number, y: number, s: number) {
  box(c, p.ink, x - s, y - 4 * s, 2 * s, 5 * s);
  for (let tier = 2; tier >= 0; tier--) {
    for (let i = 0; i < 4 + tier; i++) {
      const r = Math.floor(i * 0.86);
      box(c, p.deep, x - r * s, y + (-13 + tier * 3 + i) * s, (2 * r + 1) * s, s);
      if (i < 3 + tier) box(c, p.leaf, x - r * s, y + (-13 + tier * 3 + i) * s, (r + 1) * s, s);
    }
  }
}

function orchard(c: Context, p: Inks, x: number, y: number, scale: number) {
  c.save();
  c.translate(x, y);
  c.scale(scale, scale);
  box(c, p.ink, -3, -23, 6, 24);
  box(c, p.wood, -2, -21, 3, 20);
  box(c, p.ink, -5, -2, 10, 2);
  for (let i = 0; i < 6; i++) box(c, p.ink, 2 + i, -8 - i, 3, 3);
  const canopy = [
    [-10, -17, 9],
    [9, -19, 10],
    [0, -16, 10],
    [-7, -26, 9],
    [5, -27, 10],
    [0, -31, 8],
  ];
  for (const [dx, dy, r] of canopy) oval(c, p.deep, dx, dy, r, r - 1);
  for (const [dx, dy, r] of canopy) oval(c, p.leaf, dx, dy - 2, r - 1, r - 3);
  for (const [dx, dy, r] of canopy.slice(2)) oval(c, p.green, dx, dy - 4, r - 2, r - 5);
  for (const [dx, dy] of [
    [-8, -26],
    [5, -32],
    [12, -20],
    [-4, -15],
  ]) {
    box(c, p.deep, dx, dy - 3, 1, 3);
    oval(c, p.deep, dx, dy + 1, 2, 2);
    oval(c, p.fruit, dx, dy, 2, 2);
    box(c, p.light, dx - 1, dy - 1);
  }
  for (const [dx, dy] of [
    [-3, -36],
    [2, -25],
    [-10, -30],
    [8, -28],
    [-13, -20],
  ]) {
    box(c, p.grass, dx, dy, 3, 1);
    box(c, p.grass, dx + 2, dy - 1, 2, 1);
  }
  c.restore();
}

function beacon(c: Context, p: Inks, x: number, y: number, time: number) {
  for (let i = 0; i < 23; i++) {
    const w = 3 + Math.floor(i / 8);
    box(c, p.ink, x - w - 1, y - 22 + i, w * 2 + 3);
    box(c, i % 10 < 5 ? p.light : p.fruit, x - w, y - 22 + i, w * 2 + 1);
  }
  box(c, p.ink, x - 6, y - 24, 13, 2);
  box(c, p.ink, x - 4, y - 30, 9, 7);
  box(c, p.sun, x - 3, y - 29, 7, 5);
  box(c, p.light, x - 3 + (Math.floor(time / 240) % 5), y - 29, 3, 5);
  for (let i = 0; i < 5; i++) box(c, p.ink, x - i, y - 35 + i, i * 2 + 1);
}

function mill(c: Context, p: Inks, x: number, y: number, time: number) {
  box(c, p.wood, x - 5, y - 14, 11, 15);
  box(c, p.light, x - 4, y - 14, 8, 14);
  for (let i = 0; i < 7; i++) box(c, p.fruit, x - i, y - 21 + i, i * 2 + 1);
  box(c, p.wood, x - 2, y - 5, 4, 6);
  for (let blade = 0; blade < 4; blade++) {
    const a = (Math.PI / 24) * ((Math.floor(time / 170) % 12) + 12 * blade);
    for (let i = 1; i < 14; i++) {
      const dx = x + Math.cos(a) * i,
        dy = y - 14 + Math.sin(a) * i;
      if (i >= 6) box(c, p.light, dx - 1, dy - 1, 3, 3);
      box(c, p.wood, dx + Math.sin(a), dy - Math.cos(a), 2, 2);
    }
  }
  box(c, p.ink, x - 1, y - 15, 3, 3);
}

// The full title scene and the thin in-game skyline share a horizon, never a hit box.
export function skyline(c: Context, p: Inks, style: SpriteStyle, time: number, h: number, region = 0) {
  const small = h < 75;
  const night = style === 'night';
  const alpine = style === 'lcd' || style === 'vintage' || region === 2;
  const y = small ? h - 6 : h - 29;
  box(c, p.sky, 0, 0, 256, h);
  box(c, p.haze, 0, Math.floor(h * 0.51), 256, Math.ceil(h * 0.49));
  if (night) {
    for (const [x, top] of [
      [13, 12],
      [54, 22],
      [177, 7],
      [200, 16],
      [149, 28],
      [235, 23],
      [32, 56],
      [193, 72],
      [49, 89],
      [182, 52],
      [116, 12],
    ]) {
      star(c, p.cloud, x, top, Math.floor(time / 450 + x) % 7 === 0 ? 2 : 1);
    }
    oval(c, p.cloud, 222, small ? 11 : 39, small ? 8 : 19, small ? 8 : 19);
    oval(c, p.sky, 227, small ? 8 : 32, small ? 7 : 18, small ? 7 : 18);
  } else {
    const offset = Math.floor(time / 330) % 324;
    const sunX = small ? 204 : 218,
      sunY = small ? 13 : 51;
    oval(c, p.cloud, sunX, sunY, small ? 9 : 22, small ? 9 : 22);
    oval(c, p.sun, sunX, sunY, small ? 7 : 19, small ? 7 : 19);
    for (const [x, top, s] of small
      ? [
          [21, 12, 1],
          [157, 10, 1],
          [225, 16, 1],
        ]
      : [
          [15, 44, 2],
          [68, 18, 1],
          [164, 32, 1],
          [226, 65, 2],
          [42, 74, 1],
        ]) {
      cloud(c, p, ((x + offset + 40) % 324) - 40, top, s);
    }
  }
  // Offset ridges, cut in steps, with a clear value change between planes.
  for (const [index, row] of [
    [0, [0, 41, 81, 109, 172, 206, 258]],
    [1, [0, 22, 74, 129, 191, 235, 270]],
  ] as const) {
    for (let i = 0; i < row.length - 1; i++) {
      const start = row[i],
        end = row[i + 1];
      for (let x = start; x < end; x += 2) {
        const f = (x - start) / (end - start),
          amp = (small ? 9 : 34) * (1 + (i % 3) * 0.18) * (index ? 0.6 : 1);
        const bump = alpine ? 1 - Math.abs(2 * f - 1) : Math.sin(Math.PI * f);
        const top = y - Math.floor((index ? 0.25 : 0.65) * amp + amp * bump);
        box(c, index ? p.near : p.far, x, top, 2, y - top + 1);
        if (alpine && !small && !index && bump > 0.74)
          box(c, p.cloud, x, top, 2, Math.floor((bump - 0.7) * 26) + 2);
      }
    }
  }
  box(c, p.green, 0, y, 256, h - y);
  if (night || region === 1) {
    for (let i = 0; i < 4; i++) {
      const k = Math.floor(time / 250 + i) % 4;
      box(c, p.grass, 12 + i * 56 + k * 2, y + 2 + (i % 2), 19 - k * 2);
      box(c, p.grass, 40 + i * 56 - k, y + 1, 6);
    }
    if (night) beacon(c, p, small ? 237 : 65, small ? y + 6 : y, time);
  } else if (!alpine) mill(c, p, small ? 219 : 61, y - 1, time);
  if (small) {
    for (const x of [4, 12, 19, 246, 254]) pine(c, p, x, y + 1, 1);
    if (region === 1 && !night) {
      // A little sail crossing the valley lake, never part of the board.
      const x = 137 + (Math.floor(time / 420) % 80);
      box(c, p.wood, x - 8, y - 2, 17, 3);
      box(c, p.wood, x, y - 17, 1, 16);
      for (let i = 1; i < 13; i++) {
        box(c, p.cloud, x - i, y - 17 + i, i);
        box(c, p.fruit, x + 1, y - 17 + i, Math.ceil(i * 0.55));
      }
    }
    if (alpine) {
      for (const x of [139, 155, 166, 222, 232]) pine(c, p, x, y + 2, x === 155 || x === 232 ? 2 : 1);
    }
    return;
  }
  for (const x of [12, 34, 54, 67, 165, 202, 225, 240]) pine(c, p, x, y + 1, 1 + (x % 2));
  for (let x = 0; x < 256; x += 2) {
    const top = y + 4 + Math.round(6 * Math.sin((x - 70) / 43));
    box(c, p.grass, x, top, 2, h - top);
  }
  if (!night && !alpine) {
    orchard(c, p, 25, y + 9, 2);
    orchard(c, p, 242, y + 12, 2);
  } else for (const x of [5, 22, 39, 210, 234, 254]) pine(c, p, x, y + 8, 3 + (x % 3));
  for (const [x, yy] of [
    [16, h - 7],
    [47, h - 15],
    [73, h - 5],
    [184, h - 11],
    [219, h - 14],
    [235, h - 6],
  ]) {
    box(c, p.leaf, x, yy - 2, 1, 4);
    box(c, p.leaf, x - 2, yy - 1, 2, 2);
    star(c, p.cloud, x, yy - 4, 2);
    box(c, p.fruit, x, yy - 4);
  }
}
