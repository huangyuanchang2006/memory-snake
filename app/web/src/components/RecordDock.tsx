import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { requestAudioTranscription } from '../lib/api';
import { SpeechTranscript } from '../lib/speechTranscript';
import {
  diagnoseSpeechRecognitionError,
  formatRecordingElapsed,
  pickSupportedAudioMimeType,
  type SpeechErrorDiagnosis,
} from '../lib/voice';

interface RecordDockProps {
  aiMode: 'siliconflow' | 'fallback';
  silentMode: boolean;
  isSubmitting: boolean;
  composerOpen: boolean;
  voiceStartNonce?: number;
  voiceDisabled?: boolean;
  textOnly?: boolean;
  journalId?: string;
  onComposerOpenChange: (open: boolean) => void;
  onRecordingChange: (recording: boolean) => void;
  onToggleSilentMode: () => void;
  onSubmitThought: (payload: { text: string; source: 'voice' | 'text' }) => Promise<boolean>;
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
  | 'requesting_mic'
  | 'recording_cloud'
  | 'transcribing'
  | 'listening_browser'
  | 'fallback_help';

interface VoiceSession {
  controller: AbortController;
  finishRequested: boolean;
  transcript: SpeechTranscript;
}

function getBrowserSpeechRecognition(): SpeechRecognitionCtor | null {
  if (typeof window === 'undefined') return null;
  const w = window as unknown as {
    SpeechRecognition?: SpeechRecognitionCtor;
    webkitSpeechRecognition?: SpeechRecognitionCtor;
  };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

export function RecordDock({ isScenePreview, onReturn, onUnlock, journalId, ...props }: RecordDockProps & {
  isScenePreview: boolean;
  onReturn: () => void;
  onUnlock: () => void;
}) {
  const [textDraft, setTextDraft] = useState('');
  if (isScenePreview) return (
    <aside className="parchment-note flex flex-wrap items-center justify-between gap-2 p-3 text-xs">
      <p>这里是温室橱窗，回到小蛇身边就能继续倾诉。</p>
      <button className="paper-tag-btn min-h-9 px-3" onClick={onReturn}>返回继续记录</button>
      <button className="paper-tag-btn min-h-9 px-3" onClick={onUnlock}>¥9.90 · 解锁温室</button>
    </aside>
  );
  return <ActiveRecordDock key={journalId} {...props} textDraft={textDraft} setTextDraft={setTextDraft} />;
}

function ActiveRecordDock({
  textDraft, setTextDraft,
  aiMode,
  silentMode,
  isSubmitting,
  composerOpen,
  voiceStartNonce = 0,
  voiceDisabled = false,
  textOnly = false,
  onComposerOpenChange,
  onRecordingChange,
  onToggleSilentMode,
  onSubmitThought,
}: RecordDockProps & { textDraft: string; setTextDraft: (value: string) => void }) {
  const mounted = useRef(true);
  const [voiceState, setVoiceState] = useState<VoiceModeState>('idle');
  const [elapsedSec, setElapsedSec] = useState(0);
  const [liveTranscript, setLiveTranscript] = useState('');
  const [volumeLevel, setVolumeLevel] = useState(0);
  const [diagnosis, setDiagnosis] = useState<SpeechErrorDiagnosis | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  const sessionRef = useRef<VoiceSession | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const meterRafRef = useRef<number | null>(null);
  const speechRecRef = useRef<SpeechRecognitionLike | null>(null);
  const speechRestartRef = useRef<number | null>(null);
  const timerRef = useRef<number | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const lastVoiceNonceRef = useRef(voiceStartNonce);
  const submittingRef = useRef(false);
  const draftRef = useRef(textDraft);
  const draftRevisionRef = useRef(0);
  const currentProps = useRef({ isSubmitting, voiceDisabled, onSubmitThought, onComposerOpenChange, onRecordingChange });

  const isVoiceActive = voiceState === 'requesting_mic' || voiceState === 'recording_cloud' ||
    voiceState === 'transcribing' || voiceState === 'listening_browser';

  useLayoutEffect(() => {
    currentProps.current = { isSubmitting, voiceDisabled, onSubmitThought, onComposerOpenChange, onRecordingChange };
  }, [isSubmitting, voiceDisabled, onSubmitThought, onComposerOpenChange, onRecordingChange]);

  useLayoutEffect(() => {
    draftRef.current = textDraft;
  }, [textDraft]);

  const changeDraft = useCallback((value: string) => {
    draftRef.current = value;
    draftRevisionRef.current += 1;
    setTextDraft(value);
  }, [setTextDraft]);

  useEffect(() => {
    onRecordingChange(isVoiceActive);
  }, [isVoiceActive, onRecordingChange]);

  useEffect(() => {
    if (composerOpen || voiceState === 'fallback_help') {
      const timeout = window.setTimeout(() => textareaRef.current?.focus(), 60);
      return () => window.clearTimeout(timeout);
    }
  }, [composerOpen, voiceState]);

  useEffect(() => {
    if (voiceState === 'fallback_help') onComposerOpenChange(true);
  }, [voiceState, onComposerOpenChange]);

  const stopElapsedTimer = useCallback(() => {
    if (timerRef.current !== null) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
  }, []);

  const startElapsedTimer = useCallback((session: VoiceSession) => {
    stopElapsedTimer();
    setElapsedSec(0);
    timerRef.current = window.setInterval(() => {
      if (!session.controller.signal.aborted) setElapsedSec((prev) => prev + 1);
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
    if (mounted.current) setVolumeLevel(0);
  }, []);

  const startVolumeMeter = useCallback(
    (stream: MediaStream, session: VoiceSession) => {
      stopVolumeMeter();
      try {
        const AudioCtx = window.AudioContext ||
          (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
        if (!AudioCtx) return;
        const ctx = new AudioCtx();
        audioCtxRef.current = ctx;
        const analyser = ctx.createAnalyser();
        analyser.fftSize = 256;
        const source = ctx.createMediaStreamSource(stream);
        source.connect(analyser);

        const data = new Uint8Array(analyser.frequencyBinCount);
        const tick = () => {
          if (session.controller.signal.aborted) return;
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
        stopVolumeMeter();
      }
    },
    [stopVolumeMeter],
  );

  const cleanupMedia = useCallback(() => {
    stopVolumeMeter();
    const recorder = mediaRecorderRef.current;
    mediaRecorderRef.current = null;
    if (recorder) {
      recorder.ondataavailable = null;
      recorder.onstop = null;
      recorder.onerror = null;
      if (recorder.state !== 'inactive') {
        try { recorder.stop(); } catch { /* already stopped */ }
      }
    }
    if (mediaStreamRef.current) {
      for (const track of mediaStreamRef.current.getTracks()) track.stop();
      mediaStreamRef.current = null;
    }
  }, [stopVolumeMeter]);

  const stopVoiceSession = useCallback(() => {
    const session = sessionRef.current;
    sessionRef.current = null;
    // Invalidate before stopping devices, since stop/abort may dispatch their own events.
    session?.controller.abort();
    stopElapsedTimer();
    if (speechRestartRef.current !== null) {
      window.clearTimeout(speechRestartRef.current);
      speechRestartRef.current = null;
    }
    const recognizer = speechRecRef.current;
    speechRecRef.current = null;
    if (recognizer) {
      recognizer.onresult = null;
      recognizer.onerror = null;
      recognizer.onend = null;
      try {
        if (recognizer.abort) recognizer.abort();
        else recognizer.stop();
      } catch { /* already stopped */ }
    }
    cleanupMedia();
  }, [cleanupMedia, stopElapsedTimer]);

  useLayoutEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      stopVoiceSession();
      currentProps.current.onRecordingChange(false);
    };
  }, [stopVoiceSession]);

  const cancelVoiceSession = useCallback(() => {
    stopVoiceSession();
    setLiveTranscript('');
    setDiagnosis(null);
    setStatusMessage(null);
    setVoiceState('idle');
  }, [stopVoiceSession]);

  useLayoutEffect(() => {
    if ((voiceDisabled || composerOpen || isSubmitting) && sessionRef.current) cancelVoiceSession();
  }, [voiceDisabled, composerOpen, isSubmitting, isVoiceActive, cancelVoiceSession]);

  useEffect(() => {
    const onPageHide = () => {
      if (sessionRef.current) cancelVoiceSession();
    };
    window.addEventListener('pagehide', onPageHide);
    return () => window.removeEventListener('pagehide', onPageHide);
  }, [cancelVoiceSession]);

  const showVoiceFailure = useCallback((error: SpeechErrorDiagnosis) => {
    stopVoiceSession();
    setLiveTranscript('');
    setDiagnosis(error);
    setStatusMessage(null);
    setVoiceState('fallback_help');
  }, [stopVoiceSession]);

  const submitThought = useCallback(async (text: string, source: 'voice' | 'text') => {
    if (submittingRef.current || currentProps.current.isSubmitting) return;
    submittingRef.current = true;
    const revision = draftRevisionRef.current;
    let ok = false;
    try {
      ok = await currentProps.current.onSubmitThought({ text, source });
    } catch {
      // The caller owns the error presentation; keep the draft available for retry.
    } finally {
      submittingRef.current = false;
    }
    if (!mounted.current) return;
    if (ok) {
      if (source === 'text' && draftRevisionRef.current === revision) changeDraft('');
      return;
    }
    if (source === 'voice' && !draftRef.current && draftRevisionRef.current === revision && !currentProps.current.voiceDisabled) {
      changeDraft(text);
    }
    if (!currentProps.current.voiceDisabled) currentProps.current.onComposerOpenChange(true);
  }, [changeDraft]);

  const deliverVoice = useCallback((session: VoiceSession, text: string) => {
    if (sessionRef.current !== session || session.controller.signal.aborted) return;
    cancelVoiceSession();
    void submitThought(text, 'voice');
  }, [cancelVoiceSession, submitThought]);

  const finishAndSubmitVoice = useCallback(() => {
    const session = sessionRef.current;
    if (!session || session.finishRequested) return;
    if (voiceState === 'recording_cloud') {
      const recorder = mediaRecorderRef.current;
      if (recorder && recorder.state !== 'inactive') {
        session.finishRequested = true;
        stopElapsedTimer();
        setVoiceState('transcribing');
        setStatusMessage('正在通过 SenseVoiceSmall 将你的话转成文字…');
        try {
          recorder.stop();
        } catch {
          showVoiceFailure({
            fatal: true,
            title: '未能完成录音',
            detail: '可以点「重试语音」重新录制，或直接写下文字。',
          });
        }
      }
      return;
    }

    if (voiceState === 'listening_browser') {
      const captured = session.transcript.text;
      if (captured) {
        deliverVoice(session, captured);
      } else {
        showVoiceFailure({
          fatal: false,
          title: '刚才没有识别到清晰的语音内容',
          detail: '可以点「重试语音」靠近麦克风再说一遍，或直接在下方输入文字。',
        });
      }
    }
  }, [deliverVoice, showVoiceFailure, stopElapsedTimer, voiceState]);

  const startBrowserSpeechSession = useCallback((session: VoiceSession) => {
    const SpeechRec = getBrowserSpeechRecognition();
    if (!SpeechRec) {
      showVoiceFailure({
        fatal: true,
        title: '当前浏览器不支持原生语音识别',
        detail:
          '可以用输入法听写，或直接在下方写一句。',
      });
      return;
    }

    setStatusMessage('正在听你说，实时字幕会显示在下方，说完点击「说完发送」…');
    setVoiceState('listening_browser');
    startElapsedTimer(session);

    const launchRecognizer = () => {
      if (session.controller.signal.aborted) return;
      try {
        const rec = new SpeechRec();
        rec.lang = 'zh-CN';
        rec.continuous = true;
        rec.interimResults = true;
        rec.maxAlternatives = 1;
        speechRecRef.current = rec;
        const isCurrent = () => !session.controller.signal.aborted && speechRecRef.current === rec;

        rec.onresult = (event) => {
          if (!isCurrent()) return;
          const finals: string[] = [];
          let interim = '';
          for (let i = 0; i < event.results.length; i += 1) {
            const item = event.results[i];
            const piece = item?.[0]?.transcript ?? '';
            if (!piece) continue;
            if (item.isFinal) finals.push(piece);
            else interim += piece;
          }
          setLiveTranscript(session.transcript.update(finals, interim));
        };

        rec.onerror = (event) => {
          if (!isCurrent()) return;
          const diag = diagnoseSpeechRecognitionError(event.error);
          if (diag.fatal) {
            if (session.transcript.text && !draftRef.current) changeDraft(session.transcript.text);
            showVoiceFailure(diag);
          } else {
            setStatusMessage(diag.detail);
          }
        };

        rec.onend = () => {
          if (!isCurrent()) return;
          speechRecRef.current = null;
          rec.onresult = null;
          rec.onerror = null;
          rec.onend = null;
          session.transcript.completeRecognizer();
          // Browsers may end recognition after silence; retain the earlier words across restarts.
          speechRestartRef.current = window.setTimeout(() => {
            if (session.controller.signal.aborted) return;
            speechRestartRef.current = null;
            launchRecognizer();
          }, 120);
        };

        rec.start();
      } catch {
        if (session.controller.signal.aborted) return;
        if (session.transcript.text && !draftRef.current) changeDraft(session.transcript.text);
        showVoiceFailure({
          fatal: true,
          title: '无法启动浏览器语音识别',
          detail: '请检查麦克风权限，或直接在下方写下此刻的想法。',
        });
      }
    };

    launchRecognizer();
  }, [changeDraft, showVoiceFailure, startElapsedTimer]);

  const startCloudRecorderSession = useCallback(async (session: VoiceSession) => {
    const { signal } = session.controller;
    setVoiceState('requesting_mic');
    setStatusMessage('请允许使用麦克风后开始录音。');
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      if (signal.aborted) {
        stream.getTracks().forEach(track => track.stop());
        return;
      }
      mediaStreamRef.current = stream;
      const chunks: Blob[] = [];
      const mimeType = pickSupportedAudioMimeType((m) => MediaRecorder.isTypeSupported(m));
      const recorder = mimeType ? new MediaRecorder(stream, { mimeType }) : new MediaRecorder(stream);
      mediaRecorderRef.current = recorder;

      recorder.ondataavailable = (event) => {
        if (!signal.aborted && mediaRecorderRef.current === recorder && event.data.size > 0) chunks.push(event.data);
      };
      recorder.onerror = () => {
        if (signal.aborted || mediaRecorderRef.current !== recorder) return;
        showVoiceFailure({
          fatal: true,
          title: '录音未能完成',
          detail: '请检查麦克风后点「重试语音」，或直接写下文字。',
        });
      };
      recorder.onstop = async () => {
        if (signal.aborted || mediaRecorderRef.current !== recorder) return;
        stopElapsedTimer();
        const resolvedMime = recorder.mimeType || mimeType || 'audio/webm';
        const blob = new Blob(chunks, { type: resolvedMime });
        cleanupMedia();
        if (!session.finishRequested || blob.size < 200) {
          showVoiceFailure({
            fatal: false,
            title: session.finishRequested ? '录音时间太短，没有录到有效声音' : '录音意外停止',
            detail: '可以点「重试语音」重新录制，或直接写下文字。',
          });
          return;
        }

        try {
          const ext = resolvedMime.includes('mp4') ? 'm4a' : 'webm';
          const result = await requestAudioTranscription(blob, `voice-note.${ext}`, signal);
          if (signal.aborted) return;
          if (result.ok && result.rawText.trim()) {
            deliverVoice(session, result.rawText);
          } else {
            showVoiceFailure({
              fatal: true,
              title: '云端语音转写未能完成',
              detail: result.ok ? '未识别出有效文字，可以重试或直接输入。' : result.message,
            });
          }
        } catch {
          if (signal.aborted) return;
          showVoiceFailure({
            fatal: true,
            title: '语音转写连接失败',
            detail: '可以重试语音，或在下方写一句。',
          });
        }
      };

      // Flush chunks every 250ms so even brief recordings produce complete blobs.
      recorder.start(250);
      startVolumeMeter(stream, session);
      startElapsedTimer(session);
      setStatusMessage('正在录音（发送后云端转写），说完点击「说完发送」…');
      setVoiceState('recording_cloud');
    } catch {
      if (signal.aborted) return;
      showVoiceFailure({
        fatal: true,
        title: '未能开启麦克风权限',
        detail: '请在浏览器地址栏允许访问麦克风后点「重试语音」，或直接在下方输入文字。',
      });
    }
  }, [cleanupMedia, deliverVoice, showVoiceFailure, startElapsedTimer, startVolumeMeter, stopElapsedTimer]);

  const startVoiceFlow = useCallback(() => {
    if (textOnly || isSubmitting || submittingRef.current || voiceDisabled || sessionRef.current) return;
    const session: VoiceSession = { controller: new AbortController(), finishRequested: false, transcript: new SpeechTranscript() };
    sessionRef.current = session;
    onComposerOpenChange(false);
    setDiagnosis(null);
    setLiveTranscript('');
    setElapsedSec(0);

    if (
      aiMode === 'siliconflow' &&
      typeof navigator !== 'undefined' &&
      typeof navigator.mediaDevices?.getUserMedia === 'function' &&
      typeof MediaRecorder !== 'undefined'
    ) {
      void startCloudRecorderSession(session);
      return;
    }
    startBrowserSpeechSession(session);
  }, [aiMode, isSubmitting, onComposerOpenChange, startBrowserSpeechSession, startCloudRecorderSession, voiceDisabled, textOnly]);

  useEffect(() => {
    if (voiceStartNonce > lastVoiceNonceRef.current) {
      lastVoiceNonceRef.current = voiceStartNonce;
      startVoiceFlow();
    }
  }, [startVoiceFlow, voiceStartNonce]);

  const handleVoiceButtonClick = () => {
    if (isSubmitting || submittingRef.current || voiceDisabled || voiceState === 'transcribing') return;
    if (voiceState === 'requesting_mic') {
      cancelVoiceSession();
      return;
    }
    if (voiceState === 'recording_cloud' || voiceState === 'listening_browser') {
      finishAndSubmitVoice();
      return;
    }
    startVoiceFlow();
  };

  const handleSubmitText = async () => {
    const trimmed = draftRef.current.trim();
    if (!trimmed || isSubmitting || submittingRef.current || voiceDisabled) return;
    cancelVoiceSession();
    onComposerOpenChange(false);
    await submitThought(trimmed, 'text');
  };

  const showTextSheet = composerOpen || voiceState === 'fallback_help';

  return (
    <div className="w-full">
      {/* Active Voice Recording / Live Transcript Panel */}
      <AnimatePresence>
        {isVoiceActive && (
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
                <span className="inline-block h-2.5 w-2.5 animate-pulse rounded-full bg-[#D97A6C]" />
                <span className="text-xs font-semibold text-ink">
                  {voiceState === 'transcribing'
                    ? '正在轻声转写…'
                    : voiceState === 'requesting_mic'
                      ? '正在等待麦克风权限…'
                      : voiceState === 'recording_cloud'
                        ? '正在录音（云端转写）'
                        : '正在聆听（实时字幕）'}
                </span>
              </div>
              <span className="font-mono text-xs text-muted">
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
              <div className="mt-2 min-h-[42px] rounded-2xl border border-soft bg-surface/75 px-3 py-2 text-sm text-ink">
                {liveTranscript || (
                  <span className="text-xs text-muted">请开口说话，识别到的文字会实时出现在这里…</span>
                )}
              </div>
            )}

            {statusMessage && (
              <p className="mt-2 text-[11px] leading-relaxed text-muted">{statusMessage}</p>
            )}

            <div className="mt-2.5 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={cancelVoiceSession}
                className="rounded-2xl border border-soft px-3 py-1.5 text-xs text-muted hover:border-focus"
              >
                取消
              </button>
              {(voiceState === 'recording_cloud' || voiceState === 'listening_browser') && (
                <button
                  type="button"
                  onClick={finishAndSubmitVoice}
                  className="rounded-2xl border border-soft bg-warm px-4 py-1.5 text-xs font-medium text-ink"
                >
                  说完发送
                </button>
              )}
            </div>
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
              <div className="mb-2.5 rounded-2xl border border-[#B98B5B]/60 bg-surface px-3 py-2">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-xs font-semibold text-[#523B26]">{diagnosis.title}</p>
                  <button
                    type="button"
                    disabled={voiceDisabled || isSubmitting}
                    onClick={startVoiceFlow}
                    className="shrink-0 rounded-lg border border-soft bg-elevated px-2 py-0.5 text-[10px] font-medium text-ink hover:border-focus"
                  >
                    重试语音
                  </button>
                </div>
                <p className="mt-1 text-[11px] leading-relaxed text-muted">{diagnosis.detail}</p>
              </div>
            )}

            <div className="flex items-center justify-between gap-2">
              <label
                htmlFor="thoughtComposer"
                className="font-storybook text-[13px] font-semibold text-ink"
              >
                对小蛇说一句
              </label>
              <button
                type="button"
                onClick={() => {
                  cancelVoiceSession();
                  onComposerOpenChange(false);
                }}
                className="text-xs text-muted hover:text-ink"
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
              onChange={(e) => changeDraft(e.target.value)}
              onKeyDown={(e) => {
                if (e.nativeEvent.isComposing || e.nativeEvent.keyCode === 229) return;
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault();
                  void handleSubmitText();
                } else if (e.key === 'Escape') {
                  cancelVoiceSession();
                  onComposerOpenChange(false);
                }
              }}
              placeholder="不用组织得很完整，想到什么就写什么…"
              className="mt-2 w-full resize-none rounded-2xl border border-soft bg-elevated/85 px-3 py-2 text-sm text-ink outline-none placeholder:text-[#7F7162] focus:border-focus"
            />
            <div className="mt-2 flex items-center justify-between gap-2">
              <span className="text-[11px] text-muted">
                {silentMode ? (
                  '纯静默模式下保存记录，隐藏文字回应'
                ) : (
                  <>
                    <span className="hidden sm:inline">Enter 发送 · Shift+Enter 换行</span>
                    <span className="sm:hidden">也可使用输入法语音听写</span>
                  </>
                )}
              </span>
              <button
                type="button"
                disabled={!textDraft.trim() || isSubmitting || voiceDisabled}
                onClick={() => void handleSubmitText()}
                className="paper-tag-btn border-soft bg-warm px-4 py-1.5 text-xs font-medium text-ink transition hover:bg-warm/85 disabled:border-soft disabled:bg-surface disabled:text-ink"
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
              ? 'border-soft bg-warm text-ink'
              : 'bg-elevated/90 text-muted hover:border-focus hover:text-ink'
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
          disabled={textOnly || isSubmitting || voiceDisabled || voiceState === 'transcribing'}
          onClick={handleVoiceButtonClick}
          style={{
            background:
              voiceState === 'recording_cloud' || voiceState === 'listening_browser'
                ? '#FBECE9'
                : 'var(--accent-warm)',
          }}
          className="pebble-voice-btn flex min-w-0 flex-1 items-center justify-center gap-1.5 whitespace-nowrap px-2.5 py-2.5 text-[13px] font-medium text-ink transition hover:brightness-105 disabled:opacity-55 sm:gap-2 sm:px-4 sm:text-sm"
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
              : voiceState === 'requesting_mic'
                ? '取消等待'
                : isSubmitting
                  ? '小蛇在听…'
                  : voiceState === 'recording_cloud' || voiceState === 'listening_browser'
                    ? `说完发送 (${formatRecordingElapsed(elapsedSec)})`
                    : textOnly ? '体验仅限文字' : '点一下说一句'}
          </span>
        </button>

        {/* Right: Low-key Paper-Tag Text Toggle */}
        <button
          type="button"
          onClick={() => {
            cancelVoiceSession();
            onComposerOpenChange(!composerOpen);
          }}
          aria-expanded={showTextSheet}
          className={`paper-tag-btn flex min-w-[54px] shrink-0 flex-col items-center px-2 py-1.5 text-[11px] transition sm:min-w-[60px] sm:px-2.5 ${
            showTextSheet
              ? 'border-soft bg-warm text-ink'
              : 'bg-elevated/90 text-ink hover:border-focus'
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
