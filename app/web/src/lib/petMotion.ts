export const PET_CHAINS = {
  reply: ['notice', 'listening', 'reply_nod'],
  feed: ['feed_lean', 'feed_chew', 'feed_happy'],
} as const;
export type PetChain = keyof typeof PET_CHAINS;
export type SnakeMotionPhase = typeof PET_CHAINS[PetChain][number] | 'idle' | 'walking' | 'settling' | 'molting';
export const PHASE_MS = {
  notice: 320, listening: 720, reply_nod: 1250,
  feed_lean: 460, feed_chew: 840, feed_happy: 1200, settling: 360,
};
export const PET_PHRASES: Partial<Record<SnakeMotionPhase, string>> = {
  reply_nod: '嗯，我在。', feed_happy: '唔，真香。',
};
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
  return { phase, allowDecorativeMotion, bubbleText: allowDecorativeMotion ? PET_PHRASES[phase] : undefined };
}
