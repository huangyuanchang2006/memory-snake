import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useReducedMotion } from 'motion/react';
import {
  createFruitRipple,
  createHomeState,
  getTickRate,
  LEVELS,
  loadArcadePrefs,
  queueDirection,
  saveArcadePref,
  saveBestScore,
  SnakeAudioController,
  spawnSignalFruit,
  startLevelState,
  type Direction,
  type GameState,
  type MoodWeights,
  type PersistedArcadePrefs,
  type Point,
} from './engine';
import { nextStepDue, tryStep } from './timing';
import { ArcadeInput, keyAction } from './input';
import type { BoardFrame } from './board';
import type { SnakeThemePalette } from '../types/domain';

type Panel = 'settings' | 'levels' | null;
type Preferences = Omit<PersistedArcadePrefs, 'bestScore'>;
type FX = {
  previousSnake?: Point[];
  moveAt: number;
  eatAt?: number;
  crashAt?: number;
  pulses: { at: number; cell: Point }[];
  waves: { at: number; wave: ReturnType<typeof createFruitRipple> }[];
};
const initialEffects = (): FX => ({ moveAt: 0, pulses: [], waves: [] });
function readFlag(key: string, fallback: boolean) {
  try {
    return (localStorage.getItem('snake6230-' + key) ?? String(fallback)) === 'true';
  } catch {
    return fallback;
  }
}

export function useArcade(palette: SnakeThemePalette, moods: MoodWeights | undefined, exit?: () => void, demo = false) {
  const [prefs, setPrefs] = useState(() => loadArcadePrefs(demo));
  const { speedMultiplier: pace, boundaryMode: boundary, themeMode: theme } = prefs;
  const [endlessBest, setEndlessBest] = useState(() => {
    if (demo) return 0;
    try {
      const stored = Number(localStorage.getItem('snake6230-endless-best'));
      return Number.isSafeInteger(stored) && stored > 0 ? stored : 0;
    } catch {
      return 0;
    }
  });
  const [game, setGame] = useState(() => createHomeState(boundary));
  const live = useRef(game);
  const [panel, setPanel] = useState<Panel>(null);
  const [sound, setSound] = useState(() => !demo && readFlag('sound', true));
  const [haptic, setHaptic] = useState(() => !demo && readFlag('haptic', false));
  const [input] = useState(() => new ArcadeInput());
  const [audio] = useState(() => new SnakeAudioController(sound));
  const reducedMotion = useReducedMotion() ?? false;
  const fx = useRef<FX>(initialEffects());
  const [notice, setNotice] = useState('');
  const [showResult, setShowResult] = useState(false);
  const noticeTimer = useRef<number>(0);
  const graceUsed = useRef(false);
  const screen = useRef<HTMLDivElement>(null);
  const stepDue = useRef(Infinity);
  const pausedAt = useRef(0);
  const firstLevel = useRef(0);
  const bestAtStart = useRef(prefs.bestScore);
  const interval = getTickRate(game.levelIndex, pace);
  const keep = (s: GameState) => {
    live.current = s;
    setGame(s);
  };
  const weights = theme === 'molt' ? moods : undefined;
  const playing = game.phase === 'playing';

  function setFlag(key: 'sound' | 'haptic', value: boolean) {
    try {
      if (!demo) localStorage.setItem('snake6230-' + key, String(value));
    } catch {
      /* local settings are optional */
    }
    if (key === 'sound') {
      audio.setEnabled(value);
      setSound(value);
      if (value) audio.play('eat');
    } else {
      setHaptic(value);
      if (value) navigator.vibrate?.(12);
    }
  }

  function choose<K extends keyof Preferences>(key: K, value: PersistedArcadePrefs[K]) {
    setPrefs((p) => ({ ...p, [key]: value }));
    if (!demo) saveArcadePref(key, value);
    audio.play('turn');
  }

  function message(text: string) {
    window.clearTimeout(noticeTimer.current);
    setNotice(text);
    if (text) noticeTimer.current = window.setTimeout(() => setNotice(''), 930);
  }

  function record(score: number) {
    if (live.current.endless) {
      if (score > endlessBest) {
        setEndlessBest(score);
        try {
          if (!demo) localStorage.setItem('snake6230-endless-best', String(score));
        } catch {
          /* memory only */
        }
      }
    } else if (score > prefs.bestScore) {
      const best = demo ? score : saveBestScore(score);
      setPrefs((p) => ({ ...p, bestScore: Math.max(best, p.bestScore) }));
    }
  }

  function home() {
    record(live.current.score);
    input.cancel();
    setPanel(null);
    setShowResult(false);
    message('');
    fx.current = initialEffects();
    keep(createHomeState(boundary));
  }

  function start(index = 0, endless = false, carry = 0, dir?: Direction) {
    input.cancel();
    setPanel(null);
    setShowResult(false);
    message('');
    fx.current = initialEffects();
    if (carry === 0) firstLevel.current = index;
    bestAtStart.current = endless ? endlessBest : prefs.bestScore;
    const fresh = startLevelState(index, carry, boundary, Math.random, weights, endless);
    keep(dir ? queueDirection(fresh, dir) : fresh);
    // Give each new board a quiet beat to orient. A deliberate turn skips the hold.
    graceUsed.current = false;
    stepDue.current = performance.now() + (dir ? 85 : 650);
    audio.play('start');
  }

  function pause() {
    if (live.current.phase !== 'playing') return;
    input.cancel();
    pausedAt.current = performance.now();
    keep({ ...live.current, phase: 'paused' });
  }

  function resume() {
    if (live.current.phase !== 'paused') return;
    setPanel(null);
    stepDue.current = performance.now() + Math.max(310, interval);
    fx.current = initialEffects();
    keep({ ...live.current, phase: 'playing' });
    audio.unlock();
  }

  function open(next: Panel) {
    pause();
    input.cancel();
    setPanel(next);
  }

  function retry() {
    const s = live.current;
    start(s.levelIndex, s.endless, s.score - s.levelScore);
  }

  function turn(dir: Direction) {
    if (panel || live.current.phase === 'paused' || (final && showResult)) {
      const buttons = [...(screen.current?.querySelectorAll('button') ?? [])];
      if (!buttons.length) return;
      const current = screen.current?.querySelector<HTMLButtonElement>('button:focus') ?? buttons[0];
      const center = (b: HTMLButtonElement) => {
        const rect = b.getBoundingClientRect();
        return { x: rect.x + rect.width / 2, y: rect.y + rect.height / 2 };
      };
      const from = center(current);
      const distance = (b: HTMLButtonElement) => {
        const to = center(b),
          x = to.x - from.x,
          y = to.y - from.y;
        const along = x * dir.x + y * dir.y;
        if (along < 2) return Infinity;
        return along + Math.abs(y * dir.x - x * dir.y) * 0.5;
      };
      const closest = buttons.sort((a, b) => distance(a) - distance(b))[0];
      (Number.isFinite(distance(closest)) ? closest : current).focus();
      return;
    }
    const s = live.current;
    if (s.phase === 'home') return start(0, false, 0, dir);
    if (s.phase !== 'playing') return;
    const next = queueDirection(s, dir);
    if (next === s) return;
    keep(next);
    if (stepDue.current - performance.now() > interval) stepDue.current = performance.now() + 80;
    audio.play('turn');
    if (haptic) navigator.vibrate?.(7);
  }

  function advance(now: number) {
    const s = live.current;
    if (s.phase !== 'playing' || now < stepDue.current) return;
    // One logical step at most per frame. A long stall must not play unseen turns.
    const result = tryStep(s, boundary, bestAtStart.current, graceUsed.current, weights);
    if (!result) {
      graceUsed.current = true;
      stepDue.current = now + Math.min(82, interval * 0.6);
      return;
    }
    graceUsed.current = false;
    stepDue.current = nextStepDue(stepDue.current, now, interval);
    const { state, events } = result;
    let next = state;
    const f = fx.current;
    f.moveAt = now;
    f.previousSnake = next.snake === s.snake ? undefined : s.snake;
    f.pulses = f.pulses.filter((p) => now - p.at < 380);
    f.waves = f.waves.filter((w) => now - w.at < w.wave.durationMs);
    for (const e of events) {
      switch (e.type) {
        case 'tone':
          audio.play(e.kind, e.fruitType);
          if (haptic && e.kind === 'over') navigator.vibrate?.(45);
          if (haptic && (e.kind === 'eat' || e.kind === 'signal')) navigator.vibrate?.(16);
          break;
        case 'toast':
          message(e.message);
          break;
        case 'particles':
          f.pulses.push({ at: now, cell: e.cell });
          break;
        case 'ripple':
          f.eatAt = now;
          f.waves.push({ at: now, wave: createFruitRipple(e.cell, e.fruitType, e.isSignal) });
          break;
        case 'spawn_signal':
          next = spawnSignalFruit(next, Math.random, boundary);
          break;
        case 'portal':
          f.pulses.push({ at: now, cell: e.from }, { at: now, cell: e.to });
          audio.play('portal');
          message('穿过隧道 · 方向不变');
          break;
        case 'open_gates':
          f.pulses.push(...e.cells.map((cell) => ({ at: now, cell })));
          audio.play('open');
          message('+10 · 花门开了');
          break;
        case 'game_over':
          if (e.reason !== 'STEPS') f.crashAt = now;
          break;
      }
    }
    if (next.score > s.score) record(next.score);
    if (next.phase !== 'playing') {
      input.cancel();
    }
    keep(next);
  }

  const final = ['levelTransition', 'over', 'complete'].includes(game.phase);
  useEffect(() => {
    if (!final) return;
    const id = window.setTimeout(() => setShowResult(true), reducedMotion ? 0 : 385);
    return () => window.clearTimeout(id);
  }, [final, reducedMotion]);

  function primary() {
    if (panel) return open(null);
    const s = live.current;
    switch (s.phase) {
      case 'playing':
        pause();
        break;
      case 'paused':
        resume();
        break;
      case 'levelTransition':
        start(s.levelIndex + 1, false, s.score);
        break;
      case 'over':
        retry();
        break;
      default:
        start(0, s.endless);
    }
  }
  function confirm() {
    const selected = screen.current?.querySelector<HTMLButtonElement>('button:focus');
    if (selected) return selected.click();
    if (panel === 'levels') return start();
    primary();
  }
  function secondary() {
    if (panel) return open(null);
    if (game.phase === 'home') return open('levels');
    if (playing || game.phase === 'paused') return open('settings');
    home();
  }

  const tick = useRef(advance);
  useLayoutEffect(() => {
    tick.current = advance;
  });
  useEffect(() => {
    if (!playing) return;
    let id = 0;
    function frame(now: number) {
      tick.current(now);
      id = requestAnimationFrame(frame);
    }
    id = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(id);
  }, [playing]);

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      const key = keyAction(e);
      if (!key) return;

      e.preventDefault();
      if (key === 'escape') {
        if (panel) open(null);
        else if (playing || game.phase === 'paused') primary();
        else if (game.phase === 'home') exit?.();
        else home();
      } else if (key === 'confirm') confirm();
      else turn(key);
    }
    function hide() {
      if (document.hidden) pause();
    }
    document.addEventListener('keydown', onKey);
    document.addEventListener('visibilitychange', hide);
    window.addEventListener('pagehide', pause);
    return () => {
      document.removeEventListener('keydown', onKey);
      document.removeEventListener('visibilitychange', hide);
      window.removeEventListener('pagehide', pause);
    };
  });
  useEffect(
    () => () => {
      window.clearTimeout(noticeTimer.current);
      audio.dispose();
      input.cancel();
    },
    [audio, input],
  );

  function frame(time: number): BoardFrame {
    const now = game.phase === 'paused' ? pausedAt.current : time;
    const f = fx.current;
    return {
      style: theme === 'classic' ? 'lcd' : theme,
      solid: boundary === 'solid',
      palette,
      reducedMotion,
      nowMs: reducedMotion ? 0 : now,
      previousSnake: f.previousSnake,
      progress: Math.min(1, Math.max(0, (now - f.moveAt) / Math.min(145, interval * 0.65))),
      eatMs: f.eatAt === undefined ? undefined : now - f.eatAt,
      crashMs: f.crashAt === undefined ? undefined : now - f.crashAt,
      waves: f.waves.map(({ at, wave }) => ({ ...wave, elapsedMs: Math.max(0, now - at) })),
      flashes: f.pulses.map(({ at, cell }) => ({ cell, age: Math.max(0, now - at) })),
    };
  }

  const info = (boundary === 'solid' ? '实墙' : '穿墙') + ' · ' + pace + '×';
  const status =
    final && game.phase !== 'over' && !game.endless
      ? '本关 ' +
        (LEVELS[game.levelIndex].steps - game.stepsLeft) +
        ' 步 · 星果 ' +
        (game.levelScore - game.applesOnLevel * 10) / 25 +
        ' 颗'
      : game.signalFruit
        ? '星果 +25 · 还剩 ' +
          Math.min(game.signalMovesLeft, game.endless ? Infinity : game.stepsLeft) +
          ' 步'
        : notice ||
          (!game.endless && !game.applesOnLevel
            ? LEVELS[game.levelIndex].hint
            : game.endless
              ? '无尽最高 ' + Math.max(game.score, endlessBest) + '  ·  ' + info
              : info + '  ·  滑动或按方向键');
  return {
    game,
    prefs,
    endlessBest,
    firstLevel: firstLevel.current,
    playing,
    panel,
    sound,
    haptic,
    showResult,
    final,
    frame,
    info,
    status,
    input,
    turn,
    start,
    home,
    primary,
    confirm,
    secondary,
    retry,
    resume,
    open,
    choose,
    setFlag,
    screen,
  };
}
export type Arcade = ReturnType<typeof useArcade>;
