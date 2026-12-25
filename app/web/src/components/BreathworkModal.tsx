import { useEffect, useRef, useState } from 'react';
import type { EmotionFruitType } from '../types/domain';
import type { buildBreathworkCalmEntry } from '../lib/breathwork';
import { QuietScene, type Scene, type SceneHandle } from './breathwork/QuietScene';
import { BoxBreathStage, BoxRhythm, type BoxHandle } from './breathwork/BoxBreathStage';
import { Relax478Stage, type RelaxHandle } from './breathwork/Relax478Stage';
import { MindfulStage } from './breathwork/MindfulStage';
import { Icon, PracticeControls } from './breathwork/PracticeControls';
import { PracticeSheet } from './breathwork/PracticeSheet';
import { useBreathworkSession } from './breathwork/useBreathworkSession';
import './breathwork.css';

export interface BreathworkModalProps {
  snakeName: string;
  activeSnakeFruit: EmotionFruitType;
  silentMode: boolean;
  greenhouseUnlocked?: boolean;
  onPracticeEnd?: (id: string) => Promise<'grew' | 'full' | 'failed' | 'duplicate'>;
  onRecordCalmEntry: (payload: ReturnType<typeof buildBreathworkCalmEntry>, practiceId: string) => Promise<boolean>;
  onClose: () => void;
}

export default function BreathworkModal(props: BreathworkModalProps) {
  const { snakeName, activeSnakeFruit, onClose } = props;
  const [scene, setScene] = useState<Scene>('afternoon');
  const dialog = useRef<HTMLDialogElement>(null);
  const art = useRef<SceneHandle>(null);
  const board = useRef<BoxHandle>(null);
  const guide = useRef<RelaxHandle>(null);
  const session = useBreathworkSession(props, (next, idle) => {
    art.current?.draw(next.elapsed, next.total, idle);
    board.current?.draw(next);
    guide.current?.draw(next);
  });
  const { stage, panel, setPanel, state, showBox, still, sound, pause } = session;
  const name = snakeName.trim() || '小蛇';

  useEffect(() => {
    const el = dialog.current;
    el?.showModal();
    return () => el?.close();
  }, []);

  // Only the controls for the current sheet are focusable.
  useEffect(() => {
    const target = dialog.current?.querySelector<HTMLElement>('[data-autofocus]');
    target?.focus({ preventScroll: true });
  }, [panel, stage]);

  const leave = () => panel ? setPanel(null) : onClose();
  return (
    <dialog ref={dialog} className="breathwork-dialog modal-surface" aria-label={`和${name}一起安静一会儿`}
      onCancel={event => { event.preventDefault(); leave(); }}>
      <div className="quiet-room" data-view={scene} data-step={stage} data-still={still} data-guided={state.guided} data-box={showBox}>
        <QuietScene ref={art} scene={scene} fruit={activeSnakeFruit} still={still} backgroundOnly={showBox}
          stage={stage} interactive={!still && !showBox && !panel && stage === 'choose'} />
        <div className="quiet-shade" />
        <header className="quiet-tools">
          <button className="quiet-round" type="button" aria-label="关闭呼吸练习" onClick={onClose}>
            <Icon name="back" />
          </button>
          {!panel && <button type="button" className="quiet-round" aria-label="场景、声音与动态"
            onClick={() => { if (stage === 'active') pause(); setPanel('settings'); }}>
            <Icon name={sound.rain || sound.chime ? 'sound' : 'tune'} />
          </button>}
        </header>
        {showBox && <BoxBreathStage ref={board} session={session} fruit={activeSnakeFruit} moon={scene === 'moon'} />}
        {!panel && <PracticeControls session={session} name={snakeName.trim()} onClose={onClose}>
          {showBox ? <BoxRhythm session={session} /> : stage === 'active' && (
            state.guided ? <Relax478Stage ref={guide} session={session} /> : <MindfulStage session={session} />
          )}
        </PracticeControls>}
        {(panel || (session.closing && !still)) && <PracticeSheet session={session} scene={scene} setScene={setScene} />}
      </div>
    </dialog>
  );
}
