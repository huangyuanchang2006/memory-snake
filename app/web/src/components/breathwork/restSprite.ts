export type Stage = 'choose' | 'active' | 'paused' | 'end';

export function selectRestSpriteFrame(
  stage: Stage, elapsed: number, total: number, still: boolean, idleMs = 0, reactionMs = Infinity,
) {
  let frame = 0;
  let lift = 0;
  if (still) return { frame: stage === 'active' ? 8 : 0, lift };
  if (stage === 'choose') {
    if (reactionMs >= 0 && reactionMs < 350) frame = 2;
    else if (reactionMs >= 0 && reactionMs < 850) frame = 4;
    else if (reactionMs >= 0 && reactionMs < 1400) frame = 0;
    else if (idleMs >= 19000 && idleMs % 19000 < 1100) frame = 3;
    else if (idleMs >= 5200 && idleMs % 5200 < 180) frame = 1;
  } else if (stage === 'end') {
    if (idleMs < 220) frame = 1;
    else if (idleMs < 1050) frame = 7;
  } else if (total - elapsed <= 3500) {
    frame = total - elapsed > 2700 ? 1 : 0;
  } else if (elapsed >= 2800) {
    frame = 8;
    lift = Math.floor(elapsed / 250) % 16 < 8 ? 0 : 1.5;
  } else if (elapsed >= 1500) {
    frame = 1;
  }
  return { frame, lift };
}
