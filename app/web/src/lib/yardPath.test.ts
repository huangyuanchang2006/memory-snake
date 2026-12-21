import { expect, it } from 'vitest';
import { findYardPath, getYardPathDurationMs, sampleYardPath, YARD_NODES, type YardNodeId } from './yardPath';

const routes: YardNodeId[][] = [
  ['courtyard', 'path_mid', 'bench'],
  ['courtyard', 'gate', 'garden_edge', 'bridge_approach', 'bridge'],
  ['bench', 'path_mid', 'courtyard', 'gate', 'garden_edge', 'bridge_approach', 'bridge'],
];
it.each(routes.map(path => ({ path })))('connects $path along the shortest route both ways', ({path}) => {
  const start = path[0], end = path[path.length - 1];
  expect(findYardPath(start, end)).toEqual(path);
  expect(findYardPath(end, start)).toEqual([...path].reverse());
});
it('keeps a stationary contact', () => {
  expect(findYardPath('bench', 'bench')).toEqual(['bench']);
  expect(sampleYardPath(['bench'], .6)).toMatchObject(YARD_NODES.bench);
  expect(getYardPathDurationMs(['bench'])).toBe(0);
});
it('clamps both ends to the exact foot contact', () => {
  for (const progress of [-2, 0]) expect(sampleYardPath(routes[0], progress)).toMatchObject(YARD_NODES.courtyard);
  for (const progress of [1, 2]) expect(sampleYardPath(routes[0], progress)).toMatchObject(YARD_NODES.bench);
});
it('samples distance in panorama space including perspective scale', () => {
  const path: YardNodeId[] = ['courtyard', 'path_mid', 'bench'];
  const first = Math.hypot(6.5 * 1.5, 3), second = Math.hypot(8 * 1.5, 1.5);
  const p = sampleYardPath(path, first / (first + second) / 2);
  expect(p).toMatchObject({ xPct: 52.75, bottomPct: 39.5, scale: .95, segmentIndex: 0 });
});
it('turns left on the way home and right toward the bridge', () => {
  expect(sampleYardPath(['bridge', 'bridge_approach'], .5).facing).toBe('left');
  expect(sampleYardPath(['bridge_approach','bridge'], .5).facing).toBe('right');
});
it('changes planes at the bridge approach and stays on the deck', () => {
  expect(sampleYardPath(['garden_edge','bridge_approach'], .8).zLayer).toBe('ground');
  expect(sampleYardPath(['garden_edge','bridge_approach'], 1).zLayer).toBe('bridge');
  expect(sampleYardPath(['bridge_approach','bridge'], .4).zLayer).toBe('bridge');
});
it('bounds travel time and gives longer routes more time', () => {
  const short = getYardPathDurationMs(routes[0]), long = getYardPathDurationMs(routes[2]);
  expect(short).toBeGreaterThanOrEqual(650);
  expect(long).toBeGreaterThan(short);
  expect(long).toBeLessThanOrEqual(1600);
});
