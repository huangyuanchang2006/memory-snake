import type { EmotionFruitType } from '../../types/domain';
import type { RestPose } from './pose';

const coats = {
  calm_dew: ['#b8c97a', '#79a66d', '#437a5c', '#325b4c'],
  happy_apple: ['#ffba72', '#ed8663', '#bd5542', '#883f38'],
  evening_wind: ['#b8c8cf', '#829fb3', '#607797', '#4a526e'],
  amber_pinecone: ['#fad07a', '#df9854', '#ad633a', '#744733'],
};

// A single loose fold. The chin, the turn nearest the viewer and the far flank
// have different support points, so breathing never moves the contact line.
export function paintPet(ctx: CanvasRenderingContext2D, pose: RestPose, fruit: EmotionFruitType, moon: boolean) {
  const { eyes, lift, shoulder, flank, settle, tail, gaze } = pose;
  const [light, mid, deep, ink] = moon && fruit === 'calm_dew'
    ? ['#9ad3b6', '#5baba0', '#35717b', '#224960'] : coats[fruit];
  const cream = moon ? '#fff2cb' : '#fff0c0';
  type Paint = string | CanvasGradient;
  const fill = (d: string, color: Paint) => {
    const path = new Path2D(d);
    ctx.fillStyle = color;
    ctx.fill(path);
    return path;
  };
  const stroke = (d: string, color: string, width: number) => {
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.stroke(new Path2D(d));
  };
  const oval = (x: number, y: number, w: number, h: number, color: Paint, angle = 0) => {
    ctx.beginPath();
    ctx.ellipse(x, y, w, h, angle, 0, Math.PI * 2);
    ctx.fillStyle = color;
    ctx.fill();
  };
  function wash(x: number, y: number, dx: number, dy: number, ...colors: string[]) {
    const g = ctx.createLinearGradient(x, y, x + dx, y + dy);
    colors.forEach((color, i) => g.addColorStop(i / (colors.length - 1), color));
    return g;
  }
  const belly = (y: number, depth: number) => wash(60, y, 6, depth, cream, '#ffe4a6', moon ? '#bba78f' : '#d69b60');
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  const h = 4.9 * flank;
  const b = 2.7 * shoulder;
  const tip = 13 * tail;
  ctx.save();
  // Soft occlusion: the shadow is attached to the lower edge, away from the window.
  function shadow(x: number, y: number, w: number, height: number, angle: number, strength: number) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(angle);
    ctx.scale(w, height);
    const g = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
    const tint = moon ? '19,28,56' : '69,32,9';
    g.addColorStop(0, `rgba(${tint},${strength})`);
    g.addColorStop(0.69, `rgba(${tint},${strength * 0.71})`);
    g.addColorStop(1, `rgba(${tint},0)`);
    oval(0, 0, 1, 1, g);
    ctx.restore();
  }
  shadow(194, 136, 134, 35, 0.017, 0.38);
  shadow(199, 144, 110, 18, -0.005, 0.62);
  shadow(71, 151, 56, 10, -0.065, 0.61);
  shadow(35, 143, 21, 7, 0.62, 0.34);

  // One open hairpin. From the neck the contour turns around the right flank,
  // supports the chin and tapers left. Only the final few centimetres lift.
  const body = `M${74+10*settle} ${76-6*lift} C${68+6*settle} ${38-h} 113 ${18-h} 165 ${21-h}
    C221 ${23-h} 298 ${32-h} 305 ${89-h*0.48}
    C312 143 252 165 177 152 C106 139 85 164 44 154
    C21 ${149-tip*0.21} ${10+tail*3} ${128-tip*0.44} ${17+tail*5} ${115-tip}
    Q${21+tail*6} ${109-tip} ${24+tail*5} ${117-tip}
    C${30+tail*3} ${141-tip*0.46} 49 135 73 117
    C110 ${89-b} 166 ${87-b} 205 ${91-b}
    C244 ${95-b} 247 ${79-b} 201 ${77-b}
    C166 ${75-b} 159 ${95-b} 132 99Z`;
  stroke(body, moon ? '#264b6155' : '#78451647', 1.5);
  ctx.save();
  ctx.clip(fill(body, wash(152, 17 - h, 8, 131, light, mid, deep, ink)));
  // Turn the far side into shadow where the nearer fold passes in front.
  fill(`M100 ${77-b} Q171 ${42-h} 224 ${69-b} Q243 ${75-b} 253 ${89-b}
    L159 105Z`, wash(180, 53-b, 3, 39, mid, deep, ink));
  fill(`M162 ${86-b} Q193 ${61-h} 228 ${82-b} L224 97 L168 94Z`, belly(61-b, 23));
  fill(`M0 93 L113 ${87-b} Q171 ${83-b} 206 ${91-b}
    C256 ${97-b} 275 ${72-b} 295 ${60-b}
    L328 159 L0 187Z`, wash(148, 90-b, 10, 75, mid, mid, deep));
  fill(`M6 ${110-tip} C18 ${173-tip*0.24} 74 141 95 137 Q111 134 121 136
    C152 144 177 124 193 131 C219 140 228 122 252 123
    C274 124 291 111 313 94 L327 174 H6Z`, belly(116, 47));
  // Window light glances across the turn and the top of the neck.
  fill(`M78 ${50-h} Q110 ${7-h} 194 ${20-h} C250 ${29-h} 285 ${44-h} 294 69
    Q239 ${34-h} 210 ${43-h} Q155 ${20-h} 78 ${68-h}Z`,
    wash(116, 19-h, 0, 40, '#fff8c9a1', '#fff7bc00'));
  oval(169, 33 - h, 14, 9, '#fff1b9cf', 0.09);
  oval(251, 50 - h * 0.8, 11, 16, '#ffe7a9cc', -0.95);
  oval(279, 93 - b, 10, 7, '#ffefbcbc', -0.66);
  oval(226, 108 - b, 14, 9, '#ffebb4cf', -0.16);
  oval(85, 128 - b * 0.4, 9, 5, '#ffe6a3c9', -0.53);
  oval(54, 143, 4, 3, '#ffde9e');
  stroke(`M103 ${35-h} Q123 ${21-h} 160 ${23-h}`, '#fff3bb98', 3);
  stroke(`M188 ${94-b} Q224 ${100-b} 252 ${88-b}`, '#e6eca177', 3);
  shadow(123 + settle * 9, 107 - b, 79, 31, -0.1, 0.46 - lift*0.17);
  shadow(124 + settle * 9, 115 - b + settle * 4, 60, 15, -0.046, 0.68 - lift*0.49);
  ctx.restore();

  // The head rocks around the neck as the chin settles. Its outline is
  // drawn into the same curve as the neck, even in the lifted pose.
  ctx.translate(119 + settle * 10, 81 - b - lift * 13 + settle * 4);
  ctx.rotate(0.05 - lift * 0.091 + settle * 0.163);
  const face = 'M-55 -12 C-47 -38 -16 -50 19 -45 C48 -41 68 -21 67 4 C65 30 40 39 6 37 C-30 36 -63 23 -55 -12Z';
  stroke('M-56 -13 C-62 14 -39 33 1 37 C31 40 65 32 67 6', moon ? '#1a3d6077' : '#75431677', 2);
  ctx.save();
  ctx.clip(fill(face, wash(-27, -38, 20, 63, light, mid, deep)));
  fill('M-57 13 Q-49 -9 -35 -8 Q-26 -7 -14 -16 Q-4 -24 9 -19 Q20 -15 31 -20 Q54 -29 69 3 L76 41 L-55 46Z',
    wash(-11, -21, 2, 63, '#fff6cd', cream, '#edbc77'));
  oval(-33, -25, 10, 6, '#ffe8a5ab', -0.58);
  stroke('M-40 -33 Q-21 -45 5 -44', '#f9f1baa6', 3);
  stroke('M-41 25 Q-9 42 45 32', '#bd703944', 3.2);
  oval(-28, 15, 9, 4.8, '#f085647a', 0.1);
  oval(51, 14, 7, 4.2, '#f085647a', -0.24);
  shadow(56, 30, 52, 22, -0.55, 0.19);
  const eyeInk = '#413524';
  for (const [x, y] of [[-17, 5], [41, 4]]) {
    if (eyes > 0.03) {
      ctx.globalAlpha = Math.min(1, eyes * 3);
      oval(x + gaze, y, 4.8 * (1.07 - eyes * 0.07), 6.5 * eyes, eyeInk);
      if (eyes > 0.45) oval(x - 1.25 + gaze, y - 2.1 * eyes, 1.35, 2.65 * (eyes - 0.45), cream);
      ctx.globalAlpha = 1;
    }
    if (eyes < 0.52) {
      ctx.globalAlpha = 1 - eyes / 0.52;
      const span = 7.3 - 6 * eyes;
      stroke(`M${x-span} ${y-0.6} q${span} ${6.2 - eyes * 9} ${span*2} -0.7`, eyeInk, 2.85);
      ctx.globalAlpha = 1;
    }
  }
  oval(9, 15, 1.45, 1.9, '#93623a', -0.4);
  oval(17, 14.4, 1.4, 1.85, '#93623a', 0.35);
  ctx.restore();
  ctx.restore();
}
