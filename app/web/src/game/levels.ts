import type { Point } from './engine';

export type LevelDefinition = {
  title: string;
  hint: string;
  target: number;
  steps: number;
  walls: Point[];
  portals?: [Point, Point];
  gates?: (Point & { opensAt: number })[];
  // Hand-authored fruit clusters teach a route. The engine only uses a
  // cluster when at least one of its cells is free and currently reachable.
  orchards: Point[][];
};

const row = (y: number, left: number, right: number): Point[] =>
  Array.from({ length: right - left + 1 }, (_, i) => ({ x: left + i, y }));
const column = (x: number, top: number, bottom: number): Point[] =>
  Array.from({ length: bottom - top + 1 }, (_, i) => ({ x, y: top + i }));
const cells = (...pairs: [number, number][]): Point[] => pairs.map(([x, y]) => ({ x, y }));
const gates = (opensAt: number, points: Point[]) => points.map((p) => ({ ...p, opensAt }));

/** The ordinary fruit count that opens this tile, or zero for non-gates. */
export function getGateStep(level: LevelDefinition, point: Point): number {
  return level.gates?.find((p) => p.x === point.x && p.y === point.y)?.opensAt ?? 0;
}

export const LEVELS: LevelDefinition[] = [
  {
    title: '苹果初熟',
    hint: '滑动或按方向键 · 吃满 3 颗过关',
    target: 3,
    steps: 66,
    walls: [],
    orchards: [
      cells([7, 8]),
      [...row(4, 9, 11), ...row(12, 9, 11)],
      [...column(4, 5, 7), ...column(5, 9, 11)],
    ],
  },
  {
    title: '双拱花园',
    hint: '从拱门穿过，或沿外圈绕行',
    target: 4,
    steps: 86,
    walls: [
      ...row(4, 3, 6),
      ...row(4, 9, 12),
      ...column(3, 5, 6),
      ...column(12, 5, 6),
      ...row(11, 3, 6),
      ...row(11, 9, 12),
      ...column(3, 9, 10),
      ...column(12, 9, 10),
    ],
    orchards: [row(6, 6, 9), row(2, 5, 10), row(13, 6, 9), cells([1, 7], [1, 8], [14, 7], [14, 8])],
  },
  {
    title: '回声隧道',
    hint: '钻进一个洞，从另一头直行出来',
    target: 4,
    steps: 86,
    walls: [...column(9, 9, 13), ...row(13, 10, 11), ...column(3, 2, 6), ...row(2, 4, 6)],
    portals: [
      { x: 6, y: 6 },
      { x: 12, y: 12 },
    ],
    orchards: [cells([12, 9], [12, 10]), row(4, 5, 7), column(13, 11, 13), row(14, 4, 7)],
  },
  {
    title: '花开小径',
    hint: '吃下第一颗，花门就会打开',
    target: 4,
    steps: 84,
    walls: [...row(6, 3, 5), ...row(6, 8, 12), ...row(10, 3, 7), ...row(10, 10, 12)],
    gates: gates(1, cells([6, 6], [7, 6], [8, 10], [9, 10])),
    orchards: [cells([6, 7]), row(2, 5, 7), row(12, 8, 9), row(4, 10, 12)],
  },

  // River valley. Alternate crossing the banks, running through locks and
  // travelling against the current via a paired tunnel.
  {
    title: '曲水浅滩',
    hint: '两岸缺口错开，先右再左',
    target: 5,
    steps: 100,
    walls: [
      ...row(5, 2, 9),
      ...row(5, 12, 13),
      ...column(6, 2, 4),
      ...row(10, 2, 3),
      ...row(10, 6, 13),
      ...column(9, 11, 13),
    ],
    orchards: [row(6, 10, 11), row(3, 8, 9), row(12, 7, 8), row(9, 4, 5), column(12, 2, 3)],
  },
  {
    title: '三级船闸',
    hint: '门上的数字是开门所需的果数',
    target: 5,
    steps: 76,
    walls: [6, 10].flatMap((x) => [
      ...column(x, 2, 3),
      ...column(x, 6, 6),
      ...column(x, 9, 10),
      ...column(x, 13, 13),
    ]),
    gates: [
      ...gates(1, column(6, 4, 5)),
      ...gates(2, column(10, 4, 5)),
      ...gates(3, [...column(6, 11, 12), ...column(10, 11, 12)]),
    ],
    orchards: [cells([4, 4]), cells([8, 4]), cells([12, 4]), column(12, 11, 12), column(4, 11, 12)],
  },
  {
    title: '洄游湾',
    hint: '顺着洞口游，能省一次折返',
    target: 5,
    steps: 92,
    walls: [
      ...column(7, 2, 6),
      ...row(2, 9, 12),
      ...column(7, 9, 13),
      ...row(13, 3, 5),
      ...row(7, 9, 13),
      ...row(9, 3, 5),
    ],
    portals: [
      { x: 4, y: 4 },
      { x: 11, y: 11 },
    ],
    orchards: [cells([11, 9]), column(13, 12, 13), row(3, 3, 5), column(3, 11, 12), row(4, 10, 12)],
  },
  {
    title: '峡谷回环',
    hint: '先开北门，借隧道去南岸',
    target: 6,
    steps: 90,
    walls: [
      ...row(6, 2, 5),
      ...row(6, 8, 9),
      ...row(6, 12, 13),
      ...column(4, 3, 5),
      ...row(10, 2, 3),
      ...row(10, 7, 8),
      ...row(10, 11, 13),
      ...column(12, 11, 13),
    ],
    gates: [...gates(1, row(6, 6, 7)), ...gates(3, row(10, 9, 10))],
    portals: [
      { x: 5, y: 12 },
      { x: 11, y: 4 },
    ],
    orchards: [row(7, 6, 7), row(3, 6, 8), cells([7, 12]), row(7, 9, 10), column(13, 3, 4), cells([4, 12])],
  },

  // Foothills. Approach the hairpins from either side, then combine the
  // previously introduced shortcuts on increasingly long runs.
  {
    title: '松针坡',
    hint: '从松林两端绕，给尾巴留出路',
    target: 6,
    steps: 84,
    walls: [
      ...column(5, 2, 4),
      ...column(8, 4, 6),
      ...column(11, 2, 4),
      ...column(5, 11, 13),
      ...column(8, 9, 11),
      ...column(11, 11, 13),
      ...row(6, 2, 4),
      ...row(6, 12, 13),
      ...row(9, 3, 4),
      ...row(9, 12, 13),
    ],
    orchards: [row(6, 9, 10), row(3, 9, 10), row(3, 6, 7), column(3, 3, 4), row(12, 6, 7), row(12, 9, 10)],
  },
  {
    title: '叠岩栈道',
    hint: '连开三道花门，穿过山腹',
    target: 7,
    steps: 118,
    walls: [
      ...row(3, 3, 12),
      ...column(3, 4, 6),
      ...column(12, 4, 6),
      ...row(6, 5, 6),
      ...row(6, 9, 10),
      ...row(10, 5, 6),
      ...row(10, 9, 10),
      ...column(3, 10, 12),
      ...column(12, 10, 12),
      ...row(13, 3, 6),
      ...row(13, 9, 12),
    ],
    gates: [...gates(1, row(6, 7, 8)), ...gates(2, row(10, 7, 8)), ...gates(3, row(13, 7, 8))],
    orchards: [
      cells([8, 7]),
      row(4, 5, 6),
      row(11, 9, 10),
      row(14, 7, 8),
      column(13, 4, 5),
      column(4, 4, 5),
      column(10, 11, 12),
    ],
  },
  {
    title: '雪线隧道',
    hint: '横穿山脊时，小心出口的尾巴',
    target: 7,
    steps: 110,
    walls: [
      ...column(7, 2, 7),
      ...column(8, 9, 13),
      ...row(2, 3, 6),
      ...row(2, 9, 10),
      ...row(2, 12, 13),
      ...row(10, 2, 5),
      ...row(10, 11, 13),
      ...row(13, 4, 7),
      ...row(13, 9, 11),
    ],
    portals: [
      { x: 4, y: 5 },
      { x: 11, y: 5 },
    ],
    orchards: [
      cells([11, 3]),
      cells([2, 5]),
      row(6, 12, 13),
      row(12, 10, 12),
      row(11, 3, 5),
      row(4, 5, 6),
      column(13, 4, 5),
    ],
  },
  {
    title: '山顶果宴',
    hint: '连过花门与山洞，带长尾登顶',
    target: 8,
    steps: 112,
    walls: [
      ...row(5, 2, 5),
      ...row(5, 8, 9),
      ...column(8, 1, 2),
      ...column(8, 4, 4),
      ...row(7, 10, 13),
      ...row(9, 3, 3),
      ...row(9, 5, 7),
      ...column(9, 9, 10),
      ...column(9, 13, 14),
      ...row(13, 10, 13),
      ...row(3, 2, 4),
    ],
    gates: [...gates(1, row(5, 6, 7)), ...gates(2, cells([8, 3])), ...gates(3, column(9, 11, 12))],
    portals: [
      { x: 4, y: 11 },
      { x: 11, y: 4 },
    ],
    orchards: [
      cells([6, 6]),
      cells([6, 3]),
      row(11, 6, 7),
      row(11, 11, 12),
      column(13, 9, 10),
      row(4, 9, 10),
      row(13, 3, 5),
      row(2, 12, 13),
    ],
  },
];

export const TOTAL_LEVELS = LEVELS.length;
