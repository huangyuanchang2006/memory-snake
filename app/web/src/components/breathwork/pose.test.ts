import { describe, expect, it } from 'vitest';
import { restPose } from './pose';

describe('Quiet Moments movement', () => {
  const at = (ms: number) => restPose(ms, 60000);
  it('rests on the coil between a blink and a slow waking movement', () => {
    expect(at(0).eyes).toBe(1);
    expect(at(980).eyes).toBe(0);
    expect(at(1400).eyes).toBe(1);
    expect(at(3400).eyes).toBeGreaterThan(0);
    expect(at(3400).eyes).toBeLessThan(1);
    expect(at(5100).eyes).toBe(0);
    expect(at(34000).settle).toBe(1);
    expect(at(55000).lift).toBe(0);
    expect(at(58000).lift).toBeGreaterThan(0);
    expect(at(58000).eyes).toBeLessThan(1);
    expect(at(60000)).toMatchObject({ lift: 1, eyes: 1, tail: 0 });
  });
  it('varies the breath and lets the tip lie still', () => {
    expect(at(16000).tail).toBeGreaterThan(0.9);
    expect(at(16000)).toMatchObject({ shoulder: 0, flank: 0 });
    expect(at(900).shoulder).toBeLessThan(at(900).flank);
    expect(at(38000).tail).toBe(0);
    expect(at(6000).flank).not.toBe(at(14000).flank);
  });
  it('stays still through all phases and the end with motion disabled', () => {
    for (const t of [0, 980, 11000, 16100, 26000, 34000, 58999, 60000]) {
      expect(restPose(t, 60000, true)).toEqual(restPose(0, 60000, true));
    }
  });
  it('keeps the controls continuous at frame intervals across the longest session', () => {
    let previous = restPose(0, 300000);
    let largestChange = 0;
    let largestBlink = 0;
    for (let t = 16; t <= 300000; t += 16) {
      const next = restPose(t, 300000);
      for (const key of ['lift','flank','shoulder','tail','settle','gaze'] as const) {
        largestChange = Math.max(largestChange, Math.abs(next[key] - previous[key]));
      }
      largestBlink = Math.max(largestBlink, Math.abs(next.eyes - previous.eyes));
      previous = next;
    }
    expect(largestChange).toBeLessThan(0.05);
    expect(largestBlink).toBeLessThan(0.2);
  });
});
