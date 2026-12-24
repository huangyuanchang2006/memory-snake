import { companionLook } from '../lib/companionLook';
import { useState } from 'react';
import { motion } from 'motion/react';


interface OnboardingModalProps {
  error?: string | null;
  initialName: string;
  onSaveName: (name: string) => void;
  onSubmitFirstText: (text: string) => Promise<void>;
  onStartVoiceFirst: (prefix: string) => void;
  onSkipAll: () => void;
}

export function OnboardingModal({
  error,
  initialName,
  onSaveName,
  onSubmitFirstText,
  onStartVoiceFirst,
  onSkipAll,
}: OnboardingModalProps) {
  const [step, setStep] = useState<'name' | 'first_word'>('name');
  const [nameDraft, setNameDraft] = useState(initialName);
  const [firstText, setFirstText] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const handleConfirmName = () => {
    if (nameDraft.trim()) {
      onSaveName(nameDraft.trim());
    }
    setStep('first_word');
  };

  const handleSubmitText = async () => {
    const trimmed = firstText.trim();
    if (!trimmed || submitting) return;
    setSubmitting(true);
    try {
      await onSubmitFirstText(trimmed);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center bg-ink/25 px-4 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-label="初见小蛇仪式"
    >
      <motion.div
        initial={{ opacity: 0, y: 12, scale: 0.97 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        exit={{ opacity: 0, y: 10, scale: 0.97 }}
        transition={{ duration: 0.22 }}
        className="modal-surface parchment-note w-full max-h-[90dvh] max-w-[400px] overflow-y-auto p-6"
      >
        {error && <p role="alert" className="mb-2 text-xs text-[#8F382E]">{error}</p>}
        <div className="flex flex-col items-center text-center">
          <div role="img" aria-label="小蛇" className="w-44 aspect-[19/10]" style={{
            backgroundImage: `url(${import.meta.env.BASE_URL}art/pet/${companionLook.skin}.webp)`,
            backgroundSize: '100% 900%', backgroundPosition: step === 'name' ? '0 0' : '0 37.5%',
          }} />
        </div>

        {step === 'name' ? (
          <div className="mt-3">
            <h2 className="font-storybook text-base font-semibold text-ink">山丘洞屋里住着一只小蛇</h2>
            <p className="mt-1.5 text-xs leading-relaxed text-muted">
              可以说一句、写几行，或一起安静地呼吸。
            </p>
            <input
              type="text"
              value={nameDraft}
              maxLength={16}
              onChange={(e) => setNameDraft(e.target.value)}
              onKeyDown={(e) => {
                if (e.nativeEvent.isComposing || e.nativeEvent.keyCode === 229) return;
                if (e.key === 'Enter') handleConfirmName();
              }}
              aria-label="给小蛇起名（可选）" placeholder="给小蛇起个名字（可选）"
              className="mt-3.5 w-full rounded-2xl border border-soft bg-elevated px-3.5 py-2.5 text-sm text-ink outline-none focus:border-focus"
            />
            <div className="mt-4 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={onSkipAll}
                className="rounded-2xl border border-soft px-3.5 py-3 text-xs text-muted hover:border-focus hover:text-ink"
              >
                先逛逛
              </button>
              <button
                type="button"
                onClick={handleConfirmName}
                className="rounded-2xl border border-soft bg-warm px-4 py-3 text-xs font-medium text-ink hover:opacity-90"
              >
                {nameDraft.trim() ? '叫这个名字' : '跳过起名，说一句'}
              </button>
            </div>
          </div>
        ) : (
          <div className="mt-3">
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-storybook text-base font-semibold text-ink">想对它说第一句话吗？</h2>
              <button
                type="button"
                disabled={submitting}
                onClick={onSkipAll}
                className="text-xs text-muted underline decoration-[#6C6156]/50 underline-offset-4 hover:text-ink"
              >
                先逛逛
              </button>
            </div>
            <p className="mt-1.5 text-xs leading-relaxed text-muted">
              日记保存在本机，可查看、导出或删除。发送的文字会交给服务端生成回应，语音可能由浏览器或云端转写。
            </p>

            <textarea
              aria-label="第一句话"
              maxLength={2000}
              rows={3}
              disabled={submitting}
              value={firstText}
              onChange={(e) => setFirstText(e.target.value)}
              placeholder="哪怕只是「今天有点累」或「窗外风挺舒服」…"
              className="mt-3 w-full resize-none rounded-2xl border border-soft bg-elevated px-3.5 py-2.5 text-sm text-ink outline-none focus:border-focus"
            />

            <div className="mt-3.5 flex items-center justify-between gap-2">
              <button
                type="button"
                disabled={submitting}
                onClick={() => onStartVoiceFirst(firstText)}
                className="rounded-2xl border border-soft bg-surface px-3.5 py-3 text-xs font-medium text-ink hover:border-focus"
              >
                改用语音说一句
              </button>
              <button
                type="button"
                disabled={!firstText.trim() || submitting}
                onClick={() => void handleSubmitText()}
                className="rounded-2xl border border-soft bg-warm px-4 py-3 text-xs font-medium text-ink disabled:opacity-45"
              >
                {submitting ? '小蛇在听…' : '说给它听'}
              </button>
            </div>
          </div>
        )}
      </motion.div>
    </div>
  );
}
