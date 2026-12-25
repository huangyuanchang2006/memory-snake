import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { phaseTones, type BreathworkPhase } from '../../lib/breathwork';
import { rainAudio } from '../../lib/rainAudio';

export function usePracticeSound(silent: boolean, unlocked: boolean, paused: boolean) {
  const [chime, setChime] = useState(false);
  const [unavailable, setUnavailable] = useState(false);
  const rain = useSyncExternalStore(rainAudio.subscribe, rainAudio.getSnapshot, () => 'off' as const);
  const audio = useRef<AudioContext | null>(null);
  const [rainPaused, setRainPaused] = useState(false);
  const tone = useRef<GainNode | null>(null);

  const stop = useCallback(() => {
    rainAudio.stop();
    tone.current = null;
    void audio.current?.close().catch(() => {});
    audio.current = null;
  }, []);
  useEffect(() => {
    if (silent) {
      stop();
      setChime(false);
      setRainPaused(false);
    } else if (!unlocked || rainAudio.getSnapshot() === 'preview') {
      setRainPaused(false);
      rainAudio.stop();
    }
  }, [silent, unlocked, stop]);
  useEffect(() => () => stop(), [stop]);

  function toggleChime() {
    if (silent) return;
    if (chime) {
      setChime(false);
      void audio.current?.close().catch(() => {});
      audio.current = null;
      return;
    }
    try {
      const ctx = new AudioContext();
      audio.current = ctx;
      setChime(true);
      setUnavailable(false);
      void ctx.resume().catch(() => {
        if (audio.current === ctx) {
          setUnavailable(true);
          setChime(false);
          void ctx.close().catch(() => {});
          audio.current = null;
        }
      });
    } catch {
      setUnavailable(true);
    }
  }
  function toggleRain() {
    if (silent || !unlocked) return;
    if (paused) {
      setRainPaused(!rainPaused);
      return;
    }
    if (rain === 'continuous') rainAudio.stop();
    else setUnavailable(!rainAudio.start());
  }
  const play = useCallback((phase?: BreathworkPhase, finished = false) => {
    const context = audio.current;
    if (!chime || silent || context?.state !== 'running') return;
    const notes = finished ? [392, 494] : phase ? phaseTones[phase] : [];
    if (!notes.length) return;
    const output = context.createGain();
    output.connect(context.destination);
    tone.current = output;
    notes.forEach((frequency, index) => {
      const start = context.currentTime + index * 0.32;
      const oscillator = context.createOscillator();
      const volume = context.createGain();
      oscillator.type = 'sine';
      oscillator.frequency.value = frequency;
      volume.gain.setValueAtTime(0, start);
      volume.gain.linearRampToValueAtTime(0.022, start + 0.08);
      volume.gain.exponentialRampToValueAtTime(0.0001, start + 0.6);
      volume.gain.linearRampToValueAtTime(0, start + 0.64);
      oscillator.connect(volume).connect(output);
      oscillator.start(start);
      oscillator.stop(start + 0.65);
      oscillator.onended = () => {
        if (index === notes.length - 1) output.disconnect();
      };
    });
  }, [chime, silent]);
  const pauseSound = useCallback(() => {
    setRainPaused(rainAudio.getSnapshot() === 'continuous');
    rainAudio.stop();
    tone.current?.disconnect();
  }, []);
  function resumeSound() {
    if (silent) return;
    if (rainPaused && unlocked) setUnavailable(!rainAudio.start());
    setRainPaused(false);
    if (chime) void audio.current?.resume().catch(() => setUnavailable(true));
  }
  const finishSound = useCallback(() => {
    setRainPaused(false);
    rainAudio.stop();
  }, []);
  return { chime: chime && !silent, rain: (rain === 'continuous' || rainPaused) && !silent && unlocked,
    finishSound,
    unavailable, play, pauseSound, resumeSound, toggleChime, toggleRain };
}
