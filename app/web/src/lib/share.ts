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
