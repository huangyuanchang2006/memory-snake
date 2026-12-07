import { useState } from 'react';
import { motion } from 'motion/react';
import { SnakeCharacter } from './SnakeIllustration';

interface OnboardingModalProps {
  initialName: string;
  onSaveName: (name: string) => void;
  onSubmitFirstText: (text: string) => Promise<void>;
  onStartVoiceFirst: () => void;
  onSkipAll: () => void;
}

export function OnboardingModal({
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
      className="fixed inset-0 z-40 flex items-center justify-center bg-[#2F2923]/35 px-4 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-label="初见小蛇仪式"
    >
      <motion.div
        initial={{ opacity: 0, y: 12, scale: 0.97 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        exit={{ opacity: 0, y: 10, scale: 0.97 }}
        transition={{ duration: 0.22 }}
        className="parchment-note paper-grain w-full max-w-[400px] p-6"
      >
        <div className="flex flex-col items-center text-center">
          <SnakeCharacter
            fruitType="calm_dew"
            posture={step === 'name' ? 'idle' : 'listening'}
            sizeClassName="w-32"
          />
        </div>

        {step === 'name' ? (
          <div className="mt-3">
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-storybook text-base font-semibold text-[#2F2923]">山丘洞屋里住着一只小蛇</h2>
              <button
                type="button"
                onClick={() => setStep('first_word')}
                className="text-xs text-[#6C6156] underline decoration-[#6C6156]/50 underline-offset-4 hover:text-[#2F2923]"
              >
                晚点再说
              </button>
            </div>
            <p className="mt-1.5 text-xs leading-relaxed text-[#6C6156]">
              它一直待在这间小屋和小院里，不会远走，也不催促。想给它起个名字吗？
            </p>
            <input
              type="text"
              value={nameDraft}
              maxLength={16}
              onChange={(e) => setNameDraft(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') handleConfirmName();
              }}
              placeholder="比如：青苔、阿卷、小豆…"
              className="mt-3.5 w-full rounded-xl border border-[#3D2F26]/45 bg-[#FAF5EB] px-3.5 py-2.5 text-sm text-[#2F2923] outline-none focus:border-[#3D2F26]"
            />
            <div className="mt-4 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={onSkipAll}
                className="rounded-xl border border-[#3D2F26]/30 px-3.5 py-2 text-xs text-[#6C6156] hover:border-[#3D2F26]/60 hover:text-[#2F2923]"
              >
                先逛逛
              </button>
              <button
                type="button"
                onClick={handleConfirmName}
                className="rounded-xl border border-[#3D2F26] bg-[#3D2F26] px-4 py-2 text-xs font-medium text-[#FAF5EB] hover:opacity-90"
              >
                {nameDraft.trim() ? '叫这个名字' : '继续'}
              </button>
            </div>
          </div>
        ) : (
          <div className="mt-3">
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-storybook text-base font-semibold text-[#2F2923]">想对它说第一句话吗？</h2>
              <button
                type="button"
                onClick={onSkipAll}
                className="text-xs text-[#6C6156] underline decoration-[#6C6156]/50 underline-offset-4 hover:text-[#2F2923]"
              >
                先逛逛
              </button>
            </div>
            <p className="mt-1.5 text-xs leading-relaxed text-[#6C6156]">
              开心、放空、累了或者思绪有点乱都可以。仅作非医疗日常记录与陪伴，文字只存在你的本机。
            </p>

            <textarea
              rows={3}
              value={firstText}
              onChange={(e) => setFirstText(e.target.value)}
              placeholder="哪怕只是「今天有点累」或「窗外风挺舒服」…"
              className="mt-3 w-full resize-none rounded-xl border border-[#3D2F26]/40 bg-[#FAF5EB] px-3.5 py-2.5 text-sm text-[#2F2923] outline-none focus:border-[#3D2F26]"
            />

            <div className="mt-3.5 flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={onStartVoiceFirst}
                className="rounded-xl border border-[#3D2F26]/45 bg-[#F3EDE2] px-3.5 py-2 text-xs font-medium text-[#2F2923] hover:border-[#3D2F26]"
              >
                改用语音说一句
              </button>
              <button
                type="button"
                disabled={!firstText.trim() || submitting}
                onClick={() => void handleSubmitText()}
                className="rounded-xl border border-[#3D2F26] bg-[#3D2F26] px-4 py-2 text-xs font-medium text-[#FAF5EB] disabled:opacity-45"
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
