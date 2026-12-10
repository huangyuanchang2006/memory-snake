export type BreathworkModeId = 'box' | 'relax_478' | 'mindful';
type BreathworkPhase = 'inhale' | 'hold_in' | 'exhale' | 'hold_out' | 'mindful';

interface Phase {
  id: BreathworkPhase;
  durationSec: number;
  label: string;
  cue: string;
}

interface Mode {
  title: string;
  subtitle: string;
  presets: readonly number[];
  defaultSetting: number;
  phases: readonly Phase[];
}

export const BREATHWORK_MODES: Record<BreathworkModeId, Mode> = {
  box: {
    title: '方盒呼吸 · 4-4-4-4',
    subtitle: '稳住呼吸节奏，适合思绪纷乱时',
    presets: [3, 4, 6],
    defaultSetting: 4,
    phases: [
      { id: 'inhale', durationSec: 4, label: '轻吸气', cue: '慢慢吸气，让肩颈松下来' },
      { id: 'hold_in', durationSec: 4, label: '轻屏息', cue: '轻轻停住，不费力' },
      { id: 'exhale', durationSec: 4, label: '缓呼气', cue: '缓缓吐出，把紧绷放掉' },
      { id: 'hold_out', durationSec: 4, label: '静停顿', cue: '在空白里安静待一会儿' },
    ],
  },
  relax_478: {
    title: '4-7-8 放松呼吸',
    subtitle: '拉长呼气节奏，适合睡前或感到紧绷时',
    presets: [3, 4, 6],
    defaultSetting: 4,
    phases: [
      { id: 'inhale', durationSec: 4, label: '鼻尖轻吸', cue: '经鼻安静吸气' },
      { id: 'hold_in', durationSec: 7, label: '温柔屏息', cue: '轻轻留住这口气' },
      { id: 'exhale', durationSec: 8, label: '缓缓吐气', cue: '像吹动羽毛一样慢慢呼出' },
    ],
  },
  mindful: {
    title: '极简正念静坐',
    subtitle: '不追赶节拍，只安静陪自己待一会儿',
    presets: [60, 180, 300],
    defaultSetting: 60,
    phases: [{ id: 'mindful', durationSec: 60, label: '自然呼吸', cue: '留意气息进出，走神了就轻轻回来' }],
  },
};

function getOrbScale(phase: BreathworkPhase, progress: number, elapsedMs: number) {
  if (phase === 'mindful') return 0.85 + 0.09 * Math.sin((elapsedMs / 8000) * 2 * Math.PI);
  if (phase === 'hold_in') return 1;
  if (phase === 'hold_out') return 0.64;

  const eased = progress < 0.5 ? 4 * progress ** 3 : 1 - (-2 * progress + 2) ** 3 / 2;
  return phase === 'inhale' ? 0.64 + 0.36 * eased : 1 - 0.36 * eased;
}

export function getBreathworkSnapshot(modeId: BreathworkModeId, settingValue: number, elapsedMs: number) {
  const mode = BREATHWORK_MODES[modeId];
  const mindful = modeId === 'mindful';
  const setting = Number.isFinite(settingValue) && settingValue >= 1
    ? Math.floor(settingValue)
    : mode.defaultSetting;
  const totalCycles = mindful ? 1 : setting;
  const cycleMs = 1000 * (mindful ? setting : mode.phases.reduce((sum, phase) => sum + phase.durationSec, 0));
  const totalMs = cycleMs * totalCycles;
  const clampedElapsedMs = Math.min(totalMs, Math.max(0, Number.isNaN(elapsedMs) ? 0 : elapsedMs));
  const isCompleted = clampedElapsedMs === totalMs;
  const currentCycle = Math.min(totalCycles, Math.floor(clampedElapsedMs / cycleMs) + 1);
  let phaseElapsedMs = clampedElapsedMs - (currentCycle - 1) * cycleMs;
  let phaseIndex = 0;
  while (
    phaseIndex < mode.phases.length - 1 &&
    phaseElapsedMs >= mode.phases[phaseIndex].durationSec * 1000
  ) {
    phaseElapsedMs -= mode.phases[phaseIndex].durationSec * 1000;
    phaseIndex += 1;
  }

  const phase = mode.phases[phaseIndex];
  const phaseMs = mindful ? cycleMs : phase.durationSec * 1000;
  const phaseProgress = phaseElapsedMs / phaseMs;
  const boxLapProgress = modeId === 'box' ? (phaseIndex + phaseProgress) / mode.phases.length : null;
  return {
    totalMs,
    clampedElapsedMs,
    remainingTotalSec: Math.ceil((totalMs - clampedElapsedMs) / 1000),
    overallProgress: clampedElapsedMs / totalMs,
    isCompleted,
    currentCycle,
    totalCycles,
    phaseIndex,
    phase: phase.id,
    phaseLabel: phase.label,
    phaseCue: phase.cue,
    phaseProgress,
    phaseRemainingSec: Math.ceil((phaseMs - phaseElapsedMs) / 1000),
    orbScale: getOrbScale(phase.id, phaseProgress, clampedElapsedMs),
    boxLapProgress,
  };
}

export const BOX_PIXEL_GRID = 33;
export const BOX_PIXEL_CENTER = 16;
export const BOX_PIXEL_CORNER_INDICES = [0, 20, 40, 60] as const;

/**
 * 33x33 odd-grid chamfered square loop (ring 5..27, exact center = 16,16).
 * 80 cells total (20 cells per 4s edge), clockwise starting from top-right chamfer (26, 6).
 */
export const BOX_PIXEL_LOOP: readonly (readonly [number, number])[] = (() => {
  const loop: [number, number][] = [];
  loop.push([26, 6]);
  for (let y = 7; y <= 25; y += 1) loop.push([27, y]);
  loop.push([26, 26]);
  for (let x = 25; x >= 7; x -= 1) loop.push([x, 27]);
  loop.push([6, 26]);
  for (let y = 25; y >= 7; y -= 1) loop.push([5, y]);
  loop.push([6, 6]);
  for (let x = 7; x <= 25; x += 1) loop.push([x, 5]);
  return loop;
})();

export function getBoxPixelHeadIndex(boxLapProgress: number): number {
  const wrapped = ((boxLapProgress % 1) + 1) % 1;
  return Math.floor(wrapped * BOX_PIXEL_LOOP.length) % BOX_PIXEL_LOOP.length;
}

export function buildBreathworkCalmEntry(
  modeId: BreathworkModeId,
  actualDurationSec: number,
  snakeName: string,
) {
  const seconds = Number.isFinite(actualDurationSec) ? Math.max(0, Math.round(actualDurationSec)) : 0;
  const minutes = Math.floor(seconds / 60);
  const remainder = seconds % 60;
  const duration = [minutes ? `${minutes} 分` : '', remainder || !minutes ? `${remainder} 秒` : '']
    .filter(Boolean)
    .join(' ');
  const name = snakeName.trim();
  const summary = `完成了一段 ${BREATHWORK_MODES[modeId].title}（约 ${duration}）`;
  return {
    rawText: `${summary}。`,
    cleanedText: `${summary}，让节奏慢慢静下来。`,
    fruitType: 'calm_dew' as const,
    reply: name && name.length <= 16
      ? `「${name}」安静地陪着你。`
      : '这一刻，小蛇安静地陪着你。',
  };
}
