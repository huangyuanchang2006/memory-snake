import { describe, expect, it } from 'vitest';
import {
  diagnoseSpeechRecognitionError,
  formatRecordingElapsed,
  mergeSpeechTranscript,
  pickSupportedAudioMimeType,
} from './voice';

describe('voice input helpers', () => {
  it('picks the first supported MediaRecorder mime type', () => {
    expect(pickSupportedAudioMimeType((m) => m === 'audio/mp4')).toBe('audio/mp4');
    expect(pickSupportedAudioMimeType(() => false)).toBeUndefined();
    expect(pickSupportedAudioMimeType(undefined)).toBeUndefined();
  });

  it('formats elapsed recording seconds as MM:SS', () => {
    expect(formatRecordingElapsed(0)).toBe('00:00');
    expect(formatRecordingElapsed(9)).toBe('00:09');
    expect(formatRecordingElapsed(75)).toBe('01:15');
    expect(formatRecordingElapsed(-3)).toBe('00:00');
  });

  it('treats network/permission errors as fatal with actionable guidance and keeps no-speech non-fatal', () => {
    const net = diagnoseSpeechRecognitionError('network');
    expect(net.fatal).toBe(true);
    expect(net.detail).toContain('SenseVoiceSmall');

    const noSpeech = diagnoseSpeechRecognitionError('no-speech');
    expect(noSpeech.fatal).toBe(false);
  });

  it('merges final and interim speech segments cleanly', () => {
    expect(mergeSpeechTranscript(['今天有点累，', '但风很舒服'], '呀 ')).toBe('今天有点累，但风很舒服呀');
  });
});
