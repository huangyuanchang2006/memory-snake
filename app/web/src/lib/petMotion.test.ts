import { expect, it } from 'vitest';
import { resolveSnakeMotionState, type PetChain } from './petMotion';
const base = {
  isCrisis: false, isRecording: false, isResponding: false, isComposing: false,
  silentMode: false, reducedMotion: false, isWalking: false, hasMoltNotice: false,
  activeChain: 'none' as const, chainStepIndex: 0,
};
function phases(activeChain: PetChain) {
  return [0,1,2,3].map(chainStepIndex => resolveSnakeMotionState({ ...base, activeChain, chainStepIndex }).phase);
}
it('responds to a journal entry with attention then a nod', () => {
  expect(phases('reply')).toEqual(['notice','listening','reply_nod','idle']);
});
it('responds to a snack with three distinct feeding gestures', () => {
  expect(phases('feed')).toEqual(['feed_lean','feed_chew','feed_happy','idle']);
});
it('prioritizes crisis over every interaction and suppresses speech', () => {
  expect(resolveSnakeMotionState({ ...base, isCrisis: true, isRecording: true, isWalking: true,
    hasMoltNotice: true, activeChain: 'feed', chainStepIndex: 2 }))
    .toEqual({phase: 'idle', allowDecorativeMotion: false, bubbleText: undefined});
});
it.each(['isRecording','isComposing','isResponding'])('%s interrupts a snack or walk', flag => {
  expect(resolveSnakeMotionState({...base, [flag]: true, activeChain: 'feed', isWalking: true}).phase).toBe('listening');
});
it.each(['silentMode','reducedMotion'])('%s keeps recognizable static poses without bubbles', flag => {
  expect(resolveSnakeMotionState({...base, [flag]: true, activeChain: 'feed', chainStepIndex: 2}))
    .toEqual({phase:'feed_happy',allowDecorativeMotion:false,bubbleText:undefined});
});
it('uses different short phrases for feeding and responding', () => {
  const bubble = (activeChain: PetChain) => resolveSnakeMotionState({...base, activeChain, chainStepIndex: 2}).bubbleText;
  expect(bubble('feed')).toBeTruthy();
  expect(bubble('reply')).toBeTruthy();
  expect(bubble('feed')).not.toBe(bubble('reply'));
});
it('settles after walking and retains the molt pose', () => {
  expect(resolveSnakeMotionState({...base,isWalking:true}).phase).toBe('walking');
  expect(resolveSnakeMotionState({...base,isSettling:true}).phase).toBe('settling');
  expect(resolveSnakeMotionState({...base,hasMoltNotice:true}).phase).toBe('molting');
});
