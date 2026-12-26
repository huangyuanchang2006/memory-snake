import { useState } from 'react';
import { AnimatePresence, LayoutGroup, motion } from 'motion/react';
import type { EmotionFruitType, JournalEntry, MoltStage } from '../types/domain';
import { FRUIT_META } from '../game/palettes';
import { isEmotionFruit } from '../lib/companionValidation';
import { FRUIT_ORDER, MOLT_THRESHOLD } from '../lib/molt';
import { useRestrainedMotion } from '../lib/motion';
import {
  downloadTextFile,
  exportEntriesToJson,
  exportEntriesToMarkdown,
  formatLocalDateTime,
} from '../lib/export';
import { FruitIcon } from './EmotionApple';
import { JournalReply } from './JournalReply';
import type { ExporterTab } from './ShareCardExporter';

interface KeepsakeAlbumProps {
  snakeName: string;
  stages: MoltStage[];
  entries: JournalEntry[];
  onClose: () => void;
  onOpenExporter: (stage: MoltStage, tab: ExporterTab) => void;
  onOpenPaywall: (stage: MoltStage) => void;
  onUpdateEntryFruit: (entryId: string, fruitType: EmotionFruitType) => void;
  onUpdateEntryCleanedText: (entryId: string, cleanedText: string) => void;
  onDeleteEntry: (entryId: string) => void;
  onClearAll: () => void;
}

export function KeepsakeAlbum({
  snakeName,
  stages,
  entries,
  onClose,
  onOpenExporter,
  onOpenPaywall,
  onUpdateEntryFruit,
  onUpdateEntryCleanedText,
  onDeleteEntry,
  onClearAll,
}: KeepsakeAlbumProps) {
  const [tab, setTab] = useState<'stages' | 'timeline'>('stages');
  const [confirmClear, setConfirmClear] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editDraft, setEditDraft] = useState('');
  const [showRawIds, setShowRawIds] = useState<Record<string, boolean>>({});
  const [fruitPickerId, setFruitPickerId] = useState<string | null>(null);
  const [exportNotice, setExportNotice] = useState<string | null>(null);
  const motionPreset = useRestrainedMotion();

  const sortedStages = [...stages].sort((a, b) => b.index - a.index);
  const sortedEntries = [...entries].sort(
    (a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt),
  );

  const handleExportMarkdown = () => {
    const md = exportEntriesToMarkdown({ snakeName, stages, entries });
    const stamp = new Date().toISOString().slice(0, 10);
    downloadTextFile(`snacksnake-${stamp}.md`, md, 'text/markdown;charset=utf-8');
    setExportNotice('已导出 Markdown 备份，含原始记录。');
  };

  const handleExportJson = () => {
    const json = exportEntriesToJson({ snakeName, stages, entries });
    const stamp = new Date().toISOString().slice(0, 10);
    downloadTextFile(`snacksnake-${stamp}.json`, json, 'application/json;charset=utf-8');
    setExportNotice('已导出 JSON 备份，含原始记录。');
  };

  const renderEntryCard = (entry: JournalEntry) => {
    const fruitMeta = !entry.needsFruitReview && isEmotionFruit(entry.fruitType)
      ? FRUIT_META[entry.fruitType] : null;
    const displayText = typeof entry.cleanedText === 'string' && entry.cleanedText.trim()
      ? entry.cleanedText : entry.rawText;
    const isEditing = editingId === entry.id;
    const isRawVisible = Boolean(showRawIds[entry.id]);
    const isPickerOpen = fruitPickerId === entry.id;

    return (
      <article
        key={entry.id}
        className="border-t border-soft pt-3 first:border-t-0 first:pt-1"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 text-[11px] text-muted">
            <span>{formatLocalDateTime(entry.createdAt)}</span>
            <span>·</span>
            <span>{entry.source === 'voice' ? '语音' : '文字'}</span>
            {entry.isSyntheticDemo && (
              <span className="rounded bg-[#E7DEC9] px-1.5 py-0.5 text-[10px] font-medium text-[#5A4635]">
                【合成示例】
              </span>
            )}
          </div>
          <button
            type="button"
            onClick={() => setFruitPickerId(isPickerOpen ? null : entry.id)}
            className="inline-flex items-center gap-1 rounded-full border border-soft bg-elevated px-2 py-0.5 text-[11px] font-medium text-ink transition hover:border-focus"
            style={{ backgroundColor: fruitMeta?.softColor }}
            aria-expanded={isPickerOpen}
          >
            {fruitMeta && <FruitIcon fruitType={entry.fruitType} className="h-3.5 w-3.5" />}
            <span>{fruitMeta?.name ?? '果实待确认'}</span>
            <span className="text-[9px] text-muted">▾</span>
          </button>
        </div>

        {isPickerOpen && (
          <div className="mt-2 flex flex-wrap items-center gap-1.5 rounded-2xl bg-surface/80 px-2.5 py-1.5">
            <span className="text-[10px] text-muted">改选情绪苹果</span>
            {FRUIT_ORDER.map((fruit) => {
              const selected = Boolean(fruitMeta) && entry.fruitType === fruit;
              return (
                <button
                  key={fruit}
                  type="button"
                  onClick={() => {
                    onUpdateEntryFruit(entry.id, fruit);
                    setFruitPickerId(null);
                  }}
                  aria-pressed={selected}
                  style={{ backgroundColor: FRUIT_META[fruit].softColor, borderColor: selected ? FRUIT_META[fruit].fruitColor : undefined }}
                  className={`inline-flex min-h-9 items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] transition ${
                    selected
                      ? 'border-focus font-semibold text-ink'
                      : 'border-soft bg-elevated text-muted hover:border-focus'
                  }`}
                >
                  <FruitIcon fruitType={fruit} className="h-3 w-3" />
                  <span>{FRUIT_META[fruit].name} · {FRUIT_META[fruit].mood.split(' / ')[0]}</span>
                </button>
              );
            })}
          </div>
        )}

        {/* Text Body or Editor */}
        {isEditing ? (
          <div className="mt-2">
            <textarea
              rows={2}
              value={editDraft}
              onChange={(e) => setEditDraft(e.target.value)}
              className="w-full resize-none rounded-2xl border border-soft bg-surface px-2.5 py-1.5 text-sm text-ink outline-none"
            />
            <div className="mt-1.5 flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  onUpdateEntryCleanedText(entry.id, editDraft);
                  setEditingId(null);
                }}
                className="rounded-lg bg-warm px-2.5 py-1 text-[11px] text-ink"
              >
                保存校对
              </button>
              {entry.rawText !== editDraft && (
                <button
                  type="button"
                  onClick={() => setEditDraft(entry.rawText)}
                  className="rounded-lg border border-soft px-2.5 py-1 text-[11px] text-muted"
                >
                  恢复原文
                </button>
              )}
              <button
                type="button"
                onClick={() => setEditingId(null)}
                className="text-[11px] text-muted"
              >
                取消
              </button>
            </div>
          </div>
        ) : (
          <p className="mt-2 text-sm leading-relaxed text-ink">{displayText}</p>
        )}

        {/* Original Raw Text Toggle */}
        {isRawVisible && (
          <p className="mt-1.5 rounded-lg bg-surface/90 px-2.5 py-1.5 text-xs text-muted">
            原始记录：{entry.rawText}
          </p>
        )}

        <JournalReply
          reply={entry.reply}
          className="font-storybook mt-2 border-l-2 border-[#B68D65]/80 pl-2.5 text-[12.5px] leading-relaxed text-[#5C4F43]"
        />

        {/* Quiet Row Actions */}
        <div className="mt-2 flex items-center justify-end gap-3 text-[11px] text-muted">
          <button
            type="button"
            onClick={() =>
              setShowRawIds((prev) => ({ ...prev, [entry.id]: !prev[entry.id] }))
            }
            className="hover:text-ink"
          >
            {isRawVisible ? '隐藏原文' : '查原文'}
          </button>
          <button
            type="button"
            onClick={() => {
              setEditingId(entry.id);
              setEditDraft(displayText);
            }}
            className="hover:text-ink"
          >
            编辑
          </button>
          <button
            type="button"
            onClick={() => onDeleteEntry(entry.id)}
            className="text-[#8F382E] hover:underline"
          >
            删除
          </button>
        </div>
      </article>
    );
  };

  return (
    <motion.div
      variants={motionPreset.backdropVariants}
      initial="initial"
      animate="animate"
      exit="exit"
      className="fixed inset-0 z-40 flex items-center justify-center bg-ink/25 p-3 backdrop-blur-[2px] sm:p-5"
      role="dialog"
      aria-modal="true"
      aria-label="蜕皮纪念册与日期时间线"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <motion.div
        variants={motionPreset.panelVariants}
        className="keepsake-book paper-grain flex max-h-[90dvh] w-full max-w-[600px] flex-col overflow-hidden"
      >
        {/* Header */}
        <div className="border-b border-soft bg-surface/90 px-4 py-3 sm:px-6">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <h2 className="font-storybook text-base font-semibold tracking-wide text-ink">
                {snakeName ? `${snakeName} 的蜕皮纪念册` : '蜕皮纪念册'}
              </h2>
              <p className="text-[11px] text-muted">
                共 {entries.length} 条记录 · 原文可免费查看、导出和删除
              </p>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="paper-tag-btn tactile-press inline-flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center bg-elevated px-3 text-xs font-medium text-ink hover:border-focus"
            >
              关闭
            </button>
          </div>

          <div className="mt-2.5">
            <LayoutGroup id="keepsake-album-tabs">
              <div className="inline-flex rounded-full border border-soft bg-elevated p-0.5 text-xs" role="tablist" aria-label="纪念册视图">
                {([
                  ['stages', '蜕皮标本'],
                  ['timeline', '日期时间线'],
                ] as const).map(([id, label]) => {
                  const selected = tab === id;
                  return (
                    <button
                      key={id}
                      type="button"
                      role="tab"
                      aria-selected={selected}
                      onClick={() => setTab(id)}
                      className={`relative z-10 inline-flex min-h-[44px] items-center whitespace-nowrap rounded-full px-3.5 text-xs font-medium transition-colors ${
                        selected ? 'text-ink' : 'text-muted hover:text-ink'
                      }`}
                    >
                      {selected && (
                        <motion.span
                          layoutId="keepsake-album-tab-indicator"
                          transition={motionPreset.tabTransition}
                          aria-hidden="true"
                          className="absolute inset-0 -z-10 rounded-full bg-warm shadow-2xs"
                        />
                      )}
                      {label}
                    </button>
                  );
                })}
              </div>
            </LayoutGroup>
          </div>
        </div>

        {/* Scrollable Specimen Pages */}
        <div className="flex-1 overflow-y-auto px-4 py-4 sm:px-6">
          {entries.length === 0 && !stages.some(s => s.premiumScrollUnlocked) ? (
            <div className="py-12 text-center">
              <img
                src={`${import.meta.env.BASE_URL}art/card3-molt-teal-swatch.webp`}
                alt="空白蜕皮纪念册插图"
                className="mx-auto mb-3 aspect-[3/4] w-24 rounded-2xl border border-soft object-cover opacity-85"
              />
              <p className="font-storybook text-sm font-medium text-ink">纪念册还空着</p>
              <p className="mt-1 text-xs text-muted">
                每记满 {MOLT_THRESHOLD} 条，这里就会多一张蜕皮标本。
              </p>
            </div>
          ) : tab === 'stages' ? (
            <div className="space-y-6">
              {sortedStages.map((stage) => {
                const stageEntries = sortedEntries.filter((e) => e.stageId === stage.id);
                // The fresh stage has no keepsake yet. Do not hide an owned
                // export when its last diary entry is later removed.
                if (!stageEntries.length && !stage.premiumScrollUnlocked) return null;
                const dominantMeta = stageEntries.some(entry => !entry.needsFruitReview) && isEmotionFruit(stage.dominantFruit)
                  ? FRUIT_META[stage.dominantFruit] : null;
                return (
                  <section
                    key={stage.id}
                    className="border-b border-soft pb-5 last:border-b-0 last:pb-1"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div className="flex items-center gap-3">
                        {/* Mounted Watercolor Pigment Specimen Swatch */}
                        <div
                          className="relative flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-2xl border border-soft bg-elevated p-1 shadow-xs"
                        >
                          <div
                            className="h-full w-full rounded-[6px]"
                            style={{
                              backgroundColor: dominantMeta?.moltColor,
                              backgroundImage: 'radial-gradient(ellipse 6px 5px at 50% 0, transparent 68%, #fff5dba6 73%, transparent 90%)',
                              backgroundSize: '12px 7px',
                            }}
                          />
                        </div>
                        <div>
                          <div className="flex flex-wrap items-center gap-2">
                            <h3 className="font-storybook text-sm font-semibold text-ink">
                              第 {stage.index} 阶段 · {dominantMeta?.moltLabel ?? '色泽待确认'}
                            </h3>
                            <span className="text-[11px] text-muted">
                              {stage.completedAt
                                ? '已归档'
                                : `${stageEntries.length} / ${MOLT_THRESHOLD} 条`}
                            </span>
                          </div>
                          <p className="mt-0.5 text-[11px] text-muted">
                            始于 {formatLocalDateTime(stage.startedAt)}
                            {stage.completedAt ? ` · 蜕皮于 ${formatLocalDateTime(stage.completedAt)}` : ''}
                          </p>
                        </div>
                      </div>

                      <div className="flex items-center gap-1.5 text-[10px] text-muted">
                        {FRUIT_ORDER.map((f) =>
                          stage.fruitCounts[f] > 0 ? (
                            <span
                              key={f}
                              className="inline-flex items-center gap-1 rounded-full bg-[#EFE6D5] px-2 py-0.5"
                            >
                              <FruitIcon fruitType={f} className="h-3.5 w-3.5" />
                              {stage.fruitCounts[f]}
                            </span>
                          ) : null,
                        )}
                      </div>
                    </div>

                    {/* Stage Share Card & Premium Keepsake Scroll Actions */}
                    <div className="mt-3 space-y-2.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={() => onOpenExporter(stage, 'free_card')}
                          className="tactile-press inline-flex min-h-[44px] items-center gap-1.5 rounded-2xl border border-soft bg-elevated px-3.5 text-xs font-medium text-ink hover:border-focus hover:bg-surface"
                        >
                          <span>免费轻分享卡</span>
                          <span className="rounded-full bg-surface px-1.5 py-0.5 text-[10px] text-muted">永久免费</span>
                        </button>
                      </div>
                      {stage.premiumScrollUnlocked ? (
                        <div className="rounded-2xl border border-[#2F4D53]/30 bg-[#ECF4F2] p-3.5 text-[#253E43]">
                          <div className="flex items-center justify-between gap-2">
                            <p className="font-storybook text-[13px] font-semibold">精装套装已装订 ✓</p>
                            <span className="rounded-full bg-elevated/90 px-2 py-0.5 text-[10px] font-medium text-[#2F4D53]">
                              本阶段已解锁
                            </span>
                          </div>
                          <div className="mt-2.5 grid grid-cols-2 gap-2">
                            <motion.button
                              type="button"
                              whileTap={motionPreset.tap}
                              onClick={() => onOpenExporter(stage, 'premium_scroll')}
                              className="min-h-[44px] rounded-2xl bg-[#2F4D53] px-3 text-xs font-semibold text-[#FFFDF9] hover:bg-[#253E43]"
                            >
                              导出长卷
                            </motion.button>
                            <motion.button
                              type="button"
                              whileTap={motionPreset.tap}
                              onClick={() => onOpenExporter(stage, 'postcards')}
                              className="min-h-[44px] rounded-2xl border border-[#2F4D53]/35 bg-elevated px-3 text-xs font-medium text-[#253E43] hover:bg-[#DFECE9]"
                            >
                              导出明信片
                            </motion.button>
                          </div>
                        </div>
                      ) : (
                        <div className="rounded-2xl border border-[#B68D65]/45 bg-surface/95 p-3.5 shadow-2xs">
                          <div className="flex items-start gap-3">
                            <div className="relative aspect-[3/4] w-[60px] shrink-0 overflow-hidden rounded-xl border border-soft bg-elevated shadow-2xs sm:w-[66px]">
                              <img
                                src={`${import.meta.env.BASE_URL}art/card4-keepsake-scroll-art.webp`}
                                alt=""
                                className="h-full w-full object-cover"
                              />
                              {dominantMeta && (
                                <span
                                  aria-hidden="true"
                                  className="absolute right-1 bottom-1 h-2.5 w-2.5 rounded-full border border-elevated"
                                  style={{ backgroundColor: dominantMeta.moltColor }}
                                />
                              )}
                            </div>
                            <div className="min-w-0 flex-1">
                              <div className="flex items-baseline justify-between gap-2">
                                <span className="rounded-full border border-soft bg-elevated px-2 py-0.5 text-[10px] font-medium text-[#5A4635]">
                                  单阶段买断
                                </span>
                                <span className="font-storybook text-[15px] font-bold text-[#8F382E] tabular-nums">
                                  ¥9.90
                                </span>
                              </div>
                              <p className="font-storybook mt-1 text-[13.5px] font-semibold text-ink">
                                精装水彩长卷 + 3 套明信片
                              </p>
                              <p className="mt-0.5 text-[11px] leading-snug text-muted">
                                含私藏版 / 留白分享版 2x PNG 与 3 套明信片
                              </p>
                            </div>
                          </div>
                          <div className="mt-3 grid grid-cols-2 gap-2">
                            <motion.button
                              type="button"
                              whileTap={motionPreset.tap}
                              onClick={() => onOpenExporter(stage, 'premium_scroll')}
                              className="min-h-[44px] rounded-2xl border border-soft bg-elevated px-3 text-xs font-medium text-ink transition hover:border-focus hover:bg-paper"
                            >
                              先预览版式
                            </motion.button>
                            <motion.button
                              type="button"
                              whileTap={motionPreset.tap}
                              onClick={() => onOpenPaywall(stage)}
                              className="min-h-[44px] rounded-2xl bg-[#8F382E] px-3 text-xs font-semibold text-[#FFFDF9] shadow-2xs transition hover:bg-[#7A2E25]"
                            >
                              ¥9.9 解锁
                            </motion.button>
                          </div>
                        </div>
                      )}
                    </div>

                    <div className="mt-3 space-y-3 pl-1">
                      {stageEntries.map(renderEntryCard)}
                    </div>
                  </section>
                );
              })}
            </div>
          ) : (
            <div className="space-y-3">{sortedEntries.map(renderEntryCard)}</div>
          )}
        </div>

        {/* Footer: Permanent Free Data Sovereignty Bar */}
        <div className="border-t border-soft bg-surface/95 px-4 py-3 sm:px-6">
          <AnimatePresence>
            {exportNotice && (
              <motion.p
                key={exportNotice}
                variants={motionPreset.statusVariants}
                initial="initial"
                animate="animate"
                exit="exit"
                className="mb-2 text-[11px] font-medium text-[#2A4D50]"
                role="status"
              >
                {exportNotice}
              </motion.p>
            )}
          </AnimatePresence>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                disabled={entries.length === 0}
                onClick={handleExportMarkdown}
                className="tactile-press min-h-[44px] rounded-2xl border border-soft bg-elevated px-3 text-xs font-medium text-ink hover:bg-warm hover:text-ink disabled:opacity-45"
              >
                免费导出 Markdown
              </button>
              <button
                type="button"
                disabled={entries.length === 0}
                onClick={handleExportJson}
                className="tactile-press min-h-[44px] rounded-2xl border border-soft bg-elevated px-3 text-xs font-medium text-ink hover:bg-warm hover:text-ink disabled:opacity-45"
              >
                免费导出 JSON
              </button>
            </div>

            {entries.length > 0 &&
              (confirmClear ? (
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <span className="text-[#8F382E]">清空后无法恢复日记与阶段内容。请先导出画卷，已购权益不会转入新阶段。</span>
                  <button
                    type="button"
                    onClick={() => {
                      onClearAll();
                      setConfirmClear(false);
                    }}
                    className="min-h-[44px] rounded-xl bg-[#8F382E] px-3 text-xs font-semibold text-[#FAF5EB]"
                  >
                    确认清空
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmClear(false)}
                    className="min-h-[44px] px-2 text-xs text-muted hover:text-ink"
                  >
                    取消
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setConfirmClear(true)}
                  className="min-h-[44px] px-1 text-xs text-[#8F382E] hover:underline"
                >
                  清空本机记录
                </button>
              ))}
          </div>
          <p className="mt-1.5 text-[10px] text-muted">
            日记保存在此浏览器。换设备或清理浏览器数据前，请先导出备份。
          </p>
        </div>
      </motion.div>
    </motion.div>
  );
}
