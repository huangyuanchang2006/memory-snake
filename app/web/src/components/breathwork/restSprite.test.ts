import { expect, it } from 'vitest';
import { selectRestSpriteFrame as select } from './restSprite';

it('blinks, tilts and returns to idle after a tap', () => {
  const idle = (ms: number, tap?: number) => select('choose', 0, 60000, false, ms, tap).frame;
  expect([0, 5200, 5380, 19000, 20100].map(ms => idle(ms))).toEqual([0, 1, 0, 3, 0]);
  expect([0, 350, 850].map(tap => idle(5200, tap))).toEqual([2, 4, 0]);
});

it('ignores a tap from before the idle clock reset', () => {
  expect(select('choose', 0, 60000, false, 0, -100).frame).toBe(0);
  expect(select('choose', 0, 60000, false, 5200, -100).frame).toBe(1);
});

it('settles, holds the paused pixels, wakes and greets', () => {
  const active = (ms: number) => select('active', ms, 60000, false);
  expect([0, 1500, 2800, 56500, 58000].map(ms => active(ms).frame)).toEqual([0, 1, 8, 1, 0]);
  expect(active(3000).lift).toBe(1.5);
  expect(active(4000).lift).toBe(0);
  expect(select('paused', 3100, 60000, false)).toEqual(active(3100));
  expect([0, 220, 1050].map(ms => select('end', 0, 60000, false, ms).frame)).toEqual([1, 7, 0]);
});

it('keeps reduced motion static even during a tap', () => {
  for (const stage of ['choose', 'active', 'paused', 'end'] as const) {
    expect(select(stage, 3000, 60000, true, 5200, 0)).toEqual({ frame: stage === 'active' ? 8 : 0, lift: 0 });
  }
});
