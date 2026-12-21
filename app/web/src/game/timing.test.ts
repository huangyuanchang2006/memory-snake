import { describe, expect, it } from 'vitest';
import { queueDirection, startLevelState } from './engine';
import { nextStepDue, tryStep } from './timing';

describe('last turn and frame timing', () => {
  const edge = {
    ...startLevelState(0, 0, 'solid'),
    snake: [
      { x: 15, y: 8 },
      { x: 14, y: 8 },
      { x: 13, y: 8 },
    ],
  };
  it('offers one chance to turn at an edge, without spending movement or fruit life', () => {
    const s = { ...edge, signalFruit: { x: 4, y: 4 }, signalMovesLeft: 4 };
    expect(tryStep(s, 'solid', 0, false)).toBeNull();
    expect(tryStep(s, 'solid', 0, true)?.state.endReason).toBe('EDGE');
    const saved = tryStep(queueDirection(s, { x: 0, y: -1 }), 'solid', 0, true)!.state;
    expect(saved.snake[0]).toEqual({ x: 15, y: 7 });
    expect(saved.stepsLeft).toBe(s.stepsLeft - 1);
    expect(saved.signalMovesLeft).toBe(3);
  });
  it('does not give free steps, override an explicit turn, or delay wrap', () => {
    expect(tryStep({ ...edge, stepsLeft: 1 }, 'wrap', 0, false)?.state.endReason).toBe('STEPS');
    expect(tryStep(edge, 'wrap', 0, false)?.state.snake[0]).toEqual({ x: 0, y: 8 });
    expect(
      tryStep(queueDirection({ ...edge, activeWalls: new Set(['15,7']) }, { x: 0, y: -1 }), 'solid', 0, false)
        ?.state.endReason,
    ).toBe('WALL');
  });
  it('preserves ordinary cadence and rejects catch-up spikes after a stall', () => {
    expect(nextStepDue(100, 112, 200)).toBe(300);
    expect(nextStepDue(100, 1700, 200)).toBe(1870);
  });
});
