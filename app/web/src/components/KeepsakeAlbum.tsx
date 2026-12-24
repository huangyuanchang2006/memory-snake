import { useState } from 'react';
import { motion } from 'motion/react';
import type { EmotionFruitType, JournalEntry, MoltStage } from '../types/domain';
import { FRUIT_META } from '../game/palettes';
import { isEmotionFruit } from '../lib/companionValidation';
import { FRUIT_ORDER, MOLT_THRESHOLD } from '../lib/molt';
import {
  downloadTextFile,
  exportEntriesToJson,
  exportEntriesToMarkdown,
  formatLocalDateTime,
} from '../lib/export';
import { FruitIcon } from './SnakeIllustration';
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

  const sortedStages = [...stages].sort((a, b) => b.index - a.index);
  const sortedEntries = [...entries].sort(
    (a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt),
  );

  const handleExportMarkdown = () => {
    const md = exportEntriesToMarkdown({ snakeName, stages, entries });
    const stamp = new Date().toISOString().slice(0, 10);
    downloadTextFile(`snacksnake-${stamp}.md`, md, 'text/markdown;charset=utf-8');
    setExportNotice('已导出 Markdown 备份（永久免费）。');
  };

  const handleExportJson = () => {
    const json = exportEntriesToJson({ snakeName, stages, entries });
    const stamp = new Date().toISOString().slice(0, 10);
    downloadTextFile(`snacksnake-${stamp}.json`, json, 'application/json;charset=utf-8');
    setExportNotice('已导出标准 JSON 备份（含原始记录，永久免费）。');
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

        {/* Snake's restrained reply */}
        {typeof entry.reply === 'string' && entry.reply && (
          <p className="font-storybook mt-2 border-l-2 border-[#B68D65]/80 pl-2.5 text-[12.5px] leading-relaxed text-[#5C4F43]">
            小蛇：{entry.reply}
          </p>
        )}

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
    <div
      className="fixed inset-0 z-40 flex items-center justify-center bg-ink/25 p-3 sm:p-5 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-label="蜕皮纪念册与日期时间线"
    >
      <motion.div
        initial={{ opacity: 0, y: 14, scale: 0.98 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        exit={{ opacity: 0, y: 10, scale: 0.98 }}
        transition={{ duration: 0.2 }}
        className="keepsake-book paper-grain flex max-h-[88vh] w-full max-w-[600px] flex-col overflow-hidden"
      >
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-soft bg-surface/90 py-3.5 pr-5 pl-7">
          <div>
            <h2 className="font-storybook text-base font-semibold tracking-wide text-ink">
              {snakeName ? `${snakeName} 的蜕皮纪念册` : '蜕皮纪念册'}
            </h2>
            <p className="text-[11px] text-muted">
              共 {entries.length} 条记录 · 原始文字永久归你所有，免费查看、导出与删除
            </p>
          </div>

          <div className="flex items-center gap-2">
            <div className="inline-flex rounded-full border border-soft bg-elevated p-0.5 text-xs">
              <button
                type="button"
                onClick={() => setTab('stages')}
                className={`rounded-full px-3 py-1 transition ${
                  tab === 'stages' ? 'bg-warm text-ink' : 'text-muted'
                }`}
              >
                蜕皮标本
              </button>
              <button
                type="button"
                onClick={() => setTab('timeline')}
                className={`rounded-full px-3 py-1 transition ${
                  tab === 'timeline' ? 'bg-warm text-ink' : 'text-muted'
                }`}
              >
                日期时间线
              </button>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="paper-tag-btn bg-elevated px-2.5 py-1 text-xs text-ink hover:border-focus"
            >
              关闭
            </button>
          </div>
        </div>

        {/* Scrollable Specimen Pages */}
        <div className="flex-1 overflow-y-auto py-4 pr-5 pl-7">
          {entries.length === 0 && !stages.some(s => s.premiumScrollUnlocked) ? (
            <div className="py-12 text-center">
              <img
                src={`${import.meta.env.BASE_URL}art/card3-molt-teal-swatch.webp`}
                alt="空白蜕皮纪念册插图"
                className="mx-auto mb-3 h-28 w-28 rounded-2xl border border-soft object-cover opacity-85"
              />
              <p className="font-storybook text-sm font-medium text-ink">纪念册还空着</p>
              <p className="mt-1 text-xs text-muted">
                回到洞屋或小院对小蛇说一句话，每累计 {MOLT_THRESHOLD} 条记录就会留下一张新的蜕皮标本。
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
                          className="relative flex rounded-2xl h-12 w-12 shrink-0 items-center justify-center overflow-hidden border border-soft bg-elevated p-1 shadow-xs"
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
                                ? '已夹页归档'
                                : `再记 ${Math.max(0, MOLT_THRESHOLD - stageEntries.length)} 条蜕皮`}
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
                    <div className="mt-2.5 space-y-2">
                      <button
                        type="button"
                        onClick={() => onOpenExporter(stage, 'free_card')}
                        className="rounded-lg border border-soft bg-elevated px-3 py-1.5 text-[11px] font-medium text-ink transition hover:border-focus"
                      >
                        免费轻分享卡
                      </button>
                      {stage.premiumScrollUnlocked ? (
                        <div className="flex flex-wrap items-center gap-2 rounded-2xl border border-[#4F7E7B]/55 bg-[#EEF5F3] px-2.5 py-2 text-[11px] text-[#2A4D50]">
                          <p className="mr-auto font-storybook font-semibold">精装套装已装订 ✓</p>
                          <button
                            type="button"
                            onClick={() => onOpenExporter(stage, 'premium_scroll')}
                            className="rounded-lg border border-[#4F7E7B]/70 bg-elevated px-2.5 py-1.5 font-medium hover:bg-[#E0EFEA]"
                          >
                            导出长卷
                          </button>
                          <button
                            type="button"
                            onClick={() => onOpenExporter(stage, 'postcards')}
                            className="rounded-lg border border-[#4F7E7B]/70 bg-elevated px-2.5 py-1.5 font-medium hover:bg-[#E0EFEA]"
                          >
                            导出明信片
                          </button>
                        </div>
                      ) : (
                        <div className="flex items-center gap-2.5 rounded-2xl border border-[#B68D65]/60 bg-surface p-2">
                          <img
                            src={`${import.meta.env.BASE_URL}art/card4-keepsake-scroll-art.webp`}
                            alt=""
                            className="h-11 w-12 shrink-0 rounded-md border border-soft object-cover"
                          />
                          <div className="min-w-0">
                            <p className="font-storybook text-xs font-semibold text-ink">精装水彩长卷 + 3 套明信片</p>
                            <div className="mt-1 flex flex-wrap gap-1.5 text-[11px] font-medium">
                              <button
                                type="button"
                                onClick={() => onOpenExporter(stage, 'premium_scroll')}
                                className="rounded-lg border border-[#B68D65] bg-elevated px-2.5 py-1.5 text-ink hover:border-soft"
                              >
                                先预览版式
                              </button>
                              <button
                                type="button"
                                onClick={() => onOpenPaywall(stage)}
                                className="rounded-lg border border-[#B68D65] bg-surface px-2.5 py-1.5 text-[#8F382E] hover:border-soft"
                              >
                                ¥9.9 解锁
                              </button>
                            </div>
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
        <div className="border-t border-soft bg-surface/95 py-3 pr-5 pl-7">
          {exportNotice && (
            <p className="mb-2 text-[11px] font-medium text-[#2A4D50]" role="status">
              {exportNotice}
            </p>
          )}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                disabled={entries.length === 0}
                onClick={handleExportMarkdown}
                className="rounded-2xl border border-soft bg-elevated px-3 py-1.5 text-xs font-medium text-ink hover:bg-warm hover:text-ink disabled:opacity-45"
              >
                免费导出 Markdown
              </button>
              <button
                type="button"
                disabled={entries.length === 0}
                onClick={handleExportJson}
                className="rounded-2xl border border-soft bg-elevated px-3 py-1.5 text-xs font-medium text-ink hover:bg-warm hover:text-ink disabled:opacity-45"
              >
                免费导出 JSON
              </button>
            </div>

            {entries.length > 0 &&
              (confirmClear ? (
                <div className="flex items-center gap-1.5 text-xs">
                  <span className="text-[#8F382E]">清空后无法恢复日记与阶段内容。请先导出画卷，已购权益不会转入新阶段。</span>
                  <button
                    type="button"
                    onClick={() => {
                      onClearAll();
                      setConfirmClear(false);
                    }}
                    className="rounded-lg bg-[#8F382E] px-2.5 py-1 text-[#FAF5EB]"
                  >
                    确认清空
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmClear(false)}
                    className="text-muted"
                  >
                    取消
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setConfirmClear(true)}
                  className="text-xs text-[#8F382E] hover:underline"
                >
                  清空本机记录
                </button>
              ))}
          </div>
          <p className="mt-2 text-[10px] text-muted">
            隐私与非医疗声明：记录默认仅保存在你的本机浏览器中；本应用不做任何医疗诊断或疗效承诺。
          </p>
        </div>
      </motion.div>
    </div>
  );
}
