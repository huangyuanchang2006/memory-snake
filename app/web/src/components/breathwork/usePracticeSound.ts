import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { rainAudio } from '../../lib/rainAudio';

export function usePracticeSound(silent: boolean, unlocked: boolean, paused: boolean) {
  const [chime, setChime] = useState(false);
  const [unavailable, setUnavailable] = useState(false);
  const rain = useSyncExternalStore(rainAudio.subscribe, rainAudio.getSnapshot, () => 'off' as const);
  const audio = useRef<AudioContext | null>(null);
  const [rainPaused, setRainPaused] = useState(false);
  const tone = useRef<OscillatorNode | null>(null);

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
  const play = useCallback(() => {
    const context = audio.current;
    if (!chime || silent || context?.state !== 'running') return;
    const now = context.currentTime;
    const oscillator = context.createOscillator();
    tone.current = oscillator;
    const volume = context.createGain();
    oscillator.type = 'sine';
    oscillator.frequency.value = 523.25;
    volume.gain.setValueAtTime(0, now);
    volume.gain.linearRampToValueAtTime(0.034, now + 0.05);
    volume.gain.exponentialRampToValueAtTime(0.001, now + 0.48);
    oscillator.connect(volume);
    volume.connect(context.destination);
    oscillator.start(now);
    oscillator.stop(now + 0.5);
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
