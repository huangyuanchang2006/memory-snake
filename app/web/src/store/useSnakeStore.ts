import { useCallback, useEffect, useState } from 'react';
import type { DlcSceneId, EmotionFruitType, JournalEntry, MoltStage, SceneId } from '../types/domain';
import {
  MOLT_THRESHOLD,
  computeDominantFruit,
  createStage,
  createSyntheticDemoPack,
  getActiveSnakeFruit,
  reconcileStages,
} from '../lib/molt';

import { isDlcScene, isSceneUnlocked } from '../lib/scenes';
import {
  type GardenState,
  type HarvestResult,
  type ShopItemId,
  type ShopState,
  buyShopItem,
  createInitialGardenState,
  createInitialShopState,
  feedSnakeSnack,
  harvestGardenSlot,
  nudgeGardenByEntry,
  reconcileGardenState,
  reconcileShopState,
  settleGardenGrowth,
  togglePlaceDurable,
} from '../lib/garden';

const STORAGE_KEY = 'memory-snake-world-v1';

interface PersistedWorldState {
  onboardingDone: boolean;
  snakeName: string;
  currentScene: SceneId;
  unlockedScenes: DlcSceneId[];
  sceneOrderNos?: Partial<Record<DlcSceneId, string>>;
  silentMode: boolean;
  entries: JournalEntry[];
  stages: MoltStage[];
  activeStageId: string;
  monthlyPassInterested?: boolean;
  garden: GardenState;
  shop: ShopState;
}

function createDefaultState(): PersistedWorldState {
  const nowMs = Date.now();
  const nowIso = new Date(nowMs).toISOString();
  const firstStage = createStage(1, nowIso);
  return {
    onboardingDone: false,
    snakeName: '',
    currentScene: 'attic',
    unlockedScenes: [],
    silentMode: false,
    entries: [],
    stages: [firstStage],
    activeStageId: firstStage.id,
    garden: createInitialGardenState(nowMs),
    shop: createInitialShopState(),
  };
}

function loadWorldState(): PersistedWorldState {
  try {
    const raw = globalThis.localStorage?.getItem(STORAGE_KEY);
    if (!raw) return createDefaultState();
    const parsed = JSON.parse(raw) as Partial<PersistedWorldState>;
    if (!Array.isArray(parsed.stages) || parsed.stages.length === 0 || !Array.isArray(parsed.entries)) {
      return createDefaultState();
    }
    const activeStageId =
      typeof parsed.activeStageId === 'string' && parsed.stages.some((s) => s.id === parsed.activeStageId)
        ? parsed.activeStageId
        : parsed.stages[parsed.stages.length - 1].id;

    const unlockedScenes = Array.isArray(parsed.unlockedScenes)
      ? [...new Set(parsed.unlockedScenes.filter(isDlcScene))]
      : [];
    const greenhouseOrderNo = parsed.sceneOrderNos?.greenhouse;
    return {
      onboardingDone: Boolean(parsed.onboardingDone),
      snakeName: typeof parsed.snakeName === 'string' ? parsed.snakeName : '',
      currentScene: isSceneUnlocked(parsed.currentScene, unlockedScenes) ? parsed.currentScene : 'attic',
      unlockedScenes,
      sceneOrderNos: unlockedScenes.includes('greenhouse') && typeof greenhouseOrderNo === 'string' && greenhouseOrderNo
        ? { greenhouse: greenhouseOrderNo }
        : undefined,
      silentMode: Boolean(parsed.silentMode),
      entries: parsed.entries,
      stages: reconcileStages(parsed.stages, parsed.entries),
      activeStageId,
      monthlyPassInterested: Boolean(parsed.monthlyPassInterested),
      garden: reconcileGardenState(parsed.garden, Date.now()),
      shop: reconcileShopState(parsed.shop),
    };
  } catch {
    return createDefaultState();
  }
}

export function useSnakeStore() {
  const [state, setState] = useState<PersistedWorldState>(() => loadWorldState());
  const [latestMoltNotice, setLatestMoltNotice] = useState<MoltStage | null>(null);

  useEffect(() => {
    try {
      globalThis.localStorage?.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      // Ignore storage quota / private mode failures
    }
  }, [state]);

  useEffect(() => {
    const settle = () => {
      setState((prev) => {
        const nextGarden = settleGardenGrowth(prev.garden, Date.now());
        return nextGarden === prev.garden ? prev : { ...prev, garden: nextGarden };
      });
    };
    if (state.currentScene === 'yard') {
      settle();
    }
    const timer = globalThis.setInterval(settle, 60_000);
    return () => globalThis.clearInterval(timer);
  }, [state.currentScene]);

  const setSnakeName = useCallback((name: string) => {
    setState((prev) => ({ ...prev, snakeName: name.trim().slice(0, 16) }));
  }, []);

  const completeOnboarding = useCallback(() => {
    setState((prev) => ({ ...prev, onboardingDone: true }));
  }, []);

  const setScene = useCallback((scene: SceneId) => {
    setState((prev) => isSceneUnlocked(scene, prev.unlockedScenes) && prev.currentScene !== scene
      ? { ...prev, currentScene: scene }
      : prev);
  }, []);

  const toggleSilentMode = useCallback(() => {
    setState((prev) => ({ ...prev, silentMode: !prev.silentMode }));
  }, []);

  const recordEntry = useCallback(
    (input: {
      source: 'voice' | 'text';
      rawText: string;
      cleanedText: string;
      fruitType: EmotionFruitType;
      reply: string;
    }): JournalEntry => {
      const nowIso = new Date().toISOString();
      const entryId = `entry-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      let createdEntry: JournalEntry | null = null;

      setState((prev) => {
        const entry: JournalEntry = {
          id: entryId,
          createdAt: nowIso,
          source: input.source,
          rawText: input.rawText,
          cleanedText: input.cleanedText,
          fruitType: input.fruitType,
          reply: input.reply,
          stageId: prev.activeStageId,
        };
        createdEntry = entry;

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
            setLatestMoltNotice(finalized);
          }
        }

        return {
          ...prev,
          onboardingDone: true,
          entries: nextEntries,
          stages: nextStages,
          activeStageId: nextActiveStageId,
          garden: nudgeGardenByEntry(prev.garden, Date.now()),
        };
      });

      return (
        createdEntry ?? {
          id: entryId,
          createdAt: nowIso,
          source: input.source,
          rawText: input.rawText,
          cleanedText: input.cleanedText,
          fruitType: input.fruitType,
          reply: input.reply,
          stageId: state.activeStageId,
        }
      );
    },
    [state.activeStageId],
  );

  const updateEntryFruit = useCallback((entryId: string, fruitType: EmotionFruitType) => {
    setState((prev) => {
      const nextEntries = prev.entries.map((entry) =>
        entry.id === entryId ? { ...entry, fruitType } : entry,
      );
      return {
        ...prev,
        entries: nextEntries,
        stages: reconcileStages(prev.stages, nextEntries),
      };
    });
  }, []);

  const updateEntryCleanedText = useCallback((entryId: string, cleanedText: string) => {
    const trimmed = cleanedText.trim();
    if (!trimmed) return;
    setState((prev) => ({
      ...prev,
      entries: prev.entries.map((entry) =>
        entry.id === entryId ? { ...entry, cleanedText: trimmed } : entry,
      ),
    }));
  }, []);

  const deleteEntry = useCallback((entryId: string) => {
    setState((prev) => {
      const nextEntries = prev.entries.filter((entry) => entry.id !== entryId);
      return {
        ...prev,
        entries: nextEntries,
        stages: reconcileStages(prev.stages, nextEntries),
      };
    });
  }, []);

  const clearAllRecords = useCallback(() => {
    const fresh = createDefaultState();
    setLatestMoltNotice(null);
    setState((prev) => ({
      ...fresh,
      onboardingDone: true,
      snakeName: prev.snakeName,
      currentScene: prev.currentScene,
      silentMode: prev.silentMode,
      unlockedScenes: prev.unlockedScenes,
      sceneOrderNos: prev.sceneOrderNos,
      garden: prev.garden,
      shop: prev.shop,
    }));
  }, []);

  const loadSyntheticDemoPack = useCallback(() => {
    const pack = createSyntheticDemoPack();
    setLatestMoltNotice(null);
    setState((prev) => ({
      ...prev,
      onboardingDone: true,
      snakeName: prev.snakeName || pack.snakeName,
      entries: pack.entries,
      stages: pack.stages,
      activeStageId: pack.activeStageId,
    }));
  }, []);

  const triggerDemoMoltNow = useCallback(() => {
    const nowIso = new Date().toISOString();
    setState((prev) => {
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
  }, []);

  const dismissMoltNotice = useCallback(() => {
    setLatestMoltNotice(null);
  }, []);

  const unlockStageScroll = useCallback((stageId: string, orderNo: string) => {
    setState((prev) => ({
      ...prev,
      stages: prev.stages.map((stage) =>
        stage.id === stageId
          ? { ...stage, premiumScrollUnlocked: true, unlockedOrderNo: orderNo }
          : stage,
      ),
    }));
  }, []);

  const unlockScene = useCallback((sceneId: DlcSceneId, orderNo: string) => {
    setState((prev) => {
      const alreadyUnlocked = prev.unlockedScenes.includes(sceneId);
      if (alreadyUnlocked && prev.sceneOrderNos?.[sceneId]) return prev;
      return {
        ...prev,
        unlockedScenes: alreadyUnlocked ? prev.unlockedScenes : [...prev.unlockedScenes, sceneId],
        sceneOrderNos: { ...prev.sceneOrderNos, [sceneId]: orderNo },
      };
    });
  }, []);

  const registerMonthlyInterest = useCallback(() => {
    setState((prev) => ({ ...prev, monthlyPassInterested: true }));
  }, []);

  const harvestCrop = useCallback((slotId: string): HarvestResult | null => {
    let result: HarvestResult | null = null;
    setState((prev) => {
      const outcome = harvestGardenSlot(prev.garden, slotId, Date.now());
      result = outcome.harvested;
      if (!outcome.harvested) return prev;
      return {
        ...prev,
        garden: outcome.nextGarden,
      };
    });
    return result;
  }, []);

  const buyItem = useCallback((itemId: ShopItemId): { ok: boolean; reason?: 'insufficient_leaves' | 'already_owned' } => {
    let outcome: { ok: boolean; reason?: 'insufficient_leaves' | 'already_owned' } = { ok: false };
    setState((prev) => {
      const res = buyShopItem(prev.garden, prev.shop, itemId);
      outcome = { ok: res.ok, reason: res.reason };
      if (!res.ok) return prev;
      return {
        ...prev,
        garden: res.nextGarden,
        shop: res.nextShop,
      };
    });
    return outcome;
  }, []);

  const feedSnack = useCallback((itemId: ShopItemId): { ok: boolean; reaction?: string } => {
    let outcome: { ok: boolean; reaction?: string } = { ok: false };
    setState((prev) => {
      const res = feedSnakeSnack(prev.shop, itemId);
      outcome = { ok: res.ok, reaction: res.reaction };
      if (!res.ok) return prev;
      return {
        ...prev,
        shop: res.nextShop,
      };
    });
    return outcome;
  }, []);

  const toggleDurablePlacement = useCallback((itemId: ShopItemId) => {
    setState((prev) => ({
      ...prev,
      shop: togglePlaceDurable(prev.shop, itemId),
    }));
  }, []);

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
    updateEntryFruit,
    updateEntryCleanedText,
    deleteEntry,
    clearAllRecords,
    loadSyntheticDemoPack,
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
