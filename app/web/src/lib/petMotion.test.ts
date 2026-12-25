import { expect, it } from 'vitest';
import { beginReply, nextPose, resolveSnakeMotionState, type PetSequence } from './petMotion';
const base = {
  isCrisis: false, isRecording: false, isResponding: false, isComposing: false,
  silentMode: false, reducedMotion: false, isWalking: false, hasMoltNotice: false,
  activeChain: 'none' as const, chainStepIndex: 0,
};
function phases(first: PetSequence) {
  const result = [];
  for (let sequence: PetSequence | null = first; sequence; sequence = nextPose(sequence)) {
    result.push(resolveSnakeMotionState({ ...base, activeChain: sequence.kind, chainStepIndex: sequence.step }).phase);
  }
  return result;
}
it('holds the listening pose through submission and releases one nod before idle', () => {
  expect(phases(beginReply('one', false))).toEqual(['listening', 'notice', 'reply_nod', 'reply_release']);
});
it('keeps a single static nod when motion is suppressed', () => {
  expect(phases(beginReply('one', true))).toEqual(['reply_nod']);
});
it('responds to a snack with three distinct feeding gestures', () => {
  expect(phases({ kind: 'feed', step: 0 })).toEqual(['feed_lean', 'feed_chew', 'feed_happy']);
});
it('prioritizes crisis over every interaction', () => {
  expect(resolveSnakeMotionState({ ...base, isCrisis: true, isRecording: true, isWalking: true,
    hasMoltNotice: true, activeChain: 'feed', chainStepIndex: 2 }))
    .toEqual({phase: 'idle', allowDecorativeMotion: false});
});
it.each(['isRecording','isComposing','isResponding'])('%s interrupts a snack, nod or walk', flag => {
  expect(resolveSnakeMotionState({...base, [flag]: true, activeChain: 'feed', isWalking: true}).phase).toBe('listening');
  expect(resolveSnakeMotionState({...base, [flag]: true, activeChain: 'reply', chainStepIndex: 2}).phase).toBe('listening');
});
it.each(['silentMode','reducedMotion'])('%s keeps recognizable static poses', flag => {
  expect(resolveSnakeMotionState({...base, [flag]: true, activeChain: 'feed', chainStepIndex: 2}))
    .toEqual({phase:'feed_happy',allowDecorativeMotion:false});
});
it('settles after walking and retains the molt pose', () => {
  expect(resolveSnakeMotionState({...base,isWalking:true}).phase).toBe('walking');
  expect(resolveSnakeMotionState({...base,isSettling:true}).phase).toBe('settling');
  expect(resolveSnakeMotionState({...base,hasMoltNotice:true}).phase).toBe('molting');
});
