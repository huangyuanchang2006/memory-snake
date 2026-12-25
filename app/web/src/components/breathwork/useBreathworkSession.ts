import { useCallback, useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from 'react';
import { eventId } from '../../lib/eventId';
import { buildBreathworkCalmEntry, getPracticeSnapshot, type BreathworkModeId, type PracticeLength } from '../../lib/breathwork';
import type { BreathworkModalProps } from '../BreathworkModal';
import type { Stage } from './restSprite';
import { usePracticeSound } from './usePracticeSound';

const reduceQuery = '(prefers-reduced-motion: reduce)';
function listenToMotion(change: () => void) {
  const media = window.matchMedia(reduceQuery);
  media.addEventListener('change', change);
  return () => media.removeEventListener('change', change);
}
type Panel = 'more' | 'settings' | null;

type Snapshot = ReturnType<typeof getPracticeSnapshot>;
type Draw = (state: Snapshot, idle: number) => void;

export function useBreathworkSession({ silentMode, greenhouseUnlocked = false, onPracticeEnd,
  onRecordCalmEntry }: BreathworkModalProps, draw: Draw) {
  const [stage, setStage] = useState<Stage>('choose');
  const [panel, setPanel] = useState<Panel>(null);
  const [closing, setClosing] = useState<Panel>(null);
  const [mode, setMode] = useState<BreathworkModeId>('mindful');
  const [length, setLength] = useState<PracticeLength>({ minutes: 1 });
  const [elapsed, setElapsed] = useState(0);
  const [freeAt, setFreeAt] = useState<number | null>(null);
  const [recorded, setRecorded] = useState(false);
  const [reduced, setReduced] = useState(false);
  const systemStill = useSyncExternalStore(listenToMotion, () => window.matchMedia(reduceQuery).matches, () => false);
  const still = silentMode || systemStill || reduced;
  function changePanel(next: Panel) {
    setClosing(next || still ? null : panel);
    setPanel(next);
  }

  const sound = usePracticeSound(silentMode, greenhouseUnlocked, stage === 'paused');
  const { play, pauseSound, finishSound } = sound;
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

  const paint = useRef(draw);
  useLayoutEffect(() => {
    paint.current = draw;
    if (stage === 'active' && !still && state.elapsed > 0) return;
    draw(state, waitingMs.current);
  });

  useEffect(() => {
    if (still || showBox || (stage !== 'choose' && stage !== 'end')) return;
    const since = performance.now() - waitingMs.current;
    const timer = window.setInterval(() => {
      if (document.hidden) return;
      waitingMs.current = performance.now() - since;
      paint.current(state, waitingMs.current);
      if (stage === 'end' && waitingMs.current >= 1050) window.clearInterval(timer);
    }, 60);
    return () => window.clearInterval(timer);
  }, [stage, still, showBox, mode, length, elapsed, freeAt]);

  const pause = useCallback(() => {
    const now = getPracticeSnapshot(mode, length, performance.now() - startAt.current, freeAt);
    setElapsed(now.elapsed);
    setStage(now.done ? 'end' : 'paused');
    pauseSound();
    if (now.done) finishSound();
  }, [mode, length, freeAt, pauseSound, finishSound]);

  useEffect(() => {
    if (stage !== 'active') return;
    let frame = 0;
    let lastDraw = -Infinity;
    let shownSecond = -1;
    let lastPhase = getPracticeSnapshot(mode, length, performance.now() - startAt.current, freeAt).phase;
    function tick(now: number) {
      const next = getPracticeSnapshot(mode, length, now - startAt.current, freeAt);
      if (!still && (now - lastDraw >= 1000 / 30 - 1 || next.done)) {
        paint.current(next, 0);
        lastDraw = now;
      }
      if (shownSecond !== next.remaining || next.phase !== lastPhase || next.done) {
        shownSecond = next.remaining;
        setElapsed(next.elapsed);
      }
      if (next.done) {
        setStage('end');
        finishSound();
        play(undefined, true);
        return;
      }
      if (next.phase !== lastPhase) play(next.phase);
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
  }, [finishSound, freeAt, length, mode, pause, play, stage, still]);

  function begin(next: PracticeLength) {
    practice.current = eventId();
    setGrowth('');
    waitingMs.current = 0;
    saved.current = false;
    setRecorded(false);
    changePanel(null);
    setFreeAt(null);
    setLength(next);
    setElapsed(0);
    startAt.current = performance.now();
    setStage('active');
    sound.resumeSound();
    play(getPracticeSnapshot(mode, next, 0).phase);
  }

  function resume() {
    startAt.current = performance.now() - elapsed;
    setStage('active');
    sound.resumeSound();
  }

  function goFree() {
    const at = performance.now() - startAt.current;
    setFreeAt(at);
    setElapsed(at);
  }

  function reset() {
    finishSound();
    setStage('choose');
    setElapsed(0);
    setFreeAt(null);
  }

  function end() {
    finishSound();
    setStage('end');
  }

  async function record() {
    if (saved.current || recorded) return;
    saved.current = true;
    try {
      setRecorded(await onRecordCalmEntry(
        buildBreathworkCalmEntry(mode, state.elapsed / 1000, !state.done, freeAt !== null), practice.current,
      ));
    } finally {
      saved.current = false;
    }
  }

  return { stage, mode, setMode, panel, setPanel: changePanel, closing, setClosing, state, showBox, recorded, growth, sound,
    silentMode, greenhouseUnlocked, still, systemStill, reduced, setReduced, begin, pause, resume,
    goFree, reset, end, record };
}

export type Session = ReturnType<typeof useBreathworkSession>;
