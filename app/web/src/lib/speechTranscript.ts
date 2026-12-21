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
