import type { EmotionFruitType } from '../../types/domain';
import type { RestPose } from './pose';

const colors = {
  calm_dew: ['#477269', '#77a56c', '#bbc775'],
  happy_apple: ['#aa4e48', '#d97a6c', '#ffb379'],
  evening_wind: ['#53547a', '#8885a0', '#b2c1c2'],
  amber_pinecone: ['#aa603e', '#dd9551', '#ffd279'],
};
const line = '#412e38';
const cream = '#ffe4a5';
const walnut = '#613b39';
const orange = '#df7545';

// Every mark, including diagonals, lands on the 152 x 292 logical grid.
function pen(c: CanvasRenderingContext2D) {
  const box = (x: number, y: number, w: number, h: number, color: string) => {
    c.fillStyle = color;
    c.fillRect(x, y, w, h);
  };
  const oval = (x: number, y: number, w: number, h: number, color: string) => {
    for (let i = 0; i < h; i++) {
      const span = Math.round(w * Math.sqrt(1 - ((i + 0.5) / h) ** 2));
      box(x - span, y - 1 - i, 2 * span, 2, color);
      box(x - span, y + i, 2 * span, 1, color);
    }
  };
  const round = (x: number, y: number, w: number, h: number, color: string) => {
    box(x + 2, y, w - 4, h, color);
    box(x + 1, y + 1, w - 2, h - 2, color);
    box(x, y + 2, w, h - 4, color);
  };
  return { box, oval, round };
}

export function paintHearth(c: CanvasRenderingContext2D) {
  const { box, oval, round } = pen(c);
  c.translate(0, 32);
  box(0, -32, 152, 292, line);
  for (let i = 0; i < 14; i++) {
    const x = i * 12 - 5;
    box(x, -32, 11, 115, '#653d39');
    box(x, -32, 1, 108, '#895143');
    box(x + 9, 8 + i % 3 * 12, 1, 40, '#563638');
  }
  for (let i = 0; i < 14; i++) {
    const y = 82 + i * 13;
    box(0, y, 152, 12, i % 2 ? '#94533e' : '#a35e43');
    box(0, y, 152, 1, '#be754a');
    box(i * 39 % 112, y, 1, 12, walnut);
    box(i * 21 % 83, y + 4, 18, 1, '#844936');
    box(i * 37 % 122, y + 8, 11, 1, '#cb7f4c');
  }
  // Iron stove, enamel trim and fire behind glass.
  oval(75, 83, 51, 7, walnut);
  box(65, -32, 21, 67, line);
  box(68, -32, 5, 63, '#66505a');
  box(73, -32, 9, 63, '#503b46');
  box(63, 13, 25, 4, line);
  box(66, 14, 17, 1, '#805857');
  for (const x of [25, 106]) {
    round(x, -17, 21, 23, line);
    round(x+1, -16, 19, 21, '#9d6047');
    round(x+2, -15, 17, 19, '#c98d5d');
    box(x+10, -6, 1, 8, '#526656');
    box(x+7, -3, 3, 2, '#526656');
    oval(x+10, -7, 4, 4, '#a34935');
    oval(x+10, -7, 2, 2, '#fac97d');
  }
  for (const x of [43, 102]) round(x, 71, 7, 13, line);
  round(38, 30, 76, 48, line);
  round(40, 32, 72, 42, '#805251');
  round(42, 33, 68, 39, '#503840');
  round(34, 27, 84, 7, line);
  box(36, 28, 80, 1, '#aa6950');
  round(46, 36, 60, 35, '#352938');
  round(48, 38, 56, 31, '#99443b');
  round(49, 39, 54, 29, '#692f32');
  oval(76, 59, 26, 8, '#cb5334');
  for (const [x, height] of [[56,11],[66,18],[75,12],[84,20],[94,10]]) {
    for (let j = 0; j < height; j++) {
      const edge = Math.floor((height - j) * 0.47);
      const dx = Math.round(2 * Math.sin(j * 0.37));
      box(x - edge + dx, 62 - j, edge * 2 + 1, 1, j < height * 0.62 ? '#ee9949' : '#d86436');
      if (j < height * 0.53) box(x - 2 + dx, 62 - j, 5, 1, '#ffd07a');
    }
  }
  for (const [x,y] of [[51,61],[67,63],[81,60],[89,64]]) {
    round(x, y, 13, 5, walnut);
    box(x+2,y,8,1,orange);
  }
  box(106, 47, 6, 3, '#bd7950');
  box(106, 47, 5, 1, cream);
  box(39, 74, 72, 1, '#a96b48');
  // A book pile and a mug someone left by the stove.
  for (const [x,y,w,color] of [[-5,74,33,'#885044'],[-9,66,34,'#526656'],[-7,58,35,'#ae6746'] ] as const) {
    round(x, y, w, 9, line);
    round(x, y+1, w-1, 7, color);
    box(x+6,y+3,w-8,3,'#e9b776');
    box(x+9,y+4,w-13,1,'#c98d5d');
  }
  oval(13,57,10,2,walnut);
  round(16,46,10,9,cream);
  round(18,48,6,5,walnut);
  round(5,44,16,13,'#ce8b65');
  round(7,44,14,11,cream);
  oval(13,45,8,2,'#f5cc89');
  oval(13,45,6,1,walnut);
  for(const x of [132,148,125,139]) {
    const y = 28 + x % 18;
    box(x, y, 1, 39, '#aa9a5b');
    oval(x,y,4,7,'#53634f');
    oval(x+3,y+5,5,3,'#899456');
    oval(x-4,y+13,5,3,'#aaac5f');
  }
  round(123,63,35,19,walnut);
  round(125,65,30,15,'#b56245');
  box(122,62,33,5,'#d3814e');
  box(124,62,30,1,cream);
  for(let i=0;i<6;i++) box(128 + i*5,70,2,7,'#904844');

  const rugs: [number,number,string][] = [
    [89,42,'#603538'],[87,40,'#bd6347'],[85,38,'#edaf6c'],[82,36,'#913f39'],
    [80,34,'#d5784e'],[73,31,'#f6c579'],[71,30,'#723939'],[70,29,'#b95841'],[66,26,'#d97548'],
  ];
  for(const [w,h,color] of rugs) oval(76,124,w,h,color);
  for (let i=0; i<32; i++) {
    const a = Math.PI * i / 16;
    const x = Math.round(76 + Math.cos(a) * 76);
    const y = Math.round(124 + Math.sin(a) * 32);
    box(x-2,y,5,1,'#f5c580');
    box(x,y-1,1,3,'#f5c580');
  }
  for (const [x,y] of [[17,124],[125,113],[48,140],[98,144],[29,108],[136,127]]) {
    box(x-1,y-1,3,2,'#e99459');
    box(x+3,y+1,2,1,'#bf593f');
  }
}

export function paintPixelPet(c: CanvasRenderingContext2D, pose: RestPose, fruit: EmotionFruitType) {
  const { oval, box } = pen(c);
  const [shade, base, light] = colors[fruit];
  // A small change inside the coals, keeping the stove silhouette still.
  const ember = Math.round(pose.shoulder * 2);
  box(62, 52 - ember, 3, 4 + ember, '#ffd07a');
  box(83, 51 + ember, 2, 6 - ember, '#ffdd97');
  const back = Math.round(pose.flank * 1.45);
  const tip = Math.round(pose.tail * 3);
  const head = Math.round(pose.lift * 4);
  const x = 65 + Math.round(pose.settle * 2);
  const y = 116 - head + Math.round(pose.settle);
  oval(77, 129, 43, 9, '#9f4439');
  oval(77, 128, 38, 8, '#763634');
  oval(80, 116-back, 33, 17, line);
  oval(80, 116-back, 32, 16, shade);
  oval(80, 113-back, 31, 13, base);
  oval(80, 110-back, 28, 10, light);
  oval(77, 116-back, 17, 7, shade);
  oval(73, 103-back, 4, 2, cream);
  oval(91, 106-back, 3, 3, cream);
  oval(85, 123, 28, 12, line);
  oval(85, 123, 27, 11, '#d89b60');
  oval(85, 122, 27, 10, cream);
  oval(82, 120, 27, 8, shade);
  oval(85, 119, 23, 7, base);
  oval(90, 117, 16, 4, light);
  oval(96, 117, 4, 3, cream);
  oval(85, 119, 2, 2, cream);
  // Rows of the lower turn meet the tip with no seam at the join.
  const upper = [121,120,120,121,123,124,125,126,127,127,128,128,128,128,128,127,127,126,126,125,125,124,124,123,123,122,122,121,121,120,120,119];
  const lower = [124,126,127,128,129,130,131,132,132,133,133,134,134,134,134,135,135,135,135,135,135,135,135,135,135,134,134,134,134,134,134,134];
  for (let i = 0; i < upper.length; i++) {
    const px = 36 + i;
    const delta = Math.round(tip * Math.max(0, 1 - i/11));
    const top = upper[i] - delta, bottom = lower[i] - delta;
    box(px, top, 1, bottom - top + 1, line);
    if (i === 0) continue;
    box(px, top+1, 1, bottom-top-1, base);
    box(px, top+1, 1, 1, light);
    box(px, bottom - (i < 5 ? 1 : 2), 1, i < 5 ? 1 : 2, cream);
  }
  box(65, 126, 8, 4, shade);
  box(65, 130, 8, 3, cream);
  box(68, 133, 6, 1, cream);
  box(68, 134, 6, 1, line);
  oval(57, 130, 2, 1, light);
  oval(x, y+3, 20, 12, '#6a573a');
  oval(x, y, 20, 13, line);
  oval(x, y, 19, 12, shade);
  oval(x, y-1, 18, 11, base);
  oval(x, y-5, 15, 7, light);
  oval(x+2, y+3, 16, 8, '#db9e60');
  oval(x+2, y+2, 16, 8, cream);
  oval(x-9, y-7, 3, 2, '#fdf0ac');
  box(x-12,y+4,4,1,'#ef9666');
  box(x+12,y+4,3,1,'#ef9666');
  for(const i of [-7,9]) {
    const lid = Math.round(pose.eyes * 4);
    if (lid) {
      box(x+i, y+Math.floor((4-lid)/2), 3, lid, line);
      if (lid === 4) box(x+i, y, 1, 1, '#fff7da');
    } else {
      box(x+i-1,y+1,5,1,line);
      box(x+i,y+2,3,1,line);
      box(x+i,y+1,3,1,cream);
    }
  }
  box(x+1,y+4,1,1,walnut);
  box(x+4,y+4,1,1,walnut);
}
