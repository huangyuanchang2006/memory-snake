import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import type {
  CrisisResource,
  EmotionFruitType,
  JournalEntry,
  MoltStage,
  SceneId,
} from '../types/domain';
import { FRUIT_META } from '../game/palettes';
import { SCENE_META } from '../lib/scenes';
import { rainAudio } from '../lib/rainAudio';
import { canAdjustLamp, previewHints } from '../lib/greenhousePreview';
import { GreenhouseBackdrop } from './GreenhouseBackdrop';
import { FRUIT_ORDER, MOLT_THRESHOLD } from '../lib/molt';
import {
  GARDEN_CROPS,
  GREENHOUSE_SLOT_ANCHORS,
  GARDEN_SLOT_ANCHORS,
  SHOP_ITEMS,
  type GardenState,
  type HarvestResult,
  type ShopItemId,
  getSlotGrowthStage,
} from '../lib/garden';
import { PET_CHAINS, PHASE_MS, resolveSnakeMotionState, type PetChain } from '../lib/petMotion';
import { useYardWalk } from './useYardWalk';
import type { YardSpotId } from '../lib/yardPath';
import type { ExporterTab } from './ShareCardExporter';
import { DewLeafIcon, GardenCropArt, ShopItemArt, playHarvestChime } from './GardenArt';
import { FruitIcon, SnakeCharacter, type SnakePosture } from './SnakeIllustration';

export interface ActiveReplyState {
  entryId: string;
  fruitType: EmotionFruitType;
  reply: string;
  isCrisis: boolean;
  crisisResources?: CrisisResource[];
  mode: 'crisis_guard' | 'siliconflow' | 'fallback';
}

interface WorldStageProps {
  demo?: boolean;
  scene: SceneId;
  isScenePreview: boolean;
  greenhouseUnlocked: boolean;
  snakeName: string;
  activeSnakeFruit: EmotionFruitType;
  activeStageIndex: number;
  activeStageEntryCount: number;
  silentMode: boolean;
  isResponding: boolean;
  isRecording: boolean;
  isComposing?: boolean;
  feedNonce?: number;
  latestReply: ActiveReplyState | null;
  latestEntry: JournalEntry | null;
  latestMoltNotice: MoltStage | null;
  onSceneChange: (scene: SceneId) => void;
  onTapSnake: () => void;
  onOpenAlbum: () => void;
  onOpenExporter: (stage: MoltStage, tab: ExporterTab) => void;
  onOpenPaywall: (stage: MoltStage) => void;
  onOpenArcade: () => void;
  onOpenBreathwork: () => void;
  onChangeReplyFruit: (entryId: string, fruitType: EmotionFruitType) => void;
  onDismissReply: () => void;
  onDismissMoltNotice: () => void;
  onSaveSnakeName: (name: string) => void;
  garden: GardenState;
  placedDurables: ShopItemId[];
  companionToast: string | null;
  onHarvestCrop: (slotId: string) => Promise<HarvestResult | null>;
  onOpenShop: () => void;
}

const motionQuery = '(prefers-reduced-motion: reduce)';
function prefersReducedMotion() {
  return typeof window !== 'undefined' && !!window.matchMedia?.(motionQuery).matches;
}
function subscribeMotionPreference(notify: () => void) {
  const query = window.matchMedia?.(motionQuery);
  if (!query) return () => {};
  if (query.addEventListener) {
    query.addEventListener('change', notify);
    return () => query.removeEventListener('change', notify);
  }
  query.addListener(notify);
  return () => query.removeListener(notify);
}

function WoodDoorIcon() {
  return (
    <svg viewBox="0 0 20 20" className="h-3.5 w-3.5 shrink-0" fill="none" aria-hidden="true">
      <circle cx="10" cy="10.5" r="6.5" fill="#D8A66E" stroke="#6E5D4F" strokeOpacity="0.55" strokeWidth="1.1" />
      <path d="M10 4.2v12.6M7.2 5v11M12.8 5v11" stroke="#8C6545" strokeWidth="0.9" opacity="0.7" />
      <circle cx="13.2" cy="10.5" r="1.1" fill="#3D2F26" />
      <path d="M3 17h14" stroke="#6E5D4F" strokeOpacity="0.55" strokeWidth="1.1" strokeLinecap="round" />
    </svg>
  );
}

function LeafWindowIcon() {
  return (
    <svg viewBox="0 0 20 20" className="h-3.5 w-3.5 shrink-0" fill="none" aria-hidden="true">
      <path
        d="M15.5 4.5C10.5 4.5 6 7.5 5 14.5c4.5-.5 9-3.2 10.5-10Z"
        fill="#9EB88C"
        stroke="#6E5D4F" strokeOpacity="0.55"
        strokeWidth="1.1"
        strokeLinejoin="round"
      />
      <path d="M4.5 15.5c2.2-2.2 4.8-4.5 8-6.5" stroke="#6E5D4F" strokeOpacity="0.55" strokeWidth="1.1" strokeLinecap="round" />
    </svg>
  );
}

function GreenhouseIcon() {
  return (
    <svg viewBox="0 0 20 20" className="h-3.5 w-3.5 shrink-0" aria-hidden="true">
      <path d="M3 17V8l7-5 7 5v9Z" fill="#a9b6ab" stroke="#6E5D4F" strokeOpacity="0.55" strokeWidth="1.1" strokeLinejoin="round" />
      <path d="M3 9h14M10 3v14" fill="none" stroke="#6E5D4F" strokeOpacity="0.55" strokeWidth="1.1" />
    </svg>
  );
}

const greenhouseSpots = {
  rug: { label: '地毯', hotspot: 'bottom-[15%] left-[29%] h-[15%] w-[43%]', anchor: 'bottom-[18%] left-[50%]' },
  chair: { label: '藤椅', hotspot: 'top-[52%] left-[15%] h-[19%] w-[22%]', anchor: 'bottom-[34%] left-[27%]' },
  shelf: { label: '花架', hotspot: 'top-[56%] left-[56%] h-[12%] w-[36%]', anchor: 'bottom-[39%] left-[70%]' },
};

function ClothBookIcon() {
  return (
    <svg viewBox="0 0 22 22" className="h-4 w-4 shrink-0" fill="none" aria-hidden="true">
      <path
        d="M5 4.5h9.5a2 2 0 0 1 2 2v11H6.5a1.5 1.5 0 0 0-1.5 1.5V4.5Z"
        fill="#D97A6C"
        stroke="#6E5D4F" strokeOpacity="0.55"
        strokeWidth="1.1"
        strokeLinejoin="round"
      />
      <path
        d="M5 17.5A1.5 1.5 0 0 1 6.5 16h10v2.5h-10A1.5 1.5 0 0 1 5 17.5Z"
        fill="#FAF5EB"
        stroke="#6E5D4F" strokeOpacity="0.55"
        strokeWidth="1.1"
      />
      <path d="M8 8.2h5.5M8 11h4" stroke="#FAF5EB" strokeWidth="1.3" strokeLinecap="round" />
    </svg>
  );
}

export function WorldStage({
  demo = false,
  scene,
  isScenePreview,
  greenhouseUnlocked,
  snakeName,
  activeSnakeFruit,
  activeStageIndex,
  activeStageEntryCount,
  silentMode,
  isResponding,
  isRecording,
  isComposing = false,
  feedNonce = 0,
  latestReply,
  latestEntry,
  latestMoltNotice,
  onSceneChange,
  onTapSnake,
  onOpenAlbum,
  onOpenExporter,
  onOpenArcade,
  onOpenBreathwork,
  onChangeReplyFruit,
  onDismissReply,
  onDismissMoltNotice,
  onSaveSnakeName,
  garden,
  placedDurables,
  companionToast,
  onHarvestCrop,
  onOpenShop,
}: WorldStageProps) {
  const [fruitPickerOpen, setFruitPickerOpen] = useState(false);
  const [namingInline, setNamingInline] = useState(false);
  const [nameInput, setNameInput] = useState(snakeName);
  const [loftSpot, setLoftSpot] = useState<'rug' | 'loft' | 'terrace'>('rug');
  const [greenhouseSpot, setGreenhouseSpot] = useState<keyof typeof greenhouseSpots>('rug');
  const [dim, setDim] = useState(false);
  const [trialUsed, setTrialUsed] = useState(() => {
    if (demo) return false;
    try { return sessionStorage.getItem('greenhouse-lamp-trial') === 'used'; }
    catch { return false; }
  });
  const [hint, setHint] = useState<{ message: string; x: number; y: number } | null>(null);
  const rain = useSyncExternalStore(rainAudio.subscribe, rainAudio.getSnapshot, () => 'off' as const);
  useEffect(() => {
    setHint(null);
    return rainAudio.stop;
  }, [scene, silentMode]);
  useEffect(() => {
    if (!hint) return;
    const timer = window.setTimeout(() => setHint(null), 3600);
    return () => window.clearTimeout(timer);
  }, [hint]);

  function showHint(message: string, x: number, y: number) {
    setHint({ message, x: Math.max(30, Math.min(70, x)), y });
  }
  function toggleRain() {
    if (rain !== 'off') return rainAudio.stop();
    const started = isScenePreview
      ? rainAudio.startPreview(12000, () => showHint(previewHints.rain, 34, 26))
      : rainAudio.start();
    if (!started) showHint('当前设备暂时无法播放落雨声。', 34, 26);
  }

  const reducedMotion = useSyncExternalStore(subscribeMotionPreference, prefersReducedMotion, () => true);
  const crisis = !!latestReply?.isCrisis;
  const blocked = crisis || isComposing || isRecording || isResponding;
  const [chain, setChain] = useState<{ kind: PetChain; step: number } | null>(null);
  const replyId = latestReply?.entryId;
  const previous = useRef({ feedNonce, replyId });
  useEffect(() => {
    const last = previous.current;
    previous.current = { feedNonce, replyId };
    if (blocked) setChain(null);
    else if (replyId && last.replyId !== replyId) setChain({ kind: 'reply', step: 0 });
    else if (last.feedNonce !== feedNonce) setChain({ kind: 'feed', step: 0 });
  }, [feedNonce, replyId, blocked]);
  useEffect(() => { setChain(null); }, [scene]);
  useEffect(() => {
    if (!chain) return;
    const phases = PET_CHAINS[chain.kind];
    const timer = window.setTimeout(() => {
      setChain(chain.step + 1 < phases.length ? { ...chain, step: chain.step + 1 } : null);
    }, PHASE_MS[phases[chain.step]]);
    return () => window.clearTimeout(timer);
  }, [chain]);
  const walk = useYardWalk(scene === 'yard', blocked || !!chain, silentMode || reducedMotion);
  const yardSpot = walk.target;
  function moveTo(spot: YardSpotId) {
    if (blocked || dragPanRef.current.moved) return;
    setChain(null);
    walk.walk(spot);
  }
  const pet = resolveSnakeMotionState({
    isCrisis: crisis, isComposing, isRecording, isResponding, silentMode, reducedMotion,
    isWalking: walk.phase === 'walking', isSettling: walk.phase === 'settling',
    hasMoltNotice: !!latestMoltNotice, activeChain: chain?.kind ?? 'none', chainStepIndex: chain?.step ?? 0,
  });
  const characterMotion = {
    motionPhase: pet.phase, reducedMotion: !pet.allowDecorativeMotion, bubbleText: pet.bubbleText,
  };
  const [yardPanHintVisible, setYardPanHintVisible] = useState(true);
  const [floatingPops, setFloatingPops] = useState<
    Array<{ id: string; xPct: number; yPct: number; reward: number; isRare: boolean }>
  >([]);
  const [leafPulse, setLeafPulse] = useState(0);
  const [nudgeSlotId, setNudgeSlotId] = useState<string | null>(null);
  const [gardenNowMs, setGardenNowMs] = useState(() => Date.now());

  useEffect(() => {
    if (scene === 'attic') return;
    setGardenNowMs(Date.now());
    const timer = window.setInterval(() => setGardenNowMs(Date.now()), 30_000);
    return () => window.clearInterval(timer);
  }, [scene]);
  const yardScrollerRef = useRef<HTMLDivElement | null>(null);
  const dragPanRef = useRef<{ active: boolean; startX: number; startScrollLeft: number; moved: boolean }>({
    active: false,
    startX: 0,
    startScrollLeft: 0,
    moved: false,
  });
  const replyCardRef = useRef<HTMLDivElement | null>(null);
  const fruitPickerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (scene !== 'attic' || isRecording || isResponding || isComposing || latestReply) {
      setLoftSpot('rug');
    }
    if (scene !== 'greenhouse' || isScenePreview || isRecording || isResponding || isComposing || latestReply) {
      setGreenhouseSpot('rug');
    }
  }, [scene, isScenePreview, isRecording, isResponding, isComposing, latestReply]);

  useEffect(() => {
    if (scene !== 'yard') return;
    const el = yardScrollerRef.current;
    if (!el) return;
    // Center the 200%-wide Hobbiton exterior panorama on the round door & stone courtyard
    const frame = window.requestAnimationFrame(() => {
      el.scrollLeft = Math.max(0, (el.scrollWidth - el.clientWidth) / 2);
    });
    return () => window.cancelAnimationFrame(frame);
  }, [scene]);

  useEffect(() => {
    if (latestReply) {
      window.setTimeout(() => {
        replyCardRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
      }, 60);
    }
  }, [latestReply]);

  useEffect(() => {
    if (fruitPickerOpen) {
      window.setTimeout(() => {
        fruitPickerRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
      }, 40);
    }
  }, [fruitPickerOpen]);

  const displayedFruit = latestEntry?.fruitType ?? latestReply?.fruitType ?? activeSnakeFruit;

  const posture: SnakePosture = latestMoltNotice
    ? 'molting'
    : isRecording || isResponding || isComposing
      ? 'listening'
      : latestReply
        ? 'catching'
        : 'idle';

  const yardDurables = SHOP_ITEMS.filter(
    (item) => item.anchor?.scene === 'yard' && placedDurables.includes(item.id),
  );
  const atticDurables = SHOP_ITEMS.filter(
    (item) => item.anchor?.scene === 'attic' && placedDurables.includes(item.id),
  );

  const handleHarvestSlot = async (slotId: string, xPct: number, yPct: number) => {
    if (scene === 'yard' && dragPanRef.current.moved) return;
    const result = await onHarvestCrop(slotId);
    if (!result) return;

    if (!silentMode) playHarvestChime(result.rarity === 'rare');
    setLeafPulse((n) => n + 1);
    const popId = `${slotId}-${Date.now()}`;
    setFloatingPops((prev) => [
      ...prev,
      { id: popId, xPct, yPct, reward: result.reward, isRare: result.rarity === 'rare' },
    ]);
    window.setTimeout(() => {
      setFloatingPops((prev) => prev.filter((item) => item.id !== popId));
    }, 850);
  };

  const harvestPops = (
    <AnimatePresence>
      {floatingPops.map((pop) => (
        <motion.div
          key={pop.id}
          initial={{ opacity: 0.95, y: 0, scale: 0.9 }}
          animate={{ opacity: 0, y: -28, scale: 1.12 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.75, ease: 'easeOut' }}
          style={{ left: `${pop.xPct}%`, top: `${pop.yPct}%` }}
          className={`pointer-events-none absolute z-30 -translate-x-1/2 -translate-y-1/2 rounded-full border px-1.5 py-0.5 text-[11px] font-semibold shadow-2xs ${
            pop.isRare
              ? 'border-[#D4A56A] bg-[#FFF5D9]/95 text-[#6D4822]'
              : 'border-soft bg-elevated/95 text-ink'
          }`}
          aria-hidden="true"
        >
          +{pop.reward} 露叶
        </motion.div>
      ))}
    </AnimatePresence>
  );

  const commitInlineName = () => {
    const trimmed = nameInput.trim();
    if (trimmed) {
      onSaveSnakeName(trimmed);
    }
    setNamingInline(false);
  };

  const dockExpanded = isComposing || isRecording;
  const isSnakeOnLoft = scene === 'attic' && loftSpot === 'loft' && posture === 'idle';
  const isSnakeOnTerrace = scene === 'attic' && loftSpot === 'terrace' && posture === 'idle';
  const isWarmDuskMood = scene !== 'yard' && (isRecording || isResponding || Boolean(latestReply));
  const activeGreenhouseSpot = posture === 'idle' && !isScenePreview ? greenhouseSpot : 'rug';

  return (
    <div className="flex w-full flex-col gap-2.5">
      {/* Main 3:4 Hand-Drawn Diorama Stage — fills mobile cleanly without void & scales unclipped on short desktops */}
      <section
        style={{
          width: dockExpanded
            ? 'min(100%, max(250px, calc(min(540px, 100dvh - 365px) * 0.75)))'
            : 'min(100%, max(250px, calc(min(620px, 100dvh - 172px) * 0.75)))',
        }}
        className="storybook-frame relative mx-auto aspect-[3/4] overflow-hidden transition-[width] duration-200 ease-out"
        aria-label={SCENE_META[scene].name}
      >
        <div className="relative h-full w-full overflow-hidden bg-elevated">
          {/* Scene Background + Scene-Bound Interactive Layer */}
          {scene === 'attic' ? (
            <AnimatePresence mode="wait">
              <motion.img
                key="attic"
                src={`${import.meta.env.BASE_URL}art/bg-attic-day.webp`}
                alt="手绘室内半地穴弧顶 Loft 洞屋底图"
                initial={{ opacity: 0.2 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0.2 }}
                transition={{ duration: 0.24, ease: 'easeOut' }}
                className="absolute inset-0 h-full w-full select-none object-cover"
                draggable={false}
              />
            </AnimatePresence>
          ) : scene === 'greenhouse' ? (
            <>
              <GreenhouseBackdrop dim={dim} />
              <button className="paper-tag-btn absolute bg-elevated/95 right-3 top-[16%] z-20 px-2 py-1 text-xs"
                aria-pressed={rain !== 'off'} disabled={silentMode || crisis} onClick={toggleRain}>
                {silentMode ? '静默中 · 雨声已关' : rain !== 'off' ? '关闭落雨声' : isScenePreview ? '试听落雨声（12s）' : '开启伴雨声'}
              </button>
              <button onClick={() => {
                if (!canAdjustLamp(isScenePreview, trialUsed)) return showHint(previewHints.lamp, 86, 80);
                if (isScenePreview) {
                  setTrialUsed(true);
                  try { if (!demo) sessionStorage.setItem('greenhouse-lamp-trial', 'used'); }
                  catch { /* The in-memory limit still applies if storage is unavailable. */ }
                }
                setDim(value => !value);
              }} aria-label={`落地风灯 · ${dim ? '柔暗夜灯' : '明亮暖灯'}`} aria-pressed={dim}
                className="paper-tag-btn absolute bg-elevated/95 bottom-[4%] right-2 z-20 min-h-9 px-2 text-xs">
                {dim ? '柔暗夜灯' : '明亮暖灯'}
              </button>
              {GREENHOUSE_SLOT_ANCHORS.map(anchor => {
                const slot = garden.slots.find(s => s.slotId === anchor.id);
                if (!slot) return null;
                const stage = getSlotGrowthStage(slot, gardenNowMs);
                const name = GARDEN_CROPS[slot.cropType][slot.rarity === 'rare' ? 'rareName' : 'name'];
                return <button key={anchor.id} aria-label={`${name} · ${stage === 'ripe' ? '可采收' : '生长中'}`}
                  className="absolute z-[15] min-w-7 -translate-x-1/2 -translate-y-full rounded focus-visible:ring-2 focus-visible:ring-amber-100"
                  style={{ left: `${anchor.xPct}%`, top: `${anchor.yPct}%`, width: `${anchor.sizePct}%` }}
                  onClick={() => {
                    if (isScenePreview || !greenhouseUnlocked) return showHint(previewHints.pot, anchor.xPct, anchor.yPct - 12);
                    if (stage !== 'ripe') return showHint(`${name}正在慢慢长大。`, anchor.xPct, anchor.yPct - 12);
                    handleHarvestSlot(anchor.id, anchor.xPct, anchor.yPct);
                  }}>
                  <GardenCropArt cropType={slot.cropType} stage={stage} rarity={slot.rarity} />
                </button>;
              })}
              {greenhouseUnlocked && SHOP_ITEMS.map(item =>
                item.anchor?.scene === 'greenhouse' && placedDurables.includes(item.id) &&
                <div key={item.id} aria-label={item.name} className="pointer-events-none absolute z-10 w-[10%] -translate-x-1/2 -translate-y-1/2"
                  style={{ left: `${item.anchor.xPct}%`, top: `${item.anchor.yPct}%` }}>
                  <ShopItemArt itemId={item.id} className="w-full" />
                </div>)}
              {harvestPops}
              {hint && <p role="status" className="parchment-note pointer-events-none absolute z-30 w-[56%] -translate-x-1/2 -translate-y-full px-2 py-1 text-center text-xs"
                style={{ left: `clamp(29%, ${hint.x}%, 71%)`, top: `${hint.y}%` }}>{hint.message}</p>}
            </>
          ) : (
            /* Wide 3:2 Hobbiton Exterior Panorama — single-finger touch / mouse drag horizontal panning */
            <div
              ref={yardScrollerRef}
              onScroll={() => {
                if (yardPanHintVisible) setYardPanHintVisible(false);
              }}
              onPointerDown={(e) => {
                dragPanRef.current.moved = false;
                if (e.pointerType !== 'mouse' || e.button !== 0) return;
                const el = yardScrollerRef.current;
                if (!el) return;
                dragPanRef.current = {
                  active: true,
                  startX: e.clientX,
                  startScrollLeft: el.scrollLeft,
                  moved: false,
                };
              }}
              onPointerMove={(e) => {
                if (!dragPanRef.current.active) return;
                const el = yardScrollerRef.current;
                if (!el) return;
                const dx = e.clientX - dragPanRef.current.startX;
                if (Math.abs(dx) > 6) dragPanRef.current.moved = true;
                el.scrollLeft = dragPanRef.current.startScrollLeft - dx;
              }}
              onPointerUp={() => {
                dragPanRef.current.active = false;
              }}
              onPointerLeave={() => {
                dragPanRef.current.active = false;
              }}
              className="absolute inset-0 h-full w-full cursor-grab overflow-x-auto overflow-y-hidden touch-pan-x active:cursor-grabbing [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
              aria-label="可左右滑动浏览的室外霍比屯苹果树小院全景"
            >
              <div className="relative h-full w-[200%] select-none">
                <motion.img
                  key="yard"
                  src={`${import.meta.env.BASE_URL}art/bg-yard-hill.webp`}
                  alt="手绘室外霍比屯半地穴圆门山丘与苹果树小院全景"
                  initial={{ opacity: 0.2 }}
                  animate={{ opacity: 1 }}
                  transition={{ duration: 0.24, ease: 'easeOut' }}
                  className="relative z-0 h-full w-full select-none object-cover"
                  draggable={false}
                />

                {/* Perspective-locked multi-stage garden crops aligned 1:1 to tilled soil ridges */}
                {GARDEN_SLOT_ANCHORS.map((anchor) => {
                  const slot = garden.slots.find((item) => item.slotId === anchor.id);
                  if (!slot) return null;
                  const stage = getSlotGrowthStage(slot, gardenNowMs);
                  const isReady = stage === 'ripe';
                  const meta = GARDEN_CROPS[slot.cropType];
                  const stageLabel =
                    stage === 'ripe'
                      ? slot.rarity === 'rare'
                        ? meta.rareName
                        : meta.name
                      : stage === 'unripe'
                        ? `青涩的${meta.name}（快熟了）`
                        : stage === 'budding'
                          ? `正在开花的${meta.name}`
                          : `正在休养的${meta.name}`;
                  const isNudged = nudgeSlotId === anchor.id;

                  return (
                    <div
                      key={anchor.id}
                      style={{
                        left: `${anchor.xPct}%`,
                        top: `${anchor.yPct}%`,
                        width: `${anchor.sizePct}%`,
                        zIndex: Math.round(anchor.yPct) - 48,
                        transform: 'translate(-50%, -100%)',
                      }}
                      className="absolute min-w-[44px]"
                    >
                      <motion.button
                        type="button"
                        initial={false}
                        animate={
                          isNudged
                            ? {
                                opacity: 1,
                                scale: 1,
                                rotate: [0, -7, 6, 0],
                              }
                            : { opacity: 1, scale: 1, rotate: 0 }
                        }
                        whileHover={isReady ? { scale: 1.1 } : { scale: 1.04 }}
                        whileTap={{ scale: 0.98 }}
                        transition={{ duration: isNudged ? 0.36 : 0.22 }}
                        onClick={() => {
                          if (dragPanRef.current.moved) return;
                          if (isReady) {
                            handleHarvestSlot(anchor.id, anchor.xPct, anchor.yPct);
                          } else {
                            setNudgeSlotId(anchor.id);
                            window.setTimeout(() => {
                              setNudgeSlotId((curr) => (curr === anchor.id ? null : curr));
                            }, 380);
                          }
                        }}
                        className={`group flex min-h-[44px] w-full origin-bottom items-end justify-center rounded-full transition focus:outline-none focus-visible:ring-2 focus-visible:ring-focus ${
                          isReady ? 'cursor-pointer' : 'cursor-default'
                        } ${
                          isReady && slot.rarity === 'rare'
                            ? 'drop-shadow-[0_0_6px_rgba(243,210,122,0.88)]'
                            : ''
                        }`}
                        aria-label={isReady ? `采收${stageLabel}` : stageLabel}
                        title={isReady ? `点击采收${stageLabel}` : stageLabel}
                      >
                        <GardenCropArt
                          cropType={slot.cropType}
                          stage={stage}
                          rarity={slot.rarity}
                          className="block h-auto w-full"
                        />
                      </motion.button>
                    </div>
                  );
                })}

                {/* Floating +1 / +3 dew leaf harvest feedback */}
                {harvestPops}

                {/* Placed permanent yard decor anchors */}
                {yardDurables.map((item) =>
                  item.anchor ? (
                    <div
                      key={item.id}
                      style={{ left: `${item.anchor.xPct}%`, top: `${item.anchor.yPct}%` }}
                      className="pointer-events-none absolute z-[13] -translate-x-1/2 -translate-y-1/2"
                      aria-label={`已摆放：${item.name}`}
                    >
                      <ShopItemArt itemId={item.id} className="h-11 w-11 drop-shadow-[0_2px_2px_rgba(61,47,38,0.22)]" />
                    </div>
                  ) : null,
                )}

                {/* Exterior Hobbiton Round Wooden Door (x=43.5..56%, y=38.5..56%) -> Step back into attic */}
                <button
                  type="button"
                  onClick={() => {
                    if (scene === 'yard' && dragPanRef.current.moved) return;
                    onSceneChange('attic');
                  }}
                  className="group absolute top-[38.5%] left-[43.5%] z-10 h-[17.5%] w-[12.5%] min-h-[44px] min-w-[44px] cursor-pointer rounded-full transition hover:bg-elevated/14 focus:outline-none focus-visible:ring-2 focus-visible:ring-focus"
                  aria-label="推开山丘圆木门回到室内洞屋"
                >
                  <span className="pointer-events-none absolute -bottom-2 left-1/2 -translate-x-1/2 rounded-md border border-soft bg-[#FAF2E4]/95 px-2 py-0.5 text-[10px] font-medium whitespace-nowrap text-ink opacity-0 shadow-2xs transition group-hover:opacity-100 group-focus-visible:opacity-100">
                    推门回洞屋
                  </span>
                </button>

                {/* Courtyard Wooden Bench (x=60..69.5%, y=48..57%) -> Invite snake to sit by the bench */}
                <button
                  type="button"
                  onClick={() => {
                    if (scene === 'yard' && dragPanRef.current.moved) return;
                    moveTo(yardSpot === 'bench' ? 'courtyard' : 'bench');
                  }}
                  className="group absolute top-[48%] left-[60%] z-10 h-[9.5%] w-[9.5%] min-h-[36px] min-w-[36px] cursor-pointer rounded-2xl transition hover:bg-elevated/12 focus:outline-none focus-visible:ring-2 focus-visible:ring-focus"
                  aria-label={yardSpot === 'bench' ? '唤小蛇回到圆门前石板地' : '让小蛇去木长椅旁晒太阳'}
                >
                  <span className="pointer-events-none absolute -bottom-2 left-1/2 -translate-x-1/2 rounded-md border border-soft bg-elevated/94 px-1.5 py-0.5 text-[10px] whitespace-nowrap text-[#523B26] opacity-0 transition group-hover:opacity-100 group-focus-visible:opacity-100">
                    {yardSpot === 'bench' ? '回石板小院' : '去长椅晒太阳'}
                  </span>
                </button>

                {/* Arched Stone Bridge over Stream (x=70..92%, y=69..87%) -> Invite snake near the bridge */}
                <button
                  type="button"
                  onClick={() => {
                    if (scene === 'yard' && dragPanRef.current.moved) return;
                    moveTo(yardSpot === 'bridge' ? 'courtyard' : 'bridge');
                  }}
                  className="group absolute top-[69%] left-[70%] z-10 h-[18%] w-[22%] min-h-[44px] min-w-[44px] cursor-pointer rounded-2xl transition hover:bg-elevated/12 focus:outline-none focus-visible:ring-2 focus-visible:ring-focus"
                  aria-label={yardSpot === 'bridge' ? '唤小蛇回到圆门前石板地' : '让小蛇去小溪石拱桥边听水声'}
                >
                  <span className="pointer-events-none absolute -top-2 left-1/2 -translate-x-1/2 rounded-md border border-soft bg-elevated/94 px-1.5 py-0.5 text-[10px] whitespace-nowrap text-[#523B26] opacity-0 transition group-hover:opacity-100 group-focus-visible:opacity-100">
                    {yardSpot === 'bridge' ? '回石板小院' : '去石桥听水声'}
                  </span>
                </button>

                <button type="button" aria-label="让小蛇回到门前石板地"
                  onClick={() => moveTo('courtyard')}
                  className="absolute left-[40%] top-[58%] z-10 h-[8%] w-[16%] rounded-full focus-visible:ring-2 focus-visible:ring-focus" />
                {/* Trace the painted gate and front bridge stones in the panorama's own coordinates. */}
                <svg viewBox="0 0 750 500" preserveAspectRatio="none" aria-hidden="true"
                  className="pointer-events-none absolute inset-0 z-[22] h-full w-full">
                  <defs><clipPath id="yard-front-stones">
                    <path d="M521 399Q533 379 564 369Q606 353 639 361Q683 360 725 384L750 395V408Q715 401 687 389Q625 367 580 388L539 422Z"/>
                    <path d="M323 337L331 334L334 343L378 329L379 322L387 319L391 326L391 380L382 383L380 369L338 384L323 389Z"/>
                    <path d="M280 346l6 -7 1 5 8 -5 3 6 14 -6 2 6 6 -3v20h-40Z"/>
                  </clipPath></defs>
                  <image href={`${import.meta.env.BASE_URL}art/bg-yard-hill.webp`} width="750" height="500"
                    preserveAspectRatio="none" clipPath="url(#yard-front-stones)" />
                </svg>
                <div className="pointer-events-none absolute -translate-x-1/2 origin-bottom"
                  style={{ left: `${walk.position.xPct}%`, bottom: `${walk.position.bottomPct}%`,
                    scale: String(walk.position.scale), zIndex: walk.position.zLayer === 'bridge' ? 19 : 20 }}>
                  <div className="relative flex justify-center">
                    <AnimatePresence>
                      {latestReply && !latestReply.isCrisis && (
                        <motion.div
                          key={`yard-drop-${latestReply.entryId}-${displayedFruit}`}
                          initial={pet.allowDecorativeMotion ? { y: -22, opacity: 0, scale: 0.72 } : false}
                          animate={{ y: 0, opacity: 1, scale: 1 }}
                          exit={{ opacity: 0, scale: 0.8 }}
                          transition={{ type: 'spring', stiffness: 260, damping: 20 }}
                          className="pointer-events-none absolute bottom-[6%] left-[74%] z-30 h-9 w-9 sm:h-10 sm:w-10"
                          aria-hidden="true"
                        >
                          <FruitIcon fruitType={displayedFruit} className="relative z-10 h-full w-full" />
                        </motion.div>
                      )}
                    </AnimatePresence>
                    <div className="pointer-events-auto">
                      <SnakeCharacter
                        fruitType={activeSnakeFruit}
                        posture={posture} {...characterMotion}
                        name={snakeName}
                        facing={walk.position.facing}
                        sizeClassName="w-[74px] sm:w-[86px]"
                        onClick={() => {
                          if (dragPanRef.current.moved) return;
                          onTapSnake();
                        }}
                      />
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}

          {(scene !== 'greenhouse' || (greenhouseUnlocked && !isScenePreview)) && !isRecording && !isResponding && !dockExpanded && !latestReply?.isCrisis && (
            <button
              type="button"
              onClick={onOpenBreathwork}
              aria-label="打开极简呼吸与正念练习"
              className={`paper-tag-btn absolute left-2.5 z-20 inline-flex min-h-9 items-center gap-1 bg-elevated/95 px-2 text-xs font-medium text-ink hover:bg-surface focus-visible:ring-2 focus-visible:ring-focus ${isScenePreview ? 'bottom-[5rem]' : 'bottom-2.5'}`}
            >
              <svg viewBox="0 0 20 20" fill="none" className="h-4 w-4" aria-hidden="true">
                <path
                  d="M3 8h10a2 2 0 1 0-2-2M2 11h14a1.5 1.5 0 1 1-1.5 1.5M5 14h5a1 1 0 1 1-1 1"
                  stroke="#4F7E7B"
                  strokeWidth="1.3"
                  strokeLinecap="round"
                />
              </svg>
              呼吸
            </button>
          )}

          {/* Quiet exterior Dew Leaf pouch & Hill Shop entry */}
          {scene === 'yard' && !dockExpanded && !isRecording && !isResponding && (
            <motion.button
              key={`leaf-pouch-${leafPulse}`}
              type="button"
              initial={leafPulse > 0 ? { scale: 1.08 } : false}
              animate={{ scale: 1 }}
              transition={{ duration: 0.18 }}
              onClick={onOpenShop}
              className="paper-tag-btn absolute right-2.5 bottom-3 z-20 inline-flex min-h-[34px] items-center gap-1.5 bg-elevated/92 px-2.5 py-1 text-[11.5px] font-medium text-ink shadow-2xs transition hover:border-focus hover:bg-elevated"
              aria-label={`打开山丘小铺，当前有 ${garden.dewLeaves} 片露叶`}
            >
              <DewLeafIcon className="h-3.5 w-3.5 shrink-0" />
              <span className="font-semibold tabular-nums">{garden.dewLeaves}</span>
              <span className="text-[#7D6C5D]">·</span>
              <span>小铺</span>
            </motion.button>
          )}

          {/* Quiet horizontal pan hint for exterior panorama (auto-fades on first scroll) */}
          {scene === 'yard' && yardPanHintVisible && !isRecording && !isResponding && (
            <div className="pointer-events-none absolute inset-x-0 bottom-[3.25rem] z-20 flex justify-center">
              <span className="rounded-full border border-soft bg-elevated/88 px-2.5 py-0.5 text-[10px] text-[#523B26] shadow-2xs">
                ← 左滑采山丘果叶 · 右滑去长椅与小溪 →
              </span>
            </div>
          )}

          {/* Gentle transient toast for rare harvests or feeding snacks (non-journal) */}
          <AnimatePresence>
            {companionToast && !latestReply && (
              <motion.div
                key={companionToast}
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -4 }}
                transition={{ duration: 0.22 }}
                className="pointer-events-none absolute inset-x-4 top-14 z-30 flex justify-center"
              >
                <div className="parchment-note max-w-[330px] bg-elevated/95 px-3 py-1.5 text-center text-[11.5px] leading-snug text-ink shadow-sm">
                  {companionToast}
                </div>
              </motion.div>
            )}
          </AnimatePresence>

          {/* Subtle CSS warm-dusk / rain-lamp atmosphere overlay during listening or reply */}
          <div
            aria-hidden="true"
            className={`pointer-events-none absolute inset-0 z-[5] transition-opacity duration-500 ${
              isWarmDuskMood ? 'opacity-100' : 'opacity-0'
            }`}
            style={{
              background:
                'radial-gradient(circle at 50% 42%, rgba(255, 224, 178, 0.08) 0%, rgba(92, 76, 62, 0.10) 100%)',
            }}
          />

          {/* Top-left Hand-Cut Timber Door / Window Scene Switcher */}
          <div className="absolute top-2 left-2 z-20">
            <div
              className="wood-plaque inline-flex items-center p-0.5"
              role="tablist"
              aria-label="切换场景"
            >
              {([['attic', WoodDoorIcon], ['yard', LeafWindowIcon], ['greenhouse', GreenhouseIcon]] as const).map(([id, Icon]) => {
                const locked = id === 'greenhouse' && !greenhouseUnlocked;
                return (
                  <button
                    key={id}
                    type="button"
                    role="tab"
                    aria-selected={scene === id}
                    aria-label={locked ? '温室（付费场景，可预览）' : undefined}
                    onClick={() => onSceneChange(id)}
                    className={`inline-flex items-center gap-0.5 rounded-full px-1.5 font-medium whitespace-nowrap transition ${dockExpanded ? 'min-h-7 text-[11px]' : 'min-h-[34px] text-xs'} ${
                      scene === id
                        ? 'bg-warm text-ink'
                        : 'text-[#625243] hover:text-ink'
                    }`}
                  >
                    <Icon />
                    <span>{SCENE_META[id].shortLabel}</span>
                    {locked && <span className="h-1 w-1 shrink-0 rounded-full bg-[#8F382E]" aria-hidden="true" />}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Top-right Clothbound Keepsake Book Badge (padded left to clear inset crimson spine) */}
          <button
            type="button"
            onClick={onOpenAlbum}
            className={`cloth-badge absolute top-2 right-2 z-20 inline-flex items-center font-medium whitespace-nowrap text-ink transition hover:-translate-y-0.5 focus-visible:ring-2 focus-visible:ring-focus ${
              dockExpanded ? 'min-h-[32px] gap-1 py-1 pr-2 pl-3 text-[11px]' : 'min-h-[38px] gap-1.5 py-1.5 pr-2.5 pl-3.5 text-xs'
            }`}
            aria-label={`打开蜕皮纪念册（第${activeStageIndex}阶 ${Math.min(activeStageEntryCount, MOLT_THRESHOLD)}/${MOLT_THRESHOLD}）`}
          >
            <ClothBookIcon />
            <span className="font-storybook">纪念册</span>
            {!dockExpanded && (
              <span className="hidden text-[10px] font-normal text-[#6C5846] min-[360px]:inline">
                {Math.min(activeStageEntryCount, MOLT_THRESHOLD)}/{MOLT_THRESHOLD}
              </span>
            )}
          </button>

          {/* Gentle inline naming chip in attic if user skipped naming */}
          {scene !== 'yard' && !isScenePreview && !snakeName && (
            <div className="absolute top-14 left-2.5 z-20">
              {namingInline ? (
                <div className="flex items-center gap-1 rounded-2xl border border-soft bg-elevated/96 px-2.5 py-1 shadow-xs">
                  <input
                    type="text"
                    value={nameInput}
                    maxLength={16}
                    onChange={(e) => setNameInput(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') commitInlineName();
                      if (e.key === 'Escape') setNamingInline(false);
                    }}
                    placeholder="起个名字"
                    className="w-22 bg-transparent text-xs text-ink outline-none"
                    autoFocus
                  />
                  <button
                    type="button"
                    onClick={commitInlineName}
                    className="rounded-lg bg-warm px-2 py-0.5 text-[10px] text-ink"
                  >
                    定下
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    setNameInput('');
                    setNamingInline(true);
                  }}
                  className="min-h-[32px] rounded-2xl border border-soft bg-elevated/90 px-2.5 py-0.5 text-[11px] text-muted hover:border-focus hover:text-ink"
                >
                  + 给小蛇起名
                </button>
              )}
            </div>
          )}

          {/* Hobbiton Stone-Dome Master v5 Direct Interactive Hotspots */}
          {scene === 'attic' && (
            <>
              {/* Placed permanent attic decor anchors */}
              {atticDurables.map((item) =>
                item.anchor ? (
                  <div
                    key={item.id}
                    style={{ left: `${item.anchor.xPct}%`, top: `${item.anchor.yPct}%` }}
                    className="pointer-events-none absolute z-[13] -translate-x-1/2 -translate-y-1/2"
                    aria-label={`已摆放：${item.name}`}
                  >
                    <ShopItemArt itemId={item.id} className="h-11 w-11 drop-shadow-[0_2px_2px_rgba(61,47,38,0.24)]" />
                  </div>
                ) : null,
              )}

              {/* Upper-left Loft Quilt Nook (x=4..52%, y=22..34%) — invite the snake up to nap on the loft */}
              <button
                type="button"
                onClick={() => { setChain(null); setLoftSpot(spot => spot === 'loft' ? 'rug' : 'loft'); }}
                className="group absolute top-[22%] left-[4%] z-10 h-[12%] w-[48%] min-h-[40px] cursor-pointer rounded-2xl transition hover:bg-elevated/10 focus:outline-none focus-visible:ring-2 focus-visible:ring-focus"
                aria-label={isSnakeOnLoft ? '唤小蛇回到楼下石板地' : '让小蛇爬上 Loft 暖垫打盹'}
              >
                <span className="pointer-events-none absolute -bottom-2 left-3 rounded-md border border-soft bg-elevated/94 px-1.5 py-0.5 text-[10px] whitespace-nowrap text-[#523B26] opacity-0 transition group-hover:opacity-100 group-focus-visible:opacity-100">
                  {isSnakeOnLoft ? '回楼下石板地' : '上 Loft 晒太阳'}
                </span>
              </button>

              {/* Center-left Hobbiton Green Round Door (x=21..41%, y=40..56%) — step out into the yard */}
              <button
                type="button"
                onClick={() => onSceneChange('yard')}
                className="group absolute top-[40%] left-[21%] z-10 h-[16%] w-[20%] min-h-[44px] min-w-[44px] cursor-pointer rounded-full transition hover:bg-elevated/14 focus:outline-none focus-visible:ring-2 focus-visible:ring-focus"
                aria-label="推开绿色圆木门走出室外小院"
              >
                <span className="pointer-events-none absolute -bottom-2 left-1/2 -translate-x-1/2 rounded-md border border-soft bg-[#FAF2E4]/95 px-2 py-0.5 text-[10px] font-medium whitespace-nowrap text-ink opacity-0 shadow-2xs transition group-hover:opacity-100 group-focus-visible:opacity-100">
                  推门去小院
                </span>
              </button>

              {/* Upper-right PHOTO ALBUM Wall Shelf (x=83..96%, y=39..50%) — open Keepsake Album */}
              <button
                type="button"
                onClick={onOpenAlbum}
                className="group absolute top-[39%] left-[83%] z-10 h-[11%] w-[13%] min-h-[44px] min-w-[44px] cursor-pointer rounded-2xl transition hover:bg-elevated/14 focus:outline-none focus-visible:ring-2 focus-visible:ring-focus"
                aria-label="点击右侧壁架上的蜕皮纪念册（PHOTO ALBUM）"
              >
                <span className="pointer-events-none absolute -bottom-2 right-0 rounded-md border border-soft bg-elevated/94 px-1.5 py-0.5 text-[10px] whitespace-nowrap text-[#523B26] opacity-0 transition group-hover:opacity-100 group-focus-visible:opacity-100">
                  翻开纪念册
                </span>
              </button>

              {/* Mid-right Oval Cushion Stone Terrace (x=72..94%, y=47..55%) — 3rd snake resting spot */}
              <button
                type="button"
                onClick={() => { setChain(null); setLoftSpot(spot => spot === 'terrace' ? 'rug' : 'terrace'); }}
                className="group absolute top-[47%] left-[72%] z-10 h-[8%] w-[22%] min-h-[36px] cursor-pointer rounded-2xl transition hover:bg-elevated/12 focus:outline-none focus-visible:ring-2 focus-visible:ring-focus"
                aria-label={isSnakeOnTerrace ? '唤小蛇回到楼下石板地' : '让小蛇趴到椭圆软垫石台歇息'}
              >
                <span className="pointer-events-none absolute -bottom-2 right-1 rounded-md border border-soft bg-elevated/94 px-1.5 py-0.5 text-[10px] whitespace-nowrap text-[#523B26] opacity-0 transition group-hover:opacity-100 group-focus-visible:opacity-100">
                  {isSnakeOnTerrace ? '回楼下石板地' : '去软垫石台歇会'}
                </span>
              </button>

              {/* Lower-right Sunken Retro Arcade Alcove (x=67..92%, y=55..76%) — baked into master v5 */}
              <button
                type="button"
                onClick={onOpenArcade}
                className="group absolute top-[55%] left-[67%] z-10 h-[21%] w-[25%] min-h-[54px] min-w-[54px] cursor-pointer rounded-2xl transition hover:bg-elevated/10 focus:outline-none focus-visible:ring-2 focus-visible:ring-focus"
                aria-label="走近下沉壁龛里的复古街机玩 Nokia 6230 贪吃蛇"
              >
                <span
                  className={`pointer-events-none absolute -bottom-2 left-1/2 -translate-x-1/2 rounded-[5px] border border-soft bg-[#EFE0C4]/94 font-medium whitespace-nowrap text-[#4A3524] shadow-2xs transition group-hover:bg-[#E5CEAA] ${
                    dockExpanded ? 'px-1.5 py-0.5 text-[8.5px]' : 'px-1.5 py-0.5 text-[9.5px]'
                  }`}
                >
                  游戏机 · 6230
                </span>
              </button>
            </>
          )}

          {scene === 'greenhouse' && (['rug', 'chair', 'shelf'] as const).map((id) => {
            const spot = greenhouseSpots[id];
            const label = id !== 'rug' && activeGreenhouseSpot === id ? '回地毯' : spot.label;
            return (
              <button
                key={id}
                type="button"
                onClick={() => {
                  if (isScenePreview) return showHint(previewHints[id], id === 'chair' ? 27 : 67, 52);
                  setChain(null);
                  setGreenhouseSpot(previous => previous === id ? 'rug' : id);
                }}
                className={`group absolute z-10 min-h-9 rounded-2xl focus-visible:ring-2 focus-visible:ring-[#FAF5EB] hover:bg-elevated/12 ${spot.hotspot}`}
                aria-label={`让小蛇${label === spot.label ? `去${label}歇息` : label}`}
              >
                <span className="pointer-events-none absolute right-0 -bottom-2 rounded-md bg-elevated/95 px-1.5 py-0.5 text-[10px] whitespace-nowrap opacity-0 transition group-hover:opacity-100 group-focus-visible:opacity-100">
                  {label}
                </span>
              </button>
            );
          })}

          {/* Indoor companion and fruit response */}
          {scene !== 'yard' && (
            <div
              className={`pointer-events-none absolute z-20 flex w-full -translate-x-1/2 justify-center transition-[left,bottom] duration-300 ease-out ${
                scene === 'greenhouse'
                  ? greenhouseSpots[activeGreenhouseSpot].anchor
                  : isSnakeOnLoft
                    ? 'bottom-[67%] left-[34%]'
                    : isSnakeOnTerrace
                      ? 'bottom-[46%] left-[82%]'
                      : 'bottom-[7.5%] left-[52%]'
              }`}
            >
              <div className="relative flex w-full justify-center">
                {/* Hand-painted transparent emotion fruit resting naturally beside the coil */}
                <AnimatePresence>
                  {latestReply && !latestReply.isCrisis && (
                    <motion.div
                      key={`drop-${latestReply.entryId}-${displayedFruit}`}
                      initial={pet.allowDecorativeMotion ? { y: -22, opacity: 0, scale: 0.72 } : false}
                      animate={{ y: 0, opacity: 1, scale: 1 }}
                      exit={{ opacity: 0, scale: 0.8 }}
                      transition={{ type: 'spring', stiffness: 260, damping: 20 }}
                      className={`pointer-events-none absolute bottom-[6%] ${scene === 'greenhouse' ? 'left-[60%]' : 'left-[68%]'} z-30 h-9 w-9 sm:h-10 sm:w-10`}
                      aria-hidden="true"
                    >
                      <div
                        className="absolute bottom-[4%] left-1/2 h-[22%] w-[72%] -translate-x-1/2 rounded-full mix-blend-multiply"
                        style={{
                          background:
                            'radial-gradient(ellipse at center, rgba(110, 93, 79, 0.15) 0%, transparent 74%)',
                        }}
                      />
                      <FruitIcon fruitType={displayedFruit} className="relative z-10 h-full w-full" />
                    </motion.div>
                  )}
                </AnimatePresence>

                <div className="flex w-full justify-center [&>button]:pointer-events-auto">
                  <SnakeCharacter
                    fruitType={activeSnakeFruit}
                    posture={posture} {...characterMotion}
                    name={snakeName}
                    sizeClassName={
                      isSnakeOnLoft || isSnakeOnTerrace || (scene === 'greenhouse' && activeGreenhouseSpot !== 'rug')
                        ? 'w-[17%] min-w-[48px] max-w-[68px]'
                        : 'w-[32%] min-w-[82px] max-w-[144px]'
                    }
                    onClick={() => {
                      if (isSnakeOnLoft || isSnakeOnTerrace) {
                        setLoftSpot('rug');
                      }
                      if (scene === 'greenhouse') setGreenhouseSpot('rug');
                      if (isScenePreview) showHint(previewHints.rug, 50, 73);
                      else onTapSnake();
                    }}
                  />
                </div>
              </div>
            </div>
          )}

          {/* Show transient listening/responding cue ONLY during active listening — zero idle pill clutter */}
          <AnimatePresence>
            {(isRecording || isResponding) && (
              <motion.div
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: 6 }}
                className={`pointer-events-none absolute inset-x-4 z-20 flex justify-center ${isScenePreview ? 'bottom-[5rem]' : 'bottom-2.5'}`}
              >
                <span className="rounded-full border border-soft bg-elevated/94 px-3 py-1 text-[11px] text-[#523B26] shadow-2xs">
                  {isRecording
                    ? `${snakeName || '小蛇'}正在安静听你说…`
                    : `${snakeName || '小蛇'}轻轻靠过来接住这句话…`}
                </span>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </section>

      {/* Stage Molt Ceremony Parchment Card */}
      <AnimatePresence>
        {latestMoltNotice && (
          <motion.div
            initial={{ opacity: 0, y: -6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            className="parchment-note p-3.5"
            role="status"
          >
            <div className="flex items-start gap-3">
              <span
                className="mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl border bg-elevated p-1"
                style={{ borderColor: FRUIT_META[latestMoltNotice.dominantFruit].moltColor }}
              >
                <FruitIcon fruitType={latestMoltNotice.dominantFruit} className="h-7 w-7" />
              </span>
              <div className="min-w-0 flex-1">
                <p className="text-xs font-semibold text-ink">
                  第 {latestMoltNotice.index} 阶段蜕皮完成 · 化作「
                  {FRUIT_META[latestMoltNotice.dominantFruit].name}」色泽
                </p>
                <p className="mt-0.5 text-[11px] leading-relaxed text-muted">
                  旧皮与这段记录已夹入室内「蜕皮纪念册」，角落游戏机也同步换上了这组颜色。
                </p>
                <div className="mt-2 flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      onDismissMoltNotice();
                      onOpenExporter(latestMoltNotice, 'premium_scroll');
                    }}
                    className={`rounded-lg border px-3 py-1 text-[11px] font-semibold ${
                      latestMoltNotice.premiumScrollUnlocked
                        ? 'border-[#4F7E7B] bg-[#EEF5F3] text-[#2A4D50] hover:bg-[#E0EFEA]'
                        : 'border-[#B68D65] bg-surface text-[#5A4635] hover:border-soft'
                    }`}
                  >
                    {latestMoltNotice.premiumScrollUnlocked ? '导出精装画卷 ✓' : '预览精装画卷 · ¥9.9'}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      onDismissMoltNotice();
                      onOpenExporter(latestMoltNotice, 'free_card');
                    }}
                    className="rounded-lg border border-soft bg-elevated px-3 py-1 text-[11px] text-ink hover:border-focus"
                  >
                    免费轻分享卡
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      onDismissMoltNotice();
                      onOpenAlbum();
                    }}
                    className="rounded-lg border border-soft bg-elevated px-3 py-1 text-[11px] text-ink hover:border-focus"
                  >
                    翻开纪念册
                  </button>
                  <button
                    type="button"
                    onClick={onDismissMoltNotice}
                    className="rounded-lg border border-soft px-3 py-1 text-[11px] text-muted"
                  >
                    收好旧皮
                  </button>
                </div>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Crisis Support Card (Pre-LLM safety guard — always free & unblocked) */}
      <AnimatePresence>
        {latestReply?.isCrisis && (
          <motion.div
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 8 }}
            ref={replyCardRef}
            className="rounded-2xl border-2 border-[#8F382E] bg-elevated p-4 shadow-sm"
            role="alert"
          >
            <div className="flex items-start justify-between gap-2">
              <p className="text-xs font-semibold text-[#8F382E]">
                请先照顾好此刻的自己 · 免费人工求助热线
              </p>
              <button
                type="button"
                onClick={onDismissReply}
                className="-mr-2 -mt-2 flex min-h-[40px] min-w-[40px] items-center justify-center text-xs text-muted hover:text-ink"
              >
                收起
              </button>
            </div>
            <p className="mt-1 text-xs leading-relaxed text-ink">{latestReply.reply}</p>
            <ul className="mt-2.5 space-y-1.5">
              {(latestReply.crisisResources ?? []).map((item) => (
                <li
                  key={item.phone}
                  className="flex flex-wrap items-baseline justify-between gap-1 rounded-2xl border border-soft bg-surface px-3 py-1.5 text-xs"
                >
                  <span className="font-medium text-ink">{item.name}</span>
                  <span className="font-mono font-semibold text-[#8F382E]">{item.phone}</span>
                  <span className="w-full text-[10px] text-muted">
                    {item.hours}
                    {item.note ? ` · ${item.note}` : ''}
                  </span>
                </li>
              ))}
            </ul>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Dedicated Parchment Reply & Fruit Override Note */}
      <AnimatePresence>
        {latestReply && !latestReply.isCrisis && (
          <motion.div
            ref={replyCardRef}
            key={latestReply.entryId}
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 4 }}
            transition={{ duration: 0.18 }}
            className="parchment-note px-3.5 py-2.5"
          >
            <div className="flex items-start justify-between gap-2">
              {!silentMode && latestReply.reply ? (
                <p className="font-storybook pt-1 text-[14.5px] leading-relaxed text-ink">
                  {latestReply.reply}
                </p>
              ) : (
                <p className="pt-1 text-xs text-muted">纯静默模式 · 小蛇用动作安静接住了你</p>
              )}
              <button
                type="button"
                onClick={() => {
                  setFruitPickerOpen(false);
                  onDismissReply();
                }}
                className="-mr-2 -mt-1 flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-xs text-muted hover:bg-[#3D2F26]/8 hover:text-ink"
                aria-label="收起回应"
              >
                ✕
              </button>
            </div>

            <div className="mt-1.5 flex items-center justify-between gap-2 border-t border-soft pt-2">
              <button
                type="button"
                onClick={() => setFruitPickerOpen((open) => !open)}
                style={{ backgroundColor: FRUIT_META[displayedFruit].softColor }}
                className="inline-flex min-h-[34px] items-center gap-1.5 rounded-full border border-soft bg-elevated px-2.5 py-1 text-[11px] text-ink hover:border-focus"
              >
                <FruitIcon fruitType={displayedFruit} className="h-4.5 w-4.5" />
                <span>化作一颗「{FRUIT_META[displayedFruit].name}」· 轻点可改</span>
              </button>
            </div>

            {fruitPickerOpen && (
              <div
                ref={fruitPickerRef}
                className="mt-2 grid grid-cols-2 gap-1.5 rounded-2xl border border-soft bg-surface/80 p-2"
                role="group"
                aria-label="改选这句记录的情绪果子"
              >
                {FRUIT_ORDER.map((fruit) => {
                  const meta = FRUIT_META[fruit];
                  const isSelected = displayedFruit === fruit;
                  return (
                    <button
                      key={fruit}
                      type="button"
                      onClick={() => {
                        onChangeReplyFruit(latestReply.entryId, fruit);
                        setFruitPickerOpen(false);
                      }}
                      aria-pressed={isSelected}
                      style={{ backgroundColor: meta.softColor, borderColor: isSelected ? meta.fruitColor : undefined }}
                      className={`flex min-h-[38px] items-center gap-2 rounded-full border px-2.5 py-1 text-left text-[11px] transition ${
                        isSelected
                          ? 'border-focus font-semibold text-ink'
                          : 'border-soft text-ink hover:border-focus'
                      }`}
                    >
                      <FruitIcon fruitType={fruit} className="h-5 w-5" />
                      <span>{meta.name}</span>
                    </button>
                  );
                })}
              </div>
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
