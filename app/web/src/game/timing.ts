import { stepGame, type BoundaryMode, type GameState, type MoodWeights, type StepResult } from './engine';

// Frame jitter and a late thumb are independent. Never run a backlog of
// unseen moves. A single last-moment corner is allowed only on a straight run.
export function nextStepDue(previousDue: number, now: number, interval: number) {
  return Math.max(previousDue + interval, now + interval * 0.85);
}

export function tryStep(
  state: GameState,
  boundary: BoundaryMode,
  best: number,
  graceUsed: boolean,
  weights?: MoodWeights,
): StepResult | null {
  const result = stepGame(state, boundary, best, Math.random, weights);
  if (
    !graceUsed &&
    state.directionQueue.length === 0 &&
    result.state.phase === 'over' &&
    result.state.endReason !== 'STEPS'
  )
    return null;
  return result;
}
