import { useSyncExternalStore } from 'react';

const motionQuery = '(prefers-reduced-motion: reduce)';
function prefersReducedMotion() {
  return typeof window !== 'undefined' && !!window.matchMedia?.(motionQuery).matches;
}
function subscribeMotionPreference(notify: () => void) {
  const query = window.matchMedia?.(motionQuery);
  if (!query) return () => {};
  if (query.addEventListener) {
    query.addEventListener('change', notify);
    return () => query.removeEventListener('change', notify);
  }
  query.addListener(notify);
  return () => query.removeListener(notify);
}

// Both panels resize on the same beat, before the snake starts its nod.
export function useStoryMotion(silentMode: boolean) {
  const reducedMotion = useSyncExternalStore(subscribeMotionPreference, prefersReducedMotion, () => true);
  const still = silentMode || reducedMotion;
  return {
    reducedMotion,
    still,
    panelTransition: { duration: still ? 0 : 0.26, ease: 'easeOut' as const },
  };
}
