import { describe, expect, it } from 'vitest';
import {
  BOX_PIXEL_CENTER,
  BOX_PIXEL_CORNER_INDICES,
  BOX_PIXEL_GRID,
  BOX_PIXEL_LOOP,
  BREATHWORK_MODES,
  buildBreathworkCalmEntry,
  getBoxPixelHeadIndex,
  getBreathworkSnapshot,
} from './breathwork';
import type { BreathworkModeId } from './breathwork';

describe('getBreathworkSnapshot', () => {
  it.each([
    ['box', [48, 64, 96]],
    ['relax_478', [57, 76, 114]],
    ['mindful', [60, 180, 300]],
  ] as const)('uses the %s preset durations', (modeId, durations) => {
    const { presets, defaultSetting } = BREATHWORK_MODES[modeId];
    expect(presets.map((setting) => getBreathworkSnapshot(modeId, setting, 0).totalMs / 1000))
      .toEqual(durations);
    expect(defaultSetting).toBe(modeId === 'mindful' ? 60 : 4);
  });

  it.each([
    ['box', 4000, 'inhale', 'hold_in', 4],
    ['box', 8000, 'hold_in', 'exhale', 4],
    ['box', 12000, 'exhale', 'hold_out', 4],
    ['box', 16000, 'hold_out', 'inhale', 4],
    ['relax_478', 4000, 'inhale', 'hold_in', 7],
    ['relax_478', 11000, 'hold_in', 'exhale', 8],
    ['relax_478', 19000, 'exhale', 'inhale', 4],
  ] as const)('switches %s phases at %ims', (modeId, boundary, before, after, duration) => {
    expect(getBreathworkSnapshot(modeId, 4, boundary - 1)).toMatchObject({
      phase: before,
      phaseRemainingSec: 1,
      currentCycle: 1,
    });
    expect(getBreathworkSnapshot(modeId, 4, boundary)).toMatchObject({
      phase: after,
      phaseProgress: 0,
      phaseRemainingSec: duration,
      currentCycle: after === 'inhale' ? 2 : 1,
    });
  });

  it.each([
    ['box', 4, 64000, 'hold_out', 4],
    ['relax_478', 4, 76000, 'exhale', 4],
    ['mindful', 60, 60000, 'mindful', 1],
  ] as const)('clamps %s at completion and retains the last phase and cycle', (modeId, setting, end, phase, cycles) => {
    expect(getBreathworkSnapshot(modeId, setting, -20)).toMatchObject({
      clampedElapsedMs: 0,
      overallProgress: 0,
      remainingTotalSec: end / 1000,
      currentCycle: 1,
    });
    expect(getBreathworkSnapshot(modeId, setting, end / 2).overallProgress).toBe(0.5);
    expect(getBreathworkSnapshot(modeId, setting, end - 1)).toMatchObject({
      isCompleted: false,
      remainingTotalSec: 1,
      phaseRemainingSec: 1,
    });
    const completed = getBreathworkSnapshot(modeId, setting, end);
    expect(completed).toMatchObject({
      isCompleted: true,
      phase,
      currentCycle: cycles,
      totalCycles: cycles,
      clampedElapsedMs: end,
      overallProgress: 1,
      phaseProgress: 1,
      remainingTotalSec: 0,
      phaseRemainingSec: 0,
    });
    expect(getBreathworkSnapshot(modeId, setting, end + 1000)).toEqual(completed);
  });

  it.each([
    ['box', 8000, 12000],
    ['relax_478', 11000, 19000],
  ] as const)('eases the %s orb in and out and holds its size between phases', (modeId, exhale, end) => {
    const scale = (ms: number) => getBreathworkSnapshot(modeId, 4, ms).orbScale;
    expect(scale(0)).toBe(0.64);
    expect(scale(1000)).toBeGreaterThan(scale(0));
    expect(scale(1000)).toBeLessThan(0.73);
    expect(scale(2000)).toBeCloseTo(0.82);
    expect(scale(3000)).toBeGreaterThan(0.91);
    expect(scale(4000)).toBe(1);
    expect(scale(exhale - 1)).toBe(1);
    expect(scale(exhale)).toBe(1);
    expect(scale(exhale + 1000)).toBeLessThan(1);
    expect(scale(exhale + 2000)).toBeLessThan(scale(exhale + 1000));
    expect(scale(end - 1)).toBeCloseTo(0.64);
    expect(scale(end)).toBe(0.64);
    if (modeId === 'box') expect(scale(15999)).toBe(0.64);

    for (let ms = 0; ms <= end * 4; ms += 125) {
      expect(scale(ms)).toBeGreaterThanOrEqual(0.64);
      expect(scale(ms)).toBeLessThanOrEqual(1);
    }
  });

  it('keeps a single mindful phase with a gentle eight-second oscillation', () => {
    const snapshots = [0, 2000, 4000, 6000, 8000].map((ms) => getBreathworkSnapshot('mindful', 180, ms));
    expect(snapshots.map(({ orbScale }) => Number(orbScale.toFixed(2)))).toEqual([0.85, 0.94, 0.85, 0.76, 0.85]);
    expect(snapshots[1]).toMatchObject({
      phase: 'mindful',
      phaseLabel: '自然呼吸',
      phaseCue: '留意气息进出，走神了就轻轻回来',
      currentCycle: 1,
      totalCycles: 1,
      phaseRemainingSec: 178,
      phaseProgress: 2 / 180,
    });
  });
});

describe('buildBreathworkCalmEntry', () => {
  it.each<BreathworkModeId>(['box', 'relax_478', 'mindful'])('builds a short optional %s calm entry', (modeId) => {
    const entry = buildBreathworkCalmEntry(modeId, 76, '青团');
    expect(entry.fruitType).toBe('calm_dew');
    expect(entry.rawText).toContain(BREATHWORK_MODES[modeId].title);
    expect(entry.cleanedText).toContain('约 1 分 16 秒');
    expect(entry.reply).toContain('青团');
    expect(entry.reply.length).toBeLessThanOrEqual(40);
  });

  it('formats whole minutes and short sessions without empty units', () => {
    expect(buildBreathworkCalmEntry('mindful', 60, '').cleanedText).toContain('（约 1 分）');
    expect(buildBreathworkCalmEntry('box', 10.4, '').cleanedText).toContain('（约 10 秒）');
    expect(buildBreathworkCalmEntry('relax_478', 76, '').cleanedText)
      .toBe('完成了一段 4-7-8 放松呼吸（约 1 分 16 秒），让节奏慢慢静下来。');
  });
});

describe('box pixel track geometry', () => {
  it('forms an 80-cell chamfered loop strictly centered on the 33x33 odd grid', () => {
    expect(BOX_PIXEL_GRID).toBe(33);
    expect(BOX_PIXEL_CENTER).toBe(16);
    expect(BOX_PIXEL_LOOP.length).toBe(80);
    expect(BOX_PIXEL_CORNER_INDICES).toEqual([0, 20, 40, 60]);

    const xs = BOX_PIXEL_LOOP.map(([x]) => x);
    const ys = BOX_PIXEL_LOOP.map(([, y]) => y);
    expect((Math.min(...xs) + Math.max(...xs)) / 2).toBe(BOX_PIXEL_CENTER);
    expect((Math.min(...ys) + Math.max(...ys)) / 2).toBe(BOX_PIXEL_CENTER);

    // Clockwise from top-right chamfer
    expect(BOX_PIXEL_LOOP[0]).toEqual([26, 6]);
    expect(BOX_PIXEL_LOOP[20]).toEqual([26, 26]);
    expect(BOX_PIXEL_LOOP[40]).toEqual([6, 26]);
    expect(BOX_PIXEL_LOOP[60]).toEqual([6, 6]);
  });

  it('maps boxLapProgress to exact edge cells and returns null for non-box modes', () => {
    expect(getBoxPixelHeadIndex(0)).toBe(0);
    expect(getBoxPixelHeadIndex(0.25)).toBe(20);
    expect(getBoxPixelHeadIndex(0.5)).toBe(40);
    expect(getBoxPixelHeadIndex(0.75)).toBe(60);
    expect(getBoxPixelHeadIndex(1)).toBe(0);

    expect(getBreathworkSnapshot('box', 4, 4000).boxLapProgress).toBeCloseTo(0.25);
    expect(getBreathworkSnapshot('relax_478', 4, 4000).boxLapProgress).toBeNull();
    expect(getBreathworkSnapshot('mindful', 60, 10000).boxLapProgress).toBeNull();
  });
});
