import { useImperativeHandle, useRef, type Ref } from 'react';
import { BREATHWORK_MODES, type getPracticeSnapshot } from '../../lib/breathwork';
import type { EmotionFruitType } from '../../types/domain';
import { paintBox, PIXEL_CANVAS_SIZE } from './paintBox';
import type { Session } from './useBreathworkSession';

export type BoxHandle = { draw: (state: ReturnType<typeof getPracticeSnapshot>) => void };

export function BoxBreathStage({ ref, session, fruit, moon }: {
  ref: Ref<BoxHandle>;
  session: Session;
  fruit: EmotionFruitType;
  moon: boolean;
}) {
  const { stage, state, still, panel } = session;
  const boxCanvas = useRef<HTMLCanvasElement>(null);
  useImperativeHandle(ref, () => ({
    draw: next => {
      if (boxCanvas.current) paintBox(boxCanvas.current, next, fruit, still || stage === 'choose', moon);
    },
  }), [fruit, moon, still, stage]);
  return (
    <div className="quiet-box" aria-hidden={panel ? true : undefined}>
      <div className="quiet-board">
        <canvas ref={boxCanvas} width={PIXEL_CANVAS_SIZE} height={PIXEL_CANVAS_SIZE} aria-hidden="true" />
        <div className="quiet-count">
          {stage === 'choose' ? <span>一圈 16 秒</span> : <>
            <span aria-live="polite">{state.label}</span>
            <span role="timer">{state.seconds} <small>秒</small></span>
          </>}
        </div>
      </div>
    </div>
  );
}

const boxSteps = ['吸', '屏', '呼', '停'];
export function BoxRhythm({ session }: { session: Session }) {
  const { stage, state } = session;
  return <>
    <ol className="quiet-steps" aria-label="盒子呼吸四拍节律">
      {BREATHWORK_MODES.box.phases.map((phase, i) =>
        <li key={phase.id} aria-current={stage !== 'choose' && state.phase === phase.id ? 'step' : undefined}>
          {boxSteps[i]} {phase.durationSec} 秒
        </li>)}
    </ol>
    {stage === 'active' && <p className="quiet-box-cue">{BREATHWORK_MODES.box.phases[state.phaseIndex].cue}</p>}
  </>;
}
