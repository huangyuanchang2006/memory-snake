import { useCallback, useEffect, useRef, useState, type CSSProperties } from 'react';
import type { EmotionFruitType } from '../types/domain';
import {
  BOX_PIXEL_CENTER,
  BOX_PIXEL_CORNER_INDICES,
  BOX_PIXEL_GRID,
  BOX_PIXEL_LOOP,
  BREATHWORK_MODES,
  buildBreathworkCalmEntry,
  getBoxPixelHeadIndex,
  getBreathworkSnapshot,
  type BreathworkModeId,
} from '../lib/breathwork';
import { SNAKE_SPRITE_PATH } from './SnakeIllustration';
import './breathwork.css';

interface BreathworkModalProps {
  snakeName: string;
  activeSnakeFruit: EmotionFruitType;
  silentMode: boolean;
  onRecordCalmEntry: (payload: ReturnType<typeof buildBreathworkCalmEntry>) => void;
  onClose: () => void;
}

const MODE_TABS = [
  { id: 'box', label: '方盒 4-4-4-4' },
  { id: 'relax_478', label: '放松 4-7-8' },
  { id: 'mindful', label: '正念静坐' },
] as const;

const BOX_RHYTHM_STEPS = ['吸 4s', '屏 4s', '呼 4s', '停 4s'] as const;
const PIXEL_CELL = 7;
const PIXEL_CANVAS_SIZE = BOX_PIXEL_GRID * PIXEL_CELL;

interface BoxPixelPalette {
  head: string;
  body: readonly string[];
  haloCore: string;
  haloMid: string;
  haloOuter: string;
  fruit: string;
  fruitGlow: string;
  rippleRgb: string;
  text: string;
  pillBg: string;
}

const BOX_PIXEL_PALETTES: Record<EmotionFruitType, BoxPixelPalette> = {
  calm_dew: {
    head: '#2A4D50',
    body: ['#3D6A6B', '#4F7E7B', '#67978F', '#82B0A0', '#9CC4B2', '#B7D4C5'],
    haloCore: 'rgba(250, 245, 235, 0.86)',
    haloMid: 'rgba(143, 185, 164, 0.42)',
    haloOuter: 'rgba(79, 126, 123, 0.16)',
    fruit: '#4F7E7B',
    fruitGlow: 'rgba(143, 185, 164, 0.55)',
    rippleRgb: '79, 126, 123',
    text: '#2A4D50',
    pillBg: 'rgba(79, 126, 123, 0.15)',
  },
  happy_apple: {
    head: '#8F382E',
    body: ['#A94B3E', '#C96458', '#D47B6A', '#DF9887', '#E8B5A7', '#F0CFC4'],
    haloCore: 'rgba(250, 245, 235, 0.86)',
    haloMid: 'rgba(212, 116, 99, 0.34)',
    haloOuter: 'rgba(201, 100, 88, 0.14)',
    fruit: '#C96458',
    fruitGlow: 'rgba(227, 164, 148, 0.6)',
    rippleRgb: '201, 100, 88',
    text: '#8F382E',
    pillBg: 'rgba(201, 100, 88, 0.14)',
  },
  evening_wind: {
    head: '#304359',
    body: ['#455C76', '#5A738E', '#6C849E', '#899EB5', '#A7B8CA', '#C3CFDC'],
    haloCore: 'rgba(250, 245, 235, 0.86)',
    haloMid: 'rgba(146, 142, 184, 0.34)',
    haloOuter: 'rgba(108, 132, 158, 0.15)',
    fruit: '#6C849E',
    fruitGlow: 'rgba(166, 181, 200, 0.55)',
    rippleRgb: '108, 132, 158',
    text: '#304359',
    pillBg: 'rgba(108, 132, 158, 0.15)',
  },
  amber_pinecone: {
    head: '#523B26',
    body: ['#755537', '#966E48', '#B98B5B', '#C9A173', '#D9B992', '#E7D1B4'],
    haloCore: 'rgba(250, 245, 235, 0.86)',
    haloMid: 'rgba(197, 150, 99, 0.34)',
    haloOuter: 'rgba(185, 139, 91, 0.14)',
    fruit: '#B98B5B',
    fruitGlow: 'rgba(216, 186, 146, 0.6)',
    rippleRgb: '158, 115, 73',
    text: '#523B26',
    pillBg: 'rgba(185, 139, 91, 0.16)',
  },
};

const actionClass = 'paper-tag-btn min-h-10 px-3 py-1.5 text-sm hover:bg-[#F3EDE2]';

function playChime(context: AudioContext | null) {
  if (context?.state !== 'running') return;

  const now = context.currentTime;
  const oscillator = context.createOscillator();
  const volume = context.createGain();
  oscillator.type = 'sine';
  oscillator.frequency.value = 523.25;
  volume.gain.setValueAtTime(0, now);
  volume.gain.linearRampToValueAtTime(0.045, now + 0.05);
  volume.gain.exponentialRampToValueAtTime(0.001, now + 0.48);
  oscillator.connect(volume);
  volume.connect(context.destination);
  oscillator.start(now);
  oscillator.stop(now + 0.5);
}

interface CornerRipple {
  cx: number;
  cy: number;
  bornMs: number;
}

export default function BreathworkModal({
  snakeName,
  activeSnakeFruit,
  silentMode,
  onRecordCalmEntry,
  onClose,
}: BreathworkModalProps) {
  const [modeId, setModeId] = useState<BreathworkModeId>('box');
  const [setting, setSetting] = useState(BREATHWORK_MODES.box.defaultSetting);
  const [elapsedMs, setElapsedMs] = useState(0);
  const [startedAt, setStartedAt] = useState<number | null>(null);
  const [endedEarly, setEndedEarly] = useState(false);
  const [recorded, setRecorded] = useState(false);
  const [chimeEnabled, setChimeEnabled] = useState(false);
  const dialogRef = useRef<HTMLDialogElement>(null);
  const haloRef = useRef<HTMLDivElement>(null);
  const pixelCanvasRef = useRef<HTMLCanvasElement>(null);
  const lastCornerIdxRef = useRef<number>(-1);
  const ripplesRef = useRef<CornerRipple[]>([]);
  const completionRef = useRef<HTMLParagraphElement>(null);
  const recordedRef = useRef(false);
  const audioRef = useRef<AudioContext | null>(null);

  const mode = BREATHWORK_MODES[modeId];
  const snapshot = getBreathworkSnapshot(modeId, setting, elapsedMs);
  const running = startedAt !== null;
  const completed = snapshot.isCompleted || endedEarly;
  const chimeOn = chimeEnabled && !silentMode;
  const isBoxMode = modeId === 'box';
  const boxPalette = BOX_PIXEL_PALETTES[activeSnakeFruit];

  const drawBoxPixelCanvas = useCallback(
    (snap: ReturnType<typeof getBreathworkSnapshot>, nowMs: number, activeMotion: boolean) => {
      const canvas = pixelCanvasRef.current;
      if (!canvas || snap.boxLapProgress === null) return;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      const reduced =
        typeof window !== 'undefined' &&
        window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
      const pal = BOX_PIXEL_PALETTES[activeSnakeFruit];
      ctx.clearRect(0, 0, PIXEL_CANVAS_SIZE, PIXEL_CANVAS_SIZE);

      const fillCell = (gx: number, gy: number, color: string, inset = 0) => {
        if (gx < 0 || gx >= BOX_PIXEL_GRID || gy < 0 || gy >= BOX_PIXEL_GRID) return;
        ctx.fillStyle = color;
        ctx.fillRect(
          gx * PIXEL_CELL + inset,
          gy * PIXEL_CELL + inset,
          PIXEL_CELL - inset * 2,
          PIXEL_CELL - inset * 2,
        );
      };

      const breath = reduced ? 0.45 : Math.max(0, Math.min(1, (snap.orbScale - 0.64) / 0.36));
      const outerR = 4.6 + breath * 3.4;
      const midR = 3.2 + breath * 2.6;
      const coreR = 2.6 + breath * 1.1;

      // 1. Strictly centered layered pixel lotus / circular breath halo around (16, 16)
      for (let gy = BOX_PIXEL_CENTER - 9; gy <= BOX_PIXEL_CENTER + 9; gy += 1) {
        for (let gx = BOX_PIXEL_CENTER - 9; gx <= BOX_PIXEL_CENTER + 9; gx += 1) {
          const dx = gx - BOX_PIXEL_CENTER;
          const dy = gy - BOX_PIXEL_CENTER;
          const dist = Math.hypot(dx, dy);
          if (dist <= coreR) {
            fillCell(gx, gy, pal.haloCore, 0);
          } else if (dist <= midR) {
            fillCell(gx, gy, pal.haloMid, 0);
          } else if (dist <= outerR) {
            const petalWave = Math.cos(Math.atan2(dy, dx) * 4);
            const threshold = outerR - (1 - Math.abs(petalWave)) * 0.65;
            if (dist <= threshold) {
              fillCell(gx, gy, pal.haloOuter, 0);
            }
          }
        }
      }

      // 2. Delicate cardinal & diagonal lotus tips + symmetrical floating pixel motes
      const twinkle = activeMotion && !reduced ? 0.55 + 0.45 * Math.sin(nowMs / 360) : 0.75;
      if (breath > 0.2) {
        const alpha = (0.15 + 0.3 * breath * twinkle).toFixed(2);
        const col = `rgba(${pal.rippleRgb}, ${alpha})`;
        const petalDist = Math.round(outerR + 0.4);
        for (const [dx, dy] of [
          [0, -1],
          [1, 0],
          [0, 1],
          [-1, 0],
        ] as const) {
          fillCell(BOX_PIXEL_CENTER + dx * petalDist, BOX_PIXEL_CENTER + dy * petalDist, col, 1);
        }
        if (breath > 0.55) {
          const diagDist = Math.round((outerR - 0.3) * 0.72);
          for (const [dx, dy] of [
            [1, -1],
            [1, 1],
            [-1, 1],
            [-1, -1],
          ] as const) {
            fillCell(BOX_PIXEL_CENTER + dx * diagDist, BOX_PIXEL_CENTER + dy * diagDist, col, 2);
          }
        }
      }

      const moteLift = Math.round(breath * 2.2);
      const moteAlpha = (
        0.14 +
        0.24 * breath * (activeMotion && !reduced ? 0.6 + 0.4 * Math.sin(nowMs / 480) : 0.7)
      ).toFixed(2);
      const moteCol = `rgba(${pal.rippleRgb}, ${moteAlpha})`;
      fillCell(BOX_PIXEL_CENTER - 6, BOX_PIXEL_CENTER - 5 - moteLift, moteCol, 2);
      fillCell(BOX_PIXEL_CENTER + 6, BOX_PIXEL_CENTER - 5 - moteLift, moteCol, 2);
      fillCell(BOX_PIXEL_CENTER - 6, BOX_PIXEL_CENTER + 5 + moteLift, moteCol, 2);
      fillCell(BOX_PIXEL_CENTER + 6, BOX_PIXEL_CENTER + 5 + moteLift, moteCol, 2);

      // 3. Soft chamfered pixel track (no outer sharp corner vertex dots)
      for (const [gx, gy] of BOX_PIXEL_LOOP) {
        fillCell(gx, gy, 'rgba(61, 47, 38, 0.12)', 2);
      }

      // 4. Upcoming corner micro dew-fruit target & corner eating ripple
      const headIdx = reduced
        ? BOX_PIXEL_CORNER_INDICES[snap.phaseIndex % 4]
        : getBoxPixelHeadIndex(snap.boxLapProgress);
      const nextCornerIdx = BOX_PIXEL_CORNER_INDICES[(snap.phaseIndex + 1) % 4];
      const [fx, fy] = BOX_PIXEL_LOOP[nextCornerIdx];
      const fruitPulse = activeMotion && !reduced && Math.sin(nowMs / 280) > 0 ? 0 : 1;
      fillCell(fx, fy, pal.fruitGlow, 0);
      fillCell(fx, fy, pal.fruit, 1 + fruitPulse * 0.5);
      ctx.fillStyle = '#FAF5EB';
      ctx.fillRect(fx * PIXEL_CELL + 2, fy * PIXEL_CELL + 2, 1.5, 1.5);

      const isCorner = (BOX_PIXEL_CORNER_INDICES as readonly number[]).includes(headIdx);
      if (activeMotion && !reduced && isCorner && headIdx !== lastCornerIdxRef.current) {
        lastCornerIdxRef.current = headIdx;
        const [rx, ry] = BOX_PIXEL_LOOP[headIdx];
        ripplesRef.current.push({ cx: rx, cy: ry, bornMs: nowMs });
      }

      const ripples = ripplesRef.current;
      for (let i = ripples.length - 1; i >= 0; i -= 1) {
        const r = ripples[i];
        const age = (nowMs - r.bornMs) / 900;
        if (age >= 1) {
          ripples.splice(i, 1);
          continue;
        }
        const rad = 1 + age * 3.2;
        const alpha = ((1 - age) * 0.42).toFixed(2);
        const col = `rgba(${pal.rippleRgb}, ${alpha})`;
        const rInt = Math.round(rad);
        for (let dy = -rInt; dy <= rInt; dy += 1) {
          for (let dx = -rInt; dx <= rInt; dx += 1) {
            if (Math.abs(Math.hypot(dx, dy) - rad) < 0.55) {
              fillCell(r.cx + dx, r.cy + dy, col, 1);
            }
          }
        }
      }

      // 5. Cozy 7-segment minimalist pixel snake gliding clockwise from top-right
      const loopLen = BOX_PIXEL_LOOP.length;
      const segLen = 7;
      for (let s = segLen - 1; s >= 0; s -= 1) {
        const idx = (headIdx - s + loopLen) % loopLen;
        const [gx, gy] = BOX_PIXEL_LOOP[idx];
        if (s === 0) {
          fillCell(gx, gy, pal.head, 0);
          ctx.fillStyle = '#FAF5EB';
          const edge = snap.phaseIndex % 4;
          if (edge === 0) {
            ctx.fillRect(gx * PIXEL_CELL + 1, gy * PIXEL_CELL + 4, 2, 2);
            ctx.fillRect(gx * PIXEL_CELL + 4, gy * PIXEL_CELL + 4, 2, 2);
          } else if (edge === 1) {
            ctx.fillRect(gx * PIXEL_CELL + 1, gy * PIXEL_CELL + 1, 2, 2);
            ctx.fillRect(gx * PIXEL_CELL + 1, gy * PIXEL_CELL + 4, 2, 2);
          } else if (edge === 2) {
            ctx.fillRect(gx * PIXEL_CELL + 1, gy * PIXEL_CELL + 1, 2, 2);
            ctx.fillRect(gx * PIXEL_CELL + 4, gy * PIXEL_CELL + 1, 2, 2);
          } else {
            ctx.fillRect(gx * PIXEL_CELL + 4, gy * PIXEL_CELL + 1, 2, 2);
            ctx.fillRect(gx * PIXEL_CELL + 4, gy * PIXEL_CELL + 4, 2, 2);
          }
        } else {
          const inset = s >= 5 ? 2 : s >= 3 ? 1 : 0.5;
          fillCell(gx, gy, pal.body[s - 1], inset);
        }
      }
    },
    [activeSnakeFruit],
  );

  useEffect(() => {
    const dialog = dialogRef.current;
    dialog?.showModal();
    return () => {
      dialog?.close();
      void audioRef.current?.close().catch(() => {});
      audioRef.current = null;
    };
  }, []);

  useEffect(() => {
    if (completed) completionRef.current?.focus();
  }, [completed]);

  useEffect(() => {
    if (isBoxMode && !running) {
      drawBoxPixelCanvas(snapshot, performance.now(), false);
    }
  }, [drawBoxPixelCanvas, isBoxMode, running, snapshot]);

  useEffect(() => {
    if (startedAt === null) return;
    let frame: number;
    let shownSecond = -1;
    let previousPhase = getBreathworkSnapshot(modeId, setting, performance.now() - startedAt).phase;

    const tick = (now: number) => {
      const next = getBreathworkSnapshot(modeId, setting, now - startedAt);
      haloRef.current?.style.setProperty('--breathwork-scale', String(next.orbScale));
      if (modeId === 'box') drawBoxPixelCanvas(next, now, true);
      const second = Math.floor(next.clampedElapsedMs / 1000);
      if (second !== shownSecond || next.isCompleted) {
        shownSecond = second;
        setElapsedMs(next.clampedElapsedMs);
      }
      if (next.isCompleted) {
        setStartedAt(null);
        return;
      }
      if (chimeOn && next.phase !== previousPhase) playChime(audioRef.current);
      previousPhase = next.phase;
      frame = requestAnimationFrame(tick);
    };

    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [chimeOn, drawBoxPixelCanvas, modeId, setting, startedAt]);

  const reset = (nextMode: BreathworkModeId, nextSetting: number) => {
    setStartedAt(null);
    setElapsedMs(0);
    setEndedEarly(false);
    recordedRef.current = false;
    setRecorded(false);
    lastCornerIdxRef.current = -1;
    ripplesRef.current = [];
    setModeId(nextMode);
    setSetting(nextSetting);
  };

  const stopTimer = () => {
    const actualMs = startedAt === null ? elapsedMs : performance.now() - startedAt;
    setElapsedMs(getBreathworkSnapshot(modeId, setting, actualMs).clampedElapsedMs);
    setStartedAt(null);
  };

  const toggleTimer = () => {
    if (running) {
      stopTimer();
    } else {
      if (chimeOn) void audioRef.current?.resume().catch(() => {});
      setStartedAt(performance.now() - elapsedMs);
    }
  };

  const toggleChime = () => {
    if (!chimeEnabled && window.AudioContext) {
      try {
        audioRef.current ??= new AudioContext();
        void audioRef.current.resume().catch(() => {});
      } catch {
        // Practice still works when audio is unavailable.
      }
    }
    setChimeEnabled(!chimeEnabled);
  };

  const record = () => {
    if (recordedRef.current) return;
    recordedRef.current = true;
    onRecordCalmEntry(buildBreathworkCalmEntry(modeId, elapsedMs / 1000, snakeName));
    setRecorded(true);
  };

  const countdown = modeId === 'mindful'
    ? [Math.floor(snapshot.remainingTotalSec / 60), snapshot.remainingTotalSec % 60]
      .map((value) => String(value).padStart(2, '0')).join(':')
    : String(snapshot.phaseRemainingSec);

  return (
    <dialog
      ref={dialogRef}
      className="breathwork-dialog parchment-note paper-grain m-auto max-h-[calc(100dvh-1.5rem)] w-[calc(100%-1.5rem)] max-w-[460px] overflow-y-auto px-4 py-4 text-[#2F2923] sm:px-6"
      aria-labelledby="breathwork-title"
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
    >
      <header className="flex items-center gap-2">
        <div className="min-w-0 flex-1">
          <h2 id="breathwork-title" className="font-handwritten text-xl font-semibold text-[#3D2F26]">
            {mode.title}
          </h2>
          <p className="mt-0.5 text-xs text-[#6C6156]">{mode.subtitle}</p>
        </div>
        <button
          type="button"
          autoFocus
          onClick={onClose}
          aria-label="关闭呼吸练习"
          className="h-10 w-10 shrink-0 rounded-full text-sm text-[#6C6156] hover:bg-[#F3EDE2]"
        >
          ✕
        </button>
      </header>

      <div role="group" aria-label="练习模式" className="mt-3 grid grid-cols-3 gap-1 rounded-2xl bg-[#EFE4D1]/65 p-1">
        {MODE_TABS.map(({ id, label }) => (
          <button
            key={id}
            type="button"
            aria-pressed={modeId === id}
            onClick={() => {
              if (modeId !== id) reset(id, BREATHWORK_MODES[id].defaultSetting);
            }}
            className="min-h-10 rounded-xl px-1 text-xs whitespace-nowrap text-[#6C6156] hover:bg-[#F3EDE2] aria-pressed:bg-[#FAF5EB] aria-pressed:font-semibold aria-pressed:text-[#3D2F26] aria-pressed:shadow-xs"
          >
            {label}
          </button>
        ))}
      </div>

      {isBoxMode ? (
        <div className="mt-3 flex flex-col items-center">
          <div className="breathwork-pixel-screen relative flex items-center justify-center rounded-xl p-1.5">
            <canvas
              ref={pixelCanvasRef}
              width={PIXEL_CANVAS_SIZE}
              height={PIXEL_CANVAS_SIZE}
              className="breathwork-pixel-canvas block h-[224px] w-[224px] sm:h-[231px] sm:w-[231px]"
              aria-hidden="true"
            />
            {!completed && (
              <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center">
                <p
                  className="font-handwritten text-[17px] leading-tight tracking-wider"
                  style={{ color: boxPalette.text }}
                  aria-live="polite"
                >
                  {snapshot.phaseLabel}
                </p>
                <p role="timer" className="font-handwritten mt-0.5 text-[30px] leading-none tabular-nums text-[#2F2923]">
                  {countdown}
                  <span className="ml-0.5 text-sm text-[#6C6156]">秒</span>
                </p>
              </div>
            )}
          </div>

          {!completed && (
            <>
              <div
                aria-label="方盒呼吸四拍节律"
                className="font-handwritten mt-2.5 flex items-center justify-center gap-2 text-sm text-[#6C6156]"
              >
                {BOX_RHYTHM_STEPS.map((label, idx) => {
                  const active = snapshot.phaseIndex === idx;
                  return (
                    <span
                      key={label}
                      aria-current={active ? 'step' : undefined}
                      style={
                        active
                          ? { background: boxPalette.pillBg, color: boxPalette.text }
                          : undefined
                      }
                      className={`rounded-md px-2 py-0.5 transition ${
                        active ? 'font-semibold opacity-100' : 'opacity-65'
                      }`}
                    >
                      {label}
                    </span>
                  );
                })}
              </div>
              <p className="font-handwritten mt-1 text-center text-[13px] leading-relaxed text-[#6C6156]">
                {snapshot.phaseCue}
              </p>
            </>
          )}
        </div>
      ) : (
        <div className="relative mt-2 grid h-[clamp(216px,34dvh,264px)] place-items-center">
          <div className="relative -mt-8 grid h-48 w-48 place-items-center sm:h-52 sm:w-52">
            <div
              ref={haloRef}
              aria-hidden="true"
              className="breathwork-halos absolute inset-0 rounded-[48%_52%_49%_51%]"
              style={running ? undefined : { '--breathwork-scale': snapshot.orbScale } as CSSProperties}
            />
            {!completed && (
              <div className="relative text-center text-[#2F2923]">
                <p className="font-handwritten text-lg" aria-live="polite">{snapshot.phaseLabel}</p>
                <p role="timer" className="font-handwritten text-[2.1rem] leading-tight tabular-nums">
                  {countdown}
                  {modeId !== 'mindful' && <span className="ml-0.5 text-sm text-[#6C6156]">秒</span>}
                </p>
              </div>
            )}
          </div>
          {!completed && (
            <p className="font-handwritten absolute inset-x-0 bottom-10 text-center text-[13px] leading-relaxed text-[#6C6156]">
              {snapshot.phaseCue}
            </p>
          )}
          <img
            src={SNAKE_SPRITE_PATH[activeSnakeFruit]}
            alt={snakeName || '陪伴小蛇'}
            draggable={false}
            className="absolute bottom-0 left-1/2 h-11 w-11 -translate-x-1/2 object-contain drop-shadow-[0_3px_2px_#3D2F2640]"
          />
        </div>
      )}

      {completed ? (
        <div className="mt-3 space-y-3 text-center">
          <p ref={completionRef} tabIndex={-1} className="font-handwritten text-lg">
            这一段呼吸结束了，不用急着做什么。
          </p>
          <div className="grid grid-cols-2 gap-2">
            {recorded ? (
              <p role="status" className="self-center text-xs text-[#325854]">已夹入一颗「青露果」</p>
            ) : (
              <button type="button" onClick={record} className={actionClass}>
                收下这份平静 · 记一颗青露果
              </button>
            )}
            <button type="button" onClick={onClose} className={actionClass}>直接返回洞屋</button>
          </div>
        </div>
      ) : (
        <>
          <div role="group" aria-label="练习时长" className="mt-2.5 flex justify-center gap-2">
            {mode.presets.map((preset) => (
              <button
                key={preset}
                type="button"
                aria-pressed={setting === preset}
                onClick={() => {
                  if (setting !== preset) reset(modeId, preset);
                }}
                className="min-h-9 rounded-full border border-[#3D2F26]/25 px-3 text-xs text-[#6C6156] hover:bg-[#F3EDE2] aria-pressed:border-[#4F7E7B] aria-pressed:bg-[#8FB9A4]/22 aria-pressed:font-semibold aria-pressed:text-[#325854]"
              >
                {modeId === 'mindful' ? `${preset / 60} 分钟` : `${preset} 轮`}
              </button>
            ))}
          </div>
          <div className="mt-3 flex justify-center gap-2">
            <button
              type="button"
              onClick={toggleTimer}
              className="paper-tag-btn min-h-10 min-w-28 bg-[#4F7E7B]/20 px-4 text-sm font-semibold text-[#2F2923] hover:bg-[#8FB9A4]/45"
            >
              {running ? '暂停' : elapsedMs > 0 ? '继续' : '开始呼吸'}
            </button>
            <button type="button" onClick={() => reset(modeId, setting)} className={actionClass}>
              重置
            </button>
          </div>
          <div className="mt-1 flex min-h-9 flex-wrap justify-center gap-x-3 text-xs text-[#6C6156]">
            <button
              type="button"
              aria-pressed={chimeOn}
              onClick={toggleChime}
              disabled={silentMode}
              className="min-h-9 px-1 enabled:hover:underline"
            >
              提示音：{chimeOn ? '开' : '关'}
            </button>
            {(elapsedMs >= 10000 || (!running && elapsedMs > 0)) && (
              <button
                type="button"
                onClick={() => {
                  stopTimer();
                  setEndedEarly(true);
                }}
                className="min-h-9 px-1 hover:underline"
              >
                提前结束并完成
              </button>
            )}
          </div>
        </>
      )}

      <p className="mt-2 border-t border-[#3D2F26]/12 pt-2 text-center text-[11px] leading-relaxed text-[#6C6156]">
        极简呼吸与正念练习 · 非医疗干预 · 随时可暂停或离开
      </p>
    </dialog>
  );
}
