import { useCallback, useEffect, useRef, useState } from 'react';
import type { CSSProperties, PointerEvent as ReactPointerEvent } from 'react';
import { motion } from 'motion/react';
import type { SnakeThemePalette } from '../types/domain';
import { CLASSIC_SNAKE_PALETTE } from './palettes';
import {
  BOUNDARY_OPTIONS,
  LEVELS,
  PACE_OPTIONS,
  SIGNAL_DURATION_MS,
  SnakeAudioController,
  TOTAL_LEVELS,
  clearSignalFruit,
  createHomeState,
  getTickRate,
  loadArcadePrefs,
  padScore,
  queueDirection,
  renderSnakeBoard,
  saveArcadePref,
  saveBestScore,
  spawnSignalFruit,
  startLevelState,
  stepGame,
  tickClock,
  type BoundaryMode,
  type Direction,
  type GameEvent,
  type GameState,
  type SpeedMultiplier,
} from './engine';
import './cabinet.css';

export interface NokiaSnakeCabinetProps {
  activeMoltPalette: SnakeThemePalette;
  onExit: () => void;
}

const CANVAS_SIZE = 320;
const SWIPE_THRESHOLD_PX = 24;
const SPEEDS: SpeedMultiplier[] = [0.75, 1, 1.5, 2];
const BOUNDARIES: BoundaryMode[] = ['solid', 'wrap'];

export function NokiaSnakeCabinet({ activeMoltPalette, onExit }: NokiaSnakeCabinetProps) {
  const initialPrefs = useRef(loadArcadePrefs()).current;

  const [bestScore, setBestScore] = useState<number>(initialPrefs.bestScore);
  const [speedMultiplier, setSpeedMultiplier] = useState<SpeedMultiplier>(initialPrefs.speedMultiplier);
  const [boundaryMode, setBoundaryMode] = useState<BoundaryMode>(initialPrefs.boundaryMode);
  const [useMoltPalette, setUseMoltPalette] = useState<boolean>(initialPrefs.useMoltPalette);
  const [soundEnabled, setSoundEnabled] = useState<boolean>(true);
  const [toast, setToast] = useState<string | null>(null);
  const [gameState, setGameState] = useState<GameState>(() => createHomeState(initialPrefs.boundaryMode));

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const audioRef = useRef<SnakeAudioController | null>(null);
  const tickTimerRef = useRef<number | null>(null);
  const clockTimerRef = useRef<number | null>(null);
  const signalTimerRef = useRef<number | null>(null);
  const toastTimerRef = useRef<number | null>(null);
  const swipeOriginRef = useRef<{ x: number; y: number } | null>(null);

  const stateRef = useRef(gameState);
  stateRef.current = gameState;

  const bestScoreRef = useRef(bestScore);
  bestScoreRef.current = bestScore;

  const speedRef = useRef(speedMultiplier);
  speedRef.current = speedMultiplier;

  const boundaryRef = useRef(boundaryMode);
  boundaryRef.current = boundaryMode;

  const activePalette = useMoltPalette ? activeMoltPalette : CLASSIC_SNAKE_PALETTE;

  if (!audioRef.current) {
    audioRef.current = new SnakeAudioController(true);
  }

  const clearTick = useCallback(() => {
    if (tickTimerRef.current !== null) {
      window.clearInterval(tickTimerRef.current);
      tickTimerRef.current = null;
    }
  }, []);

  const clearClock = useCallback(() => {
    if (clockTimerRef.current !== null) {
      window.clearInterval(clockTimerRef.current);
      clockTimerRef.current = null;
    }
  }, []);

  const clearSignalTimer = useCallback(() => {
    if (signalTimerRef.current !== null) {
      window.clearTimeout(signalTimerRef.current);
      signalTimerRef.current = null;
    }
  }, []);

  const clearToastTimer = useCallback(() => {
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
      toastTimerRef.current = null;
    }
  }, []);

  const stopAllLoops = useCallback(() => {
    clearTick();
    clearClock();
    clearSignalTimer();
  }, [clearClock, clearSignalTimer, clearTick]);

  const showToast = useCallback(
    (message: string) => {
      setToast(message);
      clearToastTimer();
      toastTimerRef.current = window.setTimeout(() => {
        setToast(null);
        toastTimerRef.current = null;
      }, 1150);
    },
    [clearToastTimer],
  );

  const syncBest = useCallback((score: number) => {
    if (score > bestScoreRef.current) {
      const saved = saveBestScore(score);
      bestScoreRef.current = saved;
      setBestScore(saved);
    }
  }, []);

  const scheduleSignalFruit = useCallback(() => {
    clearSignalTimer();
    const withSignal = spawnSignalFruit(stateRef.current);
    stateRef.current = withSignal;
    setGameState(withSignal);
    signalTimerRef.current = window.setTimeout(() => {
      signalTimerRef.current = null;
      const cleared = clearSignalFruit(stateRef.current, boundaryRef.current, false);
      stateRef.current = cleared;
      setGameState(cleared);
    }, SIGNAL_DURATION_MS);
  }, [clearSignalTimer]);

  const processEvents = useCallback(
    (nextState: GameState, events: GameEvent[]) => {
      stateRef.current = nextState;
      setGameState(nextState);

      for (const event of events) {
        if (event.type === 'tone') {
          audioRef.current?.play(event.kind);
        } else if (event.type === 'toast') {
          showToast(event.message);
        } else if (event.type === 'clear_signal') {
          clearSignalTimer();
        } else if (event.type === 'spawn_signal') {
          scheduleSignalFruit();
        } else if (
          event.type === 'game_over' ||
          event.type === 'level_cleared' ||
          event.type === 'campaign_cleared'
        ) {
          stopAllLoops();
          syncBest(nextState.score);
        }
      }
    },
    [clearSignalTimer, scheduleSignalFruit, showToast, stopAllLoops, syncBest],
  );

  const startLoops = useCallback(
    (levelIndex: number, pace: SpeedMultiplier) => {
      clearTick();
      clearClock();

      tickTimerRef.current = window.setInterval(() => {
        const current = stateRef.current;
        if (current.phase !== 'playing') return;
        const result = stepGame(current, boundaryRef.current, bestScoreRef.current);
        processEvents(result.state, result.events);
      }, getTickRate(levelIndex, pace));

      clockTimerRef.current = window.setInterval(() => {
        const current = stateRef.current;
        if (current.phase !== 'playing') return;
        const result = tickClock(current, bestScoreRef.current);
        processEvents(result.state, result.events);
      }, 1000);
    },
    [clearClock, clearTick, processEvents],
  );

  const startLevel = useCallback(
    (levelIndex: number, prevScore: number, playStartTone: boolean) => {
      stopAllLoops();
      const next = startLevelState(levelIndex, prevScore, boundaryRef.current);
      stateRef.current = next;
      setGameState(next);
      const level = LEVELS[levelIndex];
      if (playStartTone) {
        audioRef.current?.play('start');
      }
      showToast(`LEVEL ${String(levelIndex + 1).padStart(2, '0')} · ${level.name}`);
      startLoops(levelIndex, speedRef.current);
    },
    [showToast, startLoops, stopAllLoops],
  );

  const resetCampaign = useCallback(() => {
    audioRef.current?.unlock();
    startLevel(0, 0, true);
  }, [startLevel]);

  const continueToNextLevel = useCallback(() => {
    const current = stateRef.current;
    if (current.phase !== 'levelTransition') return;
    startLevel(current.levelIndex + 1, current.score, false);
  }, [startLevel]);

  const showMenuView = useCallback(
    (phase: 'home' | 'mode' | 'settings') => {
      stopAllLoops();
      const next: GameState = {
        ...stateRef.current,
        phase,
        signalFruit: null,
        signalStatus: boundaryRef.current === 'wrap' ? 'wraparound on' : 'signal ready',
      };
      stateRef.current = next;
      setGameState(next);
    },
    [stopAllLoops],
  );

  const togglePause = useCallback(() => {
    const current = stateRef.current;
    if (current.phase === 'playing') {
      clearTick();
      clearClock();
      const paused: GameState = { ...current, phase: 'paused' };
      stateRef.current = paused;
      setGameState(paused);
    } else if (current.phase === 'paused') {
      const resumed: GameState = {
        ...current,
        phase: 'playing',
        signalStatus: current.signalFruit
          ? 'signal fruit live'
          : boundaryRef.current === 'wrap'
            ? 'wraparound on'
            : 'signal ready',
      };
      stateRef.current = resumed;
      setGameState(resumed);
      startLoops(resumed.levelIndex, speedRef.current);
    }
  }, [clearClock, clearTick, startLoops]);

  const handleDirection = useCallback(
    (nextDir: Direction) => {
      audioRef.current?.unlock();
      const current = stateRef.current;
      if (current.phase === 'home' || current.phase === 'over' || current.phase === 'complete') {
        resetCampaign();
        return;
      }
      if (current.phase !== 'playing') return;
      const updated = queueDirection(current, nextDir);
      stateRef.current = updated;
      setGameState(updated);
    },
    [resetCampaign],
  );

  const handleSpeedChange = useCallback((nextSpeed: SpeedMultiplier) => {
    speedRef.current = nextSpeed;
    setSpeedMultiplier(nextSpeed);
    saveArcadePref('speedMultiplier', nextSpeed);
    audioRef.current?.play('eat');
  }, []);

  const handleBoundaryChange = useCallback((nextBoundary: BoundaryMode) => {
    boundaryRef.current = nextBoundary;
    setBoundaryMode(nextBoundary);
    saveArcadePref('boundaryMode', nextBoundary);
    const current = stateRef.current;
    if (!current.signalFruit) {
      const updated = {
        ...current,
        signalStatus: nextBoundary === 'wrap' ? 'wraparound on' : 'signal ready',
      };
      stateRef.current = updated;
      setGameState(updated);
    }
    audioRef.current?.play('eat');
  }, []);

  const handlePaletteModeChange = useCallback((nextUseMolt: boolean) => {
    setUseMoltPalette(nextUseMolt);
    saveArcadePref('useMoltPalette', nextUseMolt);
    audioRef.current?.play('eat');
  }, []);

  const handleToggleSound = useCallback(() => {
    const nextEnabled = !soundEnabled;
    setSoundEnabled(nextEnabled);
    audioRef.current?.setEnabled(nextEnabled);
    if (nextEnabled) {
      audioRef.current?.unlock();
      audioRef.current?.play('eat');
    }
  }, [soundEnabled]);

  // Draw canvas whenever gameState or activePalette changes
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    renderSnakeBoard(ctx, CANVAS_SIZE, CANVAS_SIZE, gameState, activePalette);
  }, [gameState, activePalette]);

  // Scoped keyboard listener — removed strictly on unmount
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable)
      ) {
        return;
      }

      const key = event.key;
      const dirMap: Record<string, Direction> = {
        ArrowUp: { x: 0, y: -1 },
        ArrowDown: { x: 0, y: 1 },
        ArrowLeft: { x: -1, y: 0 },
        ArrowRight: { x: 1, y: 0 },
        w: { x: 0, y: -1 },
        W: { x: 0, y: -1 },
        s: { x: 0, y: 1 },
        S: { x: 0, y: 1 },
        a: { x: -1, y: 0 },
        A: { x: -1, y: 0 },
        d: { x: 1, y: 0 },
        D: { x: 1, y: 0 },
      };

      if (dirMap[key]) {
        event.preventDefault();
        handleDirection(dirMap[key]);
        return;
      }

      const phase = stateRef.current.phase;
      if (key === 'Enter' || key === ' ') {
        event.preventDefault();
        if (phase === 'home' || phase === 'over' || phase === 'complete') {
          resetCampaign();
        } else if (phase === 'paused') {
          togglePause();
        } else if (phase === 'levelTransition') {
          continueToNextLevel();
        }
        return;
      }

      if (key === 'Escape') {
        event.preventDefault();
        if (phase === 'playing' || phase === 'paused') {
          togglePause();
        } else if (phase === 'mode' || phase === 'settings') {
          showMenuView('home');
        } else {
          onExit();
        }
      }
    };

    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [continueToNextLevel, handleDirection, onExit, resetCampaign, showMenuView, togglePause]);

  // Strict unmount cleanup: timers + AudioContext
  useEffect(() => {
    return () => {
      stopAllLoops();
      clearToastTimer();
      audioRef.current?.dispose();
    };
  }, [clearToastTimer, stopAllLoops]);

  // Touch & pointer swipe handlers on playfield
  const handlePointerDown = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (stateRef.current.phase !== 'playing') return;
    swipeOriginRef.current = { x: event.clientX, y: event.clientY };
  };

  const handlePointerMove = (event: ReactPointerEvent<HTMLDivElement>) => {
    const origin = swipeOriginRef.current;
    if (!origin || stateRef.current.phase !== 'playing') return;
    const dx = event.clientX - origin.x;
    const dy = event.clientY - origin.y;
    if (Math.hypot(dx, dy) < SWIPE_THRESHOLD_PX) return;

    if (Math.abs(dx) > Math.abs(dy)) {
      handleDirection(dx > 0 ? { x: 1, y: 0 } : { x: -1, y: 0 });
    } else {
      handleDirection(dy > 0 ? { x: 0, y: 1 } : { x: 0, y: -1 });
    }
    // Re-anchor so continuous L-turns work smoothly without lifting finger
    swipeOriginRef.current = { x: event.clientX, y: event.clientY };
  };

  const clearSwipeOrigin = () => {
    swipeOriginRef.current = null;
  };

  const currentLevel = LEVELS[gameState.levelIndex] ?? LEVELS[0];
  const nextLevel = LEVELS[gameState.levelIndex + 1];
  const canPause = gameState.phase === 'playing' || gameState.phase === 'paused';

  const cabinetVars = {
    '--lcd-screen': activePalette.screen,
    '--lcd-wall': activePalette.wall,
    '--lcd-tail': activePalette.tail,
    '--lcd-leaf': activePalette.leaf,
    '--lcd-grid': activePalette.grid,
    '--lcd-highlight': activePalette.highlight,
  } as CSSProperties;

  return (
    <motion.section
      className="nokia-cabinet mx-auto w-full max-w-[440px]"
      style={cabinetVars}
      initial={{ opacity: 0, scale: 0.94, y: 12 }}
      animate={{ opacity: 1, scale: 1, y: 0 }}
      exit={{ opacity: 0, scale: 0.95, y: 12 }}
      transition={{ duration: 0.24, ease: 'easeOut' }}
      aria-label="Nokia 6230 怀旧像素贪吃蛇机台"
    >
      <div className="nokia-bezel p-3.5 sm:p-4">
        {/* Top cabinet strip: quick theme toggle + exit */}
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2 px-1">
          <div className="flex items-center gap-2">
            <span className="nokia-mono text-xs font-bold tracking-widest text-[#e9decb]">
              NOKIA 6230
            </span>
            <button
              type="button"
              onClick={() => handlePaletteModeChange(!useMoltPalette)}
              className="rounded-full border border-[#736152] bg-[#3a3029] px-2.5 py-1 text-[11px] text-[#f3e8d7] transition hover:bg-[#493c33]"
              aria-label="一键切换经典诺基亚绿或主世界最新蜕皮色"
            >
              色板：{useMoltPalette ? activeMoltPalette.label : '经典诺基亚绿'}
            </button>
          </div>
          <button
            type="button"
            onClick={onExit}
            className="rounded-full border border-[#736152] bg-[#2a221d] px-3 py-1 text-xs text-[#e8dcc8] transition hover:bg-[#3f342c]"
          >
            离开机台
          </button>
        </div>

        {/* LCD Screen */}
        <div className="nokia-lcd p-3.5 sm:p-4">
          <div className="nokia-glare" aria-hidden="true" />

          {/* HUD */}
          <div
            className="nokia-mono relative z-[5] grid grid-cols-4 border-b border-current/25 pb-2 text-[10px] uppercase tracking-wider"
            aria-live="polite"
          >
            <div className="grid gap-0.5">
              <span className="opacity-70">LV</span>
              <strong className="text-sm leading-none">
                {String(gameState.levelIndex + 1).padStart(2, '0')}/{TOTAL_LEVELS}
              </strong>
            </div>
            <div className="grid gap-0.5 text-center">
              <span className="opacity-70">SCORE</span>
              <strong className="text-sm leading-none">{padScore(gameState.score)}</strong>
            </div>
            <div className="grid gap-0.5 text-right">
              <span className="opacity-70">TIME</span>
              <strong className="text-sm leading-none">
                {String(Math.max(0, gameState.timeLeft)).padStart(2, '0')}
              </strong>
            </div>
            <div className="grid gap-0.5 text-right">
              <span className="opacity-70">APPLES</span>
              <strong className="text-sm leading-none">
                {gameState.applesOnLevel}/{currentLevel.target}
              </strong>
            </div>
          </div>

          {/* Playfield */}
          <div
            className="relative z-[2] my-3 aspect-square w-full border border-current/30"
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={clearSwipeOrigin}
            onPointerCancel={clearSwipeOrigin}
          >
            <canvas
              ref={canvasRef}
              width={CANVAS_SIZE}
              height={CANVAS_SIZE}
              className="nokia-canvas"
              aria-label="像素贪吃蛇棋盘（支持方向键或屏幕滑动）"
            />

            {/* Toast */}
            {toast && (
              <div
                className="nokia-mono pointer-events-none absolute top-3 left-1/2 z-[7] -translate-x-1/2 whitespace-nowrap border border-current/40 px-2 py-1 text-[10px] font-bold"
                style={{ background: 'color-mix(in srgb, var(--lcd-screen) 92%, white 8%)' }}
                aria-live="polite"
              >
                {toast}
              </div>
            )}

            {/* Home Overlay */}
            {gameState.phase === 'home' && (
              <div className="nokia-overlay" role="dialog" aria-label="游戏首页">
                <div className="nokia-mono mb-1 text-[10px] tracking-[0.14em] opacity-75">
                  NOKIA 6230
                </div>
                <h2 className="nokia-mono m-0 text-3xl font-bold tracking-tight">Snake</h2>
                <p className="nokia-mono my-2.5 text-[11px] leading-relaxed opacity-90">
                  清掉苹果，接住信号果。
                  <br />
                  独立小游戏 · 无任务压力
                </p>
                <div className="grid w-full max-w-[168px] gap-2">
                  <button type="button" className="nokia-btn" onClick={resetCampaign}>
                    Start game
                  </button>
                  <button
                    type="button"
                    className="nokia-btn nokia-btn-quiet"
                    onClick={() => showMenuView('mode')}
                  >
                    Mode / 色板
                  </button>
                  <button
                    type="button"
                    className="nokia-btn nokia-btn-quiet"
                    onClick={() => showMenuView('settings')}
                  >
                    Pace / 速度
                  </button>
                </div>
                <span className="nokia-mono mt-2.5 text-[9px] opacity-75">
                  12 关 · {PACE_OPTIONS[speedMultiplier].lowercase} {speedMultiplier}x ·{' '}
                  {BOUNDARY_OPTIONS[boundaryMode].zhLabel}
                </span>
              </div>
            )}

            {/* Mode Overlay */}
            {gameState.phase === 'mode' && (
              <div className="nokia-overlay" role="dialog" aria-label="色板与边界模式">
                <div className="nokia-mono mb-1 text-[10px] tracking-[0.14em] opacity-75">MODE</div>
                <h2 className="nokia-mono mb-2 text-lg font-bold">画面与边界</h2>

                <div className="mb-2.5 w-full max-w-[230px]">
                  <span className="nokia-mono mb-1 block text-[9px] uppercase tracking-widest opacity-75">
                    LCD Palette
                  </span>
                  <div className="grid grid-cols-2 gap-1.5">
                    <button
                      type="button"
                      className="nokia-chip px-1.5 py-2 text-[10px]"
                      data-selected={String(!useMoltPalette)}
                      onClick={() => handlePaletteModeChange(false)}
                    >
                      <strong className="block">经典绿屏</strong>
                      <span className="text-[8px] opacity-80">Nokia 6230</span>
                    </button>
                    <button
                      type="button"
                      className="nokia-chip px-1.5 py-2 text-[10px]"
                      data-selected={String(useMoltPalette)}
                      onClick={() => handlePaletteModeChange(true)}
                    >
                      <strong className="block">最新蜕皮色</strong>
                      <span className="block truncate text-[8px] opacity-80">
                        {activeMoltPalette.label}
                      </span>
                    </button>
                  </div>
                </div>

                <div className="mb-3 w-full max-w-[230px]">
                  <span className="nokia-mono mb-1 block text-[9px] uppercase tracking-widest opacity-75">
                    Boundary
                  </span>
                  <div className="grid grid-cols-2 gap-1.5">
                    {BOUNDARIES.map((mode) => (
                      <button
                        key={mode}
                        type="button"
                        className="nokia-chip px-1.5 py-2 text-[10px]"
                        data-selected={String(boundaryMode === mode)}
                        onClick={() => handleBoundaryChange(mode)}
                      >
                        <strong className="block">{BOUNDARY_OPTIONS[mode].zhLabel}</strong>
                        <span className="text-[8px] opacity-80">
                          {BOUNDARY_OPTIONS[mode].label}
                        </span>
                      </button>
                    ))}
                  </div>
                </div>

                <button
                  type="button"
                  className="nokia-btn nokia-btn-quiet"
                  onClick={() => showMenuView('home')}
                >
                  Back
                </button>
              </div>
            )}

            {/* Settings / Pace Overlay */}
            {gameState.phase === 'settings' && (
              <div className="nokia-overlay" role="dialog" aria-label="速度档位设置">
                <div className="nokia-mono mb-1 text-[10px] tracking-[0.14em] opacity-75">
                  SETTINGS
                </div>
                <h2 className="nokia-mono mb-1 text-xl font-bold">Pace</h2>
                <p className="nokia-mono mb-2.5 text-[10px] opacity-80">选择 4 档移动速度</p>
                <div className="mb-3 grid w-full max-w-[210px] grid-cols-2 gap-1.5">
                  {SPEEDS.map((pace) => (
                    <button
                      key={pace}
                      type="button"
                      className="nokia-chip px-2 py-2 text-[11px]"
                      data-selected={String(speedMultiplier === pace)}
                      onClick={() => handleSpeedChange(pace)}
                    >
                      <strong className="block">{pace}x</strong>
                      <span className="text-[9px] opacity-80">
                        {PACE_OPTIONS[pace].label} · {PACE_OPTIONS[pace].zhLabel}
                      </span>
                    </button>
                  ))}
                </div>
                <button
                  type="button"
                  className="nokia-btn nokia-btn-quiet"
                  onClick={() => showMenuView('home')}
                >
                  Back
                </button>
              </div>
            )}

            {/* Paused Overlay */}
            {gameState.phase === 'paused' && (
              <div className="nokia-overlay !inset-[5%] !p-2.5" role="dialog" aria-label="游戏已暂停">
                <div className="nokia-mono text-[9px] tracking-[0.14em] opacity-75">PAUSED</div>
                <h2 className="nokia-mono my-0.5 text-xl font-bold">Hold</h2>

                <div className="mb-1.5 w-full max-w-[235px]">
                  <span className="nokia-mono mb-0.5 block text-[8px] uppercase opacity-75">
                    Pace
                  </span>
                  <div className="grid grid-cols-4 gap-1">
                    {SPEEDS.map((pace) => (
                      <button
                        key={pace}
                        type="button"
                        className="nokia-chip py-1 text-[10px]"
                        data-selected={String(speedMultiplier === pace)}
                        onClick={() => handleSpeedChange(pace)}
                      >
                        {pace}x
                      </button>
                    ))}
                  </div>
                </div>

                <div className="mb-1.5 w-full max-w-[235px]">
                  <span className="nokia-mono mb-0.5 block text-[8px] uppercase opacity-75">
                    Palette
                  </span>
                  <div className="grid grid-cols-2 gap-1">
                    <button
                      type="button"
                      className="nokia-chip py-1 text-[9px]"
                      data-selected={String(!useMoltPalette)}
                      onClick={() => handlePaletteModeChange(false)}
                    >
                      经典绿屏
                    </button>
                    <button
                      type="button"
                      className="nokia-chip truncate px-1 py-1 text-[9px]"
                      data-selected={String(useMoltPalette)}
                      onClick={() => handlePaletteModeChange(true)}
                    >
                      {activeMoltPalette.label}
                    </button>
                  </div>
                </div>

                <div className="mb-2 w-full max-w-[235px]">
                  <span className="nokia-mono mb-0.5 block text-[8px] uppercase opacity-75">
                    Boundary
                  </span>
                  <div className="grid grid-cols-2 gap-1">
                    {BOUNDARIES.map((mode) => (
                      <button
                        key={mode}
                        type="button"
                        className="nokia-chip py-1 text-[9px]"
                        data-selected={String(boundaryMode === mode)}
                        onClick={() => handleBoundaryChange(mode)}
                      >
                        {BOUNDARY_OPTIONS[mode].zhLabel}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="flex gap-2">
                  <button type="button" className="nokia-btn !py-1.5" onClick={togglePause}>
                    Resume
                  </button>
                  <button
                    type="button"
                    className="nokia-btn nokia-btn-quiet !py-1.5"
                    onClick={() => showMenuView('home')}
                  >
                    Home
                  </button>
                </div>
              </div>
            )}

            {/* Level Transition / Over / Complete Overlay */}
            {(gameState.phase === 'levelTransition' ||
              gameState.phase === 'over' ||
              gameState.phase === 'complete') && (
              <div className="nokia-overlay" role="dialog" aria-live="polite">
                <div className="nokia-mono mb-1 text-[10px] tracking-[0.14em] opacity-75">
                  {gameState.phase === 'levelTransition'
                    ? 'LEVEL CLEAR'
                    : gameState.phase === 'complete'
                      ? 'CAMPAIGN CLEAR'
                      : gameState.endReason || 'GAME OVER'}
                </div>
                <h2 className="nokia-mono m-0 text-2xl font-bold">
                  {gameState.phase === 'levelTransition'
                    ? `Level ${String(gameState.levelIndex + 1).padStart(2, '0')}`
                    : gameState.phase === 'complete'
                      ? 'You made it'
                      : gameState.isNewBest
                        ? 'New best'
                        : 'Again?'}
                </h2>
                <p className="nokia-mono my-2.5 text-[11px] leading-relaxed">
                  round {padScore(gameState.levelScore)}
                  <br />
                  total {padScore(gameState.score)} · best {padScore(bestScore)}
                </p>
                <div className="flex gap-2">
                  <button
                    type="button"
                    className="nokia-btn"
                    onClick={
                      gameState.phase === 'levelTransition' ? continueToNextLevel : resetCampaign
                    }
                  >
                    {gameState.phase === 'levelTransition' ? 'Continue' : 'Play again'}
                  </button>
                  <button
                    type="button"
                    className="nokia-btn nokia-btn-quiet"
                    onClick={() => showMenuView('home')}
                  >
                    Home
                  </button>
                </div>
                <span className="nokia-mono mt-2 text-[9px] opacity-75">
                  {gameState.phase === 'levelTransition' && nextLevel
                    ? `next: ${nextLevel.name.toLowerCase()}`
                    : 'Enter / 空格或点击继续'}
                </span>
              </div>
            )}
          </div>

          {/* LCD Footer */}
          <div className="nokia-mono relative z-[5] flex items-center gap-2 text-[10px] uppercase tracking-wider">
            <span className="truncate opacity-80">{gameState.signalStatus}</span>
            <span className="ml-auto opacity-85">best {padScore(bestScore)}</span>
            <button
              type="button"
              onClick={togglePause}
              disabled={!canPause}
              className="rounded border border-current/45 px-1.5 py-0.5 text-[9px] disabled:opacity-40"
            >
              {gameState.phase === 'paused' ? 'RESUME' : 'PAUSE'}
            </button>
            <button
              type="button"
              onClick={handleToggleSound}
              aria-pressed={soundEnabled}
              aria-label={soundEnabled ? '关闭 8-bit 音效' : '开启 8-bit 音效'}
              className={`px-1 text-[10px] ${soundEnabled ? '' : 'line-through opacity-45'}`}
            >
              )))
            </button>
          </div>
        </div>

        {/* Compact D-Pad + swipe hint */}
        <div className="mt-3.5 flex flex-col items-center">
          <div className="grid grid-cols-3 gap-2">
            <div />
            <button
              type="button"
              className="nokia-dpad-btn h-10 w-12 text-lg"
              aria-label="向上移动"
              onPointerDown={(e) => {
                e.preventDefault();
                handleDirection({ x: 0, y: -1 });
              }}
            >
              ↑
            </button>
            <div />
            <button
              type="button"
              className="nokia-dpad-btn h-10 w-12 text-lg"
              aria-label="向左移动"
              onPointerDown={(e) => {
                e.preventDefault();
                handleDirection({ x: -1, y: 0 });
              }}
            >
              ←
            </button>
            <button
              type="button"
              className="nokia-dpad-btn h-10 w-12 text-sm font-bold"
              aria-label="暂停或继续"
              onClick={togglePause}
            >
              Ⅱ
            </button>
            <button
              type="button"
              className="nokia-dpad-btn h-10 w-12 text-lg"
              aria-label="向右移动"
              onPointerDown={(e) => {
                e.preventDefault();
                handleDirection({ x: 1, y: 0 });
              }}
            >
              →
            </button>
            <div />
            <button
              type="button"
              className="nokia-dpad-btn h-10 w-12 text-lg"
              aria-label="向下移动"
              onPointerDown={(e) => {
                e.preventDefault();
                handleDirection({ x: 0, y: 1 });
              }}
            >
              ↓
            </button>
            <div />
          </div>
          <p className="mt-2.5 text-center text-[11px] text-[#baa995]">
            支持键盘方向键 / WASD、屏幕滑动（Swipe）或下方按键 · 仅记录本地最高分
          </p>
        </div>
      </div>
    </motion.section>
  );
}
