import { afterEach, expect, it, vi } from 'vitest';
import { createRainController } from './rainAudio';

afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); });

it('schedules a native fade to silence, releases the context and ends the preview at 12s', () => {
  vi.useFakeTimers();
  const linearRampToValueAtTime = vi.fn();
  const close = vi.fn(() => Promise.resolve());
  const node = { connect: () => node };
  vi.stubGlobal('AudioContext', class {
    currentTime = 0;
    sampleRate = 16000;
    destination = node;
    createBuffer() { return { getChannelData: () => new Float32Array(64) }; }
    createBufferSource() { return { ...node, start: vi.fn() }; }
    createBiquadFilter() { return { ...node, frequency: { value: 0 } }; }
    createGain() { return { ...node, gain: { setValueAtTime: vi.fn(), linearRampToValueAtTime } }; }
    resume() { return Promise.resolve(); }
    close = close;
  });
  const rain = createRainController();
  const ended = vi.fn();
  expect(rain.startPreview(undefined, ended)).toBe(true);
  expect(linearRampToValueAtTime).toHaveBeenCalledWith(0, 12);
  vi.advanceTimersByTime(11999);
  expect(rain.getSnapshot()).toBe('preview');
  vi.advanceTimersByTime(1);
  expect(rain.getSnapshot()).toBe('off');
  expect(ended).toHaveBeenCalledOnce();
  expect(close).toHaveBeenCalledOnce();
});

it('replaces a sample with continuous rain and cancels its old deadline', () => {
  vi.useFakeTimers();
  const close = vi.fn();
  const rain = createRainController(() => close);
  const end = vi.fn();
  rain.startPreview(12000, end);
  rain.start();
  vi.runAllTimers();
  expect(rain.getSnapshot()).toBe('continuous');
  expect(close).toHaveBeenCalledOnce();
  expect(end).not.toHaveBeenCalled();
  rain.stop();
  rain.stop();
  expect(close).toHaveBeenCalledTimes(2);
});

it('cancels an active preview on cleanup without firing its completion hint', () => {
  vi.useFakeTimers();
  const rain = createRainController(() => vi.fn());
  const end = vi.fn();
  rain.startPreview(500, end);
  rain.stop();
  vi.runAllTimers();
  expect(rain.getSnapshot()).toBe('off');
  expect(end).not.toHaveBeenCalled();
});

it('recovers from unsupported audio and ignores stale resume failures', () => {
  const rain = createRainController(() => { throw new Error(); });
  expect(rain.start()).toBe(false);
  expect(rain.getSnapshot()).toBe('off');
  const failures: (() => void)[] = [];
  const next = createRainController((_, fail) => { failures.push(fail); return vi.fn(); });
  next.startPreview();
  next.start();
  failures[0]();
  expect(next.getSnapshot()).toBe('continuous');
  failures[1]();
  expect(next.getSnapshot()).toBe('off');
});
