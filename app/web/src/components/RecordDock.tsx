import { useCallback, useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { requestAudioTranscription } from '../lib/api';
import {
  diagnoseSpeechRecognitionError,
  formatRecordingElapsed,
  mergeSpeechTranscript,
  pickSupportedAudioMimeType,
  type SpeechErrorDiagnosis,
} from '../lib/voice';

interface RecordDockProps {
  aiMode: 'siliconflow' | 'fallback';
  silentMode: boolean;
  isSubmitting: boolean;
  composerOpen: boolean;
  voiceStartNonce?: number;
  onComposerOpenChange: (open: boolean) => void;
  onRecordingChange: (recording: boolean) => void;
  onToggleSilentMode: () => void;
  onSubmitThought: (payload: { text: string; source: 'voice' | 'text' }) => Promise<void>;
}

interface SpeechRecognitionResultLike {
  isFinal?: boolean;
  0?: { transcript: string };
}

interface SpeechRecognitionEventLike {
  resultIndex?: number;
  results: ArrayLike<SpeechRecognitionResultLike>;
}

interface SpeechRecognitionLike {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  maxAlternatives: number;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  onerror: ((event: { error: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort?: () => void;
}

type SpeechRecognitionCtor = new () => SpeechRecognitionLike;

type VoiceModeState =
  | 'idle'
  | 'recording_cloud'
  | 'transcribing'
  | 'listening_browser'
  | 'fallback_help';

function getBrowserSpeechRecognition(): SpeechRecognitionCtor | null {
  if (typeof window === 'undefined') return null;
  const w = window as unknown as {
    SpeechRecognition?: SpeechRecognitionCtor;
    webkitSpeechRecognition?: SpeechRecognitionCtor;
  };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

export function RecordDock({
  aiMode,
  silentMode,
  isSubmitting,
  composerOpen,
  voiceStartNonce = 0,
  onComposerOpenChange,
  onRecordingChange,
  onToggleSilentMode,
  onSubmitThought,
}: RecordDockProps) {
  const [textDraft, setTextDraft] = useState('');
  const [voiceState, setVoiceState] = useState<VoiceModeState>('idle');
  const [elapsedSec, setElapsedSec] = useState(0);
  const [liveTranscript, setLiveTranscript] = useState('');
  const [volumeLevel, setVolumeLevel] = useState(0);
  const [diagnosis, setDiagnosis] = useState<SpeechErrorDiagnosis | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const discardCloudRef = useRef(false);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const meterRafRef = useRef<number | null>(null);

  const speechRecRef = useRef<SpeechRecognitionLike | null>(null);
  const userStoppedSpeechRef = useRef(false);
  const fatalSpeechErrorRef = useRef(false);
  const finalSegmentsRef = useRef<string[]>([]);
  const latestTranscriptRef = useRef('');
  const timerRef = useRef<number | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const lastVoiceNonceRef = useRef(voiceStartNonce);

  const isVoiceActive =
    voiceState === 'recording_cloud' ||
    voiceState === 'transcribing' ||
    voiceState === 'listening_browser';

  useEffect(() => {
    onRecordingChange(isVoiceActive);
  }, [isVoiceActive, onRecordingChange]);

  useEffect(() => {
    if (composerOpen || voiceState === 'fallback_help') {
      window.setTimeout(() => textareaRef.current?.focus(), 60);
    }
  }, [composerOpen, voiceState]);

  const stopElapsedTimer = useCallback(() => {
    if (timerRef.current !== null) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
  }, []);

  const startElapsedTimer = useCallback(() => {
    stopElapsedTimer();
    setElapsedSec(0);
    timerRef.current = window.setInterval(() => {
      setElapsedSec((prev) => prev + 1);
    }, 1000);
  }, [stopElapsedTimer]);

  const stopVolumeMeter = useCallback(() => {
    if (meterRafRef.current !== null) {
      window.cancelAnimationFrame(meterRafRef.current);
      meterRafRef.current = null;
    }
    if (audioCtxRef.current) {
      void audioCtxRef.current.close().catch(() => {});
      audioCtxRef.current = null;
    }
    setVolumeLevel(0);
  }, []);

  const startVolumeMeter = useCallback(
    (stream: MediaStream) => {
      stopVolumeMeter();
      try {
        const AudioCtx =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
        if (!AudioCtx) return;
        const ctx = new AudioCtx();
        const analyser = ctx.createAnalyser();
        analyser.fftSize = 256;
        const source = ctx.createMediaStreamSource(stream);
        source.connect(analyser);
        audioCtxRef.current = ctx;

        const data = new Uint8Array(analyser.frequencyBinCount);
        const tick = () => {
          analyser.getByteTimeDomainData(data);
          let peak = 0;
          for (let i = 0; i < data.length; i += 1) {
            const dev = Math.abs(data[i] - 128) / 128;
            if (dev > peak) peak = dev;
          }
          setVolumeLevel(Math.min(1, peak * 2.4));
          meterRafRef.current = window.requestAnimationFrame(tick);
        };
        meterRafRef.current = window.requestAnimationFrame(tick);
      } catch {
        // Metering is optional; never block recording
      }
    },
    [stopVolumeMeter],
  );

  const cleanupMedia = useCallback(() => {
    stopVolumeMeter();
    mediaRecorderRef.current = null;
    if (mediaStreamRef.current) {
      for (const track of mediaStreamRef.current.getTracks()) {
        track.stop();
      }
      mediaStreamRef.current = null;
    }
    chunksRef.current = [];
  }, [stopVolumeMeter]);

  useEffect(() => {
    return () => {
      userStoppedSpeechRef.current = true;
      stopElapsedTimer();
      try {
        speechRecRef.current?.abort?.();
        speechRecRef.current?.stop();
      } catch {
        // ignore
      }
      speechRecRef.current = null;
      cleanupMedia();
    };
  }, [cleanupMedia, stopElapsedTimer]);

  const cancelVoiceSession = useCallback(() => {
    userStoppedSpeechRef.current = true;
    fatalSpeechErrorRef.current = false;
    stopElapsedTimer();

    if (speechRecRef.current) {
      try {
        speechRecRef.current.abort?.();
        speechRecRef.current.stop();
      } catch {
        // ignore
      }
      speechRecRef.current = null;
    }

    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      discardCloudRef.current = true;
      mediaRecorderRef.current.stop();
    } else {
      cleanupMedia();
    }

    finalSegmentsRef.current = [];
    latestTranscriptRef.current = '';
    setLiveTranscript('');
    setDiagnosis(null);
    setStatusMessage(null);
    setVoiceState('idle');
  }, [cleanupMedia, stopElapsedTimer]);

  const finishAndSubmitVoice = useCallback(() => {
    if (voiceState === 'recording_cloud') {
      if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
        discardCloudRef.current = false;
        stopElapsedTimer();
        mediaRecorderRef.current.stop();
      }
      return;
    }

    if (voiceState === 'listening_browser') {
      userStoppedSpeechRef.current = true;
      stopElapsedTimer();
      const captured = latestTranscriptRef.current.trim();
      if (speechRecRef.current) {
        try {
          speechRecRef.current.stop();
        } catch {
          // ignore
        }
        speechRecRef.current = null;
      }
      finalSegmentsRef.current = [];
      latestTranscriptRef.current = '';
      setLiveTranscript('');
      setVoiceState('idle');

      if (captured) {
        setDiagnosis(null);
        setStatusMessage(null);
        void onSubmitThought({ text: captured, source: 'voice' });
      } else {
        setDiagnosis({
          fatal: false,
          title: '刚才没有识别到清晰的语音内容',
          detail: '可以点「重试语音」靠近麦克风再说一遍，或直接在下方输入文字。',
        });
        setVoiceState('fallback_help');
      }
    }
  }, [onSubmitThought, stopElapsedTimer, voiceState]);

  const startBrowserSpeechSession = useCallback(() => {
    const SpeechRec = getBrowserSpeechRecognition();
    if (!SpeechRec) {
      setDiagnosis({
        fatal: true,
        title: '当前浏览器不支持原生语音识别',
        detail:
          '在 app/server/.env 配置 SiliconFlow AI_API_KEY 并重启后可启用跨浏览器录音转写；此刻可直接在下方输入文字。',
      });
      setVoiceState('fallback_help');
      return;
    }

    userStoppedSpeechRef.current = false;
    fatalSpeechErrorRef.current = false;
    finalSegmentsRef.current = [];
    latestTranscriptRef.current = '';
    setLiveTranscript('');
    setDiagnosis(null);
    setStatusMessage('正在听你说，实时字幕会显示在下方，说完点击「说完发送」…');
    setVoiceState('listening_browser');
    startElapsedTimer();

    const launchRecognizer = () => {
      try {
        const rec = new SpeechRec();
        rec.lang = 'zh-CN';
        rec.continuous = true;
        rec.interimResults = true;
        rec.maxAlternatives = 1;
        speechRecRef.current = rec;

        rec.onresult = (event) => {
          const finals: string[] = [];
          let interim = '';
          for (let i = 0; i < event.results.length; i += 1) {
            const item = event.results[i];
            const piece = item?.[0]?.transcript ?? '';
            if (!piece) continue;
            if (item.isFinal) {
              finals.push(piece);
            } else {
              interim += piece;
            }
          }
          finalSegmentsRef.current = finals;
          const merged = mergeSpeechTranscript(finals, interim);
          latestTranscriptRef.current = merged;
          setLiveTranscript(merged);
        };

        rec.onerror = (event) => {
          const diag = diagnoseSpeechRecognitionError(event.error);
          if (diag.fatal) {
            fatalSpeechErrorRef.current = true;
            stopElapsedTimer();
            speechRecRef.current = null;
            setDiagnosis(diag);
            setStatusMessage(null);
            // Keep panel visibly open instead of collapsing in <1s
            if (latestTranscriptRef.current.trim()) {
              setTextDraft(latestTranscriptRef.current.trim());
            }
            setVoiceState('fallback_help');
          } else {
            setStatusMessage(diag.detail);
          }
        };

        rec.onend = () => {
          speechRecRef.current = null;
          if (userStoppedSpeechRef.current || fatalSpeechErrorRef.current) {
            return;
          }
          // Browser speech API sometimes ends early after silence; keep listening until user stops
          window.setTimeout(() => {
            if (!userStoppedSpeechRef.current && !fatalSpeechErrorRef.current) {
              launchRecognizer();
            }
          }, 120);
        };

        rec.start();
      } catch {
        fatalSpeechErrorRef.current = true;
        stopElapsedTimer();
        speechRecRef.current = null;
        setDiagnosis({
          fatal: true,
          title: '无法启动浏览器语音识别',
          detail: '请检查麦克风权限，或直接在下方写下此刻的想法。',
        });
        setVoiceState('fallback_help');
      }
    };

    launchRecognizer();
  }, [startElapsedTimer, stopElapsedTimer]);

  const startCloudRecorderSession = useCallback(async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      mediaStreamRef.current = stream;
      chunksRef.current = [];
      discardCloudRef.current = false;

      const mimeType = pickSupportedAudioMimeType((m) => MediaRecorder.isTypeSupported(m));
      const recorder = mimeType ? new MediaRecorder(stream, { mimeType }) : new MediaRecorder(stream);
      mediaRecorderRef.current = recorder;

      recorder.ondataavailable = (event) => {
        if (event.data.size > 0) chunksRef.current.push(event.data);
      };

      recorder.onstop = async () => {
        stopElapsedTimer();
        const wasDiscarded = discardCloudRef.current;
        const resolvedMime = recorder.mimeType || mimeType || 'audio/webm';
        const blob = new Blob(chunksRef.current, { type: resolvedMime });
        cleanupMedia();

        if (wasDiscarded) {
          setVoiceState('idle');
          return;
        }

        if (blob.size < 200) {
          setDiagnosis({
            fatal: false,
            title: '录音时间太短，没有录到有效声音',
            detail: '可以点「重试语音」多说两秒，或直接写下文字。',
          });
          setVoiceState('fallback_help');
          return;
        }

        setVoiceState('transcribing');
        setStatusMessage('正在通过 SenseVoiceSmall 将你的话转成文字…');
        try {
          const ext = resolvedMime.includes('mp4') ? 'm4a' : 'webm';
          const result = await requestAudioTranscription(blob, `voice-note.${ext}`);
          if (result.ok && result.rawText) {
            setVoiceState('idle');
            setStatusMessage(null);
            setDiagnosis(null);
            await onSubmitThought({ text: result.rawText, source: 'voice' });
          } else {
            setDiagnosis({
              fatal: true,
              title: '云端语音转写未能完成',
              detail: result.ok ? '未识别出有效文字，可以重试或直接输入。' : result.message,
            });
            setVoiceState('fallback_help');
          }
        } catch {
          setDiagnosis({
            fatal: true,
            title: '语音转写连接失败',
            detail: '请检查本地后端服务是否运行，此刻可以直接在下方输入文字。',
          });
          setVoiceState('fallback_help');
        }
      };

      // Flush chunks every 250ms so even brief recordings produce complete blobs
      recorder.start(250);
      startVolumeMeter(stream);
      startElapsedTimer();
      setDiagnosis(null);
      setStatusMessage('正在录音（SenseVoiceSmall 国内直连），说完点击「说完发送」…');
      setVoiceState('recording_cloud');
    } catch {
      cleanupMedia();
      setDiagnosis({
        fatal: true,
        title: '未能开启麦克风权限',
        detail: '请在浏览器地址栏允许访问麦克风后点「重试语音」，或直接在下方输入文字。',
      });
      setVoiceState('fallback_help');
    }
  }, [cleanupMedia, onSubmitThought, startElapsedTimer, startVolumeMeter, stopElapsedTimer]);

  const startVoiceFlow = useCallback(() => {
    if (isSubmitting || voiceState === 'transcribing') return;
    onComposerOpenChange(false);

    if (
      aiMode === 'siliconflow' &&
      typeof navigator !== 'undefined' &&
      typeof navigator.mediaDevices?.getUserMedia === 'function' &&
      typeof MediaRecorder !== 'undefined'
    ) {
      void startCloudRecorderSession();
      return;
    }

    startBrowserSpeechSession();
  }, [
    aiMode,
    isSubmitting,
    onComposerOpenChange,
    startBrowserSpeechSession,
    startCloudRecorderSession,
    voiceState,
  ]);

  useEffect(() => {
    if (voiceStartNonce > lastVoiceNonceRef.current) {
      lastVoiceNonceRef.current = voiceStartNonce;
      startVoiceFlow();
    }
  }, [startVoiceFlow, voiceStartNonce]);

  const handleVoiceButtonClick = () => {
    if (isSubmitting || voiceState === 'transcribing') return;
    if (voiceState === 'recording_cloud' || voiceState === 'listening_browser') {
      finishAndSubmitVoice();
      return;
    }
    startVoiceFlow();
  };

  const handleSubmitText = async () => {
    const trimmed = textDraft.trim();
    if (!trimmed || isSubmitting) return;
    setTextDraft('');
    setDiagnosis(null);
    setStatusMessage(null);
    setVoiceState('idle');
    onComposerOpenChange(false);
    await onSubmitThought({ text: trimmed, source: 'text' });
  };

  const showTextSheet = composerOpen || voiceState === 'fallback_help';

  return (
    <div className="w-full">
      {/* Active Voice Recording / Live Transcript Panel */}
      <AnimatePresence>
        {(voiceState === 'recording_cloud' ||
          voiceState === 'listening_browser' ||
          voiceState === 'transcribing') && (
          <motion.div
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 8 }}
            transition={{ duration: 0.18 }}
            className="parchment-note mb-2.5 p-3.5"
            role="status"
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="inline-block h-2.5 w-2.5 animate-pulse rounded-full bg-[#C96458]" />
                <span className="text-xs font-semibold text-[#2F2923]">
                  {voiceState === 'transcribing'
                    ? '正在轻声转写…'
                    : voiceState === 'recording_cloud'
                      ? '正在录音（云端转写）'
                      : '正在聆听（实时字幕）'}
                </span>
              </div>
              <span className="font-mono text-xs text-[#6C6156]">
                {formatRecordingElapsed(elapsedSec)}
              </span>
            </div>

            {voiceState === 'recording_cloud' && (
              <div className="mt-2.5 flex h-6 items-end justify-center gap-1" aria-hidden="true">
                {[0.35, 0.65, 1, 0.8, 0.55, 0.9, 0.45].map((weight, idx) => (
                  <span
                    key={idx}
                    className="w-1.5 rounded-full bg-[#4F7E7B] transition-all duration-100"
                    style={{ height: `${Math.max(5, Math.round((0.2 + volumeLevel * weight) * 22))}px` }}
                  />
                ))}
              </div>
            )}

            {voiceState === 'listening_browser' && (
              <div className="mt-2 min-h-[42px] rounded-xl border border-[#3D2F26]/25 bg-[#F3EDE2]/75 px-3 py-2 text-sm text-[#2F2923]">
                {liveTranscript || (
                  <span className="text-xs text-[#6C6156]">请开口说话，识别到的文字会实时出现在这里…</span>
                )}
              </div>
            )}

            {statusMessage && (
              <p className="mt-2 text-[11px] leading-relaxed text-[#6C6156]">{statusMessage}</p>
            )}

            {voiceState !== 'transcribing' && (
              <div className="mt-2.5 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={cancelVoiceSession}
                  className="rounded-xl border border-[#3D2F26]/35 px-3 py-1.5 text-xs text-[#6C6156] hover:border-[#3D2F26]"
                >
                  取消
                </button>
                <button
                  type="button"
                  onClick={finishAndSubmitVoice}
                  className="rounded-xl border border-[#3D2F26] bg-[#3D2F26] px-4 py-1.5 text-xs font-medium text-[#FAF5EB]"
                >
                  说完发送
                </button>
              </div>
            )}
          </motion.div>
        )}
      </AnimatePresence>

      {/* Text Composer & Stay-Open Voice Fallback Panel (never snaps shut in 1s) */}
      <AnimatePresence>
        {showTextSheet && !isVoiceActive && (
          <motion.div
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 8 }}
            transition={{ duration: 0.18 }}
            className="parchment-note mb-2.5 p-3.5"
          >
            {voiceState === 'fallback_help' && diagnosis && (
              <div className="mb-2.5 rounded-xl border border-[#B98B5B]/60 bg-[#F3EDE2] px-3 py-2">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-xs font-semibold text-[#523B26]">{diagnosis.title}</p>
                  <button
                    type="button"
                    onClick={startVoiceFlow}
                    className="shrink-0 rounded-lg border border-[#3D2F26]/40 bg-[#FAF5EB] px-2 py-0.5 text-[10px] font-medium text-[#2F2923] hover:border-[#3D2F26]"
                  >
                    重试语音
                  </button>
                </div>
                <p className="mt-1 text-[11px] leading-relaxed text-[#6C6156]">{diagnosis.detail}</p>
              </div>
            )}

            <div className="flex items-center justify-between gap-2">
              <label
                htmlFor="thoughtComposer"
                className="font-storybook text-[13px] font-semibold text-[#2F2923]"
              >
                对小蛇说一句
              </label>
              <button
                type="button"
                onClick={() => {
                  setVoiceState('idle');
                  setDiagnosis(null);
                  onComposerOpenChange(false);
                }}
                className="text-xs text-[#6C6156] hover:text-[#2F2923]"
              >
                收起
              </button>
            </div>
            <textarea
              id="thoughtComposer"
              ref={textareaRef}
              rows={2}
              maxLength={2000}
              value={textDraft}
              onChange={(e) => setTextDraft(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault();
                  void handleSubmitText();
                } else if (e.key === 'Escape') {
                  setVoiceState('idle');
                  onComposerOpenChange(false);
                }
              }}
              placeholder="不用组织得很完整，想到什么就写什么…"
              className="mt-2 w-full resize-none rounded-xl border border-[#3D2F26]/26 bg-[#FAF5EB]/85 px-3 py-2 text-sm text-[#2F2923] outline-none placeholder:text-[#7F7162] focus:border-[#3D2F26]/70"
            />
            <div className="mt-2 flex items-center justify-between gap-2">
              <span className="text-[11px] text-[#6C6156]">
                {silentMode ? (
                  '纯静默模式：只收果子不出文字回应'
                ) : (
                  <>
                    <span className="hidden sm:inline">Enter 发送 · Shift+Enter 换行</span>
                    <span className="sm:hidden">也可使用输入法语音听写</span>
                  </>
                )}
              </span>
              <button
                type="button"
                disabled={!textDraft.trim() || isSubmitting}
                onClick={() => void handleSubmitText()}
                className="paper-tag-btn border-[#3D2F26] bg-[#433329] px-4 py-1.5 text-xs font-medium text-[#FAF5EB] transition hover:bg-[#352820] disabled:border-[#3D2F26]/30 disabled:bg-[#8C7B6B]/60 disabled:text-[#FAF5EB]"
              >
                {isSubmitting ? '小蛇在听…' : '送给小蛇'}
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Main Bottom Hand-Drawn Paper & Pebble Controls */}
      <div className="dock-tray flex items-center justify-between gap-1.5 px-2 py-2 sm:gap-2.5 sm:px-3 sm:py-2.5">
        {/* Left: Silent Mode Paper Tag */}
        <button
          type="button"
          onClick={onToggleSilentMode}
          aria-pressed={silentMode}
          className={`paper-tag-btn flex min-w-[60px] shrink-0 flex-col items-center px-2 py-1.5 text-[11px] transition sm:min-w-[66px] sm:px-2.5 ${
            silentMode
              ? 'border-[#3D2F26] bg-[#3D2F26] text-[#FAF5EB]'
              : 'bg-[#FAF5EB]/90 text-[#6C6156] hover:border-[#3D2F26] hover:text-[#2F2923]'
          }`}
        >
          <span className="inline-flex items-center gap-1 font-medium">
            <svg viewBox="0 0 16 16" className="h-3 w-3 shrink-0" fill="none" aria-hidden="true">
              <path
                d="M11.8 9.8A4.6 4.6 0 0 1 6.2 4.2a4.6 4.6 0 1 0 5.6 5.6Z"
                stroke="currentColor"
                strokeWidth="1.4"
                strokeLinejoin="round"
              />
            </svg>
            <span>{silentMode ? '静默开' : '纯静默'}</span>
          </span>
          <span className="text-[9px] opacity-80">{silentMode ? '仅动作陪伴' : '文字轻回应'}</span>
        </button>

        {/* Center: Primary Hand-Crafted Pebble / Stamp Voice Button */}
        <button
          type="button"
          disabled={isSubmitting || voiceState === 'transcribing'}
          onClick={handleVoiceButtonClick}
          style={{
            background:
              voiceState === 'recording_cloud' || voiceState === 'listening_browser'
                ? 'linear-gradient(180deg, #CC685B 0%, #B45145 100%)'
                : 'linear-gradient(180deg, #523F33 0%, #3A2C23 100%)',
          }}
          className="pebble-voice-btn flex min-w-0 flex-1 items-center justify-center gap-1.5 whitespace-nowrap px-2.5 py-2.5 text-[13px] font-medium text-[#FAF5EB] transition hover:brightness-105 disabled:opacity-55 sm:gap-2 sm:px-4 sm:text-sm"
        >
          <svg viewBox="0 0 20 20" className="h-4 w-4 shrink-0" fill="none" aria-hidden="true">
            {voiceState === 'recording_cloud' || voiceState === 'listening_browser' ? (
              <rect x="5" y="5" width="10" height="10" rx="2" fill="currentColor" />
            ) : (
              <>
                <rect x="7" y="2.5" width="6" height="9.5" rx="3" stroke="currentColor" strokeWidth="1.7" />
                <path
                  d="M4.5 9.5a5.5 5.5 0 0 0 11 0M10 15v2.5M7.5 17.5h5"
                  stroke="currentColor"
                  strokeWidth="1.7"
                  strokeLinecap="round"
                />
              </>
            )}
          </svg>
          <span className="font-storybook tracking-wide">
            {voiceState === 'transcribing'
              ? '转写中…'
              : isSubmitting
                ? '小蛇在听…'
                : voiceState === 'recording_cloud' || voiceState === 'listening_browser'
                  ? `说完发送 (${formatRecordingElapsed(elapsedSec)})`
                  : '点一下说一句'}
          </span>
        </button>

        {/* Right: Low-key Paper-Tag Text Toggle */}
        <button
          type="button"
          onClick={() => {
            if (isVoiceActive) cancelVoiceSession();
            setVoiceState('idle');
            setDiagnosis(null);
            onComposerOpenChange(!composerOpen);
          }}
          aria-expanded={showTextSheet}
          className={`paper-tag-btn flex min-w-[54px] shrink-0 flex-col items-center px-2 py-1.5 text-[11px] transition sm:min-w-[60px] sm:px-2.5 ${
            showTextSheet
              ? 'border-[#3D2F26] bg-[#3D2F26] text-[#FAF5EB]'
              : 'bg-[#FAF5EB]/90 text-[#2F2923] hover:border-[#3D2F26]'
          }`}
        >
          <span className="inline-flex items-center gap-1 font-medium">
            <svg viewBox="0 0 16 16" className="h-3 w-3 shrink-0" fill="none" aria-hidden="true">
              <path
                d="M11.8 2.8 13.2 4.2 5.6 11.8 3.2 12.6 4 10.2 11.8 2.8Z"
                stroke="currentColor"
                strokeWidth="1.35"
                strokeLinejoin="round"
              />
            </svg>
            <span>文字</span>
          </span>
          <span className="text-[9px] opacity-80">写一句</span>
        </button>
      </div>
    </div>
  );
}
