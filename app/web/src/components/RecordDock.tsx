import { useCallback, useEffect, useImperativeHandle, useLayoutEffect, useRef, useState, type Ref } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { useRestrainedMotion } from '../lib/motion';
import { useStoryMotion } from './useStoryMotion';
import { requestAudioTranscription } from '../lib/api';
import { SpeechTranscript, appendDictation } from '../lib/speechTranscript';
import {
  diagnoseSpeechRecognitionError,
  formatRecordingElapsed,
  pickSupportedAudioMimeType,
  type SpeechErrorDiagnosis,
} from '../lib/voice';

export interface DictationHandle {
  start: (prefix: string) => void;
}

interface RecordDockProps {
  aiMode: 'siliconflow' | 'fallback';
  silentMode: boolean;
  isSubmitting: boolean;
  composerOpen: boolean;
  dictationRef?: Ref<DictationHandle>;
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
  engine: 'cloud' | 'browser';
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

export function RecordDock({
  isScenePreview,
  rainPreviewCompleted = false,
  onReturn,
  onUnlock,
  journalId,
  ...props
}: RecordDockProps & {
  isScenePreview: boolean;
  rainPreviewCompleted?: boolean;
  onReturn: () => void;
  onUnlock: () => void;
}) {
  const [textDraft, setTextDraft] = useState('');
  const [dictated, setDictated] = useState(false);
  const motionPreset = useRestrainedMotion();
  if (isScenePreview) return (
    <motion.aside
      key="greenhouse-preview-dock"
      variants={motionPreset.sheetVariants}
      initial="initial"
      animate="animate"
      exit="exit"
      aria-label="雨夜温室预览操作栏"
      className={`parchment-note p-3 text-xs transition-colors sm:p-3.5 ${
        rainPreviewCompleted ? 'border-[#B68D65]/80 bg-[#FAF3E6]' : ''
      }`}
    >
      <div className="flex items-center justify-between gap-2">
        <span className="shrink-0 rounded-full border border-[#2F4D53]/25 bg-[#ECF4F2] px-2 py-0.5 text-[10.5px] font-semibold text-[#253E43]">
          雨夜温室预览
        </span>
        <p className="min-w-0 flex-1 truncate text-[11px] leading-snug text-muted">
          {rainPreviewCompleted
            ? '试听雨声已结束，买断可常驻伴雨与呼吸'
            : '含 3 盆室内植物、双档风灯雨声与限定货架'}
        </p>
      </div>
      <div className="mt-2 grid grid-cols-3 gap-1.5 text-center text-[10px] font-medium text-[#3D4C48]">
        <span className="truncate rounded-xl border border-[#2F4D53]/15 bg-[#EFF5F2] px-1.5 py-1">
          3 盆双倍鳞光
        </span>
        <span className="truncate rounded-xl border border-[#2F4D53]/15 bg-[#EFF5F2] px-1.5 py-1">
          呼吸伴雨声
        </span>
        <span className="truncate rounded-xl border border-[#2F4D53]/15 bg-[#EFF5F2] px-1.5 py-1">
          限定小物与画框
        </span>
      </div>
      <div className="mt-2.5 flex items-center gap-2">
        <motion.button
          type="button"
          whileTap={motionPreset.tap}
          onClick={onReturn}
          className="min-h-[44px] shrink-0 whitespace-nowrap rounded-2xl border border-soft bg-elevated px-3.5 text-xs font-medium text-ink transition hover:border-focus hover:bg-surface"
        >
          返回继续记录
        </motion.button>
        <motion.button
          type="button"
          whileTap={motionPreset.tap}
          onClick={onUnlock}
          className="min-h-[44px] min-w-0 flex-1 whitespace-nowrap rounded-2xl bg-[#8F382E] px-3.5 text-xs font-semibold text-[#FFFDF9] shadow-2xs transition hover:bg-[#7A2E25]"
        >
          ¥9.90 解锁温室
        </motion.button>
      </div>
    </motion.aside>
  );
  return <ActiveRecordDock key={journalId} {...props} textDraft={textDraft} setTextDraft={setTextDraft} dictated={dictated} setDictated={setDictated} />;
}

function ActiveRecordDock({
  textDraft, setTextDraft, dictated, setDictated,
  aiMode,
  silentMode,
  isSubmitting,
  composerOpen,
  dictationRef,
  voiceDisabled = false,
  textOnly = false,
  onComposerOpenChange,
  onRecordingChange,
  onToggleSilentMode,
  onSubmitThought,
}: RecordDockProps & { textDraft: string; setTextDraft: (value: string) => void; dictated: boolean; setDictated: (value: boolean) => void }) {
  const mounted = useRef(true);
  const [voiceState, setVoiceState] = useState<VoiceModeState>('idle');
  const [elapsedSec, setElapsedSec] = useState(0);
  const [liveTranscript, setLiveTranscript] = useState('');
  const [volumeLevel, setVolumeLevel] = useState(0);
  const [diagnosis, setDiagnosis] = useState<SpeechErrorDiagnosis | null>(null);
  const [failedEngine, setFailedEngine] = useState<'cloud' | 'browser' | null>(null);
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
  const flushTimer = useRef<number | null>(null);
  const voiceEngineForDraft = useRef<'cloud' | 'browser' | null>(null);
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
    if (!isVoiceActive && !dictated && (composerOpen || voiceState === 'fallback_help')) {
      const timeout = window.setTimeout(() => textareaRef.current?.focus(), 60);
      return () => window.clearTimeout(timeout);
    }
  }, [composerOpen, voiceState, isVoiceActive, dictated]);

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
    if (flushTimer.current !== null) {
      window.clearTimeout(flushTimer.current);
      flushTimer.current = null;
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
    setFailedEngine(null);
    setStatusMessage(null);
    setVoiceState('idle');
  }, [stopVoiceSession]);

  const acceptSegment = useCallback((text: string) => {
    changeDraft(appendDictation(draftRef.current, text));
    setDictated(true);
  }, [changeDraft, setDictated]);

  useLayoutEffect(() => {
    if (!sessionRef.current) return;
    if (voiceDisabled || isSubmitting) cancelVoiceSession();
    else if (composerOpen) {
      // Opening the editor via the snake should keep any visible words.
      const heard = sessionRef.current.transcript.text;
      if (heard) acceptSegment(heard);
      cancelVoiceSession();
    }
  }, [voiceDisabled, composerOpen, isSubmitting, isVoiceActive, cancelVoiceSession, acceptSegment]);

  useEffect(() => {
    const onPageHide = () => {
      if (sessionRef.current) cancelVoiceSession();
    };
    window.addEventListener('pagehide', onPageHide);
    return () => window.removeEventListener('pagehide', onPageHide);
  }, [cancelVoiceSession]);

  const showVoiceFailure = useCallback((error: SpeechErrorDiagnosis) => {
    const engine = sessionRef.current?.engine ?? null;
    const heard = sessionRef.current?.transcript.text;
    if (heard) acceptSegment(heard);
    stopVoiceSession();
    setLiveTranscript('');
    setDiagnosis(error);
    setFailedEngine(engine);
    setStatusMessage(null);
    setVoiceState('fallback_help');
  }, [acceptSegment, stopVoiceSession]);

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
      if (draftRevisionRef.current === revision) {
        changeDraft('');
        voiceEngineForDraft.current = null;
        setDictated(false);
      }
      return;
    }
    if (!currentProps.current.voiceDisabled) currentProps.current.onComposerOpenChange(true);
  }, [changeDraft, setDictated]);

  // A take ends at the editor. Only the explicit submit handler can send a voice draft.
  const reviewTake = useCallback((session: VoiceSession, words: string) => {
    if (sessionRef.current !== session || session.controller.signal.aborted) return;
    if (!words.trim()) {
      showVoiceFailure({
        fatal: false,
        title: '刚才没听清',
        detail: '可以再说一遍，或直接写在下面。',
      });
      return;
    }
    cancelVoiceSession();
    acceptSegment(words);
    onComposerOpenChange(true);
  }, [acceptSegment, cancelVoiceSession, onComposerOpenChange, showVoiceFailure]);

  const pauseDictation = useCallback(() => {
    const session = sessionRef.current;
    if (!session || session.finishRequested) return;
    if (voiceState === 'recording_cloud') {
      const recorder = mediaRecorderRef.current;
      if (recorder && recorder.state !== 'inactive') {
        session.finishRequested = true;
        stopElapsedTimer();
        setVoiceState('transcribing');
        setStatusMessage('转写后可编辑');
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
      session.finishRequested = true;
      stopElapsedTimer();
      const rec = speechRecRef.current;
      if (session.transcript.text || !rec) {
        // Freeze exactly what the person saw, even if the last words were interim.
        reviewTake(session, session.transcript.text);
        return;
      }
      // Some engines supply only a final result after stop(). Bound that wait.
      setVoiceState('transcribing');
      setStatusMessage('正在识别最后一句…');
      flushTimer.current = window.setTimeout(() => reviewTake(session, session.transcript.text), 1800);
      try { rec.stop(); } catch { reviewTake(session, session.transcript.text); }
    }
  }, [reviewTake, showVoiceFailure, stopElapsedTimer, voiceState]);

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

    setStatusMessage(null);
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
          const heard = session.transcript.update(finals, interim);
          setLiveTranscript(heard);
          if (heard) setStatusMessage(null);
          if (session.finishRequested && heard) reviewTake(session, heard);
        };

        rec.onerror = (event) => {
          if (!isCurrent()) return;
          const diag = diagnoseSpeechRecognitionError(event.error);
          if (diag.fatal) {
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
          if (session.finishRequested) {
            reviewTake(session, session.transcript.text);
            return;
          }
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
        showVoiceFailure({
          fatal: true,
          title: '无法启动浏览器语音识别',
          detail: '请检查麦克风权限，或直接在下方写下此刻的想法。',
        });
      }
    };

    launchRecognizer();
  }, [reviewTake, showVoiceFailure, startElapsedTimer]);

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
      const recorder = new MediaRecorder(
        stream,
        mimeType ? { mimeType, audioBitsPerSecond: 24000 } : { audioBitsPerSecond: 24000 },
      );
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
            reviewTake(session, result.rawText);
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
      setStatusMessage('暂停后云端转写，确认后才发送。');
      setVoiceState('recording_cloud');
    } catch {
      if (signal.aborted) return;
      showVoiceFailure({
        fatal: true,
        title: '未能开启麦克风权限',
        detail: '请在浏览器地址栏允许访问麦克风后点「重试语音」，或直接在下方输入文字。',
      });
    }
  }, [cleanupMedia, reviewTake, showVoiceFailure, startElapsedTimer, startVolumeMeter, stopElapsedTimer]);

  const canRecordCloud = aiMode === 'siliconflow' && typeof navigator !== 'undefined' &&
    typeof navigator.mediaDevices?.getUserMedia === 'function' && typeof MediaRecorder !== 'undefined';

  const startVoiceFlow = useCallback((mode?: 'cloud' | 'browser') => {
    if (textOnly || isSubmitting || submittingRef.current || voiceDisabled || sessionRef.current) return;
    const hasBrowserSpeech = Boolean(getBrowserSpeechRecognition());
    // A deliberate switch after an error should last for this draft only.
    if (mode === 'cloud' && canRecordCloud) voiceEngineForDraft.current = 'cloud';
    else if (mode === 'browser' && hasBrowserSpeech) voiceEngineForDraft.current = 'browser';
    const engine: 'cloud' | 'browser' =
      canRecordCloud && voiceEngineForDraft.current !== 'browser' ? 'cloud' : 'browser';
    const session: VoiceSession = {
      controller: new AbortController(),
      engine,
      finishRequested: false,
      transcript: new SpeechTranscript(),
    };
    sessionRef.current = session;
    textareaRef.current?.blur();
    onComposerOpenChange(false);
    setDiagnosis(null);
    setFailedEngine(null);
    setLiveTranscript('');
    setElapsedSec(0);
    if (engine === 'cloud') {
      void startCloudRecorderSession(session);
      return;
    }
    startBrowserSpeechSession(session);
  }, [canRecordCloud, isSubmitting, onComposerOpenChange, startBrowserSpeechSession, startCloudRecorderSession, voiceDisabled, textOnly]);

  useImperativeHandle(dictationRef, () => ({
    start(prefix: string) {
      if (sessionRef.current || submittingRef.current) return;
      if (prefix) changeDraft(prefix);
      startVoiceFlow();
    },
  }), [changeDraft, startVoiceFlow]);

  const cancelTake = () => {
    cancelVoiceSession();
    if (!draftRef.current) voiceEngineForDraft.current = null;
    onComposerOpenChange(Boolean(draftRef.current));
  };

  const handleVoiceButtonClick = () => {
    if (isSubmitting || submittingRef.current || voiceDisabled || voiceState === 'transcribing') return;
    if (voiceState === 'requesting_mic') {
      cancelTake();
      return;
    }
    if (voiceState === 'recording_cloud' || voiceState === 'listening_browser') {
      pauseDictation();
      return;
    }
    startVoiceFlow();
  };

  const handleSubmitText = async () => {
    const trimmed = draftRef.current.trim();
    if (!trimmed || trimmed.length > 2000 || sessionRef.current || isSubmitting || submittingRef.current || voiceDisabled) return;
    cancelVoiceSession();
    onComposerOpenChange(false);
    await submitThought(trimmed, dictated ? 'voice' : 'text');
  };

  const { panelTransition } = useStoryMotion(silentMode);
  const showTextSheet = isVoiceActive || composerOpen || voiceState === 'fallback_help';
  const listening = voiceState === 'recording_cloud' || voiceState === 'listening_browser';
  const shownText = isVoiceActive ? appendDictation(textDraft, liveTranscript) : textDraft;
  const overLimit = shownText.trim().length > 2000;

  useLayoutEffect(() => {
    const el = textareaRef.current;
    if (el && isVoiceActive) el.scrollTop = el.scrollHeight;
  }, [isVoiceActive, shownText]);

  return (
    <div className="w-full">
      <AnimatePresence>
        {showTextSheet && (
          <motion.div
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto' }}
            exit={{ opacity: 0, height: 0, pointerEvents: 'none' }}
            transition={panelTransition}
            className="flow-root overflow-clip"
          >
          <div className="parchment-note mb-2.5 p-3.5">
            {voiceState === 'fallback_help' && diagnosis && (
              <div className="mb-2.5 rounded-2xl border border-[#B98B5B]/60 bg-surface px-3 py-2">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-xs font-semibold text-[#523B26]">{diagnosis.title}</p>
                  <button
                    type="button"
                    disabled={voiceDisabled || isSubmitting}
                    onClick={() => startVoiceFlow()}
                    className="shrink-0 rounded-lg border border-soft bg-elevated px-2 py-0.5 text-[10px] font-medium text-ink hover:border-focus"
                  >
                    重试语音
                  </button>
                </div>
                <p className="mt-1 text-[11px] leading-relaxed text-muted">{diagnosis.detail}</p>
                {failedEngine === 'cloud' && getBrowserSpeechRecognition() && (
                  <button type="button" onClick={() => startVoiceFlow('browser')} className="mt-1 min-h-9 text-xs font-medium text-ink underline">
                    改用浏览器语音识别
                  </button>
                )}
                {failedEngine === 'browser' && canRecordCloud && (
                  <button type="button" onClick={() => startVoiceFlow('cloud')} className="mt-1 min-h-9 text-xs font-medium text-ink underline">
                    改用云端录音，暂停后转写
                  </button>
                )}
              </div>
            )}

            <div className="flex items-center justify-between gap-2">
              <label htmlFor="thoughtComposer" className={isVoiceActive ? 'sr-only' : 'font-storybook text-[13px] font-semibold text-ink'}>
                对小蛇说一句
              </label>
              {isVoiceActive && (
                <div role="status" className="flex items-center gap-2 text-xs font-medium text-ink">
                  <span className="h-2 w-2 rounded-full bg-[#B9604D]" aria-hidden
                    style={{opacity: voiceState === 'recording_cloud' ? 0.55 + volumeLevel * 0.45 : 1}} />
                  <span>{voiceState === 'transcribing' ? '正在转写…' :
                    voiceState === 'requesting_mic' ? '正在等待麦克风权限…' :
                    voiceState === 'recording_cloud' ? '正在录音（云端转写）' : '正在听写（浏览器）'}</span>
                  {listening && <span className="font-mono text-muted">{formatRecordingElapsed(elapsedSec)}</span>}
                </div>
              )}
              <button type="button" onClick={isVoiceActive ? cancelTake : () => {
                cancelVoiceSession();
                onComposerOpenChange(false);
              }} className="min-h-8 px-1 text-xs text-muted hover:text-ink">
                {isVoiceActive ? '取消' : '收起'}
              </button>
            </div>
            <textarea
              id="thoughtComposer"
              ref={textareaRef}
              rows={2}
              maxLength={2000}
              value={shownText}
              readOnly={isVoiceActive || isSubmitting}
              onChange={(e) => {
                if (sessionRef.current) return;
                changeDraft(e.target.value);
                if (!e.target.value) {
                  voiceEngineForDraft.current = null;
                  setDictated(false);
                }
              }}
              onKeyDown={(e) => {
                if (e.nativeEvent.isComposing || e.nativeEvent.keyCode === 229) return;
                if (e.key === 'Escape') {
                  cancelVoiceSession();
                  onComposerOpenChange(false);
                } else if (!dictated && !isVoiceActive && e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault();
                  void handleSubmitText();
                }
              }}
              placeholder={voiceState === 'listening_browser' ? '说话时，文字会出现在这里…' :
                isVoiceActive ? '转写后的文字会出现在这里…' : '今天…'}
              className="mt-1 w-full resize-none rounded-2xl border border-soft bg-elevated/85 px-3 py-2 text-base leading-snug text-ink outline-none placeholder:text-[#7F7162] focus:border-focus sm:text-sm"
            />
            <div className="mt-1.5 flex min-h-10 items-center justify-between gap-2">
              <span className="text-[11px] leading-relaxed text-muted" role="status">
                {overLimit ? '文字超过 2000 字，请删减后发送。' :
                  isVoiceActive ? statusMessage || '暂停后可编辑' :
                  dictated ? '已暂停 · 可以改字或继续说' :
                  silentMode ? '已开启静默陪伴' : (
                    <>
                      <span className="hidden sm:inline">Enter 发送 · Shift+Enter 换行</span>
                      <span className="sm:hidden">点话筒继续说</span>
                    </>
                  )}
              </span>
              {!isVoiceActive && (
                <button
                  type="button"
                  disabled={!textDraft.trim() || overLimit || isSubmitting || voiceDisabled}
                  onClick={() => void handleSubmitText()}
                  className="paper-tag-btn min-h-11 shrink-0 border-soft bg-warm px-4 py-1.5 text-xs font-medium text-ink transition hover:bg-warm/85 disabled:border-soft disabled:bg-surface disabled:text-ink"
                >
                  {isSubmitting ? '发送中…' : '送给小蛇'}
                </button>
              )}
            </div>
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
          className={`paper-tag-btn tactile-press flex min-h-[44px] min-w-[60px] shrink-0 flex-col items-center justify-center px-2 py-1 text-[11px] sm:min-w-[66px] sm:px-2.5 ${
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
          <span className="text-[9px] opacity-80">{silentMode ? '仅动作' : '文字回应'}</span>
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
          className="pebble-voice-btn flex min-h-[44px] min-w-0 flex-1 items-center justify-center gap-1.5 whitespace-nowrap px-2.5 py-2.5 text-[13px] font-medium text-ink transition hover:brightness-105 disabled:opacity-55 sm:gap-2 sm:px-4 sm:text-sm"
        >
          <svg viewBox="0 0 20 20" className="h-4 w-4 shrink-0" fill="none" aria-hidden="true">
            {voiceState === 'recording_cloud' || voiceState === 'listening_browser' ? (
              <path d="M7 5v10m6-10v10" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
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
                  ? '发送中…'
                  : voiceState === 'recording_cloud' || voiceState === 'listening_browser'
                    ? '暂停语音'
                    : textOnly ? '体验仅限文字' : dictated ? '继续说' : '点一下说一句'}
          </span>
        </button>

        {/* Right: Low-key Paper-Tag Text Toggle */}
        <button
          type="button"
          onClick={() => {
            if (listening) {
              pauseDictation();
              return;
            }
            cancelVoiceSession();
            onComposerOpenChange(isVoiceActive || !composerOpen);
          }}
          aria-expanded={showTextSheet}
          className={`paper-tag-btn tactile-press flex min-h-[44px] min-w-[54px] shrink-0 flex-col items-center justify-center px-2 py-1 text-[11px] sm:min-w-[60px] sm:px-2.5 ${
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
