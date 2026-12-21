import { useCallback, useEffect, useRef, useState } from 'react';
import type { DlcSceneId, JournalEntry, MoltStage, SceneId } from '../types/domain';
import { createStage, createSyntheticDemoPack, reconcileStages } from '../lib/molt';
import { isEmotionFruit, isJournalEntry } from '../lib/companionValidation';
import { isDlcScene, isSceneUnlocked } from '../lib/scenes';
import {
  type GardenState, type ShopState, createInitialGardenState, createInitialShopState,
  reconcileGardenState, reconcileShopState,
} from '../lib/garden';

export const STORAGE_KEY = 'memory-snake-world-v1';

export interface PersistedWorldState {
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

export function createDefaultState(): PersistedWorldState {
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

function recoverEntry(value: unknown): JournalEntry {
  if (isJournalEntry(value)) return value;
  if (value && typeof value === 'object' && 'rawText' in value && typeof value.rawText === 'string') {
    // Older versions accepted an empty /respond payload. Keep the original text for correction.
    const row = value as Partial<JournalEntry>;
    const repaired = {
      ...row,
      cleanedText: typeof row.cleanedText === 'string' && row.cleanedText.trim() ? row.cleanedText : value.rawText,
      reply: typeof row.reply === 'string' ? row.reply : '',
      ...(!isEmotionFruit(row.fruitType) && { fruitType: 'calm_dew', needsFruitReview: true }),
    };
    if (isJournalEntry(repaired)) return repaired;
  }
  throw new Error('无法辨认原始记录');
}

export function parseWorld(raw: string): PersistedWorldState {
  const parsed = JSON.parse(raw) as Partial<PersistedWorldState>;
  if (!Array.isArray(parsed?.stages) || !parsed.stages.length || !Array.isArray(parsed.entries)) {
    throw new Error('存档缺少记录或阶段信息');
  }
  const entries = parsed.entries.map(recoverEntry);
  const stages = parsed.stages.map(stage => {
    if (!stage || typeof stage.id !== 'string' || !stage.id.trim() ||
        !Number.isInteger(stage.index) || typeof stage.startedAt !== 'string' ||
        !Number.isFinite(Date.parse(stage.startedAt)) ||
        (stage.completedAt != null && (typeof stage.completedAt !== 'string' || !Number.isFinite(Date.parse(stage.completedAt))))) {
      throw new Error('无法辨认蜕皮阶段');
    }
    return {
      ...stage,
      dominantFruit: isEmotionFruit(stage.dominantFruit) ? stage.dominantFruit : 'calm_dew' as const,
      premiumScrollUnlocked: stage.premiumScrollUnlocked === true,
    };
  });
  const ids = new Set(stages.map(stage => stage.id));
  if (ids.size !== stages.length || entries.some(entry => !ids.has(entry.stageId)) ||
      new Set(entries.map(entry => entry.id)).size !== entries.length) {
    throw new Error('存档的记录与阶段无法匹配');
  }
  const activeStageId = parsed.activeStageId && ids.has(parsed.activeStageId)
    ? parsed.activeStageId : stages[stages.length - 1].id;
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
    entries,
    stages: reconcileStages(stages, entries),
    activeStageId,
    monthlyPassInterested: Boolean(parsed.monthlyPassInterested),
    garden: reconcileGardenState(parsed.garden, Date.now()),
    shop: reconcileShopState(parsed.shop),
  };
}

interface Snapshot {
  state: PersistedWorldState;
  raw: string | null;
  blocked: boolean;
  storageError: string | null;
}

function load(previous?: Snapshot): Snapshot {
  let raw: string | null;
  try {
    raw = localStorage.getItem(STORAGE_KEY);
  } catch {
    return { state: previous?.state ?? createDefaultState(), raw: null, blocked: true,
      storageError: '无法读取本机存档。请检查浏览器的存储权限后重试。' };
  }
  if (previous && previous.raw === raw && !previous.blocked) return previous;
  try {
    return { state: raw === null ? createDefaultState() : parseWorld(raw), raw, blocked: false, storageError: null };
  } catch {
    // Never treat a damaged save as a first visit. Keep the only copy intact, including unknown fields.
    return { state: createDefaultState(), raw, blocked: true,
      storageError: '本机存档有部分信息无法读取，已暂停写入。原存档仍在，可以先导出备份。' };
  }
}

type Change = (prev: PersistedWorldState) => PersistedWorldState;

function exclusive(action: () => boolean): Promise<boolean> {
  if (navigator.locks) return navigator.locks.request(STORAGE_KEY, action);
  // Non-secure LAN origins have no Web Locks. Serialize writers with an empty
  // IndexedDB object store; no second copy of the journal or deleted text is kept.
  return new Promise((resolve, reject) => {
    const request = indexedDB.open('snacksnake-write-lock', 1);
    request.onerror = () => reject(request.error);
    request.onupgradeneeded = () => request.result.createObjectStore('mutex');
    request.onsuccess = () => {
      const db = request.result;
      const transaction = db.transaction('mutex', 'readwrite');
      db.close();
      transaction.onabort = () => reject(transaction.error);
      transaction.objectStore('mutex').get(STORAGE_KEY).onsuccess = () => {
        try { resolve(action()); } catch (err) { reject(err); }
      };
    };
  });
}

export function useWorldStorage(demo: boolean) {
  const [snapshot, render] = useState<Snapshot>(() => demo
    ? { state: { ...createDefaultState(), ...createSyntheticDemoPack(), onboardingDone: true },
        raw: null, blocked: false, storageError: null }
    : load());
  const current = useRef(snapshot);
  const publish = useCallback((next: Snapshot) => {
    current.current = next;
    render(next);
  }, []);
  const refresh = useCallback(() => {
    if (!demo) publish(load(current.current));
  }, [demo, publish]);
  const journalId = snapshot.state.stages[0].id;
  const isCurrentJournal = useCallback(() => {
    if (demo) return true;
    // A delayed transcription can finish before the other tab's storage event arrives.
    const latest = load(current.current);
    if (latest !== current.current) publish(latest);
    return !latest.blocked && latest.state.stages[0].id === journalId;
  }, [demo, journalId, publish]);

  useEffect(() => {
    if (demo) return;
    const sync = (e: StorageEvent) => {
      if (e.key === STORAGE_KEY || e.key === null) refresh();
    };
    window.addEventListener('storage', sync);
    window.addEventListener('pageshow', refresh);
    document.addEventListener('visibilitychange', refresh);
    refresh();
    return () => {
      window.removeEventListener('storage', sync);
      window.removeEventListener('pageshow', refresh);
      document.removeEventListener('visibilitychange', refresh);
    };
  }, [refresh, demo]);

  const update = useCallback(async (change: Change): Promise<boolean> => {
    if (demo) {
      publish({ ...current.current, state: change(current.current.state) });
      return true;
    }
    try {
      return await exclusive(() => {
        // Rebase the requested operation, never a whole stale tab, on the latest committed state.
        const latest = load(current.current);
        if (latest.blocked) {
          publish(latest);
          return false;
        }
        const state = change(latest.state);
        if (state === latest.state && latest.raw !== null) {
          publish(latest);
          return true;
        }
        const raw = JSON.stringify(state);
        localStorage.setItem(STORAGE_KEY, raw);
        publish({ state, raw, blocked: false, storageError: null });
        return true;
      });
    } catch {
      publish({ ...load(current.current), storageError: '本次更改未保存。请检查浏览器的存储空间和权限后重试。' });
      return false;
    }
  }, [demo, publish]);

  useEffect(() => {
    // Concurrent first visits must share the same journal identity before submitting.
    if (!demo && !current.current.blocked && current.current.raw === null) void update(state => state);
  }, [demo, update]);

  return {
    state: snapshot.state, update, isCurrentJournal, storageError: snapshot.storageError,
    storageBlocked: snapshot.blocked, originalSave: snapshot.blocked ? snapshot.raw : null, refresh,
  };
}
