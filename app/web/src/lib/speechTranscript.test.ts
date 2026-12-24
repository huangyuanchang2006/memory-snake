import { describe, expect, it } from 'vitest';
import { SpeechTranscript, appendDictation } from './speechTranscript';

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

describe('editable dictation', () => {
  it('keeps manual edits, newlines, and English word boundaries between takes', () => {
    expect(appendDictation('今天改了两字，', '  然后就好了  ')).toBe('今天改了两字，然后就好了');
    expect(appendDictation('first line\n', 'next')).toBe('first line\nnext');
    expect(appendDictation('I feel', 'calm')).toBe('I feel calm');
    expect(appendDictation('前文 ', '  ')).toBe('前文 ');
  });

  it('never truncates the last words of a take or duplicates an interim result', () => {
    const segment = new SpeechTranscript();
    const prefix = '我'.repeat(1999);
    expect(appendDictation(prefix, segment.update([], '在'))).toBe(prefix + '在');
    expect(appendDictation(prefix, segment.update(['在这里'], ''))).toBe(prefix + '在这里');
  });
});
