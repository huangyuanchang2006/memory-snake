import { eventId } from '../lib/eventId';
import { useCallback, useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from 'react';
import type { EmotionFruitType } from '../types/domain';
import {
  BREATHWORK_MODES, buildBreathworkCalmEntry, getPracticeSnapshot,
  type BreathworkModeId, type PracticeLength,
} from '../lib/breathwork';
import { QuietScene, SCENES, type Scene, type SceneHandle } from './breathwork/QuietScene';
import { paintBox, PIXEL_CANVAS_SIZE } from './breathwork/paintBox';
import { usePracticeSound } from './breathwork/usePracticeSound';
import './breathwork.css';

interface BreathworkModalProps {
  snakeName: string;
  activeSnakeFruit: EmotionFruitType;
  silentMode: boolean;
  greenhouseUnlocked?: boolean;
  onPracticeEnd?: (id: string) => Promise<'grew' | 'full' | 'failed' | 'duplicate'>;
  onRecordCalmEntry: (payload: ReturnType<typeof buildBreathworkCalmEntry>, practiceId: string) => Promise<boolean>;
  onClose: () => void;
}

const modes = [
  { id: 'mindful', title: '自然呼吸', detail: '正念静坐' },
  { id: 'box', title: '盒子呼吸', detail: '4-4-4-4' },
  { id: 'relax_478', title: '放松呼吸', detail: '4-7-8' },
] as const;
const boxSteps = ['吸', '屏', '呼', '停'];
const reduceQuery = '(prefers-reduced-motion: reduce)';
function listenToMotion(change: () => void) {
  const media = window.matchMedia(reduceQuery);
  media.addEventListener('change', change);
  return () => media.removeEventListener('change', change);
}
function clock(seconds: number) {
  return [Math.floor(seconds / 60), seconds % 60].map(n => String(n).padStart(2, '0')).join(':');
}
type Panel = 'more' | 'settings' | null;
type Stage = 'choose' | 'active' | 'paused' | 'end';
const paths = {
  back: 'M15 5 8 12l7 7',
  tune: 'M3 7h4m4 0h10M3 17h10m4 0h4M7 7a2 2 0 1 0 4 0 2 2 0 1 0-4 0m6 10a2 2 0 1 0 4 0 2 2 0 1 0-4 0',
  close: 'm6 6 12 12M18 6 6 18', pause: 'M9 6v12m6-12v12',
  sound: 'M9 18V6l10-2v12M9 18a3 2 0 1 1-6 0 3 2 0 1 1 6 0m10-2a3 2 0 1 1-6 0 3 2 0 1 1 6 0',
};
function Icon({ name }: { name: keyof typeof paths }) {
  return <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor"
    strokeWidth={name === 'pause' ? 2.8 : 1.7} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d={paths[name]} />
  </svg>;
}

export default function BreathworkModal({
  snakeName, activeSnakeFruit, silentMode, greenhouseUnlocked = false, onPracticeEnd, onRecordCalmEntry, onClose,
}: BreathworkModalProps) {
  const [scene, setScene] = useState<Scene>('afternoon');
  const [stage, setStage] = useState<Stage>('choose');
  const [panel, setPanel] = useState<Panel>(null);
  const [mode, setMode] = useState<BreathworkModeId>('mindful');
  const [length, setLength] = useState<PracticeLength>({ minutes: 1 });
  const [elapsed, setElapsed] = useState(0);
  const [freeAt, setFreeAt] = useState<number | null>(null);
  const [recorded, setRecorded] = useState(false);
  const [reduced, setReduced] = useState(false);
  const systemStill = useSyncExternalStore(listenToMotion, () => window.matchMedia(reduceQuery).matches, () => false);
  const still = silentMode || systemStill || reduced;
  const sound = usePracticeSound(silentMode, greenhouseUnlocked, stage === 'paused');
  const { play, pauseSound, finishSound } = sound;
  const dialog = useRef<HTMLDialogElement>(null);
  const art = useRef<SceneHandle>(null);
  const boxCanvas = useRef<HTMLCanvasElement>(null);
  const cue = useRef<HTMLDivElement>(null);
  const startAt = useRef(0);
  const saved = useRef(false);
  const practice = useRef('');
  const settled = useRef('');
  const [growth, setGrowth] = useState('');
  // A voluntary end after a short pause counts too. Closing the dialog skips settlement.
  useEffect(() => {
    if (stage !== 'end' || !onPracticeEnd || elapsed < 5000 || settled.current === practice.current) return;
    const id = practice.current;
    settled.current = id;
    void onPracticeEnd(id).then(result => {
      if (id === practice.current && result === 'grew') setGrowth('屋顶的树上熟了一颗青苹果。');
    });
  }, [stage, elapsed, onPracticeEnd]);
  const waitingMs = useRef(0);
  const state = getPracticeSnapshot(mode, length, elapsed, freeAt);
  const showBox = state.boxLapProgress !== null && stage !== 'end';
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

  useLayoutEffect(() => {
    if (stage === 'active' && !still) return;
    if (boxCanvas.current) paintBox(boxCanvas.current, state, activeSnakeFruit, still);
    else art.current?.draw(elapsed, state.total, waitingMs.current);
  }, [elapsed, stage, scene, mode, state.total, still, activeSnakeFruit, showBox]);

  // Let the creature look around even if the player never starts a timer.
  // Carry this offset into the first breath without restarting the pose.
  useEffect(() => {
    if (stage !== 'choose' || still || showBox) return;
    const since = performance.now() - waitingMs.current;
    const timer = window.setInterval(() => {
      if (document.hidden) return;
      waitingMs.current = performance.now() - since;
      art.current?.draw(0, 60000, waitingMs.current);
    }, 60);
    return () => window.clearInterval(timer);
  }, [stage, still, showBox]);

  const pause = useCallback(() => {
    const now = getPracticeSnapshot(mode, length, performance.now() - startAt.current);
    setElapsed(now.elapsed);
    setStage(now.done ? 'end' : 'paused');
    pauseSound();
  }, [mode, length, pauseSound]);

  useEffect(() => {
    if (stage !== 'active') return;
    let frame = 0;
    let lastDraw = -Infinity;
    let shownSecond = -1;
    let lastPhase = getPracticeSnapshot(mode, length, performance.now() - startAt.current, freeAt).phase;
    function tick(now: number) {
      const next = getPracticeSnapshot(mode, length, now - startAt.current, freeAt);
      if (!still && (now - lastDraw >= 1000 / 30 - 1 || next.done)) {
        if (boxCanvas.current) paintBox(boxCanvas.current, next, activeSnakeFruit, false);
        else art.current?.draw(next.elapsed, next.total, waitingMs.current);
        cue.current?.style.setProperty('--fill', String(0.2 + 0.8 * next.fullness));
        lastDraw = now;
      }
      if (shownSecond !== next.remaining || next.done) {
        shownSecond = next.remaining;
        setElapsed(next.elapsed);
      }
      if (next.done) {
        setStage('end');
        finishSound();
        play();
        return;
      }
      if (next.phase !== lastPhase) play();
      lastPhase = next.phase;
      frame = requestAnimationFrame(tick);
    }
    const hide = () => { if (document.hidden) pause(); };
    document.addEventListener('visibilitychange', hide);
    frame = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(frame);
      document.removeEventListener('visibilitychange', hide);
    };
  }, [activeSnakeFruit, finishSound, freeAt, length, mode, pause, play, stage, still]);

  function begin(next: PracticeLength) {
    practice.current = eventId();
    setGrowth('');
    setPanel(null);
    setFreeAt(null);
    setLength(next);
    setElapsed(0);
    startAt.current = performance.now();
    setStage('active');
    sound.resumeSound();
  }
  async function record() {
    if (saved.current) return;
    saved.current = true;
    const ok = await onRecordCalmEntry(buildBreathworkCalmEntry(mode, state.elapsed / 1000, snakeName, !state.done, freeAt !== null), practice.current);
    saved.current = ok;
    setRecorded(ok);
  }
  const leave = () => panel ? setPanel(null) : onClose();
  const showIntro = !silentMode && state.elapsed - state.guideEnd < 5000;
  return (
    <dialog ref={dialog} className="breathwork-dialog modal-surface" aria-label={`和${name}一起安静一会儿`}
      onCancel={event => { event.preventDefault(); leave(); }}>
      <div className="quiet-room" data-view={scene} data-step={stage} data-still={still} data-guided={state.guided} data-box={showBox}>
        <QuietScene ref={art} scene={scene} fruit={activeSnakeFruit} still={still} backgroundOnly={showBox} />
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
        {showBox && <div className="quiet-box" aria-hidden={panel ? true : undefined}>
          <div className="quiet-board">
            <canvas ref={boxCanvas} width={PIXEL_CANVAS_SIZE} height={PIXEL_CANVAS_SIZE} aria-hidden="true" />
            <div className="quiet-count">
              {stage === 'choose' ? <span>一圈 16 秒</span> : <>
                <span aria-live="polite">{state.label}</span>
                <span role="timer">{state.seconds} <small>秒</small></span>
              </>}
            </div>
          </div>
        </div>}
        {!panel && (
          <section className="quiet-controls">
            {showBox && <ol className="quiet-steps" aria-label="盒子呼吸四拍节律">
              {BREATHWORK_MODES.box.phases.map((phase, i) =>
                <li key={phase.id} aria-current={stage !== 'choose' && state.phase === phase.id ? 'step' : undefined}>
                  {boxSteps[i]} {phase.durationSec} 秒
                </li>)}
            </ol>}
            {stage === 'choose' && <>
              {!showBox && <h2>{snakeName.trim() && [...name].length <= 6 ? `和${name}待一会儿` : '一起待一会儿'}</h2>}
              <div className="quiet-modes" role="group" aria-label="呼吸方式">
                {modes.map(({ id, title, detail }) => (
                  <button type="button" key={id} aria-pressed={mode === id} data-autofocus={mode === id ? '' : undefined}
                    aria-label={`${title} · ${detail}`} onClick={() => setMode(id)}>
                    {title}<span>{detail}</span>
                  </button>
                ))}
              </div>
              <div className="quiet-start" role="group" aria-label="选择时长，直接开始">
                {[1,2,3].map(minutes => <button key={minutes} type="button"
                  onClick={() => begin({ minutes })}>{minutes} 分钟</button>)}
              </div>
              <button type="button" className="quiet-link" onClick={() => setPanel('more')}>
                {mode === 'mindful' ? '更多时长' : '按轮数练习'}
              </button>
            </>}
            {stage === 'active' && <>
              {showBox ? <p className="quiet-box-cue">{BREATHWORK_MODES.box.phases[state.phaseIndex].cue}</p>
                : state.guided ? <div className="quiet-guide">
                <div aria-live="polite">{state.label}</div>
                <span role="timer">{state.seconds} 秒</span>
                {!still && <div ref={cue} className="quiet-breath" aria-hidden="true" />}
              </div> : showIntro && <p className="quiet-intro" role="status">
                {mode === 'mindful' ? '按自己的节奏呼吸就好' : '回到自然呼吸'}
              </p>}
              <div className="quiet-actions">
                <button type="button" className="quiet-pause" data-autofocus="" aria-label="暂停" onClick={pause}>
                  <Icon name="pause" />
                </button>
                {state.guided && <button type="button" onClick={() => {
                  const at = performance.now() - startAt.current;
                  setFreeAt(at);
                  setElapsed(at);
                }}>改为自然呼吸</button>}
              </div>
            </>}
            {stage === 'paused' && <>
              <p role="status">已暂停 · {clock(state.remaining)}</p>
              <button type="button" className="quiet-main" data-autofocus="" onClick={() => {
                startAt.current = performance.now() - elapsed;
                setStage('active');
                sound.resumeSound();
              }}>继续</button>
              <div className="quiet-pair">
                <button type="button" onClick={() => { finishSound(); setStage('choose'); setElapsed(0); setFreeAt(null); }}>重新选择</button>
                <button type="button" onClick={() => { finishSound(); setStage('end'); }}>到这里就好</button>
              </div>
            </>}
            {stage === 'end' && <>
              <h2 role="status">{state.done ? '再坐一会儿也好' : '今天就到这里'}</h2>
              {growth && <small role="status">{growth}</small>}
              <button type="button" className="quiet-main" data-autofocus="" onClick={onClose}>回去</button>
              {recorded ? <p className="quiet-link" role="status">已存入日记</p> :
                <button type="button" className="quiet-link" onClick={record}>把这次练习存入日记</button>}
              <small>{recorded ? '可在纪念册查看、删除或导出' : '直接回去不会写日记。保存仅记录日期、方式和时长。'}</small>
            </>}
          </section>
        )}
        {panel && (
          <section className="quiet-sheet" aria-label="练习选项">
            <header>
              <h2>{panel === 'more' ? BREATHWORK_MODES[mode].title : '此刻的角落'}</h2>
              <button type="button" aria-label="收起选项" data-autofocus="" onClick={leave}><Icon name="close" /></button>
            </header>
            {panel === 'more' && BREATHWORK_MODES[mode].presets.map(preset => {
              const option = mode === 'mindful' ? { minutes: preset / 60 } : { rounds: preset };
              return <button type="button" key={preset} className="quiet-choice" onClick={() => begin(option)}>
                {mode === 'mindful' ? `${preset / 60} 分钟` : `${preset} 轮`}
                <span>{mode === 'mindful' ? '开始' : clock(getPracticeSnapshot(mode, option, 0).remaining)}</span>
              </button>;
            })}
            {panel === 'settings' && <>
              <div className="quiet-scenes" role="group" aria-label="选择角落">
                {(Object.keys(SCENES) as Scene[]).map(id => <button type="button" key={id}
                  aria-pressed={id === scene} onClick={() => setScene(id)}>{SCENES[id]}</button>)}
              </div>
              <button type="button" className="quiet-choice" aria-pressed={still} disabled={silentMode || systemStill}
                onClick={() => setReduced(!reduced)}>减少动态<span>{systemStill ? '跟随系统' : still ? '开' : '关'}</span></button>
              <button type="button" className="quiet-choice" aria-pressed={sound.chime} disabled={silentMode}
                onClick={sound.toggleChime}>提示音<span>{sound.chime ? '开' : '关'}</span></button>
              {greenhouseUnlocked && <button type="button" className="quiet-choice" aria-pressed={sound.rain}
                disabled={silentMode} onClick={sound.toggleRain}>伴雨声<span>{sound.rain ? (stage === 'paused' ? '继续时开启' : '开') : '关'}</span></button>}
              {silentMode ? <p>静默模式下，声音和动态已关闭。</p> : sound.unavailable && <p role="status">声音暂不可用</p>}
            </>}
          </section>
        )}
      </div>
    </dialog>
  );
}
