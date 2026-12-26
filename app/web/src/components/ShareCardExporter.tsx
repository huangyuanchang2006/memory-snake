import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import QRCode from 'qrcode';
import type { EmotionFruitType, JournalEntry, MoltStage } from '../types/domain';
import { FRUIT_META } from '../game/palettes';
import { companionLook } from '../lib/companionLook';
import { formatLocalDateTime } from '../lib/export';
import {
  ExportImageError,
  classifyExportError,
  detectExportPlatform,
  exportNodeToPng,
  extractSpriteFrameDataUrl,
  getCachedAssetDataUrl,
  getCachedSpriteFrameDataUrl,
  preloadAndDecodeImage,
  resolveExportAssetUrl,
  sharePngViaSystemSheet,
  triggerPngDownload,
} from '../lib/exportImage';
import { useRestrainedMotion } from '../lib/motion';
import {
  buildShareExportMetadata,
  resolveSharePublicUrl,
  summarizeStageKeepsake,
  type ShareCardRatio,
} from '../lib/share';
import { JournalReply } from './JournalReply';
import {
  BotanicalPaperMotif,
  LockedVeilOverlay,
  OrchardColorStrip,
  SpecimenPostmark,
  StampFrameMark,
} from './KeepsakeVisuals';

export type ExporterTab = 'free_card' | 'premium_scroll' | 'postcards';
type ScrollVariant = 'private' | 'deprivatized';
type PostcardTemplate = 'journal' | 'swatch' | 'attic';
type AssetStatus = 'loading' | 'ready' | 'error';

const BRAND_SUBTITLE = '喂它一颗今日情绪，蜕下一段温柔时光';
const CAPTION_PRESETS = ['从山丘寄来', '苹果树下见', '写给明年的我'] as const;

export interface ShareCardExporterProps {
  stage: MoltStage;
  entries: JournalEntry[];
  snakeName: string;
  initialTab?: ExporterTab;
  greenhouseUnlocked?: boolean;
  publicUrl?: string;
  onOpenPaywall: (stage: MoltStage) => void;
  onClose: () => void;
}

interface ExportedPngPreview {
  dataUrl: string;
  filename: string;
  title: string;
  pixelRatio: number;
}

interface FailedAssetEntry {
  assetKey: string;
  label: string;
}

function formatDateRange(stage: MoltStage): string {
  const start = formatLocalDateTime(stage.startedAt).slice(0, 10);
  const end = stage.completedAt ? formatLocalDateTime(stage.completedAt).slice(0, 10) : '进行中';
  return start === end ? start : `${start} — ${end}`;
}

/**
 * Calm warm botanical placeholder rendered when an image asset fails to load,
 * preventing WebKit `[?]` broken-image glyphs and raw `alt` text leaks on cards.
 */
export function BotanicalAssetFallback({
  className = '',
  tone = '#EFE6D6',
  accent = '#B98B5B',
  compact = false,
  label,
}: {
  className?: string;
  tone?: string;
  accent?: string;
  compact?: boolean;
  label: string;
}) {
  return (
    <span
      role="img"
      aria-label={label}
      data-asset-fallback="true"
      className={`inline-flex items-center justify-center overflow-hidden ${className}`}
      style={{ backgroundColor: tone }}
    >
      <svg
        viewBox="0 0 36 36"
        className={compact ? 'h-[72%] w-[72%]' : 'h-10 w-10 opacity-75'}
        fill="none"
        aria-hidden="true"
      >
        <circle cx="18" cy="20" r="9.5" fill={accent} fillOpacity="0.26" stroke={accent} strokeWidth="1.4" />
        <path
          d="M18 11c.5-3.2 2.4-5.2 5.2-6-.4 2.8-1.9 5-5.2 6Z"
          fill="#8FA977"
          fillOpacity="0.72"
          stroke="#6E5D4F"
          strokeWidth="1.1"
          strokeLinejoin="round"
        />
        <path d="M18 11.2V8.2" stroke="#6E5D4F" strokeWidth="1.2" strokeLinecap="round" />
      </svg>
    </span>
  );
}

/**
 * Resilient image loader for the export canvas:
 * - Resolves normalized absolute asset URLs (safe under `/` and `/payment/result`).
 * - Preloads via `fetch` + `img.decode()` into verified data URLs (never caching failures).
 * - Uses empty `alt=""` on `<img>` and swaps immediately to a calm visual fallback on error,
 *   guaranteeing zero `[?]` glyphs or raw `alt` text on preview or exported PNG.
 */
function ExportAssetImage({
  assetPath,
  label,
  className,
  fallbackClassName,
  fallbackTone,
  fallbackAccent,
  compactFallback = false,
  retryNonce,
  onStatusChange,
}: {
  assetPath: string;
  label: string;
  className: string;
  fallbackClassName?: string;
  fallbackTone?: string;
  fallbackAccent?: string;
  compactFallback?: boolean;
  retryNonce: number;
  onStatusChange: (assetKey: string, label: string, status: AssetStatus) => void;
}) {
  const resolvedUrl = useMemo(() => resolveExportAssetUrl(assetPath), [assetPath]);
  const initialCached = retryNonce === 0 ? getCachedAssetDataUrl(assetPath) : null;
  const [src, setSrc] = useState<string>(initialCached ?? resolvedUrl);
  const [status, setStatus] = useState<AssetStatus>(initialCached ? 'ready' : 'loading');

  useEffect(() => {
    let active = true;
    const cached = retryNonce === 0 ? getCachedAssetDataUrl(assetPath) : null;
    if (cached) {
      setSrc(cached);
      setStatus('ready');
      onStatusChange(assetPath, label, 'ready');
      return () => {
        active = false;
      };
    }

    setStatus('loading');
    setSrc(resolvedUrl);
    onStatusChange(assetPath, label, 'loading');

    const platform = detectExportPlatform();
    preloadAndDecodeImage(assetPath, {
      bypassCache: retryNonce > 0,
      rasterizeToPng: platform.isWebKit,
    })
      .then((decoded) => {
        if (!active) return;
        setSrc(decoded.dataUrl);
        setStatus('ready');
        onStatusChange(assetPath, label, 'ready');
      })
      .catch(() => {
        if (!active) return;
        setStatus('error');
        onStatusChange(assetPath, label, 'error');
      });

    return () => {
      active = false;
    };
  }, [assetPath, label, resolvedUrl, retryNonce, onStatusChange]);

  if (status === 'error') {
    return (
      <BotanicalAssetFallback
        label={label}
        tone={fallbackTone}
        accent={fallbackAccent}
        compact={compactFallback}
        className={fallbackClassName ?? className}
      />
    );
  }

  return (
    <img
      src={src}
      alt=""
      aria-hidden="true"
      draggable={false}
      decoding="async"
      data-asset-src={assetPath}
      data-asset-status={status}
      className={className}
      onLoad={() => {
        setStatus((prev) => (prev === 'ready' ? prev : 'ready'));
        onStatusChange(assetPath, label, 'ready');
      }}
      onError={() => {
        setStatus('error');
        onStatusChange(assetPath, label, 'error');
      }}
    />
  );
}

/**
 * Renders a single pose frame from the current companion sprite sheet (`pet/plum.webp`
 * or `pet/pear.webp`) as a pre-cropped standalone PNG `<img>` so WebKit SVG foreignObject
 * never suffers CSS `background-size: 100% 900%` clipping or blank-paint issues.
 */
function ExportCompanionPortrait({
  skin,
  frame,
  className,
  retryNonce,
  onStatusChange,
}: {
  skin: 'plum' | 'pear';
  frame: number;
  className: string;
  retryNonce: number;
  onStatusChange: (assetKey: string, label: string, status: AssetStatus) => void;
}) {
  const assetPath = `art/pet/${skin}.webp`;
  const assetKey = `${assetPath}#frame-${frame}`;
  const label = skin === 'pear' ? '青梨小蛇插画' : '梅子小蛇插画';
  const initialFrame = retryNonce === 0 ? getCachedSpriteFrameDataUrl(assetPath, frame, 9) : null;
  const [frameSrc, setFrameSrc] = useState<string | null>(initialFrame);
  const [sheetFallbackSrc, setSheetFallbackSrc] = useState<string | null>(null);
  const [status, setStatus] = useState<AssetStatus>(initialFrame ? 'ready' : 'loading');

  useEffect(() => {
    let active = true;
    const cached = retryNonce === 0 ? getCachedSpriteFrameDataUrl(assetPath, frame, 9) : null;
    if (cached) {
      setFrameSrc(cached);
      setSheetFallbackSrc(null);
      setStatus('ready');
      onStatusChange(assetKey, label, 'ready');
      return () => {
        active = false;
      };
    }

    setStatus('loading');
    setFrameSrc(null);
    setSheetFallbackSrc(null);
    onStatusChange(assetKey, label, 'loading');

    extractSpriteFrameDataUrl(assetPath, frame, 9, { bypassCache: retryNonce > 0 })
      .then(async (croppedPng) => {
        if (!active) return;
        if (croppedPng) {
          setFrameSrc(croppedPng);
          setStatus('ready');
          onStatusChange(assetKey, label, 'ready');
          return;
        }
        // Fallback when 2D canvas is unavailable: preload whole sprite sheet for CSS crop
        const decoded = await preloadAndDecodeImage(assetPath, { bypassCache: retryNonce > 0 });
        if (!active) return;
        setSheetFallbackSrc(decoded.dataUrl);
        setStatus('ready');
        onStatusChange(assetKey, label, 'ready');
      })
      .catch(() => {
        if (!active) return;
        setStatus('error');
        onStatusChange(assetKey, label, 'error');
      });

    return () => {
      active = false;
    };
  }, [assetKey, assetPath, frame, label, retryNonce, onStatusChange]);

  if (status === 'error') {
    return (
      <BotanicalAssetFallback
        label={label}
        tone="rgba(250, 245, 235, 0.72)"
        accent={skin === 'pear' ? '#94B65E' : '#D47463'}
        compact
        className={`${className} rounded-2xl`}
      />
    );
  }

  if (frameSrc) {
    return (
      <img
        src={frameSrc}
        alt=""
        aria-hidden="true"
        draggable={false}
        decoding="async"
        data-asset-src={assetKey}
        data-asset-status="ready"
        className={`${className} object-contain`}
      />
    );
  }

  if (sheetFallbackSrc) {
    return (
      <span
        aria-hidden="true"
        className={`${className} block`}
        style={{
          backgroundImage: `url("${sheetFallbackSrc}")`,
          backgroundSize: '100% 900%',
          backgroundPosition: `0 ${frame * 12.5}%`,
          backgroundRepeat: 'no-repeat',
        }}
      />
    );
  }

  return <span aria-hidden="true" className={`${className} block`} />;
}

/**
 * Export-safe emotion apple glyph using the canonical R05 `art/orchard/*.webp` icons,
 * backed by preload/decode and calm tinted botanical fallback (never leaking `[?]` or alt text).
 */
function ExportFruitGlyph({
  fruitType,
  className = 'h-4 w-4',
  retryNonce,
  onStatusChange,
}: {
  fruitType: EmotionFruitType;
  className?: string;
  retryNonce: number;
  onStatusChange: (assetKey: string, label: string, status: AssetStatus) => void;
}) {
  const meta = FRUIT_META[fruitType];
  return (
    <ExportAssetImage
      assetPath={`art/orchard/${fruitType}.webp`}
      label={meta.name}
      className={`${className} shrink-0 select-none object-contain`}
      fallbackClassName={`${className} shrink-0 rounded-full`}
      fallbackTone={meta.softColor}
      fallbackAccent={meta.fruitColor}
      compactFallback
      retryNonce={retryNonce}
      onStatusChange={onStatusChange}
    />
  );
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
  const { skin, room } = companionLook;
  const {
    reduced,
    backdropVariants,
    panelVariants,
    tabTransition,
    statusVariants,
    confirmVariants,
    tap,
  } = useRestrainedMotion();

  const [tab, setTab] = useState<ExporterTab>(initialTab);
  const [rainFrame, setRainFrame] = useState(false);
  const [aspectRatio, setAspectRatio] = useState<ShareCardRatio>('3:4');
  const framed = tab === 'free_card' && greenhouseUnlocked && rainFrame;
  const [caption, setCaption] = useState('');
  const [scrollVariant, setScrollVariant] = useState<ScrollVariant>('deprivatized');
  const [postcardTemplate, setPostcardTemplate] = useState<PostcardTemplate>('attic');
  const supportsStoryRatio =
    tab === 'free_card' || (tab === 'postcards' && postcardTemplate === 'swatch');
  const isStoryPoster = supportsStoryRatio && aspectRatio === '9:16';
  const [qr, setQr] = useState<{ url: string; dataUrl: string | null } | null>(null);
  const [exporting, setExporting] = useState(false);
  const [sharing, setSharing] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [exportError, setExportError] = useState<ExportImageError | null>(null);
  const [exportedPreview, setExportedPreview] = useState<ExportedPngPreview | null>(null);
  const [assetStates, setAssetStates] = useState<Record<string, { label: string; status: AssetStatus }>>({});
  const [assetRetryNonces, setAssetRetryNonces] = useState<Record<string, number>>({});

  const exportRef = useRef<HTMLDivElement | null>(null);
  const exportPending = useRef(false);
  const previewPaneRef = useRef<HTMLDivElement | null>(null);
  const generatedPreviewRef = useRef<HTMLElement | null>(null);
  const assetStatesRef = useRef(assetStates);
  assetStatesRef.current = assetStates;

  const platform = useMemo(() => detectExportPlatform(), []);

  // Pre-warm unified companion poses and core scene art in background for snappy tab switches
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const sheetPath = `art/pet/${skin}.webp`;
    const corePaths = [
      'art/apple-hill.webp',
      `art/pet/${room}.webp`,
      'art/quiet/afternoon.webp',
      ...(greenhouseUnlocked ? ['art/bg-greenhouse-rain.webp'] : []),
    ];
    for (const p of corePaths) {
      void preloadAndDecodeImage(p, { rasterizeToPng: platform.isWebKit }).catch(() => undefined);
    }
    for (const frame of [0, 3, 7, 8]) {
      void extractSpriteFrameDataUrl(sheetPath, frame, 9).catch(() => undefined);
    }
  }, [skin, room, greenhouseUnlocked, platform.isWebKit]);
  const dominantMeta = FRUIT_META[stage.dominantFruit];
  const resolvedUrl = resolveSharePublicUrl(publicUrl);
  const currentQr = qr?.url === resolvedUrl ? qr : null;
  const edition = String(stage.index).padStart(2, '0');
  const { totalFruits, activeFruitTypes } = summarizeStageKeepsake(stage, []);
  const dateRange = formatDateRange(stage);
  const isSyntheticDemo = entries.some((entry) => entry.isSyntheticDemo);
  const isLocked = (tab === 'premium_scroll' || tab === 'postcards') && !stage.premiumScrollUnlocked;

  const handleSelectTab = (nextTab: ExporterTab) => {
    if (nextTab === tab) return;
    previewPaneRef.current?.scrollTo(0, 0);
    setAssetStates({});
    setTab(nextTab);
  };

  const handleSelectScrollVariant = (nextVariant: ScrollVariant) => {
    if (nextVariant === scrollVariant) return;
    previewPaneRef.current?.scrollTo(0, 0);
    setAssetStates({});
    setScrollVariant(nextVariant);
  };

  const handleSelectPostcardTemplate = (nextTemplate: PostcardTemplate) => {
    if (nextTemplate === postcardTemplate) return;
    previewPaneRef.current?.scrollTo(0, 0);
    setAssetStates({});
    setPostcardTemplate(nextTemplate);
  };

  const handleSelectRainFrame = (nextFramed: boolean) => {
    if (nextFramed && !greenhouseUnlocked) {
      setNotice('解锁雨夜温室后，可选用雨夜花房画框。默认羊皮纸可免费导出。');
      return;
    }
    if (nextFramed !== rainFrame) {
      previewPaneRef.current?.scrollTo(0, 0);
      setAssetStates({});
    }
    setRainFrame(nextFramed);
    setNotice(null);
  };

  const handleSelectAspectRatio = (nextRatio: ShareCardRatio) => {
    if (nextRatio === aspectRatio) return;
    previewPaneRef.current?.scrollTo(0, 0);
    setAssetStates({});
    setAspectRatio(nextRatio);
  };

  // Clear stale notices/errors/previews when switching card configuration
  useEffect(() => {
    setNotice(null);
    setExportError(null);
    setExportedPreview(null);
  }, [tab, scrollVariant, postcardTemplate, framed, aspectRatio]);

  useEffect(() => {
    if (exportedPreview) {
      setExportedPreview(null);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [caption]);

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

  const handleAssetStatusChange = useCallback(
    (assetKey: string, label: string, status: AssetStatus) => {
      setAssetStates((prev) => {
        const existing = prev[assetKey];
        if (existing && existing.status === status && existing.label === label) return prev;
        return { ...prev, [assetKey]: { label, status } };
      });
    },
    [],
  );

  const failedAssets = useMemo<FailedAssetEntry[]>(
    () =>
      Object.entries(assetStates)
        .filter(([, info]) => info.status === 'error')
        .map(([assetKey, info]) => ({ assetKey, label: info.label })),
    [assetStates],
  );

  const handleRetrySingleAsset = useCallback((assetKey: string) => {
    setExportError(null);
    setAssetRetryNonces((prev) => ({
      ...prev,
      [assetKey]: (prev[assetKey] ?? 0) + 1,
    }));
  }, []);

  const handleRetryAllFailedAssets = useCallback(() => {
    setExportError(null);
    setAssetRetryNonces((prev) => {
      const next = { ...prev };
      for (const item of failedAssets) {
        next[item.assetKey] = (next[item.assetKey] ?? 0) + 1;
      }
      return next;
    });
  }, [failedAssets]);

  const scrollGeneratedPreviewIntoView = useCallback(() => {
    if (typeof window === 'undefined') return;
    window.requestAnimationFrame(() => {
      generatedPreviewRef.current?.scrollIntoView({
        behavior: reduced ? 'auto' : 'smooth',
        block: 'nearest',
      });
    });
  }, [reduced]);

  const handleExportPng = async () => {
    const surface = exportRef.current;
    if (!surface || exportPending.current || isLocked || !currentQr?.dataUrl) return;

    // A private and a shareable copy share the same surface. Lock selection
    // while cloning and abandon output if the user closes or changes the preview.
    exportPending.current = true;
    const initialText = surface.textContent;
    setExporting(true);
    setNotice(null);
    setExportError(null);

    try {
      // Wait briefly if any newly mounted card asset is still finishing its preload/decode
      const settleDeadline = Date.now() + 2500;
      while (
        Date.now() < settleDeadline &&
        Object.values(assetStatesRef.current).some((entry) => entry.status === 'loading')
      ) {
        await new Promise((resolve) => setTimeout(resolve, 40));
        if (exportRef.current !== surface) return;
      }

      const result = await exportNodeToPng(surface, {
        pixelRatio: 2,
        backgroundColor: '#FAF5EB',
        platform,
      });

      if (exportRef.current !== surface) return;
      if (surface.textContent !== initialText) {
        setNotice('内容已更新，请确认预览后再导出。');
        return;
      }

      const meta = buildShareExportMetadata({
        stageIndex: stage.index,
        snakeName,
        tab,
        scrollVariant,
        postcardTemplate,
        aspectRatio: isStoryPoster ? '9:16' : '3:4',
      });

      const preview: ExportedPngPreview = {
        dataUrl: result.dataUrl,
        filename: meta.filename,
        title: meta.title,
        pixelRatio: result.pixelRatio,
      };
      setExportedPreview(preview);
      scrollGeneratedPreviewIntoView();

      if (platform.canShareFiles && platform.isMobile) {
        // Real iOS Safari / mobile Web Share API path; always keep preview panel visible.
        try {
          const shareOutcome = await sharePngViaSystemSheet(
            result.dataUrl,
            meta.filename,
            meta.title,
          );
          if (shareOutcome === 'shared') {
            setNotice('已调起系统分享；也可长按下方成图保存到相册。');
          } else {
            triggerPngDownload(result.dataUrl, meta.filename);
            setNotice('高清 PNG 已就绪，可长按图片保存到相册或直接下载。');
          }
        } catch (shareErr) {
          const classified = classifyExportError(shareErr);
          if (classified.code === 'share_aborted') {
            setNotice(classified.userMessage);
          } else {
            // e.g. Safari NotAllowedError after async canvas draw — user can tap share button directly
            setNotice('高清 PNG 已生成，请长按图片保存到相册或点「系统分享保存」。');
          }
        }
      } else {
        // Desktop & mobile browsers without file Web Share (including Chromium mobile)
        triggerPngDownload(result.dataUrl, meta.filename);
        setNotice(
          platform.isMobile || platform.isWebKit
            ? 'PNG 已生成，可长按下方图片保存到相册或查看下载。'
            : 'PNG 已生成，请查看浏览器下载；也可直接预览保存。',
        );
      }
    } catch (err) {
      const classified = classifyExportError(err);
      setExportError(classified);
      setNotice(classified.userMessage);
    } finally {
      exportPending.current = false;
      setExporting(false);
    }
  };

  const handleSystemShareFromPreview = async () => {
    if (!exportedPreview || sharing) return;
    setSharing(true);
    setExportError(null);
    try {
      const outcome = await sharePngViaSystemSheet(
        exportedPreview.dataUrl,
        exportedPreview.filename,
        exportedPreview.title,
      );
      if (outcome === 'shared') {
        setNotice('已打开系统分享面板。');
      } else {
        triggerPngDownload(exportedPreview.dataUrl, exportedPreview.filename);
        setNotice('当前浏览器不支持系统分享，已改为直接下载。');
      }
    } catch (err) {
      const classified = classifyExportError(err);
      if (classified.code === 'share_aborted') {
        setNotice(classified.userMessage);
      } else {
        setExportError(classified);
        setNotice(classified.userMessage);
      }
    } finally {
      setSharing(false);
    }
  };

  const handleDirectDownloadFromPreview = () => {
    if (!exportedPreview) return;
    triggerPngDownload(exportedPreview.dataUrl, exportedPreview.filename);
    setNotice('已开始下载高清 PNG。');
  };

  const retryFor = (assetKey: string) => assetRetryNonces[assetKey] ?? 0;

  const renderBrandFooter = (compact = false) => (
    <div
      className={`${compact ? 'mt-3 pt-2.5' : 'mt-4 pt-3'} flex items-center justify-between gap-3 border-t border-soft`}
    >
      <div className="min-w-0">
        <p className="font-storybook text-[12.5px] font-semibold tracking-wide text-ink">
          SnackSnake · 情绪贪吃蛇
        </p>
        <p className="mt-0.5 text-[10px] text-muted">{BRAND_SUBTITLE}</p>
        <p className="mt-0.5 font-mono text-[8.5px] text-muted [overflow-wrap:anywhere]">{resolvedUrl}</p>
        {isSyntheticDemo && <p className="mt-0.5 text-[9px] text-muted">【合成示例】</p>}
      </div>
      {currentQr?.dataUrl && (
        <img
          src={currentQr.dataUrl}
          alt="SnackSnake 网页二维码"
          className="h-14 w-14 shrink-0 rounded-md border border-soft bg-elevated p-0.5 [image-rendering:pixelated]"
        />
      )}
    </div>
  );

  const mainTabs: Array<{
    id: ExporterTab;
    shortLabel: string;
    ariaLabel: string;
    unlockedMark?: boolean;
  }> = [
    {
      id: 'free_card',
      shortLabel: '免费轻分享卡',
      ariaLabel: '免费轻分享卡',
    },
    {
      id: 'premium_scroll',
      shortLabel: '精装回忆画卷',
      ariaLabel: stage.premiumScrollUnlocked ? '精装回忆画卷 ✓' : '精装回忆画卷',
      unlockedMark: stage.premiumScrollUnlocked,
    },
    {
      id: 'postcards',
      shortLabel: '3 套明信片',
      ariaLabel: stage.premiumScrollUnlocked ? '3 套定制明信片 ✓' : '3 套定制明信片',
      unlockedMark: stage.premiumScrollUnlocked,
    },
  ];

  const postcardTemplates: Array<{
    id: PostcardTemplate;
    label: string;
    ariaLabel: string;
  }> = [
    { id: 'attic', label: '复古窗景', ariaLabel: '复古洞屋窗景明信片' },
    { id: 'journal', label: '手账拼贴风', ariaLabel: '手账拼贴风' },
    { id: 'swatch', label: '极简色卡风', ariaLabel: '极简色卡风' },
  ];

  return (
    <motion.div
      variants={backdropVariants}
      initial="initial"
      animate="animate"
      exit="exit"
      className="fixed inset-0 z-50 flex items-center justify-center bg-ink/25 p-2.5 backdrop-blur-[2px] sm:p-5"
      role="dialog"
      aria-modal="true"
      aria-label="分享卡与精装回忆画卷导出"
    >
      <motion.div
        variants={panelVariants}
        className="modal-surface parchment-note flex max-h-[90dvh] w-full max-w-[540px] flex-col overflow-hidden"
      >
        {/* Modal Header */}
        <div className="flex items-center justify-between gap-2 border-b border-soft bg-surface/95 px-4 py-2.5 sm:px-5 sm:py-3">
          <div className="min-w-0 flex-1">
            <h2 className="font-storybook truncate text-sm font-semibold text-ink">
              第 {stage.index} 阶段 · 轻分享卡与精装画卷
            </h2>
            <p className="mt-0.5 truncate text-[11px] text-muted">
              {tab === 'premium_scroll' && scrollVariant === 'private'
                ? '私藏版含日记正文和小蛇回应'
                : '分享版不含日记正文'}
              {!stage.premiumScrollUnlocked ? ' · 画卷与明信片 ¥9.90/阶段' : ''}
            </p>
          </div>
          <motion.button
            type="button"
            whileTap={tap}
            onClick={onClose}
            className="paper-tag-btn inline-flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center whitespace-nowrap bg-elevated px-3 text-xs font-medium text-ink transition hover:border-focus"
          >
            关闭
          </motion.button>
        </div>

        {/* Top Single-Row Segmented Tabs (>=44px touch targets, zero wrap on 360px/390px) */}
        <div
          inert={exporting}
          className="shrink-0 border-b border-soft bg-[#F6EFE2] px-3 py-2 sm:px-5"
        >
          <div
            role="group"
            aria-label="导出样式切换"
            className="grid grid-cols-3 gap-1 rounded-2xl border border-soft bg-[#ECE2D0]/85 p-1"
          >
            {mainTabs.map((item) => {
              const active = tab === item.id;
              return (
                <motion.button
                  key={item.id}
                  type="button"
                  whileTap={tap}
                  aria-label={item.ariaLabel}
                  aria-pressed={active}
                  onClick={() => handleSelectTab(item.id)}
                  className={`relative flex min-h-[44px] min-w-0 items-center justify-center rounded-xl px-1.5 text-[11.5px] font-medium whitespace-nowrap transition-colors sm:px-2.5 sm:text-xs ${
                    active ? 'text-ink' : 'text-[#5C4E41] hover:text-ink'
                  }`}
                >
                  {active && (
                    <motion.span
                      layoutId="exporter-main-tab-pill"
                      transition={tabTransition}
                      aria-hidden="true"
                      className="absolute inset-0 rounded-xl border border-soft bg-elevated shadow-xs"
                    />
                  )}
                  <span className="relative z-10 inline-flex items-center gap-0.5 whitespace-nowrap">
                    <span>{item.shortLabel}</span>
                    {item.unlockedMark && (
                      <span aria-hidden="true" className="text-[10px] text-[#2A4D50]">
                        ✓
                      </span>
                    )}
                  </span>
                </motion.button>
              );
            })}
          </div>
        </div>

        {/* Non-scrolling Sub-Switcher Strip (keeps layoutId pills decoupled from scroll container FLIP) */}
        <div
          inert={exporting}
          className="shrink-0 space-y-1.5 border-b border-soft bg-surface/85 px-3 py-1.5 sm:px-5"
        >
          {/* Sub-controls: Scroll Variant (single-row 2-col segmented bar, >=44px) */}
          {tab === 'premium_scroll' && (
            <div
              role="group"
              aria-label="画卷版本切换"
              className="grid grid-cols-2 gap-1 rounded-2xl border border-soft bg-elevated/80 p-1"
            >
              {(
                [
                  { id: 'deprivatized', label: '留白分享版', ariaLabel: '去私密留白分享版' },
                  { id: 'private', label: '含文字私藏版', ariaLabel: '含文字私藏版' },
                ] as const
              ).map((item) => {
                const active = scrollVariant === item.id;
                return (
                  <motion.button
                    key={item.id}
                    type="button"
                    whileTap={tap}
                    aria-label={item.ariaLabel}
                    aria-pressed={active}
                    onClick={() => handleSelectScrollVariant(item.id)}
                    className={`relative flex min-h-[44px] min-w-0 items-center justify-center rounded-xl px-2 text-xs font-medium whitespace-nowrap transition-colors ${
                      active ? 'text-ink' : 'text-[#5C4E41] hover:text-ink'
                    }`}
                  >
                    {active && (
                      <motion.span
                        layoutId="exporter-scroll-variant-pill"
                        transition={tabTransition}
                        aria-hidden="true"
                        className="absolute inset-0 rounded-xl border border-soft bg-warm/80 shadow-2xs"
                      />
                    )}
                    <span className="relative z-10 whitespace-nowrap">{item.label}</span>
                  </motion.button>
                );
              })}
            </div>
          )}

          {/* Sub-controls: Postcard Templates (single-row 3-col segmented bar, >=44px) */}
          {tab === 'postcards' && (
            <div
              role="group"
              aria-label="明信片模板切换"
              className="grid grid-cols-3 gap-1 rounded-2xl border border-soft bg-elevated/80 p-1"
            >
              {postcardTemplates.map((item) => {
                const active = postcardTemplate === item.id;
                return (
                  <motion.button
                    key={item.id}
                    type="button"
                    whileTap={tap}
                    aria-label={item.ariaLabel}
                    aria-pressed={active}
                    onClick={() => handleSelectPostcardTemplate(item.id)}
                    className={`relative flex min-h-[44px] min-w-0 items-center justify-center rounded-xl px-1.5 text-[11.5px] font-medium whitespace-nowrap transition-colors sm:text-xs ${
                      active ? 'text-ink' : 'text-[#5C4E41] hover:text-ink'
                    }`}
                  >
                    {active && (
                      <motion.span
                        layoutId="exporter-postcard-template-pill"
                        transition={tabTransition}
                        aria-hidden="true"
                        className="absolute inset-0 rounded-xl border border-soft bg-warm/80 shadow-2xs"
                      />
                    )}
                    <span className="relative z-10 whitespace-nowrap">{item.label}</span>
                  </motion.button>
                );
              })}
            </div>
          )}

          {/* Sub-controls: Free Card Frame Switcher (single-row 2-col segmented bar, >=44px) */}
          {tab === 'free_card' && (
            <div
              role="group"
              aria-label="分享卡画框"
              className="grid grid-cols-2 gap-1 rounded-2xl border border-soft bg-elevated/80 p-1"
            >
              <motion.button
                type="button"
                whileTap={tap}
                aria-pressed={!framed}
                onClick={() => handleSelectRainFrame(false)}
                className={`relative flex min-h-[44px] items-center justify-center rounded-xl px-2 text-xs font-medium whitespace-nowrap transition-colors ${
                  !framed ? 'text-ink' : 'text-[#5C4E41] hover:text-ink'
                }`}
              >
                {!framed && (
                  <motion.span
                    layoutId="exporter-frame-pill"
                    transition={tabTransition}
                    aria-hidden="true"
                    className="absolute inset-0 rounded-xl border border-soft bg-[#DDD1B6] shadow-2xs"
                  />
                )}
                <span className="relative z-10 whitespace-nowrap">默认羊皮纸</span>
              </motion.button>
              <motion.button
                type="button"
                whileTap={tap}
                aria-pressed={framed}
                onClick={() => handleSelectRainFrame(true)}
                className={`relative flex min-h-[44px] items-center justify-center rounded-xl px-2 text-xs font-medium whitespace-nowrap transition-colors ${
                  framed ? 'text-ink' : 'text-[#5C4E41] hover:text-ink'
                }`}
              >
                {framed && (
                  <motion.span
                    layoutId="exporter-frame-pill"
                    transition={tabTransition}
                    aria-hidden="true"
                    className="absolute inset-0 rounded-xl border border-soft bg-[#DDD1B6] shadow-2xs"
                  />
                )}
                <span className="relative z-10 inline-flex items-center gap-1 whitespace-nowrap">
                  <span>雨夜花房</span>
                  {!greenhouseUnlocked && (
                    <span className="rounded-full bg-surface px-1.5 py-0.5 text-[10px] text-muted">
                      温室
                    </span>
                  )}
                </span>
              </motion.button>
            </div>
          )}

          {/* Ratio Switcher (3:4 Classic Card vs 9:16 Vertical Social Poster) on Free Card & Swatch */}
          {supportsStoryRatio && (
            <div
              role="group"
              aria-label="画幅比例切换"
              className="grid grid-cols-2 gap-1 rounded-2xl border border-soft bg-elevated/80 p-1"
            >
              {(
                [
                  { id: '3:4', label: '3:4 标本画幅' },
                  { id: '9:16', label: '9:16 竖屏海报' },
                ] as const
              ).map((item) => {
                const active = aspectRatio === item.id;
                return (
                  <motion.button
                    key={item.id}
                    type="button"
                    whileTap={tap}
                    aria-pressed={active}
                    onClick={() => handleSelectAspectRatio(item.id)}
                    className={`relative flex min-h-[44px] min-w-0 items-center justify-center rounded-xl px-2 text-xs font-medium whitespace-nowrap transition-colors ${
                      active ? 'text-ink' : 'text-[#5C4E41] hover:text-ink'
                    }`}
                  >
                    {active && (
                      <motion.span
                        layoutId="exporter-aspect-ratio-pill"
                        transition={tabTransition}
                        aria-hidden="true"
                        className="absolute inset-0 rounded-xl border border-soft bg-warm/75 shadow-2xs"
                      />
                    )}
                    <span className="relative z-10 whitespace-nowrap">{item.label}</span>
                  </motion.button>
                );
              })}
            </div>
          )}
        </div>

        {/* Scrollable Live Card Preview + Optional Caption + Generated PNG Save Panel */}
        <motion.div
          ref={previewPaneRef}
          layoutScroll
          inert={exporting}
          className="flex-1 overflow-y-auto px-4 py-3.5 sm:px-5 sm:py-4"
        >
          {/* Per-Image Recovery Banner (strictly outside exportRef so it never enters PNGs) */}
          <AnimatePresence>
            {failedAssets.length > 0 && (
              <motion.div
                variants={statusVariants}
                initial="initial"
                animate="animate"
                exit="exit"
                role="alert"
                className="mb-3 rounded-2xl border border-[#B68D65]/60 bg-surface px-3.5 py-2.5 text-xs text-ink"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="min-w-0 text-[11px] text-[#5A4635]">
                    {failedAssets.length === 1
                      ? `「${failedAssets[0].label}」加载未完成，已切换为留白占位`
                      : `${failedAssets.length} 张插画加载未完成，已切换为留白占位`}
                  </span>
                  <button
                    type="button"
                    onClick={handleRetryAllFailedAssets}
                    className="min-h-[44px] shrink-0 whitespace-nowrap rounded-xl border border-soft bg-elevated px-3 text-xs font-medium text-ink transition hover:border-focus"
                  >
                    重试加载
                  </button>
                </div>
                {failedAssets.length > 1 && (
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {failedAssets.map((item) => (
                      <button
                        key={item.assetKey}
                        type="button"
                        onClick={() => handleRetrySingleAsset(item.assetKey)}
                        className="min-h-[44px] rounded-xl border border-soft bg-elevated px-2.5 text-[11px] whitespace-nowrap text-[#5C4E41] hover:border-focus hover:text-ink"
                      >
                        重试：{item.label}
                      </button>
                    ))}
                  </div>
                )}
              </motion.div>
            )}
          </AnimatePresence>

          {/* Exportable Visual Canvas */}
          <div className={`relative mx-auto ${isStoryPoster ? 'max-w-[336px]' : 'max-w-[380px]'}`}>
            <div
              ref={exportRef}
              data-aspect-ratio={isStoryPoster ? '9:16' : '3:4'}
              style={
                framed
                  ? {
                      backgroundColor: '#294044',
                      border: '1px solid #DECBA8',
                      padding: '14px',
                    }
                  : undefined
              }
              className={`relative overflow-hidden rounded-2xl border border-soft bg-[#FAF5EB] text-ink shadow-sm ${
                isStoryPoster ? 'flex aspect-[9/16] flex-col justify-between p-5' : 'p-5'
              }`}
            >
              {/* Rainy Greenhouse DLC outer mat artwork rendered via preloaded ExportAssetImage */}
              {framed && (
                <>
                  <ExportAssetImage
                    assetPath="art/bg-greenhouse-rain.webp"
                    label="雨夜花房画框"
                    className="pointer-events-none absolute inset-0 h-full w-full object-cover opacity-85"
                    fallbackClassName="pointer-events-none absolute inset-0 h-full w-full"
                    fallbackTone="#2E4A4F"
                    fallbackAccent="#D6B473"
                    retryNonce={retryFor('art/bg-greenhouse-rain.webp')}
                    onStatusChange={handleAssetStatusChange}
                  />
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-0"
                    style={{
                      background:
                        'linear-gradient(145deg, rgba(40,74,80,0.44), rgba(45,74,77,0.34))',
                    }}
                  />
                </>
              )}

              {/* Subtle 12% diagonal specimen watermark across locked postcards */}
              {isLocked && tab === 'postcards' && (
                <LockedVeilOverlay mode="postcard" stageIndex={stage.index} />
              )}

              {/* Unified inner parchment body (keeps crisp WCAG AA contrast even inside Rainy Frame) */}
              <div
                className={
                  framed
                    ? `relative z-10 rounded-2xl p-4 ${isStoryPoster ? 'flex flex-1 flex-col justify-between' : ''}`
                    : `relative z-10 ${isStoryPoster ? 'flex flex-1 flex-col justify-between' : ''}`
                }
                style={
                  framed
                    ? {
                        backgroundColor: '#FAF5EB',
                        border: '1px solid #D6B473',
                      }
                    : undefined
                }
              >
                {isLocked && tab === 'postcards' && (
                  <div className="mb-2 flex justify-end">
                    <span className="rounded-full border border-[#B68D65]/70 bg-elevated/95 px-2.5 py-0.5 text-[10px] font-medium text-[#5A4635]">
                      样张试阅 · 解锁导出 2x 无印原图
                    </span>
                  </div>
                )}

                {tab === 'free_card' && (
                  <div className={isStoryPoster ? 'flex flex-1 flex-col justify-between pt-4 pb-2' : ''}>
                    {/* Top Safe-Zone Header */}
                    <div className="flex flex-wrap items-center justify-between gap-x-2 text-[10px] text-muted">
                      <span className="font-mono tracking-wider">
                        NO.{edition} · {stage.completedAt ? '蜕皮标本' : '生长手记'}
                      </span>
                      <span className="font-mono">{dateRange}</span>
                    </div>

                    {/* Hero Botanical Card-within-a-Card (zero legacy card3 texture) */}
                    <div
                      className={`relative mt-3 overflow-hidden rounded-2xl border border-[#B68D65]/35 ${
                        isStoryPoster ? 'flex flex-1 flex-col justify-between p-4' : 'p-4'
                      }`}
                      style={{ backgroundColor: dominantMeta.softColor }}
                    >
                      {framed ? (
                        <ExportAssetImage
                          assetPath="art/bg-greenhouse-rain.webp"
                          label="雨夜花房底纹"
                          className="pointer-events-none absolute inset-0 h-full w-full object-cover opacity-22"
                          fallbackTone={dominantMeta.softColor}
                          fallbackAccent={dominantMeta.moltColor}
                          retryNonce={retryFor('art/bg-greenhouse-rain.webp')}
                          onStatusChange={handleAssetStatusChange}
                        />
                      ) : (
                        <BotanicalPaperMotif
                          accent={dominantMeta.moltColor}
                          patternId={`free-motif-${stage.id}-${aspectRatio}`}
                        />
                      )}

                      <div className="relative z-10 flex items-start justify-between gap-2">
                        <span className="inline-flex w-fit items-center gap-1.5 rounded-full border border-soft bg-elevated/95 px-2.5 py-1 text-[11px] font-medium text-ink shadow-2xs">
                          <span
                            aria-hidden="true"
                            className="h-3 w-3 rounded-full"
                            style={{ backgroundColor: dominantMeta.moltColor }}
                          />
                          <span>{totalFruits ? dominantMeta.moltLabel : '等待第一种颜色'}</span>
                        </span>
                        <SpecimenPostmark
                          edition={edition}
                          dateStamp={stage.completedAt || stage.startedAt}
                          className={isStoryPoster ? 'h-14 w-14' : 'h-12 w-12'}
                        />
                      </div>

                      <div
                        className={`relative z-10 flex items-end justify-between gap-2 ${
                          isStoryPoster ? 'my-4 flex-col items-center text-center' : 'mt-2'
                        }`}
                      >
                        {isStoryPoster && (
                          <div className="my-2 flex w-full justify-center">
                            <ExportCompanionPortrait
                              skin={skin}
                              frame={framed ? 8 : 3}
                              className="aspect-[19/10] w-[78%] drop-shadow-[0_4px_10px_rgba(61,47,38,0.16)]"
                              retryNonce={retryFor(`art/pet/${skin}.webp#frame-${framed ? 8 : 3}`)}
                              onStatusChange={handleAssetStatusChange}
                            />
                          </div>
                        )}

                        <div className={isStoryPoster ? 'w-full' : 'max-w-[60%]'}>
                          <p
                            className={`font-storybook font-semibold text-ink ${
                              isStoryPoster ? 'text-lg' : 'text-base'
                            }`}
                          >
                            {snakeName || '小蛇'} · 第 {stage.index}{' '}
                            {stage.completedAt ? '次蜕皮' : '阶段'}
                          </p>
                          <p className="mt-0.5 text-[11px] text-[#4A3A2D]">
                            {totalFruits ? `${dominantMeta.name} · ${dominantMeta.mood}` : '这一页暂时留白'}
                          </p>
                        </div>

                        {!isStoryPoster && (
                          <ExportCompanionPortrait
                            skin={skin}
                            frame={framed ? 8 : 3}
                            className="pointer-events-none aspect-[19/10] w-[42%] shrink-0 drop-shadow-[0_2px_6px_rgba(61,47,38,0.16)]"
                            retryNonce={retryFor(`art/pet/${skin}.webp#frame-${framed ? 8 : 3}`)}
                            onStatusChange={handleAssetStatusChange}
                          />
                        )}
                      </div>

                      {isStoryPoster && (
                        <div className="relative z-10 mt-2 w-full rounded-xl bg-elevated/90 p-2.5">
                          <OrchardColorStrip stage={stage} />
                          <div className="mt-2 flex flex-wrap justify-center gap-1.5">
                            {activeFruitTypes.map((f) => (
                              <span
                                key={f}
                                className="inline-flex items-center gap-1 rounded-full border border-soft bg-surface px-2 py-0.5 text-[10.5px] text-ink"
                              >
                                <ExportFruitGlyph
                                  fruitType={f}
                                  className="h-3.5 w-3.5"
                                  retryNonce={retryFor(`art/orchard/${f}.webp`)}
                                  onStatusChange={handleAssetStatusChange}
                                />
                                <span>{FRUIT_META[f].name}</span>
                                <span className="font-mono text-[10px] text-muted">
                                  ×{stage.fruitCounts[f]}
                                </span>
                              </span>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>

                    {/* 3:4 Orchard Emotion Ribbon + Fruit Constellation */}
                    {!isStoryPoster && (
                      <div className="mt-3 space-y-2">
                        <OrchardColorStrip stage={stage} />
                        <div className="flex flex-wrap items-center gap-1.5">
                          {activeFruitTypes.map((f) => (
                            <span
                              key={f}
                              className="inline-flex items-center gap-1 rounded-full border border-soft bg-elevated px-2.5 py-1 text-[11px] text-ink"
                            >
                              <ExportFruitGlyph
                                fruitType={f}
                                className="h-4 w-4"
                                retryNonce={retryFor(`art/orchard/${f}.webp`)}
                                onStatusChange={handleAssetStatusChange}
                              />
                              <span>{FRUIT_META[f].name}</span>
                              <span className="font-mono text-[10px] text-muted">
                                ×{stage.fruitCounts[f]}
                              </span>
                            </span>
                          ))}
                        </div>
                      </div>
                    )}

                    {caption.trim() && (
                      <p className="font-storybook mt-3 rounded-2xl border border-soft bg-elevated/85 px-3 py-2 text-xs leading-relaxed text-ink">
                        「{caption.trim()}」
                      </p>
                    )}
                  </div>
                )}

                {tab === 'premium_scroll' && (
                  <div>
                    {/* Bookplate Cover: Clean unobstructed R05 apple-hill window + serif title plate below */}
                    <div className="overflow-hidden rounded-2xl border border-[#B68D65]/45 bg-elevated shadow-2xs">
                      <div className="relative h-40 overflow-hidden bg-surface">
                        <ExportAssetImage
                          assetPath="art/apple-hill.webp"
                          label="山丘苹果树洞屋卷首"
                          className="h-full w-full object-cover object-[50%_52%]"
                          fallbackTone={dominantMeta.softColor}
                          fallbackAccent={dominantMeta.moltColor}
                          retryNonce={retryFor('art/apple-hill.webp')}
                          onStatusChange={handleAssetStatusChange}
                        />
                        <ExportCompanionPortrait
                          skin={skin}
                          frame={7}
                          className="pointer-events-none absolute right-2 bottom-1 aspect-[19/10] w-[32%] drop-shadow-[0_2px_6px_rgba(32,22,14,0.32)]"
                          retryNonce={retryFor(`art/pet/${skin}.webp#frame-7`)}
                          onStatusChange={handleAssetStatusChange}
                        />
                      </div>

                      <div className="flex items-center justify-between gap-2 bg-[#FFFDF9] px-3.5 py-3">
                        <div className="min-w-0">
                          <p className="font-mono text-[9.5px] tracking-widest text-muted">
                            KEEPSAKE SCROLL · NO.{edition}
                          </p>
                          <p className="font-storybook mt-0.5 text-sm font-semibold text-ink">
                            {snakeName
                              ? `${snakeName} · 第 ${stage.index} 阶段水彩画卷`
                              : `第 ${stage.index} 阶段水彩画卷`}
                          </p>
                          <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[10px] text-muted">
                            <span className="inline-flex items-center gap-1">
                              <span
                                aria-hidden="true"
                                className="h-2.5 w-2.5 rounded-full"
                                style={{ backgroundColor: dominantMeta.moltColor }}
                              />
                              {totalFruits ? dominantMeta.moltLabel : '暂时留白'} · {totalFruits} 颗苹果
                            </span>
                            <span>{dateRange}</span>
                          </div>
                        </div>
                        <SpecimenPostmark
                          edition={edition}
                          dateStamp={stage.completedAt || stage.startedAt}
                          className="h-12 w-12"
                        />
                      </div>
                    </div>

                    <div className="mt-2.5">
                      <OrchardColorStrip stage={stage} />
                    </div>

                    {/* Scroll Body with Frosted Parchment Belly-Band Seal when Locked */}
                    <div
                      className={`relative mt-3 overflow-hidden rounded-2xl ${
                        isLocked ? 'min-h-[156px]' : ''
                      }`}
                    >
                      {scrollVariant === 'private' ? (
                        <div className="space-y-2.5 border-y border-soft py-3">
                          {entries.length === 0 ? (
                            <p className="text-xs text-muted">本阶段暂无记录</p>
                          ) : (
                            entries.map((entry, idx) => (
                              <div
                                key={entry.id}
                                className={`rounded-xl border border-soft/70 bg-elevated/90 px-3 py-2.5 ${
                                  isLocked && idx > 0 ? 'select-none' : ''
                                }`}
                              >
                                <div className="flex items-center justify-between gap-2 text-[10px] text-muted">
                                  <span className="font-mono">{formatLocalDateTime(entry.createdAt)}</span>
                                  <span className="inline-flex items-center gap-1 text-ink">
                                    {entry.needsFruitReview ? (
                                      '果实待确认'
                                    ) : (
                                      <>
                                        <ExportFruitGlyph
                                          fruitType={entry.fruitType}
                                          className="h-3.5 w-3.5"
                                          retryNonce={retryFor(`art/orchard/${entry.fruitType}.webp`)}
                                          onStatusChange={handleAssetStatusChange}
                                        />
                                        <span>{FRUIT_META[entry.fruitType].name}</span>
                                      </>
                                    )}
                                  </span>
                                </div>
                                <p className="mt-1 whitespace-pre-wrap text-xs leading-relaxed text-ink [overflow-wrap:anywhere]">
                                  {entry.cleanedText}
                                </p>
                                <JournalReply
                                  reply={entry.reply}
                                  className="font-storybook mt-1 border-l-2 border-[#B68D65]/65 pl-2 text-[11px] text-[#6C5846]"
                                />
                              </div>
                            ))
                          )}
                        </div>
                      ) : (
                        <div className="rounded-2xl border border-soft bg-elevated/85 p-3.5">
                          <p className="font-mono text-[10px] tracking-wider text-muted">
                            ORCHARD SPECIMEN · 本阶段情绪苹果
                          </p>
                          <div className="mt-2.5 flex flex-wrap gap-2">
                            {activeFruitTypes.map((f) => (
                              <span
                                key={f}
                                className="inline-flex items-center gap-1 rounded-full border border-soft bg-surface px-2.5 py-1 text-xs"
                              >
                                <ExportFruitGlyph
                                  fruitType={f}
                                  className="h-4 w-4"
                                  retryNonce={retryFor(`art/orchard/${f}.webp`)}
                                  onStatusChange={handleAssetStatusChange}
                                />
                                <span>
                                  {FRUIT_META[f].name} ×{stage.fruitCounts[f]}
                                </span>
                              </span>
                            ))}
                          </div>
                          {caption.trim() ? (
                            <p className="font-storybook mt-3 border-l-2 border-[#B68D65] pl-2.5 text-xs leading-relaxed text-ink">
                              「{caption.trim()}」
                            </p>
                          ) : (
                            <p className="mt-3 text-[11px] text-muted">
                              留白分享版隐藏所有日记原文，仅保留阶段情绪与果园印记。
                            </p>
                          )}
                        </div>
                      )}

                      {isLocked && <LockedVeilOverlay mode="scroll" stageIndex={stage.index} />}
                    </div>
                  </div>
                )}

                {tab === 'postcards' && (
                  <div className={isStoryPoster ? 'flex flex-1 flex-col justify-between pt-3 pb-1' : ''}>
                    {/* Template 1: Cave House Letter Postcard (A3/B3 + Split Postcard Back + Stamp Corner) */}
                    {postcardTemplate === 'attic' && (
                      <div>
                        <div className="rounded-2xl border border-[#B68D65]/40 bg-elevated p-2 shadow-2xs">
                          <div className="relative h-52 overflow-hidden rounded-xl bg-surface">
                            <ExportAssetImage
                              assetPath={`art/pet/${room}.webp`}
                              label="山丘洞屋室内插画"
                              className="h-full w-full object-cover object-center"
                              fallbackTone={dominantMeta.softColor}
                              fallbackAccent={dominantMeta.moltColor}
                              retryNonce={retryFor(`art/pet/${room}.webp`)}
                              onStatusChange={handleAssetStatusChange}
                            />
                            <ExportCompanionPortrait
                              skin={skin}
                              frame={0}
                              className="pointer-events-none absolute right-2 bottom-2 aspect-[19/10] w-[38%] drop-shadow-[0_2px_6px_rgba(48,35,24,0.3)]"
                              retryNonce={retryFor(`art/pet/${skin}.webp#frame-0`)}
                              onStatusChange={handleAssetStatusChange}
                            />
                          </div>
                        </div>

                        <div className="mt-3 flex items-start justify-between gap-3">
                          <div className="min-w-0 flex-1">
                            <p className="font-mono text-[9.5px] tracking-widest text-muted">
                              CAVE HOUSE POSTCARD · NO.{edition}
                            </p>
                            <p className="font-storybook mt-0.5 text-sm font-semibold text-ink">
                              洞屋来信 · 第 {stage.index} 阶段
                            </p>
                            <p className="mt-0.5 text-[10.5px] text-muted">
                              {dateRange} · {dominantMeta.name}
                            </p>
                            <div className="mt-2">
                              <OrchardColorStrip stage={stage} compact />
                            </div>
                            {caption.trim() && (
                              <p className="font-storybook mt-2 text-xs leading-relaxed text-[#5C4E41]">
                                「{caption.trim()}」
                              </p>
                            )}
                          </div>

                          <div className="flex shrink-0 items-center gap-1.5">
                            <StampFrameMark
                              accent={dominantMeta.moltColor}
                              softColor={dominantMeta.softColor}
                              edition={edition}
                            >
                              <ExportFruitGlyph
                                fruitType={stage.dominantFruit}
                                className="h-7 w-7"
                                retryNonce={retryFor(`art/orchard/${stage.dominantFruit}.webp`)}
                                onStatusChange={handleAssetStatusChange}
                              />
                            </StampFrameMark>
                          </div>
                        </div>
                      </div>
                    )}

                    {/* Template 2: Botanical Apple Journal Specimen Card */}
                    {postcardTemplate === 'journal' && (
                      <div
                        className="rounded-2xl border border-[#B68D65]/45 bg-[#FFFDF9] p-4"
                        style={{
                          backgroundImage:
                            'radial-gradient(rgba(110,93,79,0.14) 0.9px, transparent 0.9px)',
                          backgroundSize: '14px 14px',
                        }}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <span className="inline-block rounded-full border border-soft bg-surface px-2 py-0.5 font-mono text-[9px] text-ink">
                              BOTANICAL NOTE · NO.{edition}
                            </span>
                            <p className="font-storybook mt-1.5 text-base font-semibold text-ink">
                              {snakeName || '小蛇'}的手账切片
                            </p>
                            <p className="mt-0.5 text-[10.5px] text-muted">
                              {totalFruits ? `${dominantMeta.moltLabel} · ${totalFruits} 颗情绪苹果` : '等待第一种颜色'}
                            </p>
                          </div>
                          <StampFrameMark
                            accent={dominantMeta.fruitColor}
                            softColor={dominantMeta.softColor}
                            edition={edition}
                          >
                            <ExportFruitGlyph
                              fruitType={stage.dominantFruit}
                              className="h-8 w-8"
                              retryNonce={retryFor(`art/orchard/${stage.dominantFruit}.webp`)}
                              onStatusChange={handleAssetStatusChange}
                            />
                          </StampFrameMark>
                        </div>

                        <div className="mt-3">
                          <OrchardColorStrip stage={stage} />
                        </div>

                        <div className="mt-3 flex items-end justify-between gap-2 rounded-xl border border-soft/80 bg-[#FAF5EB]/90 px-3 py-2.5">
                          <div className="flex flex-wrap gap-1.5">
                            {activeFruitTypes.length > 0 ? (
                              activeFruitTypes.map((f) => (
                                <span
                                  key={f}
                                  className="inline-flex items-center gap-1 rounded-full border border-soft bg-elevated px-2 py-0.5 text-[10.5px] text-ink"
                                >
                                  <ExportFruitGlyph
                                    fruitType={f}
                                    className="h-3.5 w-3.5"
                                    retryNonce={retryFor(`art/orchard/${f}.webp`)}
                                    onStatusChange={handleAssetStatusChange}
                                  />
                                  <span>{FRUIT_META[f].name}</span>
                                  <span className="font-mono text-[9.5px] text-muted">
                                    ×{stage.fruitCounts[f]}
                                  </span>
                                </span>
                              ))
                            ) : (
                              <span className="text-[11px] text-muted">这一阶段还没有采收情绪苹果</span>
                            )}
                          </div>
                          <ExportCompanionPortrait
                            skin={skin}
                            frame={3}
                            className="aspect-[19/10] w-24 shrink-0"
                            retryNonce={retryFor(`art/pet/${skin}.webp#frame-3`)}
                            onStatusChange={handleAssetStatusChange}
                          />
                        </div>

                        {caption.trim() && (
                          <p className="font-storybook mt-3 border-l-2 border-[#B68D65] pl-2.5 text-xs leading-relaxed text-ink">
                            「{caption.trim()}」
                          </p>
                        )}
                        <div className="mt-3 flex items-center justify-between gap-2 font-mono text-[10px] text-muted">
                          <span className="shrink-0">SPECIMEN</span>
                          <span className="whitespace-nowrap tabular-nums">{dateRange}</span>
                        </div>
                      </div>
                    )}

                    {/* Template 3: Storybook Pantone Swatch Card (3:4 & 9:16 Vertical Poster) */}
                    {postcardTemplate === 'swatch' && (
                      <div className={isStoryPoster ? 'flex flex-1 flex-col justify-between' : ''}>
                        <div className="rounded-2xl border border-[#B68D65]/40 bg-[#FFFDF9] p-2.5 shadow-2xs">
                          <div
                            className={`relative flex flex-col justify-between overflow-hidden rounded-xl border border-[#FFFDF9]/35 p-4 text-[#FAF5EB] ${
                              isStoryPoster ? 'min-h-[300px]' : 'h-48'
                            }`}
                            style={{ backgroundColor: dominantMeta.moltColor }}
                          >
                            {isStoryPoster && (
                              <ExportAssetImage
                                assetPath="art/quiet/afternoon.webp"
                                label="午后暖毯底纹"
                                className="pointer-events-none absolute inset-0 h-full w-full object-cover opacity-15 mix-blend-soft-light"
                                fallbackTone={dominantMeta.moltColor}
                                fallbackAccent="#FAF5EB"
                                retryNonce={retryFor('art/quiet/afternoon.webp')}
                                onStatusChange={handleAssetStatusChange}
                              />
                            )}
                            {/* Hairline editorial inner frame */}
                            <div
                              aria-hidden="true"
                              className="pointer-events-none absolute inset-2.5 rounded-lg border border-[#FAF5EB]/28"
                            />

                            <div className="relative z-10 flex items-center justify-between font-mono text-[10px] tracking-wider opacity-92">
                              <span>SNACKSNAKE PALETTE</span>
                              <span>{dominantMeta.moltColor.toUpperCase()}</span>
                            </div>

                            {isStoryPoster && (
                              <div className="relative z-10 my-3 flex justify-center">
                                <div
                                  className="relative flex items-center justify-center px-4 py-2"
                                  style={{
                                    background:
                                      'radial-gradient(ellipse at center, rgba(250,245,235,0.28) 0%, transparent 72%)',
                                  }}
                                >
                                  <ExportCompanionPortrait
                                    skin={skin}
                                    frame={8}
                                    className="aspect-[19/10] w-36 drop-shadow-[0_4px_10px_rgba(32,22,14,0.28)]"
                                    retryNonce={retryFor(`art/pet/${skin}.webp#frame-8`)}
                                    onStatusChange={handleAssetStatusChange}
                                  />
                                </div>
                              </div>
                            )}

                            <div className="relative z-10 flex items-end justify-between gap-2">
                              <div className="min-w-0">
                                <p className="font-mono text-[9px] tracking-widest opacity-85">
                                  NO.{edition}
                                </p>
                                <p className="mt-0.5 font-mono text-[9px] whitespace-nowrap opacity-80 tabular-nums">
                                  {dateRange}
                                </p>
                                <p className="font-storybook mt-1 text-lg font-semibold">
                                  {totalFruits ? dominantMeta.moltLabel : '暂时留白'}
                                </p>
                                <p className="text-xs opacity-92">
                                  {totalFruits ? dominantMeta.mood : ''}
                                </p>
                              </div>
                              {!isStoryPoster && (
                                <ExportCompanionPortrait
                                  skin={skin}
                                  frame={8}
                                  className="aspect-[19/10] w-20 shrink-0 drop-shadow-[0_3px_6px_rgba(32,22,14,0.28)]"
                                  retryNonce={retryFor(`art/pet/${skin}.webp#frame-8`)}
                                  onStatusChange={handleAssetStatusChange}
                                />
                              )}
                            </div>
                          </div>

                          {/* Pantone cream footer swatch plate */}
                          <div className="mt-2.5 flex items-center justify-between gap-2 px-1">
                            <div className="min-w-0 flex-1">
                              <p className="font-storybook text-xs font-semibold text-ink">
                                {snakeName || '小蛇'} · 第 {stage.index} 阶段色票
                              </p>
                              <div className="mt-1.5">
                                <OrchardColorStrip stage={stage} compact />
                              </div>
                            </div>
                            <SpecimenPostmark
                              edition={edition}
                              dateStamp={stage.completedAt || stage.startedAt}
                              className="h-11 w-11"
                            />
                          </div>
                        </div>

                        {caption.trim() && (
                          <p className="font-storybook mt-3 text-xs leading-relaxed text-ink">
                            「{caption.trim()}」
                          </p>
                        )}
                      </div>
                    )}
                  </div>
                )}

                {renderBrandFooter(isStoryPoster)}
              </div>
            </div>

            {/* Unlock callout below preview when locked */}
            {isLocked && (
              <div className="mt-3 rounded-2xl border border-[#B68D65] bg-surface p-3.5 text-center">
                <p className="font-storybook text-xs font-semibold text-ink">
                  单阶段精装画卷 & 3 套定制明信片模板（¥9.90）
                </p>
                <p className="mt-1 text-[11px] text-muted">
                  解锁后可导出本阶段的高清无水印图片。
                </p>
                <motion.button
                  type="button"
                  whileTap={tap}
                  onClick={() => onOpenPaywall(stage)}
                  className="mt-2.5 inline-flex min-h-[44px] items-center justify-center rounded-2xl border border-soft bg-warm px-5 text-xs font-medium text-ink shadow-xs transition hover:opacity-90"
                >
                  ¥9.90 支付宝解锁本阶段
                </motion.button>
              </div>
            )}

            {/* Optional custom gentle line below preview so card occupies top viewport cleanly */}
            {(tab === 'free_card' || tab === 'postcards' || scrollVariant === 'deprivatized') && (
              <div className="mt-3.5 rounded-2xl border border-soft bg-surface/75 p-3">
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
                  className="mt-1.5 min-h-[44px] w-full rounded-2xl border border-soft bg-elevated px-3.5 py-2 text-[16px] text-ink outline-none focus:border-focus sm:text-xs"
                />
                <div className="mt-2 grid grid-cols-3 gap-1.5">
                  {CAPTION_PRESETS.map((preset) => (
                    <motion.button
                      key={preset}
                      type="button"
                      whileTap={tap}
                      onClick={() => setCaption(preset)}
                      className="flex min-h-[44px] items-center justify-center rounded-2xl border border-soft bg-elevated px-2 text-[11px] whitespace-nowrap text-[#5C4E41] transition hover:border-focus hover:text-ink"
                    >
                      {preset}
                    </motion.button>
                  ))}
                </div>
              </div>
            )}

            {/* Typed Export Error Alert with Actionable Retry */}
            <AnimatePresence>
              {exportError && (
                <motion.div
                  variants={statusVariants}
                  initial="initial"
                  animate="animate"
                  exit="exit"
                  role="alert"
                  data-export-error-code={exportError.code}
                  className="mt-3 rounded-2xl border border-[#8F382E]/35 bg-[#FDF4F2] p-3 text-xs text-[#7A2D25]"
                >
                  <p className="leading-relaxed">{exportError.userMessage}</p>
                  {exportError.retryable && (
                    <div className="mt-2 flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={() => void handleExportPng()}
                        className="min-h-[44px] rounded-xl border border-[#8F382E]/35 bg-elevated px-3.5 text-xs font-medium text-[#7A2D25] hover:bg-surface"
                      >
                        重试导出 PNG
                      </button>
                    </div>
                  )}
                </motion.div>
              )}
            </AnimatePresence>

            {/* Post-Export High-Res PNG Preview Drawer/Panel (Always shown after export;
                mounted AFTER exportRef so long-press img is cleanly last in dialog DOM) */}
            <AnimatePresence>
              {exportedPreview && (
                <motion.section
                  ref={generatedPreviewRef}
                  variants={confirmVariants}
                  initial="initial"
                  animate="animate"
                  exit="exit"
                  aria-label="已生成的高清 PNG 预览"
                  data-testid="exported-png-preview"
                  className="mt-4 rounded-2xl border border-[#B68D65]/65 bg-surface p-3.5 shadow-sm"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <span className="inline-flex items-center gap-1 rounded-full bg-[#E7F0EE] px-2.5 py-0.5 text-[11px] font-medium text-[#2A4D50]">
                        <span aria-hidden="true">✓</span>
                        <span>高清 PNG 已生成（{exportedPreview.pixelRatio}x）</span>
                      </span>
                      <p className="mt-1 text-[11px] font-medium text-ink">
                        长按图片可保存到相册
                      </p>
                    </div>
                    <motion.button
                      type="button"
                      whileTap={tap}
                      onClick={() => setExportedPreview(null)}
                      className="min-h-[44px] shrink-0 rounded-xl border border-soft bg-elevated px-3 text-xs text-ink hover:border-focus"
                    >
                      关闭预览
                    </motion.button>
                  </div>

                  <div className="mt-2.5 overflow-hidden rounded-xl border border-soft bg-elevated p-1.5">
                    <img
                      src={exportedPreview.dataUrl}
                      alt="已生成的 SnackSnake 高清分享图，长按可保存到相册"
                      style={{ WebkitTouchCallout: 'default' }}
                      className="block h-auto w-full rounded-lg"
                    />
                  </div>

                  <div className="mt-3 grid grid-cols-2 gap-2">
                    {platform.canShareFiles ? (
                      <>
                        <motion.button
                          type="button"
                          whileTap={tap}
                          disabled={sharing}
                          onClick={() => void handleSystemShareFromPreview()}
                          className="flex min-h-[44px] items-center justify-center rounded-2xl border border-soft bg-warm px-3 text-xs font-medium whitespace-nowrap text-ink shadow-2xs transition hover:opacity-90 disabled:opacity-55"
                        >
                          {sharing ? '正在打开分享…' : '系统分享保存'}
                        </motion.button>
                        <motion.button
                          type="button"
                          whileTap={tap}
                          onClick={handleDirectDownloadFromPreview}
                          className="flex min-h-[44px] items-center justify-center rounded-2xl border border-soft bg-elevated px-3 text-xs font-medium whitespace-nowrap text-ink transition hover:border-focus"
                        >
                          直接下载
                        </motion.button>
                      </>
                    ) : (
                      <>
                        <motion.button
                          type="button"
                          whileTap={tap}
                          onClick={handleDirectDownloadFromPreview}
                          className="flex min-h-[44px] items-center justify-center rounded-2xl border border-soft bg-warm px-3 text-xs font-medium whitespace-nowrap text-ink shadow-2xs transition hover:opacity-90"
                        >
                          直接下载
                        </motion.button>
                        <motion.button
                          type="button"
                          whileTap={tap}
                          onClick={() => setExportedPreview(null)}
                          className="flex min-h-[44px] items-center justify-center rounded-2xl border border-soft bg-elevated px-3 text-xs font-medium whitespace-nowrap text-ink transition hover:border-focus"
                        >
                          返回编辑
                        </motion.button>
                      </>
                    )}
                  </div>
                </motion.section>
              )}
            </AnimatePresence>
          </div>
        </motion.div>

        {/* Footer Action Bar (>=44px primary CTA) */}
        <div className="flex shrink-0 items-center justify-between gap-2.5 border-t border-soft bg-surface/95 px-4 py-2.5 pb-[max(0.625rem,env(safe-area-inset-bottom))] sm:px-5 sm:py-3">
          <div className="min-w-0 flex-1 text-[11px] leading-snug text-[#2A4D50]" role="status">
            {notice ||
              (isLocked
                ? '可先预览版式，解锁后导出 PNG'
                : currentQr?.dataUrl
                  ? '2x 高清 PNG'
                  : currentQr
                    ? '二维码生成失败，请重新打开预览。'
                    : '正在生成分享二维码…')}
          </div>
          {!isLocked ? (
            <motion.button
              type="button"
              whileTap={tap}
              disabled={exporting || !currentQr?.dataUrl}
              onClick={() => void handleExportPng()}
              className="inline-flex min-h-[44px] shrink-0 items-center justify-center whitespace-nowrap rounded-2xl border border-soft bg-warm px-4 text-xs font-medium text-ink shadow-2xs transition hover:opacity-90 disabled:opacity-50"
            >
              {exporting ? '正在导出 PNG…' : '导出高清 PNG'}
            </motion.button>
          ) : (
            <motion.button
              type="button"
              whileTap={tap}
              onClick={() => onOpenPaywall(stage)}
              className="inline-flex min-h-[44px] shrink-0 items-center justify-center whitespace-nowrap rounded-2xl border border-soft bg-warm px-4 text-xs font-medium text-ink shadow-2xs transition hover:opacity-90"
            >
              前往支付页（¥9.90）
            </motion.button>
          )}
        </div>
      </motion.div>
    </motion.div>
  );
}
