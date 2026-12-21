// Coordinates are foot contacts on the 3:2 panorama, measured from its bottom left.
export type YardSpotId = 'courtyard' | 'bench' | 'bridge';
export const YARD_NODES = {
  courtyard: { xPct: 49.5, bottomPct: 38, scale: 1, zLayer: 'ground' },
  path_mid: { xPct: 56, bottomPct: 41, scale: .9, zLayer: 'ground' },
  bench: { xPct: 64, bottomPct: 42.5, scale: .78, zLayer: 'ground' },
  gate: { xPct: 47.5, bottomPct: 28, scale: .99, zLayer: 'ground' },
  garden_edge: { xPct: 49, bottomPct: 20, scale: 1, zLayer: 'ground' },
  bridge_approach: { xPct: 72, bottomPct: 23.5, scale: .92, zLayer: 'bridge' },
  bridge: { xPct: 82, bottomPct: 27.6, scale: .88, zLayer: 'bridge' },
} as const;
export type YardNodeId = keyof typeof YARD_NODES;
export const YARD_EDGES: readonly (readonly [YardNodeId, YardNodeId])[] = [
  ['courtyard', 'path_mid'], ['path_mid', 'bench'], ['courtyard', 'gate'],
  ['gate', 'garden_edge'], ['garden_edge', 'bridge_approach'], ['bridge_approach', 'bridge'],
];

export function findYardPath(from: YardNodeId, to: YardNodeId): YardNodeId[] {
  const queue = [[from]];
  const seen = new Set([from]);
  for (const path of queue) {
    const end = path[path.length - 1];
    if (end === to) return path;
    for (const [a, b] of YARD_EDGES) {
      const next = a === end ? b : b === end ? a : undefined;
      if (next && !seen.has(next)) {
        seen.add(next);
        queue.push([...path, next]);
      }
    }
  }
  throw new Error('Disconnected yard path');
}

export interface YardPoint {
  xPct: number;
  bottomPct: number;
  scale: number;
  zLayer: 'ground' | 'bridge';
}
export function yardDistance(a: YardPoint, b: YardPoint) {
  return Math.hypot((b.xPct - a.xPct) * 1.5, b.bottomPct - a.bottomPct);
}
function lengths(points: readonly YardPoint[]) {
  return points.slice(1).map((p, i) => yardDistance(points[i], p));
}
export function sampleYardPoints(points: readonly YardPoint[], progress: number) {
  if (!points.length) throw new Error('A yard route needs a starting point');
  const distances = lengths(points);
  let remaining = distances.reduce((sum, n) => sum + n, 0) * Math.min(1, Math.max(0, progress));
  for (const [i, length] of distances.entries()) {
    if (remaining <= length || i === distances.length - 1) {
      const a = points[i], b = points[i + 1];
      const t = length ? Math.min(1, remaining / length) : 1;
      return {
        xPct: a.xPct + (b.xPct - a.xPct) * t,
        bottomPct: a.bottomPct + (b.bottomPct - a.bottomPct) * t,
        scale: a.scale + (b.scale - a.scale) * t,
        facing: b.xPct < a.xPct ? 'left' as const : 'right' as const,
        zLayer: t >= 1 ? b.zLayer : t === 0 ? a.zLayer :
          a.zLayer === 'bridge' && b.zLayer === 'bridge' ? 'bridge' as const : 'ground' as const,
        segmentIndex: i,
      };
    }
    remaining -= length;
  }
  return { ...points[0], facing: 'right' as const, segmentIndex: 0 };
}
export function sampleYardPath(path: YardNodeId[], progress: number) {
  return sampleYardPoints(path.map(id => YARD_NODES[id]), progress);
}
export function yardDuration(points: readonly YardPoint[]) {
  const distance = lengths(points).reduce((sum, n) => sum + n, 0);
  return distance ? Math.max(650, Math.min(1600, distance * 29)) : 0;
}
export function getYardPathDurationMs(path: YardNodeId[]) {
  return yardDuration(path.map(id => YARD_NODES[id]));
}
