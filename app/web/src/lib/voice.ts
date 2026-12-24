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
        title: '浏览器内置语音服务当前网络不可达',
        detail:
          '可以用键盘听写或直接打字。若已启用云端转写，也可以改用 SenseVoiceSmall。',
      };
    case 'not-allowed':
    case 'service-not-allowed':
      return {
        fatal: true,
        title: '未获取到浏览器麦克风或语音权限',
        detail:
          '请在浏览器地址栏允许本页访问麦克风后点「重试语音」，或直接在下方输入框写下来。',
      };
    case 'audio-capture':
      return {
        fatal: true,
        title: '未检测到可用的麦克风设备',
        detail: '请检查系统麦克风输入设备是否正常连接，或直接写下此刻的想法。',
      };
    case 'no-speech':
      return {
        fatal: false,
        title: '还在安静听你说…',
        detail: '没关系，慢慢说。暂停后可以改字。',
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
