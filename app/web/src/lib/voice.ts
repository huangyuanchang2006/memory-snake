export const PREFERRED_AUDIO_MIME_TYPES = [
  'audio/webm;codecs=opus',
  'audio/webm',
  'audio/mp4',
  'audio/ogg;codecs=opus',
] as const;

export function pickSupportedAudioMimeType(
  isTypeSupported?: (mimeType: string) => boolean,
): string | undefined {
  if (!isTypeSupported) return undefined;
  return PREFERRED_AUDIO_MIME_TYPES.find((mime) => {
    try {
      return isTypeSupported(mime);
    } catch {
      return false;
    }
  });
}

export function formatRecordingElapsed(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export interface SpeechErrorDiagnosis {
  fatal: boolean;
  title: string;
  detail: string;
}

export function diagnoseSpeechRecognitionError(errorCode: string): SpeechErrorDiagnosis {
  switch (errorCode) {
    case 'network':
      return {
        fatal: true,
        title: '连不上浏览器语音服务',
        detail: '请检查网络后重试，或直接打字。',
      };
    case 'not-allowed':
    case 'service-not-allowed':
      return {
        fatal: true,
        title: '需要麦克风或语音权限',
        detail:
          '请在浏览器中允许麦克风访问后重试，或直接打字。',
      };
    case 'audio-capture':
      return {
        fatal: true,
        title: '找不到麦克风',
        detail: '请检查麦克风连接，或直接打字。',
      };
    case 'no-speech':
      return {
        fatal: false,
        title: '未检测到语音',
        detail: '还没听清，请靠近麦克风。',
      };
    case 'aborted':
      return {
        fatal: true,
        title: '语音监听已停止',
        detail: '你可以重新点击语音按钮，或直接在下方输入文字。',
      };
    default:
      return {
        fatal: true,
        title: `浏览器语音识别暂时不可用（${errorCode || 'unknown'}）`,
        detail:
          '可以重试，或直接打字。',
      };
  }
}

export function mergeSpeechTranscript(finalSegments: string[], interimText: string): string {
  return `${finalSegments.join('')}${interimText}`.trim();
}
