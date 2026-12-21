import { describe, expect, it } from 'vitest';
import { SpeechTranscript } from './speechTranscript';

describe('speech transcription across recognizer restarts', () => {
  it('keeps earlier recognizer results while replacing the current interim', () => {
    const transcript = new SpeechTranscript();
    expect(transcript.update([], '今天好')).toBe('今天好');
    expect(transcript.update(['今天好多了。'], '')).toBe('今天好多了。');
    transcript.completeRecognizer();
    expect(transcript.update([], '谢谢')).toBe('今天好多了。谢谢');
    expect(transcript.update(['谢谢小蛇。'], '')).toBe('今天好多了。谢谢小蛇。');
  });

  it('preserves the last visible interim and spaces when speech recognition ends early', () => {
    const transcript = new SpeechTranscript();
    transcript.update(['I feel '], 'calm ');
    transcript.completeRecognizer();
    transcript.completeRecognizer();
    expect(transcript.update([], 'today')).toBe('I feel calm today');
    expect(new SpeechTranscript().text).toBe('');
  });
});
