import type { JournalEntry, MoltStage } from '../types/domain';
import { FRUIT_ORDER } from './molt';

export const CANONICAL_PUBLIC_URL = 'https://www.snack-snake.site/';

export function resolveSharePublicUrl(
  publicUrl?: string,
  _runtimeLocation?: { hostname: string; origin: string; pathname?: string },
): string {
  // Every runtime host, including previews and payment return paths, shares the same landing page.
  return publicUrl?.trim() || CANONICAL_PUBLIC_URL;
}

function countFruits(stage: MoltStage): number {
  return FRUIT_ORDER.reduce((total, fruit) => total + stage.fruitCounts[fruit], 0);
}

export function selectPreferredCommercialStage(stages: MoltStage[], activeStageId: string): MoltStage {
  // The world store always supplies at least one stage.
  const lastStage = stages[stages.length - 1];
  if (!lastStage) throw new RangeError('At least one molt stage is required.');

  let latestCompleted: MoltStage | undefined;
  let latestLockedCompleted: MoltStage | undefined;
  for (const stage of stages) {
    if (!stage.completedAt) continue;
    if (!latestCompleted || stage.index > latestCompleted.index) latestCompleted = stage;
    if (!stage.premiumScrollUnlocked && (!latestLockedCompleted || stage.index > latestLockedCompleted.index)) {
      latestLockedCompleted = stage;
    }
  }

  const active = stages.find((stage) => stage.id === activeStageId);
  if (latestLockedCompleted) return latestLockedCompleted;
  if (active && !active.premiumScrollUnlocked && countFruits(active) > 0) return active;
  return latestCompleted ?? active ?? lastStage;
}

export function summarizeStageKeepsake(stage: MoltStage, entries: JournalEntry[]) {
  const stageEntries = entries.filter((entry) => entry.stageId === stage.id);
  // Use lightly edited text only. This excerpt is for the private preview.
  const latestText = stageEntries
    .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt))
    .map((entry) => entry.cleanedText.trim().replace(/\s+/g, ' '))
    .find(Boolean);
  const characters = Array.from(latestText ?? '');
  const snippet = characters.length > 24 ? `${characters.slice(0, 24).join('')}…` : latestText ?? null;

  return {
    stageEntriesCount: stageEntries.length,
    totalFruits: countFruits(stage),
    activeFruitTypes: FRUIT_ORDER.filter((fruit) => stage.fruitCounts[fruit] > 0),
    isCompleted: Boolean(stage.completedAt),
    snippet,
  };
}

export type ShareExportKind = 'free_card' | 'premium_scroll' | 'postcards';
export type ShareScrollVariant = 'private' | 'deprivatized';
export type SharePostcardTemplate = 'journal' | 'swatch' | 'attic';
export type ShareCardRatio = '3:4' | '9:16';

export interface ShareExportMetadata {
  suffix: string;
  filename: string;
  title: string;
}

/**
 * Build deterministic PNG filename and restrained Web Share metadata without
 * leaking any raw journal diary text into OS share sheet titles.
 */
export function buildShareExportMetadata(params: {
  stageIndex: number;
  snakeName?: string;
  tab: ShareExportKind;
  scrollVariant?: ShareScrollVariant;
  postcardTemplate?: SharePostcardTemplate;
  aspectRatio?: ShareCardRatio;
}): ShareExportMetadata {
  const {
    stageIndex,
    tab,
    scrollVariant = 'deprivatized',
    postcardTemplate = 'attic',
    aspectRatio = '3:4',
  } = params;
  const isStory =
    aspectRatio === '9:16' &&
    (tab === 'free_card' || (tab === 'postcards' && postcardTemplate === 'swatch'));

  const baseSuffix =
    tab === 'free_card'
      ? 'share-card'
      : tab === 'premium_scroll'
        ? `scroll-${scrollVariant}`
        : `postcard-${postcardTemplate}`;
  const suffix = isStory ? `${baseSuffix}-story` : baseSuffix;

  const baseKindLabel =
    tab === 'free_card'
      ? '轻分享卡'
      : tab === 'premium_scroll'
        ? scrollVariant === 'private'
          ? '精装画卷（私藏版）'
          : '精装画卷（分享版）'
        : postcardTemplate === 'attic'
          ? '洞屋窗景明信片'
          : postcardTemplate === 'journal'
            ? '手账拼贴明信片'
            : '极简色卡明信片';
  const kindLabel = isStory ? `${baseKindLabel}（9:16 竖屏海报）` : baseKindLabel;

  const cleanName = params.snakeName?.trim();
  const subject = cleanName ? `${cleanName} · 第 ${stageIndex} 阶段${kindLabel}` : `第 ${stageIndex} 阶段${kindLabel}`;

  return {
    suffix,
    filename: `snacksnake-stage${stageIndex}-${suffix}.png`,
    title: `SnackSnake · ${subject}`,
  };
}
