import { companionLook } from '../lib/companionLook';
import { useEffect, useRef, useState } from 'react';
import { motion } from 'motion/react';
import { toPng } from 'html-to-image';
import QRCode from 'qrcode';
import type { JournalEntry, MoltStage } from '../types/domain';
import { FRUIT_META } from '../game/palettes';
import { formatLocalDateTime } from '../lib/export';
import { resolveSharePublicUrl, summarizeStageKeepsake } from '../lib/share';
import { FruitIcon } from './EmotionApple';
import { JournalReply } from './JournalReply';

export type ExporterTab = 'free_card' | 'premium_scroll' | 'postcards';
type ScrollVariant = 'private' | 'deprivatized';
type PostcardTemplate = 'journal' | 'swatch' | 'attic';

const BRAND_SUBTITLE = '喂它一颗今日情绪，蜕下一段温柔时光';
const art = `${import.meta.env.BASE_URL}art/`;

const CAPTION_PRESETS = ['从山丘寄来', '苹果树下见', '写给明年的我'];

interface ShareCardExporterProps {
  stage: MoltStage;
  entries: JournalEntry[];
  snakeName: string;
  initialTab?: ExporterTab;
  greenhouseUnlocked?: boolean;
  publicUrl?: string;
  onOpenPaywall: (stage: MoltStage) => void;
  onClose: () => void;
}

function formatDateRange(stage: MoltStage): string {
  const start = formatLocalDateTime(stage.startedAt).slice(0, 10);
  const end = stage.completedAt ? formatLocalDateTime(stage.completedAt).slice(0, 10) : '进行中';
  return start === end ? start : `${start} — ${end}`;
}

export function ShareCardExporter({
  stage,
  entries,
  snakeName,
  initialTab = 'free_card',
  publicUrl,
  greenhouseUnlocked = false,
  onOpenPaywall,
  onClose,
}: ShareCardExporterProps) {
  const [tab, setTab] = useState<ExporterTab>(initialTab);
  const { skin } = companionLook;
  const [rainFrame, setRainFrame] = useState(false);
  const framed = tab === 'free_card' && greenhouseUnlocked && rainFrame;
  const [caption, setCaption] = useState('');
  const [scrollVariant, setScrollVariant] = useState<ScrollVariant>('deprivatized');
  const [postcardTemplate, setPostcardTemplate] = useState<PostcardTemplate>('attic');
  const [qr, setQr] = useState<{ url: string; dataUrl: string | null } | null>(null);
  const [exporting, setExporting] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  const exportRef = useRef<HTMLDivElement | null>(null);
  const exportPending = useRef(false);
  const previewPane = useRef<HTMLDivElement | null>(null);
  useEffect(() => {
    setNotice(null);
    previewPane.current?.scrollTo(0, 0);
  }, [tab, scrollVariant, postcardTemplate]);
  const dominantMeta = FRUIT_META[stage.dominantFruit];
  const resolvedUrl = resolveSharePublicUrl(publicUrl);
  const currentQr = qr?.url === resolvedUrl ? qr : null;
  const edition = String(stage.index).padStart(2, '0');
  const { totalFruits, activeFruitTypes } = summarizeStageKeepsake(stage, []);
  const dateRange = formatDateRange(stage);
  const isSyntheticDemo = entries.some((entry) => entry.isSyntheticDemo);

  useEffect(() => {
    let active = true;
    QRCode.toDataURL(resolvedUrl, {
      scale: 8,
      margin: 4,
      color: { dark: '#3D2F26', light: '#FAF5EB' },
    })
      .then((dataUrl) => {
        if (active) setQr({ url: resolvedUrl, dataUrl });
      })
      .catch(() => {
        if (active) setQr({ url: resolvedUrl, dataUrl: null });
      });
    return () => {
      active = false;
    };
  }, [resolvedUrl]);

  const isLocked = (tab === 'premium_scroll' || tab === 'postcards') && !stage.premiumScrollUnlocked;

  const handleExportPng = async () => {
    const surface = exportRef.current;
    if (!surface || exportPending.current || isLocked || !currentQr?.dataUrl) return;
    // A private and a shareable copy use the same surface. Lock selection
    // while cloning and abandon the download if the user closes the preview.
    exportPending.current = true;
    const initialText = surface.textContent;
    setExporting(true);
    setNotice(null);
    try {
      const dataUrl = await toPng(surface, {
        pixelRatio: 2,
        cacheBust: true,
        backgroundColor: '#FAF5EB',
      });
      if (exportRef.current !== surface) return;
      if (surface.textContent !== initialText) {
        setNotice('内容已更新，请确认预览再导出。');
        return;
      }
      const suffix =
        tab === 'free_card'
          ? 'share-card'
          : tab === 'premium_scroll'
            ? `scroll-${scrollVariant}`
            : `postcard-${postcardTemplate}`;
      const link = document.createElement('a');
      link.download = `snacksnake-stage${stage.index}-${suffix}.png`;
      link.href = dataUrl;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      setNotice('PNG 已生成，请查看浏览器下载。');
    } catch {
      setNotice('导出图片失败，请稍后重试。');
    } finally {
      exportPending.current = false;
      setExporting(false);
    }
  };

  const renderBrandFooter = () => (
    <div className="mt-4 flex items-center justify-between gap-3 border-t border-soft pt-3">
      <div className="min-w-0">
        <p className="font-storybook text-[13px] font-semibold tracking-wide text-ink">
          SnackSnake · 情绪贪吃蛇
        </p>
        <p className="mt-0.5 text-[10px] text-muted">{BRAND_SUBTITLE}</p>
        <p className="mt-0.5 font-mono text-[9px] text-muted [overflow-wrap:anywhere]">{resolvedUrl}</p>
        {isSyntheticDemo && <p className="mt-0.5 text-[9px] text-muted">【合成示例】</p>}
      </div>
      {currentQr?.dataUrl && (
        <img
          src={currentQr.dataUrl}
          alt="SnackSnake 网页二维码"
          className="h-14 w-14 shrink-0 rounded-sm border border-soft bg-elevated [image-rendering:pixelated]"
        />
      )}
    </div>
  );

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-ink/25 p-3 backdrop-blur-[2px] sm:p-5"
      role="dialog"
      aria-modal="true"
      aria-label="分享卡与精装回忆画卷导出"
    >
      <motion.div
        initial={{ opacity: 0, y: 12, scale: 0.98 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        exit={{ opacity: 0, y: 10, scale: 0.98 }}
        transition={{ duration: 0.2 }}
        className="modal-surface modal-surface parchment-note flex max-h-[90vh] w-full max-w-[540px] flex-col overflow-hidden"
      >
        {/* Modal Header */}
        <div className="flex items-center justify-between gap-2 border-b border-soft bg-surface/90 px-5 py-3">
          <div>
            <h2 className="font-storybook text-sm font-semibold text-ink">
              第 {stage.index} 阶段 · 轻分享卡与精装画卷
            </h2>
            <p className="text-[11px] text-muted">
              {tab === 'premium_scroll' && scrollVariant === 'private'
                ? '私藏版含日记正文和小蛇的回应。'
                : '分享版不含日记正文。'}
              {!stage.premiumScrollUnlocked && '画卷和明信片一起解锁，每阶段 ¥9.90。'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="paper-tag-btn shrink-0 whitespace-nowrap bg-elevated px-2.5 py-1 text-xs text-ink"
          >
            关闭
          </button>
        </div>

        {/* Tabs */}
        <div inert={exporting} className="flex flex-wrap items-center gap-1.5 border-b border-soft bg-[#F6EFE2] px-5 py-2.5 text-xs">
          <button
            type="button"
            onClick={() => setTab('free_card')}
            className={`rounded-full px-3 py-1 transition ${
              tab === 'free_card'
                ? 'bg-warm text-ink'
                : 'border border-soft bg-elevated text-[#5C4E41]'
            }`}
          >
            免费轻分享卡
          </button>
          <button
            type="button"
            onClick={() => setTab('premium_scroll')}
            className={`rounded-full px-3 py-1 transition ${
              tab === 'premium_scroll'
                ? 'bg-warm text-ink'
                : 'border border-soft bg-elevated text-[#5C4E41]'
            }`}
          >
            精装回忆画卷 {stage.premiumScrollUnlocked ? '✓' : ''}
          </button>
          <button
            type="button"
            onClick={() => setTab('postcards')}
            className={`rounded-full px-3 py-1 transition ${
              tab === 'postcards'
                ? 'bg-warm text-ink'
                : 'border border-soft bg-elevated text-[#5C4E41]'
            }`}
          >
            3 套定制明信片 {stage.premiumScrollUnlocked ? '✓' : ''}
          </button>
        </div>

        {/* Controls + Preview */}
        <div ref={previewPane} inert={exporting} className="flex-1 overflow-y-auto px-5 py-4">
          {/* Sub-controls */}
          {tab === 'premium_scroll' && (
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-soft bg-surface px-3 py-2 text-xs">
              <span className="text-muted">画卷版本：</span>
              <div className="flex gap-1.5">
                <button
                  type="button"
                  onClick={() => setScrollVariant('deprivatized')}
                  className={`rounded-lg px-2.5 py-1 text-[11px] ${
                    scrollVariant === 'deprivatized'
                      ? 'bg-warm text-ink'
                      : 'bg-elevated text-[#5C4E41]'
                  }`}
                >
                  去私密留白分享版
                </button>
                <button
                  type="button"
                  onClick={() => setScrollVariant('private')}
                  className={`rounded-lg px-2.5 py-1 text-[11px] ${
                    scrollVariant === 'private'
                      ? 'bg-warm text-ink'
                      : 'bg-elevated text-[#5C4E41]'
                  }`}
                >
                  含文字私藏版
                </button>
              </div>
            </div>
          )}

          {tab === 'postcards' && (
            <div className="mb-3 flex flex-wrap items-center gap-1.5 text-[11px]">
              {(
                [
                  { id: 'attic', label: '复古阁楼窗景风' },
                  { id: 'journal', label: '手账拼贴风' },
                  { id: 'swatch', label: '极简色卡风' },
                ] as const
              ).map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setPostcardTemplate(item.id)}
                  className={`rounded-full border px-3 py-1 transition ${
                    postcardTemplate === item.id
                      ? 'border-soft bg-warm text-ink'
                      : 'border-soft bg-elevated text-[#5C4E41]'
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </div>
          )}

          {/* Optional custom gentle line (never forces text, never exposes diary) */}
          {(tab === 'free_card' || tab === 'postcards' || scrollVariant === 'deprivatized') && (
            <div className="mb-3.5">
              <label htmlFor="share-caption" className="block text-[11px] text-muted">
                短句会印在图片上。分享前请检查名字、日期和情绪。
              </label>
              <input
                id="share-caption"
                type="text"
                maxLength={42}
                value={caption}
                onChange={(e) => setCaption(e.target.value)}
                placeholder="写一句话（可留空）"
                className="mt-1 w-full rounded-2xl border border-soft bg-elevated px-3 py-1.5 text-xs text-ink outline-none focus:border-focus"
              />
              <div className="mt-1.5 flex flex-wrap gap-1.5">
                {CAPTION_PRESETS.map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => setCaption(preset)}
                    className="rounded-full border border-soft bg-surface px-2 py-0.5 text-[10px] text-[#5C4E41] hover:border-focus"
                  >
                    {preset}
                  </button>
                ))}
              </div>
            </div>
          )}

          {tab === 'free_card' && <div role="group" aria-label="分享卡画框" className="mb-3 flex gap-2 text-xs">
            <button className="paper-tag-btn p-2 aria-pressed:bg-[#ddd1b6]" aria-pressed={!framed}
              onClick={() => { setRainFrame(false); setNotice(null); }}>默认羊皮纸</button>
            <button className="paper-tag-btn p-2 aria-pressed:bg-[#ddd1b6]" aria-pressed={framed}
              onClick={() => {
                if (greenhouseUnlocked) { setRainFrame(true); setNotice(null); }
                else setNotice('解锁雨夜温室后，可选用雨夜花房画框。默认羊皮纸可免费导出。');
              }}>雨夜花房</button>
          </div>}
          {/* Exportable Visual Canvas */}
          <div className="relative mx-auto max-w-[380px]">
            <div
              ref={exportRef}
              style={framed ? {
                background: `linear-gradient(135deg, #284a504d, #35575938), url(${art}bg-greenhouse-rain.webp) center / cover`,
                border: '1px solid #decba8', padding: '15px',
              } : undefined}
              className="overflow-hidden rounded-2xl border border-soft bg-elevated p-5 text-ink shadow-sm"
            >
              {isLocked && (
                <div className="mb-2 flex justify-end">
                  <span className="rotate-1 rounded-sm border border-[#B68D65] bg-surface px-2 py-0.5 text-[10px] text-muted">
                    样张试阅 · 解锁导出 2x 无印原图
                  </span>
                </div>
              )}
              {tab === 'free_card' && (
                <div style={framed ? { background: '#f6efdbeb', border: '1px solid #d6b473', padding: 12, borderRadius: 16 } : undefined}>
                  <div className="flex flex-wrap items-center justify-between gap-x-2 text-[10px] text-muted">
                    <span className="font-mono">NO. {edition} · {stage.completedAt ? '蜕皮标本' : '生长手记'}</span>
                    <span>{dateRange}</span>
                  </div>
                  <div
                    className="relative mt-3 h-36 overflow-hidden rounded-2xl border border-soft p-3.5"
                    style={{
                      backgroundColor: dominantMeta.softColor,
                    }}
                  >
                    <img
                      src={`${art}${framed ? 'bg-greenhouse-rain.webp' : 'card3-molt-teal-swatch.webp'}`}
                      alt=""
                      className={`pointer-events-none absolute inset-0 h-full w-full object-cover ${framed ? 'opacity-40' : 'opacity-20'}`}
                    />
                    <div className="relative z-10 flex h-full flex-col justify-between">
                      <span className="inline-flex w-fit items-center gap-1.5 rounded-full bg-elevated/90 px-2.5 py-1 text-[11px] font-medium text-ink">
                        <span aria-hidden="true" className="h-3 w-3 rounded-full" style={{ backgroundColor: dominantMeta.moltColor }} />
                        <span>{totalFruits ? dominantMeta.moltLabel : '等待第一种颜色'}</span>
                      </span>
                      <span aria-hidden="true" className="absolute -top-2 right-0 block aspect-[19/10] w-[44%]"
                        style={{backgroundImage: `url(${art}pet/${skin}.webp)`, backgroundSize: '100% 900%', backgroundPosition: '0 37.5%'}} />
                      <div>
                        <p className="font-storybook text-base font-semibold text-ink">
                          {snakeName || '小蛇'} · 第 {stage.index} {stage.completedAt ? '次蜕皮' : '阶段'}
                        </p>
                        <p className="text-[11px] text-[#4A3A2D]">
                          {totalFruits ? `${dominantMeta.name} · ${dominantMeta.mood}` : '这一页暂时留白'}
                        </p>
                      </div>
                    </div>
                  </div>

                  {/* Fruit constellation */}
                  <div className="mt-3 flex flex-wrap items-center gap-2">
                    {activeFruitTypes.map((f) => (
                      <span
                        key={f}
                        className="inline-flex items-center gap-1 rounded-full border border-soft bg-surface px-2.5 py-1 text-[11px] text-ink"
                      >
                        <FruitIcon fruitType={f} className="h-4 w-4" />
                        <span>{FRUIT_META[f].name}</span>
                        <span className="font-mono text-[10px] text-muted">×{stage.fruitCounts[f]}</span>
                      </span>
                    ))}
                  </div>

                  {caption.trim() && (
                    <p className="font-storybook mt-3.5 rounded-2xl border border-soft bg-surface/70 px-3 py-2.5 text-xs leading-relaxed text-ink">
                      「{caption.trim()}」
                    </p>
                  )}
                </div>
              )}

              {tab === 'premium_scroll' && (
                <div>
                  <div className="relative overflow-hidden rounded-2xl border border-soft">
                    <img
                      src={`${art}card4-keepsake-scroll-art.webp`}
                      alt="精装水彩回忆画卷卷首"
                      className="h-28 w-full object-cover"
                    />
                    <div className="absolute inset-0" style={{background: 'linear-gradient(0deg, #302318df, #30231864 43%, transparent 75%)'}} />
                    <img
                      src={`${art}snake-${stage.dominantFruit}.webp`}
                      alt=""
                      className="absolute top-1 right-2 h-16 w-16 object-contain"
                    />
                    <div className="absolute right-3 bottom-2.5 left-3 text-[#FAF5EB]">
                      <p className="text-[10px] tracking-widest opacity-90">
                        KEEPSAKE SCROLL · NO. {edition}
                      </p>
                      <p className="font-storybook text-sm font-semibold">
                        {snakeName ? `${snakeName} · 第 ${stage.index} 阶段精装水彩回忆画卷` : `第 ${stage.index} 阶段精装水彩回忆画卷`}
                      </p>
                    </div>
                  </div>

                  <div className="mt-3 flex flex-wrap items-center justify-between gap-x-2 gap-y-1 text-[10px] text-muted">
                    <span className="inline-flex items-center gap-1">
                      <span aria-hidden="true" className="h-2.5 w-2.5 rounded-sm" style={{ backgroundColor: dominantMeta.moltColor }} />
                      {totalFruits ? dominantMeta.moltLabel : '暂时留白'} · {totalFruits} 颗苹果
                    </span>
                    <span>{dateRange}</span>
                  </div>

                  {scrollVariant === 'private' ? (
                    <div className="mt-3 space-y-2.5 border-y border-soft py-3">
                      {entries.length === 0 ? (
                        <p className="text-xs text-muted">本阶段暂无记录</p>
                      ) : (
                        entries.map((entry) => (
                          <div key={entry.id} className="rounded-lg bg-surface/75 px-3 py-2">
                            <div className="flex items-center justify-between text-[10px] text-muted">
                              <span>{formatLocalDateTime(entry.createdAt)}</span>
                              <span className="inline-flex items-center gap-1 text-ink">
                                {entry.needsFruitReview ? '果实待确认' : <>
                                  <FruitIcon fruitType={entry.fruitType} className="h-3.5 w-3.5" />
                                  {FRUIT_META[entry.fruitType].name}
                                </>}
                              </span>
                            </div>
                            <p className="mt-1 whitespace-pre-wrap text-xs leading-relaxed text-ink [overflow-wrap:anywhere]">{entry.cleanedText}</p>
                            <JournalReply reply={entry.reply} className="font-storybook mt-1 text-[11px] text-[#6C5846]" />
                          </div>
                        ))
                      )}
                    </div>
                  ) : (
                    <div className="mt-3 rounded-2xl border border-soft bg-surface/65 p-3.5">
                      <p className="text-[11px] text-muted">这一阶段的情绪苹果</p>
                      <div className="mt-2 flex flex-wrap gap-2">
                        {activeFruitTypes.map((f) => (
                          <span
                            key={f}
                            className="inline-flex items-center gap-1 rounded-full bg-elevated px-2.5 py-1 text-xs"
                          >
                            <FruitIcon fruitType={f} className="h-4 w-4" />
                            {FRUIT_META[f].name} ×{stage.fruitCounts[f]}
                          </span>
                        ))}
                      </div>
                      {caption.trim() && <p className="font-storybook mt-3 text-xs leading-relaxed text-ink">
                        {caption.trim()}
                      </p>}
                    </div>
                  )}
                </div>
              )}

              {tab === 'postcards' && (
                <div>
                  {postcardTemplate === 'attic' && (
                    <div>
                      <div className="overflow-hidden rounded-2xl border border-soft">
                        <img
                          src={`${art}bg-attic-day.webp`}
                          alt="复古石砌圆穹顶洞屋明信片"
                          className="h-52 w-full object-cover object-center"
                        />
                      </div>
                      <div className="mt-3 flex items-center justify-between">
                        <span className="font-storybook text-sm font-semibold text-ink">
                          洞屋来信 · 第 {stage.index} 阶段
                        </span>
                        <span className="inline-flex items-center gap-1 rounded-full bg-surface px-2 py-0.5 text-[10px]">
                          <FruitIcon fruitType={stage.dominantFruit} className="h-3.5 w-3.5" />
                          {dominantMeta.name}
                        </span>
                      </div>
                      {caption.trim() && <p className="font-storybook mt-1.5 text-xs leading-relaxed text-[#5C4E41]">
                        {caption.trim()}
                      </p>}
                    </div>
                  )}
                  {postcardTemplate === 'journal' && (
                    <div
                      className="rounded-2xl border border-dashed border-soft p-4"
                      style={{
                        backgroundImage:
                          'radial-gradient(rgba(61,47,38,0.12) 1px, transparent 1px)',
                        backgroundSize: '14px 14px',
                      }}
                    >
                      <div className="flex items-start justify-between">
                        <div>
                          <span className="rounded bg-warm px-1.5 py-0.5 font-mono text-[9px] text-ink">
                            POSTCARD · NO. {edition}
                          </span>
                          <p className="font-storybook mt-1.5 text-sm font-semibold">
                            {snakeName || '小蛇'}的手账切片
                          </p>
                        </div>
                        <div className="flex h-12 w-12 items-center justify-center rounded-lg border border-soft bg-elevated">
                          <FruitIcon fruitType={stage.dominantFruit} className="h-8 w-8" />
                        </div>
                      </div>
                      {caption.trim() && <p className="mt-3 border-l-2 border-[#B68D65] pl-2.5 text-xs leading-relaxed text-ink">
                        {caption.trim()}
                      </p>}
                      <p className="mt-3 text-right font-mono text-[10px] text-muted">
                        {dateRange}
                      </p>
                    </div>
                  )}

                  {postcardTemplate === 'swatch' && (
                    <div>
                      <div
                        className="flex h-44 flex-col justify-between rounded-2xl border border-soft p-4 text-[#FAF5EB]"
                        style={{ backgroundColor: dominantMeta.moltColor }}
                      >
                        <div className="flex items-center justify-between font-mono text-[10px] opacity-90">
                          <span>SNACKSNAKE PALETTE</span>
                          <span>{dominantMeta.moltColor}</span>
                        </div>
                        <div>
                          <p className="font-storybook text-lg font-semibold">{totalFruits ? dominantMeta.moltLabel : '暂时留白'}</p>
                          <p className="text-xs opacity-90">{totalFruits ? dominantMeta.mood : ''}</p>
                        </div>
                      </div>
                      {caption.trim() && (
                        <p className="font-storybook mt-3 text-xs text-ink">「{caption.trim()}」</p>
                      )}
                    </div>
                  )}

                </div>
              )}
              {renderBrandFooter()}
            </div>

            {/* Unlock callout below the preview */}
            {isLocked && (
              <div className="mt-3 rounded-2xl border border-[#B68D65] bg-surface p-3.5 text-center">
                <p className="font-storybook text-xs font-semibold text-ink">
                  单阶段精装画卷 & 3 套定制明信片模板（¥9.90）
                </p>
                <p className="mt-1 text-[11px] text-muted">
                  解锁后可导出本阶段的高清无水印图片。
                </p>
                <button
                  type="button"
                  onClick={() => onOpenPaywall(stage)}
                  className="mt-2.5 rounded-2xl border border-soft bg-warm px-4 py-2 text-xs font-medium text-ink shadow-xs transition hover:opacity-90"
                >
                  ¥9.90 支付宝解锁本阶段
                </button>
              </div>
            )}
          </div>
        </div>

        {/* Footer Action Bar */}
        <div className="flex items-center justify-between gap-2 border-t border-soft bg-surface/95 px-5 py-3">
          <div className="min-w-0 text-[11px] text-[#2A4D50]" role="status">
            {notice || (isLocked
              ? '可先预览版式，解锁后导出 PNG'
              : currentQr?.dataUrl
                ? '2x 高清 PNG'
                : currentQr ? '二维码生成失败，请重新打开预览。' : '正在生成分享二维码…')}
          </div>
          {!isLocked ? (
            <button
              type="button"
              disabled={exporting || !currentQr?.dataUrl}
              onClick={() => void handleExportPng()}
              className="shrink-0 rounded-2xl border border-soft bg-warm px-4 py-2 text-xs font-medium text-ink hover:opacity-90 disabled:opacity-50"
            >
              {exporting ? '正在导出 PNG…' : '导出高清 PNG'}
            </button>
          ) : (
            <button
              type="button"
              onClick={() => onOpenPaywall(stage)}
              className="shrink-0 rounded-2xl border border-soft bg-warm px-4 py-2 text-xs font-medium text-ink hover:opacity-90"
            >
              前往支付页（¥9.90）
            </button>
          )}
        </div>
      </motion.div>
    </div>
  );
}
