import { BREATHWORK_MODES, formatPracticeClock, getPracticeSnapshot } from '../../lib/breathwork';
import { SCENES, type Scene } from './QuietScene';
import { Icon } from './PracticeControls';
import type { Session } from './useBreathworkSession';

export function PracticeSheet({ session, scene, setScene }: {
  session: Session;
  scene: Scene;
  setScene: (scene: Scene) => void;
}) {
  const { mode, stage, silentMode, greenhouseUnlocked, still, systemStill,
    sound, reduced, setReduced, begin, setPanel } = session;
  const panel = session.panel ?? session.closing;
  const closing = !session.panel;
  return (
    <section className="quiet-sheet" aria-label="练习选项" inert={closing} data-closing={closing}
      onTransitionEnd={event => {
        if (closing && event.target === event.currentTarget) session.setClosing(null);
      }}>
      <header>
        <h2>{panel === 'more' ? BREATHWORK_MODES[mode].title : '此刻的角落'}</h2>
        <button type="button" aria-label="收起选项" data-autofocus="" onClick={() => setPanel(null)}><Icon name="close" /></button>
      </header>
      {panel === 'more' && BREATHWORK_MODES[mode].presets.map(preset => {
        const option = mode === 'mindful' ? { minutes: preset / 60 } : { rounds: preset };
        return <button type="button" key={preset} className="quiet-choice" onClick={() => begin(option)}>
          {mode === 'mindful' ? `${preset / 60} 分钟` : `${preset} 轮`}
          <span>{mode === 'mindful' ? '开始' : formatPracticeClock(getPracticeSnapshot(mode, option, 0).remaining)}</span>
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
  );
}
