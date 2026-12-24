import { useCallback, useEffect, useState } from 'react';
import type { DlcSceneId, EmotionFruitType, JournalEntry, MoltStage, SceneId } from '../types/domain';
import {
  MOLT_THRESHOLD,
  computeDominantFruit,
  createStage,
  getActiveSnakeFruit,
  reconcileStages,
} from '../lib/molt';

import { isSceneUnlocked } from '../lib/scenes';
import {
  type HarvestResult,
  type ShopItemId,
  buyShopItem,
  applyJournalGrowth,
  feedSnakeSnack,
  harvestWorldItem,
  settleWorldGrowth,
  togglePlaceDurable,
} from '../lib/garden';
import { applySelfCareEvent, reviseApple } from '../lib/appleTree';
import { createDefaultState, useWorldStorage, type PersistedWorldState } from './worldStorage';

export function clearJournalData(prev: PersistedWorldState): PersistedWorldState {
  // A coarse or frozen clock must not reuse the identity of the cleared journal.
  const fresh = createDefaultState();
  // Keep paid receipts without retaining the deleted stage's text, dates or mood.
  const receipts = [...(prev.clearedScrollOrders ?? [])];
  for (const stage of prev.stages) {
    if (stage.premiumScrollUnlocked && stage.unlockedOrderNo &&
        !receipts.some(row => row.orderNo === stage.unlockedOrderNo)) {
      receipts.push({ stageId: stage.id, orderNo: stage.unlockedOrderNo });
    }
  }
  const id = fresh.activeStageId + '-' + Math.random().toString(36).slice(2);
  return {
    ...fresh,
    ...(receipts.length ? { clearedScrollOrders: receipts } : {}),
    activeStageId: id,
    stages: [{ ...fresh.stages[0], id }],
    onboardingDone: true,
    snakeName: prev.snakeName,
    currentScene: prev.currentScene,
    silentMode: prev.silentMode,
    monthlyPassInterested: prev.monthlyPassInterested,
    unlockedScenes: prev.unlockedScenes,
    sceneOrderNos: prev.sceneOrderNos,
    garden: { ...prev.garden, appleTree: reviseApple(prev.garden.appleTree) },
    shop: prev.shop,
  };
}

export function useSnakeStore(demo = false) {
  const { state, update, storageError, storageBlocked, originalSave, refresh, isCurrentJournal } = useWorldStorage(demo);
  const journalId = state.stages[0].id;
  const [latestMoltNotice, setLatestMoltNotice] = useState<MoltStage | null>(null);

  useEffect(() => {
    const settle = () => {
      update((prev) => {
        const nextGarden = settleWorldGrowth(prev.garden, Date.now());
        return nextGarden === prev.garden ? prev : { ...prev, garden: nextGarden };
      });
    };
    settle();
    const timer = globalThis.setInterval(settle, 60_000);
    window.addEventListener('pageshow', settle);
    document.addEventListener('visibilitychange', settle);
    return () => {
      globalThis.clearInterval(timer);
      window.removeEventListener('pageshow', settle);
      document.removeEventListener('visibilitychange', settle);
    };
  }, [state.currentScene, update]);

  const setSnakeName = useCallback((name: string) => {
    update((prev) => ({ ...prev, snakeName: name.trim().slice(0, 16) }));
  }, [update]);

  const completeOnboarding = useCallback(() => {
    update((prev) => ({ ...prev, onboardingDone: true }));
  }, [update]);

  const setScene = useCallback((scene: SceneId) => {
    update((prev) => isSceneUnlocked(scene, prev.unlockedScenes) && prev.currentScene !== scene
      ? { ...prev, currentScene: scene }
      : prev);
  }, [update]);

  const toggleSilentMode = useCallback(() => {
    update((prev) => ({ ...prev, silentMode: !prev.silentMode }));
  }, [update]);

  const completePractice = useCallback(async (practiceId: string): Promise<'grew' | 'full' | 'duplicate' | 'failed'> => {
    if (!practiceId) return 'failed';
    let result: 'grew' | 'full' | 'duplicate' | 'failed' = 'failed';
    const saved = await update(prev => {
      if (prev.stages[0].id !== journalId) return prev;
      const care = applySelfCareEvent(prev.garden.appleTree, Date.now(), { practiceId, fruitType: 'calm_dew' });
      result = care.result;
      return care.tree === prev.garden.appleTree ? prev : { ...prev, garden: { ...prev.garden, appleTree: care.tree } };
    });
    return saved ? result : 'failed';
  }, [journalId, update]);

  const recordEntry = useCallback(
    async (input: {
      source: 'voice' | 'text';
      rawText: string;
      cleanedText: string;
      fruitType: EmotionFruitType;
      reply: string;
      practiceId?: string;
      submissionId?: string;
    }): Promise<(JournalEntry & { appleGrew: boolean }) | null> => {
      if (!input.rawText.trim() || !input.cleanedText.trim()) return null;
      const nowIso = new Date().toISOString();
      const entryId = input.practiceId ? 'practice-' + input.practiceId
        : input.submissionId ? 'submission-' + input.submissionId : `entry-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      let createdEntry: (JournalEntry & { appleGrew: boolean }) | null = null;

      let notice: MoltStage | null = null;
      const saved = await update((prev) => {
        // A clear in another tab invalidates submissions which were still awaiting a reply.
        if (prev.stages[0].id !== journalId || prev.entries.some(e => e.id === entryId)) return prev;
        const entry: JournalEntry = {
          id: entryId,
          createdAt: nowIso,
          source: input.source,
          rawText: input.rawText,
          cleanedText: input.cleanedText,
          fruitType: input.fruitType,
          reply: prev.silentMode ? '' : input.reply,
          ...(demo && { isSyntheticDemo: true }),
          stageId: prev.activeStageId,
        };
        // Only this transaction advances the journal, tree and molt together.
        const { garden, appleGrew } = applyJournalGrowth(prev.garden, Date.now(), {
          entryId, practiceId: input.practiceId, fruitType: input.fruitType,
        }, prev.unlockedScenes.includes('greenhouse'));
        createdEntry = { ...entry, appleGrew };

        const nextEntries = [...prev.entries, entry];
        const stageEntriesCount = nextEntries.filter((e) => e.stageId === prev.activeStageId).length;
        let nextStages = reconcileStages(prev.stages, nextEntries);
        let nextActiveStageId = prev.activeStageId;

        if (stageEntriesCount >= MOLT_THRESHOLD) {
          const completedStage = nextStages.find((s) => s.id === prev.activeStageId);
          if (completedStage) {
            const finalized: MoltStage = {
              ...completedStage,
              completedAt: nowIso,
              dominantFruit: computeDominantFruit(nextEntries, completedStage.id, input.fruitType),
            };
            const nextIndex = completedStage.index + 1;
            const freshStage = createStage(nextIndex, nowIso);
            nextStages = [
              ...nextStages.map((s) => (s.id === finalized.id ? finalized : s)),
              freshStage,
            ];
            nextActiveStageId = freshStage.id;
            notice = finalized;
          }
        }

        return {
          ...prev,
          onboardingDone: true,
          entries: nextEntries,
          stages: nextStages,
          activeStageId: nextActiveStageId,
          garden,
        };
      });

      if (!saved) return null;
      if (notice) setLatestMoltNotice(notice);
      return createdEntry;
    },
    [demo, journalId, update],
  );

  const updateEntryFruit = useCallback(async (entryId: string, fruitType: EmotionFruitType) => {
    let matched = false;
    const saved = await update((prev) => {
      if (!prev.entries.some(entry => entry.id === entryId)) return prev;
      matched = true;
      const nextEntries = prev.entries.map((entry) =>
        entry.id === entryId ? { ...entry, fruitType, needsFruitReview: undefined } : entry,
      );
      return {
        ...prev,
        garden: { ...prev.garden, appleTree: reviseApple(prev.garden.appleTree, entryId, fruitType) },
        entries: nextEntries,
        stages: reconcileStages(prev.stages, nextEntries),
      };
    });
    return saved && matched;
  }, [update]);

  const updateEntryCleanedText = useCallback((entryId: string, cleanedText: string) => {
    const trimmed = cleanedText.trim();
    if (!trimmed) return;
    update((prev) => ({
      ...prev,
      entries: prev.entries.map((entry) =>
        entry.id === entryId ? { ...entry, cleanedText: trimmed } : entry,
      ),
    }));
  }, [update]);

  const deleteEntry = useCallback((entryId: string) => {
    update((prev) => {
      const deleted = prev.entries.find(entry => entry.id === entryId);
      if (!deleted) return prev;
      const nextEntries = prev.entries.filter((entry) => entry.id !== entryId);
      const stages = prev.stages.map(stage => stage.id === deleted.stageId
        ? { ...stage, dominantFruit: 'calm_dew' as const } : stage);
      return {
        ...prev,
        garden: { ...prev.garden, appleTree: reviseApple(prev.garden.appleTree, entryId) },
        entries: nextEntries,
        stages: reconcileStages(stages, nextEntries),
      };
    });
  }, [update]);

  const clearAllRecords = useCallback(() => {
    setLatestMoltNotice(null);
    update(clearJournalData);
  }, [update]);

  const triggerDemoMoltNow = useCallback(() => {
    if (!demo) return;
    const nowIso = new Date().toISOString();
    update((prev) => {
      const activeEntries = prev.entries.filter((e) => e.stageId === prev.activeStageId);
      if (activeEntries.length === 0) return prev;

      const reconciled = reconcileStages(prev.stages, prev.entries);
      const current = reconciled.find((s) => s.id === prev.activeStageId);
      if (!current) return prev;

      const finalized: MoltStage = {
        ...current,
        completedAt: nowIso,
        dominantFruit: computeDominantFruit(prev.entries, current.id, current.dominantFruit),
      };
      const freshStage = createStage(current.index + 1, nowIso);
      setLatestMoltNotice(finalized);

      return {
        ...prev,
        stages: [
          ...reconciled.map((s) => (s.id === finalized.id ? finalized : s)),
          freshStage,
        ],
        activeStageId: freshStage.id,
      };
    });
  }, [demo, update]);

  const dismissMoltNotice = useCallback(() => {
    setLatestMoltNotice(null);
  }, []);

  const unlockStageScroll = useCallback(async (stageId: string, orderNo: string): Promise<boolean> => {
    if (demo || !orderNo || !stageId || stageId === 'verified') return false;
    let matched = false;
    const saved = await update((prev) => {
      const stage = prev.stages.find(s => s.id === stageId);
      if (!stage || prev.clearedScrollOrders?.some(row => row.orderNo === orderNo) || prev.stages.some(s => s.id !== stageId && s.unlockedOrderNo === orderNo)) return prev;
      matched = true;
      if (stage.premiumScrollUnlocked && stage.unlockedOrderNo === orderNo) return prev;
      return {
        ...prev,
        stages: prev.stages.map(s => s === stage
          ? { ...s, premiumScrollUnlocked: true, unlockedOrderNo: orderNo }
          : s),
      };
    });
    return saved && matched;
  }, [demo, update]);

  const unlockScene = useCallback(async (sceneId: DlcSceneId, orderNo: string) => {
    if (demo || !orderNo) return false;
    return update((prev) => {
      const alreadyUnlocked = prev.unlockedScenes.includes(sceneId);
      if (alreadyUnlocked && prev.sceneOrderNos?.[sceneId]) return prev;
      return {
        ...prev,
        unlockedScenes: alreadyUnlocked ? prev.unlockedScenes : [...prev.unlockedScenes, sceneId],
        sceneOrderNos: { ...prev.sceneOrderNos, [sceneId]: orderNo },
      };
    });
  }, [demo, update]);

  const registerMonthlyInterest = useCallback(() => {
    update((prev) => ({ ...prev, monthlyPassInterested: true }));
  }, [update]);

  const harvestCrop = useCallback(async (slotId: string): Promise<HarvestResult | null> => {
    let result: HarvestResult | null = null;
    const saved = await update((prev) => {
      const outcome = harvestWorldItem(prev.garden, slotId, Date.now(), prev.unlockedScenes.includes('greenhouse'));
      result = outcome.harvested;
      if (!outcome.harvested) return prev;
      return {
        ...prev,
        garden: outcome.nextGarden,
      };
    });
    return saved ? result : null;
  }, [update]);

  const buyItem = useCallback(async (itemId: ShopItemId): Promise<{ ok: boolean; reason?: 'insufficient_leaves' | 'already_owned' | 'scene_locked' }> => {
    const requestedAt = Date.now();
    let outcome: { ok: boolean; reason?: 'insufficient_leaves' | 'already_owned' | 'scene_locked' } = { ok: false };
    const saved = await update((prev) => {
      const res = buyShopItem(prev.garden, prev.shop, itemId, prev.unlockedScenes, requestedAt);
      outcome = { ok: res.ok, reason: res.reason };
      if (!res.ok) return prev;
      return {
        ...prev,
        garden: res.nextGarden,
        shop: res.nextShop,
      };
    });
    return saved ? outcome : { ok: false };
  }, [update]);

  const feedSnack = useCallback(async (itemId: ShopItemId): Promise<{ ok: boolean; reaction?: string }> => {
    let outcome: { ok: boolean; reaction?: string } = { ok: false };
    const saved = await update((prev) => {
      const res = feedSnakeSnack(prev.shop, itemId);
      outcome = { ok: res.ok, reaction: res.reaction };
      if (!res.ok) return prev;
      return {
        ...prev,
        shop: res.nextShop,
      };
    });
    return saved ? outcome : { ok: false };
  }, [update]);

  const toggleDurablePlacement = useCallback((itemId: ShopItemId) => {
    return update((prev) => ({
      ...prev,
      shop: togglePlaceDurable(prev.shop, itemId),
    }));
  }, [update]);

  const activeStage = state.stages.find((s) => s.id === state.activeStageId) ?? state.stages[0];
  const activeStageEntryCount = state.entries.filter((e) => e.stageId === state.activeStageId).length;
  const activeSnakeFruit = getActiveSnakeFruit(state.stages, state.activeStageId);

  return {
    ...state,
    activeStage,
    activeStageEntryCount,
    activeSnakeFruit,
    latestMoltNotice,
    setSnakeName,
    completeOnboarding,
    setScene,
    toggleSilentMode,
    recordEntry,
    completePractice,
    updateEntryFruit,
    updateEntryCleanedText,
    deleteEntry,
    clearAllRecords,
    storageError, storageBlocked, originalSave, refresh, isCurrentJournal,
    triggerDemoMoltNow,
    dismissMoltNotice,
    unlockStageScroll,
    unlockScene,
    registerMonthlyInterest,
    harvestCrop,
    buyItem,
    feedSnack,
    toggleDurablePlacement,
  };
}
