import { useCallback, useEffect, useRef, useState } from 'react';
import type { CSSProperties, PointerEvent as ReactPointerEvent } from 'react';
import { motion } from 'motion/react';
import type { SnakeThemePalette } from '../types/domain';
import { CabinetOverlays } from './CabinetOverlays';
import {
  ARCADE_THEME_LABELS,
  ARCADE_THEME_MODES,
  CLASSIC_SNAKE_PALETTE,
  VINTAGE_MONO_PALETTE,
} from './palettes';
import {
  LEVELS,
  SIGNAL_DURATION_MS,
  SnakeAudioController,
  TOTAL_LEVELS,
  clearSignalFruit,
  createFruitParticles,
  createFruitRipple,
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
  type ArcadeThemeMode,
  type BoundaryMode,
  type Direction,
  type GameEvent,
  type GameState,
  type MoodWeights,
  type PixelParticle,
  type PixelRipple,
  type SpeedMultiplier,
} from './engine';
import './cabinet.css';

export interface NokiaSnakeCabinetProps {
  activeMoltPalette: SnakeThemePalette;
  moodWeights?: MoodWeights;
  onExit: () => void;
}

const CANVAS_SIZE = 320;
const SWIPE_THRESHOLD_PX = 24;
const PARTICLE_FRAME_MS = 1000 / 60;
const PARTICLE_DAMPING = 0.92;

export function NokiaSnakeCabinet({ activeMoltPalette, moodWeights, onExit }: NokiaSnakeCabinetProps) {
  const [initialPrefs] = useState(loadArcadePrefs);

  const [bestScore, setBestScore] = useState<number>(initialPrefs.bestScore);
  const [speedMultiplier, setSpeedMultiplier] = useState<SpeedMultiplier>(initialPrefs.speedMultiplier);
  const [boundaryMode, setBoundaryMode] = useState<BoundaryMode>(initialPrefs.boundaryMode);
  const [themeMode, setThemeMode] = useState<ArcadeThemeMode>(initialPrefs.themeMode);
  const [soundEnabled, setSoundEnabled] = useState<boolean>(true);
  const [toast, setToast] = useState<string | null>(null);
  const [gameState, setGameState] = useState<GameState>(() => createHomeState(initialPrefs.boundaryMode));

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const audioRef = useRef<SnakeAudioController | null>(null);
  const tickTimerRef = useRef<number | null>(null);
  const clockTimerRef = useRef<number | null>(null);
  const signalTimerRef = useRef<{ id: number; expiresAt: number } | null>(null);
  const signalRemainingMsRef = useRef(SIGNAL_DURATION_MS);
  const toastTimerRef = useRef<number | null>(null);
  const swipeOriginRef = useRef<{ x: number; y: number } | null>(null);
  const particlesRef = useRef<PixelParticle[]>([]);
  const ripplesRef = useRef<PixelRipple[]>([]);
  const effectsRafRef = useRef<number | null>(null);
  const moodWeightsRef = useRef<MoodWeights | undefined>(moodWeights);
  moodWeightsRef.current = moodWeights;

  const stateRef = useRef(gameState);
  stateRef.current = gameState;

  const bestScoreRef = useRef(bestScore);
  bestScoreRef.current = bestScore;

  const speedRef = useRef(speedMultiplier);
  speedRef.current = speedMultiplier;

  const boundaryRef = useRef(boundaryMode);
  boundaryRef.current = boundaryMode;

  const activePalette = {
    classic: CLASSIC_SNAKE_PALETTE,
    vintage: VINTAGE_MONO_PALETTE,
    molt: activeMoltPalette,
  }[themeMode];
  const paletteRef = useRef({ activePalette, themeMode });
  paletteRef.current = { activePalette, themeMode };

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
      window.clearTimeout(signalTimerRef.current.id);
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

  const clearEffects = useCallback(() => {
    if (effectsRafRef.current !== null) {
      window.cancelAnimationFrame(effectsRafRef.current);
      effectsRafRef.current = null;
    }
    particlesRef.current = [];
    ripplesRef.current = [];
  }, []);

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

  const startSignalTimer = useCallback((durationMs: number) => {
    clearSignalTimer();
    const id = window.setTimeout(() => {
      signalTimerRef.current = null;
      const cleared = clearSignalFruit(stateRef.current, boundaryRef.current, false);
      stateRef.current = cleared;
      setGameState(cleared);
    }, durationMs);
    signalTimerRef.current = { id, expiresAt: performance.now() + durationMs };
  }, [clearSignalTimer]);

  const scheduleSignalFruit = useCallback(() => {
    const current = stateRef.current;
    if (current.phase !== 'playing') return;
    const withSignal = spawnSignalFruit(current);
    if (withSignal === current) return;
    stateRef.current = withSignal;
    setGameState(withSignal);
    startSignalTimer(SIGNAL_DURATION_MS);
  }, [startSignalTimer]);

  const drawBoard = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const { activePalette, themeMode } = paletteRef.current;
    renderSnakeBoard(ctx, CANVAS_SIZE, CANVAS_SIZE, stateRef.current, activePalette, {
      useMoodFruits: themeMode === 'molt',
      particles: particlesRef.current,
      ripples: ripplesRef.current,
    });
  }, []);

  const animateEffects = useCallback(() => {
    if (effectsRafRef.current !== null) return;
    let previousTime = performance.now();

    const frame = (timestamp: number) => {
      const dt = Math.max(0, timestamp - previousTime);
      previousTime = Math.max(previousTime, timestamp);
      const frames = dt / PARTICLE_FRAME_MS;
      const damping = PARTICLE_DAMPING ** frames;
      const travel = (1 - damping) / (1 - PARTICLE_DAMPING);
      particlesRef.current = particlesRef.current
        .map((p) => ({
          ...p,
          x: p.x + p.vx * travel,
          y: p.y + p.vy * travel,
          vx: p.vx * damping,
          vy: p.vy * damping,
          life: p.life - frames,
        }))
        .filter((p) => p.life > 0);
      ripplesRef.current = ripplesRef.current
        .map((ripple) => ({ ...ripple, elapsedMs: ripple.elapsedMs + dt }))
        .filter((ripple) => ripple.elapsedMs < ripple.durationMs);
      drawBoard();
      effectsRafRef.current = particlesRef.current.length > 0 || ripplesRef.current.length > 0
        ? window.requestAnimationFrame(frame)
        : null;
    };

    effectsRafRef.current = window.requestAnimationFrame(frame);
  }, [drawBoard]);

  const processEvents = useCallback(
    (nextState: GameState, events: GameEvent[]) => {
      stateRef.current = nextState;
      setGameState(nextState);

      for (const event of events) {
        if (event.type === 'tone') {
          audioRef.current?.play(event.kind, event.fruitType);
        } else if (event.type === 'particles') {
          particlesRef.current.push(
            ...createFruitParticles(event.cell, event.color, CANVAS_SIZE, CANVAS_SIZE, event.count),
          );
          animateEffects();
        } else if (event.type === 'ripple') {
          ripplesRef.current.push(createFruitRipple(event.cell, event.fruitType, event.isSignal));
          animateEffects();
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
    [animateEffects, clearSignalTimer, scheduleSignalFruit, showToast, stopAllLoops, syncBest],
  );

  const startLoops = useCallback(
    (levelIndex: number, pace: SpeedMultiplier) => {
      clearTick();
      clearClock();

      tickTimerRef.current = window.setInterval(() => {
        const current = stateRef.current;
        if (current.phase !== 'playing') return;
        const result = stepGame(
          current,
          boundaryRef.current,
          bestScoreRef.current,
          Math.random,
          moodWeightsRef.current,
        );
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
      clearEffects();
      const next = startLevelState(
        levelIndex,
        prevScore,
        boundaryRef.current,
        Math.random,
        moodWeightsRef.current,
      );
      stateRef.current = next;
      setGameState(next);
      const level = LEVELS[levelIndex];
      if (playStartTone) {
        audioRef.current?.play('start');
      }
      showToast(`LEVEL ${String(levelIndex + 1).padStart(2, '0')} · ${level.name}`);
      startLoops(levelIndex, speedRef.current);
    },
    [clearEffects, showToast, startLoops, stopAllLoops],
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
      if (phase === 'home') {
        stopAllLoops();
        clearEffects();
        clearToastTimer();
        setToast(null);
      }
      const next: GameState = phase === 'home'
        ? createHomeState(boundaryRef.current)
        : { ...stateRef.current, phase };
      stateRef.current = next;
      setGameState(next);
    },
    [clearEffects, clearToastTimer, stopAllLoops],
  );

  const backFromSettings = useCallback(() => {
    const current = stateRef.current;
    const hasPausedRun = current.snake.length > 0;
    const next: GameState = { ...current, phase: hasPausedRun ? 'paused' : 'home' };
    stateRef.current = next;
    setGameState(next);
  }, []);

  const togglePause = useCallback(() => {
    const current = stateRef.current;
    if (current.phase === 'playing') {
      const signalTimer = signalTimerRef.current;
      if (signalTimer) {
        signalRemainingMsRef.current = Math.max(0, signalTimer.expiresAt - performance.now());
      }
      stopAllLoops();
      swipeOriginRef.current = null;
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
      if (resumed.signalFruit) startSignalTimer(signalRemainingMsRef.current);
      startLoops(resumed.levelIndex, speedRef.current);
    }
  }, [startLoops, startSignalTimer, stopAllLoops]);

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
      if (updated !== current) {
        audioRef.current?.play('turn');
        if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
          navigator.vibrate(8);
        }
      }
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

  const handleThemeChange = useCallback((nextTheme: ArcadeThemeMode) => {
    setThemeMode(nextTheme);
    saveArcadePref('themeMode', nextTheme);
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
    drawBoard();
  }, [gameState, activePalette, themeMode, drawBoard]);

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
        if (target?.closest('button') || event.repeat) return;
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
        if (event.repeat) return;
        if (phase === 'playing' || phase === 'paused') {
          togglePause();
        } else if (phase === 'mode' || phase === 'settings') {
          backFromSettings();
        } else {
          onExit();
        }
      }
    };

    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [backFromSettings, continueToNextLevel, handleDirection, onExit, resetCampaign, togglePause]);

  // Strict unmount cleanup: timers, animation frame + AudioContext
  useEffect(() => {
    return () => {
      stopAllLoops();
      clearToastTimer();
      clearEffects();
      audioRef.current?.dispose();
    };
  }, [clearEffects, clearToastTimer, stopAllLoops]);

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
  const canPause = gameState.phase === 'playing' || gameState.phase === 'paused';
  const nextTheme = ARCADE_THEME_MODES[(ARCADE_THEME_MODES.indexOf(themeMode) + 1) % ARCADE_THEME_MODES.length];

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
      initial={{ opacity: 0, scale: 0.28, x: '22vw', y: '20vh' }}
      animate={{ opacity: 1, scale: 1, x: 0, y: 0 }}
      exit={{ opacity: 0, scale: 0.28, x: '22vw', y: '20vh' }}
      transition={{ duration: 0.34, ease: [0.22, 1, 0.36, 1] }}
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
              onClick={() => handleThemeChange(nextTheme)}
              className="rounded-full border border-[#736152] bg-[#3a3029] px-2.5 py-1 text-[11px] text-[#f3e8d7] transition hover:bg-[#493c33]"
              aria-label={`色板：${ARCADE_THEME_LABELS[themeMode]}。切换至${ARCADE_THEME_LABELS[nextTheme]}`}
            >
              色板：{ARCADE_THEME_LABELS[themeMode]}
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

            <CabinetOverlays
              gameState={gameState}
              bestScore={bestScore}
              speedMultiplier={speedMultiplier}
              boundaryMode={boundaryMode}
              themeMode={themeMode}
              moltPaletteLabel={activeMoltPalette.label}
              resetCampaign={resetCampaign}
              showMenuView={showMenuView}
              backFromSettings={backFromSettings}
              handleThemeChange={handleThemeChange}
              handleBoundaryChange={handleBoundaryChange}
              handleSpeedChange={handleSpeedChange}
              togglePause={togglePause}
              continueToNextLevel={continueToNextLevel}
            />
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
              disabled={!canPause}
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
