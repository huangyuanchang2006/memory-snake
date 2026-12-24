import { mergeSpeechTranscript } from './voice';

/** Recognition events contain only the results for the current recognizer. */
export class SpeechTranscript {
  private completed = '';
  private current = '';

  update(finalSegments: string[], interim: string): string {
    this.current = finalSegments.join('') + interim;
    return this.text;
  }

  completeRecognizer(): void {
    this.completed += this.current;
    this.current = '';
  }

  get text(): string {
    return mergeSpeechTranscript([this.completed, this.current], '');
  }
}

// Only the last recognition segment is provisional. Never rewrite a corrected prefix.
export function appendDictation(prefix: string, segment: string): string {
  const words = segment.trim();
  if (!words) return prefix;
  const separate = /[a-z0-9]$/i.test(prefix) && /^[a-z0-9]/i.test(words);
  return prefix + (separate ? ' ' : '') + words;
}
