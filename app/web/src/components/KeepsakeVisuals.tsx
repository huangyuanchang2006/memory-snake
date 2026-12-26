import type { ReactNode } from 'react';
import type { EmotionFruitType, MoltStage } from '../types/domain';
import { FRUIT_META } from '../game/palettes';
import { companionLook } from '../lib/companionLook';
import { isEmotionFruit } from '../lib/companionValidation';
import { FRUIT_ORDER } from '../lib/molt';
import { FruitIcon } from './EmotionApple';

const artBase = `${import.meta.env.BASE_URL}art/`;

/**
 * Lightweight static single-frame companion preview for UI thumbnails outside
 * `ShareCardExporter`'s SVG foreignObject export surface.
 */
export function CompanionStaticPose({
  skin = companionLook.skin,
  frame = 0,
  className = '',
}: {
  skin?: 'plum' | 'pear';
  frame?: number;
  className?: string;
}) {
  return (
    <span
      aria-hidden="true"
      className={`block shrink-0 select-none ${className}`}
      style={{
        backgroundImage: `url("${artBase}pet/${skin}.webp")`,
        backgroundSize: '100% 900%',
        backgroundPosition: `0 ${frame * 12.5}%`,
        backgroundRepeat: 'no-repeat',
      }}
    />
  );
}

/**
 * Unified real-data keepsake preview replacing all legacy AI collages
 * (`card4-keepsake-scroll-art`, `snake-*`, `bg-attic-day`) across
 * WorldStage, KeepsakeAlbum, and PaywallModal.
 */
export function KeepsakeMiniFanPreview({
  stage,
  snakeName,
  entriesCount,
  totalFruits,
  variant,
}: {
  stage: MoltStage;
  snakeName: string;
  entriesCount?: number;
  totalFruits?: number;
  variant: 'compact' | 'hero';
}) {
  const { skin, room } = companionLook;
  const safeDominantFruit: EmotionFruitType = isEmotionFruit(stage.dominantFruit)
    ? stage.dominantFruit
    : 'calm_dew';
  const dominantMeta = FRUIT_META[safeDominantFruit];
  const edition = String(stage.index).padStart(2, '0');
  const resolvedTotalFruits =
    totalFruits ?? FRUIT_ORDER.reduce((sum, fruit) => sum + (stage.fruitCounts?.[fruit] ?? 0), 0);
  const activeFruits = FRUIT_ORDER.filter((fruit) => (stage.fruitCounts?.[fruit] ?? 0) > 0);
  const displaySnake = snakeName || '小蛇';

  if (variant === 'compact') {
    return (
      <div className="relative aspect-[3/4] w-[60px] shrink-0 select-none sm:w-[66px]">
        {/* Tucked miniature postcard peeking from behind right edge */}
        <div
          aria-hidden="true"
          className="absolute top-1.5 -right-1 bottom-1.5 w-3.5 rotate-[4deg] rounded-r-lg border border-soft shadow-2xs"
          style={{ backgroundColor: dominantMeta.softColor }}
        />
        {/* Main bookplate scroll cover */}
        <div className="relative flex h-full w-full flex-col overflow-hidden rounded-xl border border-[#B68D65]/55 bg-elevated shadow-2xs">
          <div className="relative h-[58%] w-full overflow-hidden bg-surface">
            <img
              src={`${artBase}apple-hill.webp`}
              alt=""
              draggable={false}
              className="h-full w-full object-cover object-[50%_58%]"
            />
            <CompanionStaticPose
              skin={skin}
              frame={7}
              className="pointer-events-none absolute right-0.5 bottom-0 aspect-[19/10] w-[58%] drop-shadow-[0_1px_2px_rgba(45,33,23,0.28)]"
            />
          </div>
          <div className="flex flex-1 flex-col justify-between bg-[#FAF5EB] px-1.5 py-1">
            <div className="flex items-center justify-between gap-1">
              <span className="font-mono text-[7px] tracking-tight text-muted">NO.{edition}</span>
              <span
                aria-hidden="true"
                className="h-2 w-2 rounded-full border border-elevated"
                style={{ backgroundColor: dominantMeta.moltColor }}
              />
            </div>
            <div className="h-1 w-full overflow-hidden rounded-full bg-surface">
              <span
                aria-hidden="true"
                className="block h-full w-full rounded-full"
                style={{ backgroundColor: dominantMeta.moltColor }}
              />
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="relative overflow-hidden rounded-2xl bg-[#F3ECE0] px-4 py-4">
      {/* Soft warm desk light behind the physical folio */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            'radial-gradient(circle at 38% 28%, rgba(255,253,249,0.78), transparent 62%), radial-gradient(circle at 82% 84%, rgba(182,141,101,0.16), transparent 56%)',
        }}
      />

      {/* Single layered physical folio (no 4-tile bento grid): main scroll in front, cave-house & swatch postcards peeking cleanly behind */}
      <div className="relative mx-auto flex h-[178px] max-w-[300px] items-center justify-center">
        {/* Back-right card: dominant molt pigment swatch (9:16 hint) */}
        <div
          aria-hidden="true"
          className="absolute top-4 right-1 flex h-[132px] w-[88px] rotate-[8deg] flex-col justify-between rounded-xl p-2 text-[#FAF5EB] shadow-[0_6px_18px_rgba(74,63,53,0.14)]"
          style={{ backgroundColor: dominantMeta.moltColor }}
        >
          <span className="font-mono text-[8px] tracking-wider opacity-85">9:16</span>
          <div>
            <span className="block font-mono text-[8px] opacity-90">
              {dominantMeta.moltColor.toUpperCase()}
            </span>
            <span className="font-storybook mt-0.5 block text-[10px] font-medium">
              {dominantMeta.moltLabel}
            </span>
          </div>
        </div>

        {/* Mid-right card: Cave House letter postcard (A3/B3) */}
        <div
          aria-hidden="true"
          className="absolute top-2.5 right-10 h-[142px] w-[104px] rotate-[3.5deg] overflow-hidden rounded-xl bg-[#FFFDF9] p-1.5 shadow-[0_8px_20px_rgba(74,63,53,0.14)]"
        >
          <div className="relative h-[86px] w-full overflow-hidden rounded-lg bg-surface">
            <img
              src={`${artBase}pet/${room}.webp`}
              alt=""
              draggable={false}
              className="h-full w-full object-cover object-center"
            />
          </div>
          <div className="mt-1.5 flex items-center justify-between px-0.5">
            <span className="font-storybook text-[9.5px] font-medium text-ink">洞屋来信</span>
            <FruitIcon fruitType={safeDominantFruit} className="h-3.5 w-3.5" />
          </div>
        </div>

        {/* Front-left hero object: Personalized Handbound Keepsake Scroll */}
        <figure className="relative z-10 mr-16 flex w-[166px] -rotate-[1.5deg] flex-col overflow-hidden rounded-xl bg-[#FFFDF9] shadow-[0_2px_6px_rgba(74,63,53,0.10),0_14px_28px_rgba(74,63,53,0.16)]">
          <div className="relative h-[94px] w-full overflow-hidden bg-surface">
            <img
              src={`${artBase}apple-hill.webp`}
              alt=""
              draggable={false}
              className="h-full w-full object-cover object-[50%_54%]"
            />
            <CompanionStaticPose
              skin={skin}
              frame={7}
              className="pointer-events-none absolute right-1 bottom-0.5 aspect-[19/10] w-[42%] drop-shadow-[0_2px_4px_rgba(45,33,23,0.3)]"
            />
            <span className="absolute top-1.5 left-1.5 rounded-full bg-[#FFFDF9]/92 px-1.5 py-0.5 font-mono text-[9px] font-medium text-ink">
              NO.{edition}
            </span>
          </div>
          <figcaption className="space-y-1.5 px-2.5 py-2">
            <p className="font-storybook truncate text-xs font-semibold text-ink">
              {displaySnake}的水彩长卷
            </p>
            <OrchardColorStrip stage={stage} compact />
            <div className="flex items-center justify-between text-[10px] text-muted tabular-nums">
              <span>{entriesCount ?? 0} 条记录</span>
              <span className="inline-flex items-center gap-0.5">
                {(activeFruits.length > 0 ? activeFruits.slice(0, 2) : [safeDominantFruit]).map(
                  (fruit) => (
                    <FruitIcon key={fruit} fruitType={fruit} className="h-3.5 w-3.5" />
                  ),
                )}
                <span>×{resolvedTotalFruits}</span>
              </span>
            </div>
          </figcaption>
        </figure>
      </div>
    </div>
  );
}

/**
 * Warm botanical vignette for KeepsakeAlbum empty state (replaces legacy `card3-molt-teal-swatch.webp`).
 */
export function EmptyAlbumSpecimen() {
  const { room, skin } = companionLook;
  return (
    <div className="mx-auto mb-3.5 w-28">
      <div className="relative mx-auto aspect-[3/4] w-24 overflow-hidden rounded-2xl border border-[#B68D65]/45 bg-elevated p-1.5 shadow-xs">
        <div className="relative h-full w-full overflow-hidden rounded-xl bg-surface">
          <img
            src={`${artBase}pet/${room}.webp`}
            alt=""
            draggable={false}
            className="h-full w-full object-cover opacity-90"
          />
          <CompanionStaticPose
            skin={skin}
            frame={8}
            className="pointer-events-none absolute right-1 bottom-1 aspect-[19/10] w-[52%]"
          />
        </div>
      </div>
      <div className="mt-2 flex items-center justify-center gap-1.5" aria-hidden="true">
        {FRUIT_ORDER.map((fruit) => (
          <FruitIcon key={fruit} fruitType={fruit} className="h-4 w-4 opacity-85" />
        ))}
      </div>
    </div>
  );
}

/**
 * Proportional horizontal color ribbon encoding the stage's emotion fruit mix.
 * Pure CSS/HTML so 2x WebKit PNG export renders razor-sharp with zero extra assets.
 */
export function OrchardColorStrip({
  stage,
  compact = false,
}: {
  stage: MoltStage;
  compact?: boolean;
}) {
  const segments = FRUIT_ORDER.filter((fruit) => (stage.fruitCounts?.[fruit] ?? 0) > 0);
  const total = segments.reduce((sum, fruit) => sum + (stage.fruitCounts?.[fruit] ?? 0), 0);
  const heightClass = compact ? 'h-1.5' : 'h-2.5';
  const fallbackSoft = isEmotionFruit(stage.dominantFruit)
    ? FRUIT_META[stage.dominantFruit].softColor
    : '#EFE6D6';

  if (total === 0) {
    return (
      <div
        aria-hidden="true"
        className={`flex ${heightClass} w-full overflow-hidden rounded-full border border-soft bg-surface`}
      >
        <span
          className="h-full w-full opacity-45"
          style={{ backgroundColor: fallbackSoft }}
        />
      </div>
    );
  }

  return (
    <div
      aria-hidden="true"
      className={`flex ${heightClass} w-full gap-[2px] overflow-hidden rounded-full bg-surface p-[1px]`}
    >
      {segments.map((fruit) => (
        <span
          key={fruit}
          className="h-full first:rounded-l-full last:rounded-r-full"
          style={{
            flexGrow: stage.fruitCounts[fruit],
            backgroundColor: FRUIT_META[fruit].moltColor,
          }}
        />
      ))}
    </div>
  );
}

/**
 * Pure inline SVG circular storybook postmark stamp (WebKit 2x PNG safe).
 */
export function SpecimenPostmark({
  edition,
  dateStamp,
  tone = '#7A6756',
  className = 'h-14 w-14',
}: {
  edition: string;
  dateStamp: string;
  tone?: string;
  className?: string;
}) {
  const shortDate = dateStamp.slice(0, 10).replace(/-/g, '.');
  return (
    <svg
      viewBox="0 0 80 80"
      aria-hidden="true"
      className={`shrink-0 select-none ${className}`}
      fill="none"
    >
      <circle cx="40" cy="40" r="36.5" stroke={tone} strokeWidth="1.2" strokeOpacity="0.56" />
      <circle
        cx="40"
        cy="40"
        r="32.5"
        stroke={tone}
        strokeWidth="0.85"
        strokeDasharray="2.4 2.4"
        strokeOpacity="0.46"
      />
      <line x1="14" y1="31.5" x2="66" y2="31.5" stroke={tone} strokeWidth="0.8" strokeOpacity="0.4" />
      <line x1="14" y1="48.5" x2="66" y2="48.5" stroke={tone} strokeWidth="0.8" strokeOpacity="0.4" />
      <text
        x="40"
        y="26.8"
        textAnchor="middle"
        fill={tone}
        fillOpacity="0.72"
        fontSize="5.2"
        fontFamily="ui-monospace, SFMono-Regular, Menlo, monospace"
        letterSpacing="0.65"
      >
        SNACKSNAKE
      </text>
      <text
        x="40"
        y="43.5"
        textAnchor="middle"
        fill={tone}
        fillOpacity="0.86"
        fontSize="11"
        fontWeight="600"
        fontFamily="ui-monospace, SFMono-Regular, Menlo, monospace"
        letterSpacing="0.6"
      >
        NO.{edition}
      </text>
      <text
        x="40"
        y="57.2"
        textAnchor="middle"
        fill={tone}
        fillOpacity="0.68"
        fontSize="5.2"
        fontFamily="ui-monospace, SFMono-Regular, Menlo, monospace"
        letterSpacing="0.25"
      >
        {shortDate}
      </text>
    </svg>
  );
}

/**
 * Perforated postage stamp frame for postcard corners (pure inline SVG + slot).
 */
export function StampFrameMark({
  accent,
  softColor,
  edition,
  children,
}: {
  accent: string;
  softColor: string;
  edition: string;
  children: ReactNode;
}) {
  return (
    <div
      className="relative flex h-[62px] w-[54px] shrink-0 flex-col items-center justify-between rounded-[6px] border border-dashed p-1.5"
      style={{
        backgroundColor: softColor,
        borderColor: `${accent}88`,
      }}
    >
      <div className="flex w-full items-center justify-between font-mono text-[7px] text-[#6E5D4F]">
        <span>POST</span>
        <span>{edition}</span>
      </div>
      <div className="flex flex-1 items-center justify-center">{children}</div>
      <div
        aria-hidden="true"
        className="h-[2px] w-7 rounded-full opacity-55"
        style={{ backgroundColor: accent }}
      />
    </div>
  );
}

/**
 * Restrained anti-screenshot preview protection for locked premium items:
 * - `scroll`: warm frosted parchment veil over lower entries + centered paper belly-band seal.
 * - `postcard`: subtle 12% diagonal specimen watermark repeating across the postcard frame.
 */
export function LockedVeilOverlay({
  mode,
  stageIndex,
}: {
  mode: 'scroll' | 'postcard';
  stageIndex: number;
}) {
  if (mode === 'scroll') {
    return (
      <div
        data-locked-veil="scroll"
        className="pointer-events-none absolute inset-x-0 bottom-0 z-20 flex flex-col items-center justify-end px-4 pt-12 pb-5"
        style={{
          background:
            'linear-gradient(180deg, rgba(250,245,235,0) 0%, rgba(250,245,235,0.82) 32%, rgba(250,245,235,0.96) 100%)',
          backdropFilter: 'blur(4px)',
          WebkitBackdropFilter: 'blur(4px)',
        }}
      >
        <div className="w-full rounded-2xl border border-[#B68D65]/75 bg-[#FFFDF9]/96 px-3.5 py-2.5 text-center shadow-xs">
          <div className="inline-flex items-center gap-1.5">
            <span
              aria-hidden="true"
              className="h-2.5 w-2.5 rounded-full bg-[#8F382E]"
            />
            <span className="font-storybook text-[11.5px] font-semibold text-ink">
              第 {stageIndex} 阶段 · 样张试阅封缄
            </span>
          </div>
          <p className="mt-1 text-[10.5px] leading-snug text-muted">
            解锁后展开完整长卷并导出 2x 无印高清 PNG
          </p>
        </div>
      </div>
    );
  }

  return (
    <div
      data-locked-veil="postcard"
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 z-20 overflow-hidden rounded-2xl"
    >
      <svg className="h-full w-full" xmlns="http://www.w3.org/2000/svg">
        <defs>
          <pattern
            id={`specimen-diag-${stageIndex}`}
            width="230"
            height="96"
            patternUnits="userSpaceOnUse"
            patternTransform="rotate(-24)"
          >
            <text
              x="16"
              y="34"
              fill="#4A3F35"
              fillOpacity="0.12"
              fontSize="9.5"
              fontWeight="600"
              fontFamily="ui-monospace, SFMono-Regular, Menlo, monospace"
              letterSpacing="1.1"
            >
              SPECIMEN · SNACKSNAKE
            </text>
            <text
              x="56"
              y="78"
              fill="#4A3F35"
              fillOpacity="0.12"
              fontSize="9"
              fontFamily="ui-monospace, SFMono-Regular, Menlo, monospace"
              letterSpacing="1.1"
            >
              SPECIMEN · NO.{String(stageIndex).padStart(2, '0')}
            </text>
          </pattern>
        </defs>
        <rect width="100%" height="100%" fill={`url(#specimen-diag-${stageIndex})`} />
      </svg>
    </div>
  );
}

/**
 * Pure SVG subtle organic speckle/scale texture for Free Card background
 * (replaces legacy `card3-molt-teal-swatch.webp` which muddied non-teal palettes).
 */
export function BotanicalPaperMotif({
  accent,
  patternId,
}: {
  accent: string;
  patternId: string;
}) {
  return (
    <svg
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 h-full w-full opacity-[0.16]"
      xmlns="http://www.w3.org/2000/svg"
    >
      <defs>
        <pattern id={patternId} width="26" height="16" patternUnits="userSpaceOnUse">
          <path
            d="M0 16 Q13 4 26 16"
            fill="none"
            stroke={accent}
            strokeWidth="1"
            strokeOpacity="0.7"
          />
          <circle cx="13" cy="6" r="1.1" fill={accent} fillOpacity="0.45" />
        </pattern>
      </defs>
      <rect width="100%" height="100%" fill={`url(#${patternId})`} />
    </svg>
  );
}

export function getDominantPaletteTone(fruitType: EmotionFruitType) {
  return FRUIT_META[fruitType];
}
