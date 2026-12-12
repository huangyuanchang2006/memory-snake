import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence } from 'motion/react';
import type { DlcSceneId, EmotionFruitType, HealthResponse, MoltStage, SceneId } from './types/domain';
import type { MoodWeights } from './game/engine';
import { MOLT_SNAKE_PALETTES } from './game/palettes';
import { NokiaSnakeCabinet } from './game/NokiaSnakeCabinet';
import { fetchHealth, requestCompanionResponse } from './lib/api';
import { isDlcScene, isSceneUnlocked } from './lib/scenes';
import { selectPreferredCommercialStage } from './lib/share';
import { useSnakeStore } from './store/useSnakeStore';
import { OnboardingModal } from './components/OnboardingModal';
import { WorldStage, type ActiveReplyState } from './components/WorldStage';
import { RecordDock } from './components/RecordDock';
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
  const store = useSnakeStore();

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
  const [voiceStartNonce, setVoiceStartNonce] = useState(0);
  const [isResponding, setIsResponding] = useState(false);
  const [isRecording, setIsRecording] = useState(false);
  const [latestReply, setLatestReply] = useState<ActiveReplyState | null>(null);
  const pendingBreathworkReply = useRef<ActiveReplyState | null>(null);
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
    (slotId: string) => {
      const result = store.harvestCrop(slotId);
      if (result?.rarity === 'rare') {
        showCompanionToast(result.reaction);
      }
      return result;
    },
    [store, showCompanionToast],
  );

  const handleFeedSnack = useCallback(
    (itemId: Parameters<typeof store.feedSnack>[0]) => {
      const res = store.feedSnack(itemId);
      if (res.ok && res.reaction) {
        showCompanionToast(res.reaction);
      }
      return res;
    },
    [store, showCompanionToast],
  );

  const handleSubmitThought = useCallback(
    async ({ text, source }: { text: string; source: 'voice' | 'text' }) => {
      const trimmed = text.trim();
      if (!trimmed) return;
      setErrorBanner(null);
      setIsResponding(true);
      try {
        const res = await requestCompanionResponse({
          text: trimmed,
          source,
          silentMode: store.silentMode,
        });

        if (res.isCrisis) {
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
          return;
        }

        const created = store.recordEntry({
          source,
          rawText: trimmed,
          cleanedText: res.cleanedText || trimmed,
          fruitType: res.fruitType,
          reply: store.silentMode ? '' : res.reply,
        });

        setLatestReply({
          entryId: created.id,
          fruitType: created.fruitType,
          reply: store.silentMode ? '' : res.reply,
          isCrisis: false,
          mode: res.mode,
        });
      } catch (err) {
        setErrorBanner(err instanceof Error ? err.message : '暂时联系不上小蛇，请稍后再试。');
      } finally {
        setIsResponding(false);
      }
    },
    [store],
  );

  const handleChangeReplyFruit = useCallback(
    (entryId: string, fruitType: EmotionFruitType) => {
      store.updateEntryFruit(entryId, fruitType);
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
  const exporterStage = exporterState
    ? store.stages.find((s) => s.id === exporterState.stageId)
    : null;
  const paywallStage = paywallStageId
    ? store.stages.find((s) => s.id === paywallStageId)
    : null;

  const greenhouseUnlocked = isSceneUnlocked('greenhouse', store.unlockedScenes);
  const handleSceneChange = (scene: SceneId) => {
    if (isDlcScene(scene) && !greenhouseUnlocked) {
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
    setExporterState(null);
    setPaywallStageId(stage.id);
  }, []);

  const recentMoodWeights = useMemo<MoodWeights>(() => {
    const weights: MoodWeights = {};
    for (const entry of store.entries.slice(-7)) {
      weights[entry.fruitType] = (weights[entry.fruitType] ?? 0) + 1;
    }
    return weights;
  }, [store.entries]);

  if (isPaymentResultRoute) {
    const returnHome = () => {
      const homePath = window.location.pathname.replace(/\/payment\/result$/, '/');
      window.history.pushState({}, '', homePath);
      setIsPaymentResultRoute(false);
    };

    return (
      <PaymentResult
        outTradeNo={paymentResultTradeNo}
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
    <div className="paper-grain h-[100dvh] overflow-hidden px-3 py-2 text-[#2F2923] sm:py-3">
      {/* Unified 440px storybook column: snug stage-to-dock spacing on tall phones, bounded scrollable main on short screens */}
      <div className="mx-auto flex h-full w-full max-w-[440px] flex-col justify-center gap-2.5">
        {/* Compact Single-Line Storybook Header with Collapsible Demo Menu */}
        <header className="relative flex shrink-0 items-center justify-between gap-1.5 px-0.5 sm:gap-2 sm:px-1">
          <div className="min-w-0 flex-1">
            <div className="flex min-w-0 items-baseline gap-1 sm:gap-1.5">
              <h1 className="font-storybook shrink-0 whitespace-nowrap text-[14.5px] font-semibold tracking-wide text-[#3D2F26] sm:text-[15px]">
                SnackSnake
              </h1>
              <span className="font-storybook shrink-0 whitespace-nowrap text-[11px] font-medium text-[#6C6156]">
                情绪贪吃蛇
              </span>
              {store.snakeName && (
                <span className="min-w-0 truncate text-[10.5px] text-[#8C7A68]">· {store.snakeName}</span>
              )}
            </div>
            <p className="truncate text-[9.5px] text-[#7D6C5D]">
              喂它一颗今日情绪，蜕下一段温柔时光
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
                  ? 'bg-[#EEF5F3] text-[#2A4D50] ring-1 ring-[#4F7E7B]/50 ring-inset hover:bg-[#E0EFEA]'
                  : 'bg-[#F7ECDA] text-[#5A4635] ring-1 ring-[#B68D65]/65 ring-inset hover:bg-[#F3EDE2]'
              }`}
            >
              {preferredCommercialStage.premiumScrollUnlocked ? '精装画卷 ✓' : '精装画卷 · ¥9.9'}
            </button>
            <button
              type="button"
              onClick={() => setDemoMenuOpen((open) => !open)}
              aria-expanded={demoMenuOpen}
              className="paper-tag-btn inline-flex min-h-[30px] items-center gap-0.5 whitespace-nowrap bg-[#F8EFE0]/95 px-2 py-0.5 text-[10.5px] text-[#5C4E41] transition hover:border-[#3D2F26] hover:text-[#2F2923] sm:gap-1 sm:px-2.5 sm:text-[11px]"
            >
              <span>体验工具</span>
              <span className="text-[9px]">{demoMenuOpen ? '▲' : '▼'}</span>
            </button>

            {demoMenuOpen && (
              <div
                className="parchment-note absolute top-full right-0 z-30 mt-1.5 w-52 p-2.5 text-xs shadow-lg"
                role="menu"
              >
                <p className="border-b border-[#3D2F26]/15 pb-1.5 text-[10px] text-[#6C6156]">
                  当前引擎：
                  {health
                    ? health.aiMode === 'siliconflow'
                      ? 'SiliconFlow 云端直连'
                      : '本地温和回退（无 Key）'
                    : '本地离线'}
                </p>
                <div className="mt-1.5 flex flex-col gap-1">
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setLatestReply(null);
                      store.loadSyntheticDemoPack();
                      setDemoMenuOpen(false);
                    }}
                    className="rounded-xl px-2.5 py-2 text-left text-xs text-[#2F2923] hover:bg-[#F3EDE2]"
                  >
                    载入 7 天合成体验包
                    <span className="block text-[10px] text-[#6C6156]">带【合成示例】标记</span>
                  </button>
                  {store.activeStageEntryCount > 0 && (
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        store.triggerDemoMoltNow();
                        setDemoMenuOpen(false);
                      }}
                      className="rounded-xl px-2.5 py-2 text-left text-xs text-[#2F2923] hover:bg-[#F3EDE2]"
                    >
                      立即体验阶段蜕皮
                    </button>
                  )}
                </div>
              </div>
            )}
          </div>
        </header>

        {errorBanner && (
          <div
            className="w-full shrink-0 rounded-2xl border border-[#8F382E]/50 bg-[#FAF5EB] px-3.5 py-2 text-xs text-[#8F382E]"
            role="alert"
          >
            {errorBanner}
          </div>
        )}

        {/* Scrollable Stage & Reply Region — shrink-to-fit so tall phones never show a 250px void above RecordDock */}
        <main className="min-h-0 flex-initial overflow-y-auto pr-0.5 pb-0.5">
          <WorldStage
            scene={previewScene ?? store.currentScene}
            isScenePreview={previewScene !== null}
            greenhouseUnlocked={greenhouseUnlocked}
            onOpenScenePaywall={() => setScenePaywallOpen(true)}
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
          <RecordDock
            aiMode={health?.aiMode ?? 'fallback'}
            silentMode={store.silentMode}
            isSubmitting={isResponding}
            composerOpen={composerOpen}
            voiceStartNonce={voiceStartNonce}
            onComposerOpenChange={setComposerOpen}
            onRecordingChange={setIsRecording}
            onToggleSilentMode={store.toggleSilentMode}
            onSubmitThought={handleSubmitThought}
          />
        </div>

        <footer className="shrink-0 pb-0.5 text-center text-[10px] text-[#6C6156]">
          非医疗情绪记录与陪伴 · 数据仅存本机 · 纪念册内永久免费导出
        </footer>
      </div>

      {breathworkOpen && !latestReply?.isCrisis && (
        <Suspense fallback={null}>
          <BreathworkModal
            snakeName={store.snakeName}
            activeSnakeFruit={store.activeSnakeFruit}
            silentMode={store.silentMode}
            onRecordCalmEntry={(payload) => {
              const created = store.recordEntry({
                source: 'text',
                ...payload,
                reply: store.silentMode ? '' : payload.reply,
              });
              pendingBreathworkReply.current = {
                entryId: created.id,
                fruitType: created.fruitType,
                reply: created.reply,
                isCrisis: false,
                mode: 'fallback',
              };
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
        {!store.onboardingDone && (
          <OnboardingModal
            initialName={store.snakeName}
            onSaveName={store.setSnakeName}
            onSubmitFirstText={async (text) => {
              await handleSubmitThought({ text, source: 'text' });
            }}
            onStartVoiceFirst={() => {
              store.completeOnboarding();
              setComposerOpen(false);
              setVoiceStartNonce((n) => n + 1);
            }}
            onSkipAll={store.completeOnboarding}
          />
        )}
      </AnimatePresence>

      {/* Keepsake Album & Date Timeline Drawer */}
      <AnimatePresence>
        {albumOpen && (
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
        <div role="status" className="fixed inset-x-0 bottom-6 z-50 mx-auto w-fit rounded-lg bg-[#FAF5EB] px-4 py-2 text-sm text-[#6B5646]">
          分享卡加载中…
        </div>
      }>
        <AnimatePresence>
          {exporterStage && exporterState && (
            <ShareCardExporter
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
        {paywallStage && (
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
        {scenePaywallOpen && !latestReply?.isCrisis && (
          <ScenePaywallModal payMode={health?.payMode ?? 'offline'} onClose={() => setScenePaywallOpen(false)} />
        )}
      </AnimatePresence>

      <AnimatePresence>
        {shopOpen && !latestReply?.isCrisis && (
          <YardShopModal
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
        {arcadeOpen && (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-[#2F2923]/55 p-3 backdrop-blur-xs"
            role="dialog"
            aria-modal="true"
            aria-label="Nokia 6230 复古落地游戏机"
          >
            <NokiaSnakeCabinet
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
