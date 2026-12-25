import { companionLook } from './lib/companionLook';
import { eventId } from './lib/eventId';
import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence } from 'motion/react';
import type { DlcSceneId, EmotionFruitType, HealthResponse, MoltStage, SceneId } from './types/domain';
import type { MoodWeights } from './game/engine';
import { MOLT_SNAKE_PALETTES } from './game/palettes';
import { NokiaSnakeCabinet } from './game/NokiaSnakeCabinet';
import { buildLocalCompanionResponse, fetchHealth, requestCompanionResponse } from './lib/api';
import { downloadTextFile } from './lib/export';
import { isDlcScene, isSceneUnlocked } from './lib/scenes';
import { selectPreferredCommercialStage } from './lib/share';
import { useSnakeStore } from './store/useSnakeStore';
import { OnboardingModal } from './components/OnboardingModal';
import { WorldStage, type ActiveReplyState } from './components/WorldStage';
import { rainAudio } from './lib/rainAudio';
import { RecordDock, type DictationHandle } from './components/RecordDock';
import { KeepsakeAlbum } from './components/KeepsakeAlbum';
import type { ExporterTab } from './components/ShareCardExporter';
import { PaywallModal } from './components/PaywallModal';
import { ScenePaywallModal } from './components/ScenePaywallModal';
import { YardShopModal } from './components/YardShopModal';
import { PaymentResult } from './pages/PaymentResult';

const BreathworkModal = lazy(() => import('./components/BreathworkModal'));
const ShareCardExporter = lazy(async () => {
  const { ShareCardExporter } = await import('./components/ShareCardExporter');
  return { default: ShareCardExporter };
});

export default function App() {
  const [demo, setDemo] = useState(false);
  // Remount both the store and transient forms. A demo never inherits a journal, a draft or a purchase.
  return <WorldApp key={demo ? 'sample' : 'personal'} demo={demo} setDemo={setDemo} />;
}

function WorldApp({ demo, setDemo }: { demo: boolean; setDemo: (value: boolean) => void }) {
  const store = useSnakeStore(demo);

  const [health, setHealth] = useState<HealthResponse | null>(null);
  const [arcadeOpen, setArcadeOpen] = useState(false);
  const [breathworkOpen, setBreathworkOpen] = useState(false);
  const [shopOpen, setShopOpen] = useState(false);
  const [albumOpen, setAlbumOpen] = useState(false);
  const [companionToast, setCompanionToast] = useState<string | null>(null);
  const companionToastTimerRef = useRef<number | null>(null);
  const [exporterState, setExporterState] = useState<{
    stageId: string;
    tab: ExporterTab;
  } | null>(null);
  const [previewScene, setPreviewScene] = useState<DlcSceneId | null>(null);
  const [scenePaywallOpen, setScenePaywallOpen] = useState(false);
  const [paywallStageId, setPaywallStageId] = useState<string | null>(null);
  const [demoMenuOpen, setDemoMenuOpen] = useState(false);
  const [composerOpen, setComposerOpen] = useState(false);
  const [feedNonce, setFeedNonce] = useState(0);
  const dictation = useRef<DictationHandle>(null);
  const [isResponding, setIsResponding] = useState(false);
  const [isRecording, setIsRecording] = useState(false);
  const [latestReply, setLatestReply] = useState<ActiveReplyState | null>(null);
  const pendingBreathworkReply = useRef<ActiveReplyState | null>(null);
  const journalId = store.stages[0].id;
  const lastJournal = useRef(journalId);
  useEffect(() => {
    if (lastJournal.current === journalId) return;
    lastJournal.current = journalId;
    pendingBreathworkReply.current = null;
    setBreathworkOpen(false);
  }, [journalId]);
  const [errorBanner, setErrorBanner] = useState<string | null>(null);
  const [isPaymentResultRoute, setIsPaymentResultRoute] = useState(() =>
    typeof window !== 'undefined' && window.location.pathname.endsWith('/payment/result'),
  );
  const [paymentResultTradeNo] = useState<string | null>(() => {
    if (typeof window === 'undefined') return null;
    return new URLSearchParams(window.location.search).get('out_trade_no');
  });

  useEffect(() => {
    let active = true;
    fetchHealth()
      .then((data) => {
        if (active) setHealth(data);
      })
      .catch(() => {
        if (active) setHealth(null);
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    return () => {
      if (companionToastTimerRef.current !== null) {
        window.clearTimeout(companionToastTimerRef.current);
      }
    };
  }, []);

  const showCompanionToast = useCallback((message: string) => {
    setCompanionToast(message);
    if (companionToastTimerRef.current !== null) {
      window.clearTimeout(companionToastTimerRef.current);
    }
    companionToastTimerRef.current = window.setTimeout(() => {
      setCompanionToast(null);
      companionToastTimerRef.current = null;
    }, 3600);
  }, []);

  const handleHarvestCrop = useCallback(
    async (slotId: string) => {
      const result = await store.harvestCrop(slotId);
      if (result?.rarity === 'rare') {
        showCompanionToast(result.reaction);
      }
      return result;
    },
    [store, showCompanionToast],
  );

  const handleFeedSnack = useCallback(
    async (itemId: Parameters<typeof store.feedSnack>[0]) => {
      const res = await store.feedSnack(itemId);
      if (res.ok) setFeedNonce(n => n + 1);
      return res;
    },
    [store],
  );

  const submissionPending = useRef(false);
  const handleSubmitThought = useCallback(
    async ({ text, source }: { text: string; source: 'voice' | 'text' }) => {
      const trimmed = text.trim();
      if (!trimmed || submissionPending.current) return false;
      if (source === 'voice' && !store.isCurrentJournal()) return false;
      setErrorBanner(null);
      submissionPending.current = true;
      setIsResponding(true);
      try {
        const res = demo
          ? buildLocalCompanionResponse(trimmed, store.silentMode)
          : await requestCompanionResponse({ text: trimmed, source, silentMode: store.silentMode });

        if (res.isCrisis) {
          rainAudio.stop();
          setArcadeOpen(false);
          setAlbumOpen(false);
          setExporterState(null);
          setPaywallStageId(null);
          setDemoMenuOpen(false);
          setComposerOpen(false);
          setPreviewScene(null);
          store.dismissMoltNotice();
          pendingBreathworkReply.current = null;
          setBreathworkOpen(false);
          setScenePaywallOpen(false);
          setShopOpen(false);
          store.completeOnboarding();
          setLatestReply({
            entryId: `crisis-${Date.now()}`,
            fruitType: res.fruitType,
            reply: res.reply,
            isCrisis: true,
            crisisResources: res.crisisResources,
            mode: res.mode,
          });
          return true;
        }

        const created = await store.recordEntry({
          source,
          submissionId: eventId(),
          rawText: trimmed,
          cleanedText: res.cleanedText || trimmed,
          fruitType: res.fruitType,
          reply: store.silentMode ? '' : res.reply,
        });

        if (!created) {
          setErrorBanner('记录未保存。请核对本机存档后重试。');
          return false;
        }
        setLatestReply({
          entryId: created.id,
          appleGrew: created.appleGrew,
          fruitType: created.fruitType,
          reply: created.reply,
          isCrisis: false,
          mode: res.mode,
        });
        return true;
      } catch (err) {
        setErrorBanner(err instanceof Error ? err.message : '发送失败，请稍后重试。');
        return false;
      } finally {
        submissionPending.current = false;
        setIsResponding(false);
      }
    },
    [demo, store],
  );

  const handleChangeReplyFruit = useCallback(
    async (entryId: string, fruitType: EmotionFruitType) => {
      if (!await store.updateEntryFruit(entryId, fruitType)) return;
      setLatestReply((prev) => (prev && prev.entryId === entryId ? { ...prev, fruitType } : prev));
    },
    [store],
  );

  const activeMoltPalette = MOLT_SNAKE_PALETTES[store.activeSnakeFruit];
  const preferredCommercialStage = useMemo(
    () => selectPreferredCommercialStage(store.stages, store.activeStage.id),
    [store.stages, store.activeStage.id],
  );
  const latestMoltNotice = store.stages.find((stage) => stage.id === store.latestMoltNotice?.id) ?? null;
  const latestEntry = latestReply
    ? store.entries.find((e) => e.id === latestReply.entryId) ?? null
    : null;
  useEffect(() => {
    if (latestReply && !latestReply.isCrisis && !latestEntry) setLatestReply(null);
  }, [latestReply, latestEntry]);
  const exporterStage = exporterState
    ? store.stages.find((s) => s.id === exporterState.stageId)
    : null;
  const paywallStage = paywallStageId
    ? store.stages.find((s) => s.id === paywallStageId)
    : null;

  const greenhouseUnlocked = isSceneUnlocked('greenhouse', store.unlockedScenes);
  const handleSceneChange = (scene: SceneId) => {
    if (isDlcScene(scene) && !greenhouseUnlocked) {
      setComposerOpen(false);
      setIsRecording(false);
      setPreviewScene(scene);
      return;
    }
    setPreviewScene(null);
    store.setScene(scene);
  };

  const openExporter = useCallback((stage: MoltStage, tab: ExporterTab) => {
    setPaywallStageId(null);
    setExporterState({ stageId: stage.id, tab });
  }, []);

  const openPaywall = useCallback((stage: MoltStage) => {
    if (demo) {
      setAlbumOpen(false);
      setExporterState(null);
      showCompanionToast('合成体验期间无法购买，请先退出体验。');
      return;
    }
    setExporterState(null);
    setPaywallStageId(stage.id);
  }, [demo, showCompanionToast]);

  const openScenePaywall = () => {
    if (demo) showCompanionToast('合成体验期间无法购买，请先退出体验。');
    else setScenePaywallOpen(true);
  };

  const recentMoodWeights = useMemo<MoodWeights>(() => {
    const weights: MoodWeights = {};
    for (const entry of store.entries.slice(-7)) {
      if (entry.needsFruitReview) continue;
      weights[entry.fruitType] = (weights[entry.fruitType] ?? 0) + 1;
    }
    return weights;
  }, [store.entries]);

  if (store.storageBlocked) {
    const raw = store.originalSave;
    return (
      <main className="mx-auto max-w-md p-6 text-ink">
        <h1 className="text-base font-semibold">本机存档暂时无法打开</h1>
        <p className="my-3 text-sm" role="alert">{store.storageError}</p>
        {raw !== null && (
          <button type="button" className="paper-tag-btn mr-2 p-2" onClick={() =>
            downloadTextFile('snacksnake-original.json', raw, 'application/json;charset=utf-8')
          }>导出原始存档</button>
        )}
        <button type="button" className="paper-tag-btn p-2" onClick={store.refresh}>重新读取</button>
      </main>
    );
  }

  if (isPaymentResultRoute) {
    const returnHome = () => {
      const homePath = window.location.pathname.replace(/\/payment\/result$/, '/');
      window.history.pushState({}, '', homePath);
      setIsPaymentResultRoute(false);
    };

    return (
      <PaymentResult
        outTradeNo={paymentResultTradeNo}
        stages={store.stages}
        unlockedScenes={store.unlockedScenes}
        storageError={store.storageError}
        onUnlocked={store.unlockStageScroll}
        onUnlockedScene={store.unlockScene}
        onEnterUnlockedScene={(scene) => {
          store.setScene(scene);
          returnHome();
        }}
        onReturnHome={returnHome}
        onOpenUnlockedExporter={(stageId) => {
          const stage = store.stages.find((item) => item.id === stageId && item.premiumScrollUnlocked);
          returnHome();
          if (stage) {
            openExporter(stage, 'premium_scroll');
          } else {
            setErrorBanner('付款已核验，本浏览器找不到该阶段的本地记录。');
          }
        }}
      />
    );
  }

  return (
    <div className="paper-grain h-[100dvh] overflow-hidden px-3 py-2 text-ink sm:py-3">
      {/* Unified 440px storybook column: snug stage-to-dock spacing on tall phones, bounded scrollable main on short screens */}
      <div className="mx-auto flex h-full w-full max-w-[440px] flex-col justify-center gap-2.5">
        {/* Compact Single-Line Storybook Header with Collapsible Demo Menu */}
        <header className="relative flex shrink-0 items-center justify-between gap-1.5 px-0.5 sm:gap-2 sm:px-1">
          <div className="min-w-0 flex-1">
            <div className="flex min-w-0 items-baseline gap-1 sm:gap-1.5">
              <h1 className="font-storybook shrink-0 whitespace-nowrap text-[14.5px] font-semibold tracking-wide text-ink sm:text-[15px]">
                SnackSnake
              </h1>
              <span className="font-storybook shrink-0 whitespace-nowrap text-[11px] font-medium text-muted">
                情绪贪吃蛇
              </span>
              {store.snakeName && (
                <span className="min-w-0 truncate text-[10.5px] text-[#8C7A68]">· {store.snakeName}</span>
              )}
            </div>
            <p className="text-[9px] leading-snug min-[390px]:text-[9.5px] text-[#7D6C5D]">
              喂它一颗今日情绪，<span className="whitespace-nowrap">蜕下一段温柔时光</span>
            </p>
          </div>

          <div className="relative flex shrink-0 items-center gap-1 sm:gap-1.5">
            <button
              type="button"
              onClick={() => {
                if (preferredCommercialStage.premiumScrollUnlocked) {
                  openExporter(preferredCommercialStage, 'premium_scroll');
                } else {
                  openPaywall(preferredCommercialStage);
                }
              }}
              className={`paper-tag-btn inline-flex min-h-[30px] items-center whitespace-nowrap px-1.5 py-0.5 text-[10.5px] font-semibold transition sm:px-2 sm:text-[11px] ${
                preferredCommercialStage.premiumScrollUnlocked
                  ? 'bg-[#EEF5F3] text-[#2A4D50] hover:bg-[#E0EFEA]'
                  : 'bg-surface text-[#5A4635] hover:bg-surface'
              }`}
            >
              {preferredCommercialStage.premiumScrollUnlocked ? '精装画卷 ✓' : '精装画卷 · ¥9.9'}
            </button>
            <button
              type="button"
              onClick={() => setDemoMenuOpen((open) => !open)}
              aria-expanded={demoMenuOpen}
              aria-label="体验工具"
              className="paper-tag-btn inline-flex min-h-[30px] items-center gap-0.5 whitespace-nowrap bg-[#F8EFE0]/95 px-2 py-0.5 text-[10.5px] text-[#5C4E41] transition hover:border-focus hover:text-ink sm:gap-1 sm:px-2.5 sm:text-[11px]"
            >
              <span><span className="max-[350px]:hidden">体验</span>工具</span>
              <span className="text-[9px]">{demoMenuOpen ? '▲' : '▼'}</span>
            </button>

            {!latestReply?.isCrisis && demoMenuOpen && (
              <div
                className="parchment-note absolute top-full right-0 z-30 mt-1.5 w-52 p-2.5 text-xs shadow-lg"
                role="menu"
              >
                <p className="border-b border-soft pb-1.5 text-[10px] text-muted">
                  {demo ? '本机合成体验' : health
                    ? health.aiMode === 'siliconflow'
                      ? '云端模型 · 不可用时回退到规则回应'
                      : '规则回应 · 浏览器语音'
                    : '连接状态待确认'}
                </p>
                <div className="mt-1.5 flex flex-col gap-1">
                  <button
                    type="button"
                    role="menuitem"
                    disabled={isResponding || isRecording || composerOpen}
                    onClick={() => setDemo(!demo)}
                    className="rounded-2xl px-2.5 py-2 text-left text-xs text-ink hover:bg-surface disabled:opacity-50"
                  >
                    {demo ? '返回我的记录' : '载入 7 天合成体验包'}
                    <span className="block text-[10px] text-muted">
                      {isResponding || isRecording || composerOpen
                        ? '请先结束输入或等待回应'
                        : '【合成示例】退出或刷新后不保留更改'}
                    </span>
                  </button>
                  {demo && store.activeStageEntryCount > 0 && (
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        store.triggerDemoMoltNow();
                        setDemoMenuOpen(false);
                      }}
                      className="rounded-2xl px-2.5 py-2 text-left text-xs text-ink hover:bg-surface"
                    >
                      立即体验阶段蜕皮【合成示例】
                    </button>
                  )}
                </div>
              </div>
            )}
          </div>
        </header>

        {demo && (
          <div className="flex shrink-0 items-center justify-between gap-1 rounded-xl bg-warm px-3 py-1 text-xs">
            <span>【合成示例】退出或刷新后不保留更改</span>
            <button type="button" className="shrink-0 p-1 underline" onClick={() => setDemo(false)}>退出体验</button>
          </div>
        )}

        {(store.storageError || errorBanner) && (
          <div
            className="w-full shrink-0 rounded-2xl border border-[#8F382E]/50 bg-elevated px-3.5 py-2 text-xs text-[#8F382E]"
            role="alert"
          >
            {store.storageError || errorBanner}
          </div>
        )}

        {/* Scrollable Stage & Reply Region — shrink-to-fit so tall phones never show a 250px void above RecordDock */}
        <main className="min-h-0 flex-initial overflow-y-auto pr-0.5 pb-0.5">
          <WorldStage
            demo={demo}
            feedNonce={feedNonce}
            scene={previewScene ?? store.currentScene}
            isScenePreview={previewScene !== null}
            greenhouseUnlocked={greenhouseUnlocked}
            snakeName={store.snakeName}
            activeSnakeFruit={store.activeSnakeFruit}
            activeStageIndex={store.activeStage.index}
            activeStageEntryCount={store.activeStageEntryCount}
            silentMode={store.silentMode}
            isResponding={isResponding}
            isRecording={isRecording}
            isComposing={composerOpen}
            latestReply={latestReply}
            latestEntry={latestEntry}
            latestMoltNotice={latestMoltNotice}
            onSceneChange={handleSceneChange}
            onTapSnake={() => setComposerOpen(true)}
            onOpenAlbum={() => setAlbumOpen(true)}
            onOpenExporter={openExporter}
            onOpenPaywall={openPaywall}
            onOpenArcade={() => setArcadeOpen(true)}
            onOpenBreathwork={() => setBreathworkOpen(true)}
            onChangeReplyFruit={handleChangeReplyFruit}
            onDismissReply={() => setLatestReply(null)}
            onDismissMoltNotice={store.dismissMoltNotice}
            onSaveSnakeName={store.setSnakeName}
            garden={store.garden}
            placedDurables={store.shop.placedDurables}
            companionToast={companionToast}
            onHarvestCrop={handleHarvestCrop}
            onOpenShop={() => setShopOpen(true)}
          />
        </main>

        {/* Snug Bottom Record Dock — directly paired below stage, always reachable */}
        <div className="shrink-0 pt-0.5 pb-[env(safe-area-inset-bottom)]">
          <RecordDock key={latestReply?.isCrisis ? 'crisis' : journalId}
            journalId={store.stages[0].id}
            textOnly={demo}
            isScenePreview={previewScene !== null}
            onReturn={() => handleSceneChange(store.currentScene)}
            onUnlock={openScenePaywall}
            aiMode={demo ? 'fallback' : health?.aiMode ?? 'fallback'}
            voiceDisabled={albumOpen || arcadeOpen || breathworkOpen || shopOpen || scenePaywallOpen ||
              !!paywallStage || !!exporterStage}
            silentMode={store.silentMode}
            isSubmitting={isResponding}
            composerOpen={composerOpen}
            dictationRef={dictation}
            onComposerOpenChange={setComposerOpen}
            onRecordingChange={setIsRecording}
            onToggleSilentMode={store.toggleSilentMode}
            onSubmitThought={handleSubmitThought}
          />
        </div>

        <footer className="shrink-0 pb-0.5 text-center text-[10px] text-muted">
          {demo ? '示例文字由本机处理' : '日记存本机，可免费导出 · 文字发往服务器，语音可能在线转写'}
        </footer>
      </div>

      {breathworkOpen && !latestReply?.isCrisis && (
        <Suspense fallback={null}>
          <BreathworkModal key={journalId}
            greenhouseUnlocked={greenhouseUnlocked}
            snakeName={store.snakeName}
            activeSnakeFruit={companionLook.restPalette}
            silentMode={store.silentMode}
            onPracticeEnd={store.completePractice}
            onRecordCalmEntry={async (payload, practiceId) => {
              const created = await store.recordEntry({
                source: 'text',
                ...payload,
                practiceId,
                reply: store.silentMode ? '' : payload.reply,
              });
              if (!created) return false;
              pendingBreathworkReply.current = {
                entryId: created.id,
                fruitType: created.fruitType,
                reply: created.reply,
                isCrisis: false,
                mode: 'fallback',
              };
              return true;
            }}
            onClose={() => {
              setBreathworkOpen(false);
              const reply = pendingBreathworkReply.current;
              pendingBreathworkReply.current = null;
              if (reply) setLatestReply((current) => current?.isCrisis ? current : reply);
            }}
          />
        </Suspense>
      )}

      {/* First-Time Onboarding Modal */}
      <AnimatePresence>
        {!store.onboardingDone && !latestReply?.isCrisis && (
          <OnboardingModal
            initialName={store.snakeName}
            error={store.storageError || errorBanner}
            onSaveName={store.setSnakeName}
            onSubmitFirstText={async (text) => {
              await handleSubmitThought({ text, source: 'text' });
            }}
            onStartVoiceFirst={(prefix) => {
              store.completeOnboarding();
              dictation.current?.start(prefix);
            }}
            onSkipAll={store.completeOnboarding}
          />
        )}
      </AnimatePresence>

      {/* Keepsake Album & Date Timeline Drawer */}
      <AnimatePresence>
        {!latestReply?.isCrisis && albumOpen && (
          <KeepsakeAlbum
            snakeName={store.snakeName}
            stages={store.stages}
            entries={store.entries}
            onClose={() => setAlbumOpen(false)}
            onOpenExporter={openExporter}
            onOpenPaywall={openPaywall}
            onUpdateEntryFruit={handleChangeReplyFruit}
            onUpdateEntryCleanedText={store.updateEntryCleanedText}
            onDeleteEntry={store.deleteEntry}
            onClearAll={() => {
              setLatestReply(null);
              store.clearAllRecords();
            }}
          />
        )}
      </AnimatePresence>

      {/* Free Share Card, Premium Keepsake Scroll & 3 Postcard Templates Exporter */}
      <Suspense fallback={
        <div role="status" className="fixed inset-x-0 bottom-6 z-50 mx-auto w-fit rounded-lg bg-elevated px-4 py-2 text-sm text-[#6B5646]">
          分享卡加载中…
        </div>
      }>
        <AnimatePresence>
          {!latestReply?.isCrisis && exporterStage && exporterState && (
            <ShareCardExporter
            greenhouseUnlocked={greenhouseUnlocked}
              key={`${exporterState.stageId}:${exporterState.tab}`}
              stage={exporterStage}
              entries={store.entries.filter((e) => e.stageId === exporterStage.id)}
              snakeName={store.snakeName}
              initialTab={exporterState.tab}
              onOpenPaywall={openPaywall}
              onClose={() => setExporterState(null)}
            />
          )}
        </AnimatePresence>
      </Suspense>

      {/* ¥9.9 Alipay Vibe Pay Product & Payment Sheet + Monthly Pass Interest */}
      <AnimatePresence>
        {!demo && !latestReply?.isCrisis && paywallStage && (
          <PaywallModal
            stage={paywallStage}
            entries={store.entries}
            snakeName={store.snakeName}
            onPreviewKeepsake={openExporter}
            payMode={health?.payMode ?? 'offline'}
            monthlyPassInterested={Boolean(store.monthlyPassInterested)}
            onRegisterMonthlyInterest={store.registerMonthlyInterest}
            onClose={() => setPaywallStageId(null)}
          />
        )}
      </AnimatePresence>

      <AnimatePresence>
        {!demo && scenePaywallOpen && !latestReply?.isCrisis && (
          <ScenePaywallModal payMode={health?.payMode ?? 'offline'} onClose={() => setScenePaywallOpen(false)} />
        )}
      </AnimatePresence>

      <AnimatePresence>
        {shopOpen && !latestReply?.isCrisis && (
          <YardShopModal
            greenhouseUnlocked={greenhouseUnlocked}
            onUnlock={() => { setShopOpen(false); openScenePaywall(); }}
            dewLeaves={store.garden.dewLeaves}
            shop={store.shop}
            snakeName={store.snakeName}
            onBuyItem={store.buyItem}
            onFeedSnack={handleFeedSnack}
            onTogglePlaceDurable={store.toggleDurablePlacement}
            onClose={() => setShopOpen(false)}
          />
        )}
      </AnimatePresence>

      {/* Second Layer: Decoupled Nokia 6230 Arcade Cabinet */}
      <AnimatePresence>
        {!latestReply?.isCrisis && arcadeOpen && (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-ink/25 p-3 backdrop-blur-xs"
            role="dialog"
            aria-modal="true"
            aria-label="Nokia 6230 复古落地游戏机"
          >
            <NokiaSnakeCabinet
              demo={demo}
              activeMoltPalette={activeMoltPalette}
              moodWeights={recentMoodWeights}
              onExit={() => setArcadeOpen(false)}
            />
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}
