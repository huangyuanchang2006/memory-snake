import type { ReactNode } from 'react';
import { formatPracticeClock } from '../../lib/breathwork';
import type { Session } from './useBreathworkSession';

const modes = [
  { id: 'mindful', title: '自然呼吸', detail: '正念静坐' },
  { id: 'box', title: '盒子呼吸', detail: '4-4-4-4' },
  { id: 'relax_478', title: '放松呼吸', detail: '4-7-8' },
] as const;
const paths = {
  back: 'M15 5 8 12l7 7',
  tune: 'M3 7h4m4 0h10M3 17h10m4 0h4M7 7a2 2 0 1 0 4 0 2 2 0 1 0-4 0m6 10a2 2 0 1 0 4 0 2 2 0 1 0-4 0',
  close: 'm6 6 12 12M18 6 6 18', pause: 'M9 6v12m6-12v12',
  sound: 'M9 18V6l10-2v12M9 18a3 2 0 1 1-6 0 3 2 0 1 1 6 0m10-2a3 2 0 1 1-6 0 3 2 0 1 1 6 0',
};
export function Icon({ name }: { name: keyof typeof paths }) {
  return <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor"
    strokeWidth={name === 'pause' ? 2.8 : 1.7} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d={paths[name]} />
  </svg>;
}

interface Props {
  session: Session;
  name: string;
  onClose: () => void;
  children: ReactNode;
}

export function PracticeControls({ session, name, onClose, children }: Props) {
  const { stage, mode, state, showBox, recorded, growth, pause, resume, reset, end,
    record, setMode, begin, setPanel, goFree } = session;
  return (
    <section className="quiet-controls" key={stage}>
      {children}
      {stage === 'choose' && <>
        {!showBox && <h2>{name && [...name].length <= 6 ? `和${name}待一会儿` : '一起待一会儿'}</h2>}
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
        <div className="quiet-actions" data-mindful={mode === 'mindful'}>
          <button type="button" className="quiet-pause" data-autofocus="" aria-label="暂停" onClick={pause}>
            <Icon name="pause" />
          </button>
          {state.guided && <button type="button" onClick={goFree}>改为自然呼吸</button>}
        </div>
      </>}
      {stage === 'paused' && <>
        <p role="status">已暂停 · {formatPracticeClock(state.remaining)}</p>
        <button type="button" className="quiet-main" data-autofocus="" onClick={resume}>继续</button>
        <div className="quiet-pair">
          <button type="button" onClick={reset}>重新选择</button>
          <button type="button" onClick={end}>到这里就好</button>
        </div>
      </>}
      {stage === 'end' && <>
        <h2 role="status">{state.done ? '再坐一会儿也好' : '今天就到这里'}</h2>
        {growth && <small role="status">{growth}</small>}
        <button type="button" className="quiet-main" data-autofocus="" onClick={onClose}>回去</button>
        {recorded ? <p className="quiet-link" role="status">已存入日记</p> :
          <button type="button" className="quiet-link" onClick={record}>把这次练习存入日记</button>}
        <small>{recorded ? '可在纪念册查看、删除或导出' : '选择保存后，日记会记下日期、方式和时长。'}</small>
      </>}
    </section>
  );
}
