export const PET_CHAINS = {
  // Keep the tilted listening pose when the editor folds away. Straighten
  // once, nod, then ease the eyes open in the same grounded pose as idle.
  reply: ['listening', 'notice', 'reply_nod', 'reply_release'],
  feed: ['feed_lean', 'feed_chew', 'feed_happy'],
} as const;
export type PetChain = keyof typeof PET_CHAINS;
export type SnakeMotionPhase = typeof PET_CHAINS[PetChain][number] | 'idle' | 'walking' | 'settling' | 'molting';
export const PHASE_MS = {
  listening: 280, notice: 145, reply_nod: 760, reply_release: 155,
  feed_lean: 460, feed_chew: 840, feed_happy: 1200,
};
export type PetSequence =
  | { kind: 'reply'; step: number; entryId: string; still: boolean }
  | { kind: 'feed'; step: number };

export function beginReply(entryId: string, still: boolean): PetSequence {
  return { kind: 'reply', entryId, still, step: still ? PET_CHAINS.reply.indexOf('reply_nod') : 0 };
}

export function nextPose(sequence: PetSequence): PetSequence | null {
  if (sequence.kind === 'reply' && sequence.still) return null;
  const step = sequence.step + 1;
  return step < PET_CHAINS[sequence.kind].length ? { ...sequence, step } : null;
}
interface MotionInput {
  isCrisis: boolean; isRecording: boolean; isResponding: boolean; isComposing: boolean;
  silentMode: boolean; reducedMotion: boolean; isWalking: boolean; hasMoltNotice: boolean;
  activeChain: PetChain | 'none'; chainStepIndex: number; isSettling?: boolean;
}
export function resolveSnakeMotionState(input: MotionInput) {
  const allowDecorativeMotion = !(input.isCrisis || input.silentMode || input.reducedMotion);
  let phase: SnakeMotionPhase = 'idle';
  if (!input.isCrisis) {
    if (input.isComposing || input.isRecording || input.isResponding) phase = 'listening';
    else if (input.isWalking) phase = 'walking';
    else if (input.activeChain !== 'none') phase = PET_CHAINS[input.activeChain][input.chainStepIndex] ?? 'idle';
    else if (input.isSettling) phase = 'settling';
    else if (input.hasMoltNotice) phase = 'molting';
  }
  return { phase, allowDecorativeMotion };
}
