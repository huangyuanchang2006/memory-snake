import { useImperativeHandle, useRef, type Ref } from 'react';
import { BREATHWORK_MODES, type getPracticeSnapshot } from '../../lib/breathwork';
import type { Session } from './useBreathworkSession';

export type RelaxHandle = { draw: (state: ReturnType<typeof getPracticeSnapshot>) => void };

export function Relax478Stage({ ref, session }: { ref: Ref<RelaxHandle>; session: Session }) {
  const { state, still } = session;
  const guide = useRef<HTMLDivElement>(null);
  useImperativeHandle(ref, () => ({
    draw: next => {
      guide.current?.style.setProperty('--fill', String(still ? .5 : next.fullness));
      guide.current?.style.setProperty('--phase-progress', String(still ? 0 : next.phaseProgress));
    },
  }), [still]);

  return <div className="quiet-guide" ref={guide}>
    <div aria-live="polite">{state.label}</div>
    <span role="timer">{state.seconds} 秒</span>
    <div className="quiet-rhythm">
      {BREATHWORK_MODES.relax_478.phases.map((phase, index) =>
        <div key={phase.id} style={{ flex: phase.durationSec }}
          data-complete={index < state.phaseIndex} aria-current={index === state.phaseIndex ? 'step' : undefined}>
          {['吸', '屏', '呼'][index]} {phase.durationSec}s
        </div>)}
    </div>
  </div>;
}
