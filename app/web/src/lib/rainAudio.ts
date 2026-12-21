type RainMode = 'off' | 'preview' | 'continuous';
type OpenRain = (durationMs: number | undefined, onFailure: () => void) => () => void;

function openGlassRain(durationMs: number | undefined, onFailure: () => void) {
  const context = new AudioContext();
  const close = () => { if (context.state !== 'closed') void context.close().catch(() => {}); };
  try {
    const buffer = context.createBuffer(1, context.sampleRate * 4, context.sampleRate);
    const samples = buffer.getChannelData(0);
    let dropAge = 1;
    let pitch = 1600;
    for (let i = 0; i < samples.length; i++) {
      if (Math.random() < 9 / context.sampleRate) {
        dropAge = 0;
        pitch = 900 + Math.random() * 1400;
      }
      samples[i] = (Math.random() * 2 - 1) * 0.45
        + Math.sin(2 * Math.PI * pitch * dropAge) * Math.exp(-80 * dropAge) * 0.3;
      dropAge += 1 / context.sampleRate;
    }
    const source = context.createBufferSource();
    source.buffer = buffer;
    source.loop = true;
    const filter = context.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 2400;
    const gain = context.createGain();
    const now = context.currentTime;
    gain.gain.setValueAtTime(0, now);
    const seconds = durationMs === undefined ? Infinity : durationMs / 1000;
    gain.gain.linearRampToValueAtTime(0.22, now + Math.min(0.25, seconds / 3));
    if (Number.isFinite(seconds)) {
      gain.gain.setValueAtTime(0.22, now + seconds - Math.min(seconds / 3, 0.8));
      gain.gain.linearRampToValueAtTime(0, now + seconds);
    }
    source.connect(filter).connect(gain).connect(context.destination);
    source.start();
    void context.resume().catch(onFailure);
    return close;
  } catch (error) {
    close();
    throw error;
  }
}

export function createRainController(open: OpenRain = openGlassRain) {
  let mode: RainMode = 'off';
  let release: (() => void) | undefined;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let generation = 0;
  const listeners = new Set<() => void>();
  function update(next: RainMode) {
    mode = next;
    listeners.forEach(listener => listener());
  }
  function stop() {
    generation++;
    clearTimeout(timer);
    release?.();
    release = undefined;
    update('off');
  }
  function play(duration?: number, onEnd?: () => void) {
    stop();
    const current = generation;
    try {
      release = open(duration, () => { if (current === generation) stop(); });
    } catch {
      return false;
    }
    update(duration === undefined ? 'continuous' : 'preview');
    if (duration !== undefined) {
      timer = setTimeout(() => {
        stop();
        onEnd?.();
      }, duration);
    }
    return true;
  }
  return {
    start: () => play(),
    stop,
    startPreview: (durationMs = 12000, onEnd?: () => void) => play(durationMs, onEnd),
    getSnapshot: () => mode,
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => { listeners.delete(listener); };
    },
  };
}

export const rainAudio = createRainController();
