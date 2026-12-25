import type { Session } from './useBreathworkSession';

export function MindfulStage({ session }: { session: Session }) {
  const { mode, state, silentMode } = session;
  if (silentMode || state.elapsed - state.guideEnd >= 4800) return null;
  return <p className="quiet-intro" role="status">
    {mode === 'mindful' ? '按自己的节奏呼吸' : '回到自然呼吸'}
  </p>;
}
