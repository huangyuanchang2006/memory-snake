import { useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from 'react';
import { AnimatePresence, LayoutGroup, motion } from 'motion/react';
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
import { useRestrainedMotion } from '../lib/motion';
import { useStoryMotion } from './useStoryMotion';
import { AppleCanopy } from './AppleCanopy';
import { StoryCompanion, homeDecor, homeSpot, room, roomArea } from './StoryCompanion';
import { GreenhouseBackdrop } from './GreenhouseBackdrop';
import { FRUIT_ORDER, MOLT_THRESHOLD } from '../lib/molt';
import {
  GARDEN_CROPS,
  GREENHOUSE_SLOT_ANCHORS,
  SHOP_ITEMS,
  type GardenState,
  type HarvestResult,
  type ShopItemId,
  getSlotGrowthStage,
} from '../lib/garden';
import { beginReply, nextPose, PET_CHAINS, PHASE_MS, resolveSnakeMotionState, type PetSequence } from '../lib/petMotion';
import { useYardWalk } from './useYardWalk';
import type { YardSpotId } from '../lib/yardPath';
import type { ExporterTab } from './ShareCardExporter';
import { DewLeafIcon, GardenCropArt, ShopItemArt, playHarvestChime } from './GardenArt';
import { FruitIcon } from './EmotionApple';

export interface ActiveReplyState {
  entryId: string;
  fruitType: EmotionFruitType;
  reply: string;
  isCrisis: boolean;
  appleGrew?: boolean;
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

function LockBadgeIcon() {
  return (
    <svg viewBox="0 0 12 12" className="h-2.5 w-2.5 shrink-0" fill="none" aria-hidden="true">
      <rect x="2.2" y="5.5" width="7.6" height="5.2" rx="1.4" stroke="currentColor" strokeWidth="1.2" />
      <path d="M4 5.5V4a2 2 0 1 1 4 0v1.5" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" />
    </svg>
  );
}

const greenhouseSpots = {
  rug: { label: '地毯', hotspot: 'bottom-[15%] left-[29%] h-[15%] w-[43%]', anchor: { x: 50, y: 79, width: 39 } },
  chair: { label: '藤椅', hotspot: 'top-[52%] left-[15%] h-[19%] w-[22%]', anchor: { x: 29.5, y: 65.6, width: 23, sleep: true } },
  shelf: { label: '花架', hotspot: 'top-[56%] left-[56%] h-[12%] w-[36%]', anchor: { x: 71, y: 60.8, width: 21 } },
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
  onOpenPaywall,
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

  const { reducedMotion, still, panelTransition } = useStoryMotion(silentMode);
  const motionPreset = useRestrainedMotion();
  const crisis = !!latestReply?.isCrisis;
  const blocked = crisis || isComposing || isRecording || isResponding;
  const [chain, setChain] = useState<PetSequence | null>(null);
  const replyId = latestReply?.entryId;
  const [revealed, setRevealed] = useState<string>();
  const previousFeed = useRef(feedNonce);
  useLayoutEffect(() => {
    // Commit the first pose before paint so a fast submit never flashes idle.
    const fed = previousFeed.current !== feedNonce;
    previousFeed.current = feedNonce;
    if (blocked) setChain(null);
    else if (replyId && replyId !== revealed) {
      setChain(current => {
        if (current?.kind === 'reply' && current.entryId === replyId && (current.still || !still)) return current;
        return beginReply(replyId, still);
      });
    } else if (fed) setChain({ kind: 'feed', step: 0 });
    else if (!replyId) setChain(current => current?.kind === 'reply' ? null : current);
  }, [feedNonce, replyId, blocked, revealed, still]);
  const showReply = Boolean(replyId && revealed === replyId && !blocked);
  const responseText = !silentMode && latestReply?.reply.trim();
  useEffect(() => {
    if (!chain) return;
    const phase = PET_CHAINS[chain.kind][chain.step];
    // The reveal belongs to the committed nod, never to the network callback.
    const reveal = chain.kind === 'reply' && phase === 'reply_nod'
      ? window.setTimeout(() => setRevealed(chain.entryId), chain.still ? 160 : 230)
      : undefined;
    const advance = window.setTimeout(() => setChain(nextPose(chain)), PHASE_MS[phase]);
    return () => {
      window.clearTimeout(reveal);
      window.clearTimeout(advance);
    };
  }, [chain]);
  const walk = useYardWalk(scene === 'yard', blocked || chain?.kind === 'reply', still);
  const yardSpot = walk.target;
  function moveTo(spot: YardSpotId) {
    if (blocked || chain?.kind === 'reply' || dragPanRef.current.moved) return;
    setChain(null);
    walk.walk(spot);
  }
  const pet = resolveSnakeMotionState({
    isCrisis: crisis, isComposing, isRecording, isResponding, silentMode, reducedMotion,
    isWalking: walk.phase === 'walking', isSettling: walk.phase === 'settling',
    hasMoltNotice: !!latestMoltNotice, activeChain: chain?.kind ?? 'none', chainStepIndex: chain?.step ?? 0,
  });
  const pendingPicks = useRef(new Set<string>());
  const activeScene = useRef(scene);
  const crisisRef = useRef(crisis);
  crisisRef.current = crisis;
  const canFeed = useRef(false);
  useEffect(() => { canFeed.current = !blocked && chain?.kind !== 'reply'; }, [blocked, chain]);
  useEffect(() => {
    activeScene.current = scene;
    setFloatingPops([]);
    setChain(current => current?.kind === 'feed' ? null : current);
  }, [scene]);
  const [floatingPops, setFloatingPops] = useState<
    Array<{ id: string; xPct: number; yPct: number; reward: number; isRare: boolean; fruitType?: EmotionFruitType }>
  >([]);
  const [leafPulse, setLeafPulse] = useState(0);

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

  useLayoutEffect(() => {
    const el = yardScrollerRef.current;
    if (scene !== 'yard' || !el) return;
    // Preserve the framing of the 2× panorama as the editor changes stage width.
    let width = el.clientWidth;
    let pan = .43;
    el.scrollLeft = width * pan;
    const rememberPan = () => {
      if (width && width === el.clientWidth) pan = el.scrollLeft / width;
    };
    const observer = new ResizeObserver(() => {
      if (width === el.clientWidth) return;
      width = el.clientWidth;
      el.scrollLeft = width * pan;
    });
    el.addEventListener('scroll', rememberPan);
    observer.observe(el);
    return () => {
      el.removeEventListener('scroll', rememberPan);
      observer.disconnect();
    };
  }, [scene]);

  useEffect(() => {
    if (!showReply && !crisis) return;
    const timer = window.setTimeout(() => {
      replyCardRef.current?.scrollIntoView({ behavior: crisis || still ? 'auto' : 'smooth', block: 'nearest' });
    }, crisis ? 0 : 60);
    return () => window.clearTimeout(timer);
  }, [showReply, crisis, still, replyId]);

  useLayoutEffect(() => {
    setFruitPickerOpen(false);
  }, [blocked, replyId, scene]);
  useEffect(() => {
    if (!fruitPickerOpen) return;
    const frame = window.requestAnimationFrame(() => {
      fruitPickerRef.current?.scrollIntoView({ behavior: still ? 'auto' : 'smooth', block: 'nearest' });
    });
    return () => window.cancelAnimationFrame(frame);
  }, [fruitPickerOpen, still]);

  const displayedFruit = latestEntry?.fruitType ?? latestReply?.fruitType ?? activeSnakeFruit;

  const companion = {
    phase: pet.phase,
    still: !pet.allowDecorativeMotion,
    name: snakeName,
    fruit: showReply && latestReply?.appleGrew ? displayedFruit : undefined,
    molt: activeStageIndex > 1 ? activeSnakeFruit : undefined,
  };
  const canRest = !blocked && !latestReply && !latestMoltNotice;

  const yardDurables = SHOP_ITEMS.filter(
    (item) => item.anchor?.scene === 'yard' && placedDurables.includes(item.id),
  );
  const atticDurables = SHOP_ITEMS.filter(
    (item) => item.anchor?.scene === 'attic' && placedDurables.includes(item.id),
  );

  const handleHarvestSlot = async (slotId: string, xPct: number, yPct: number) => {
    if (crisisRef.current || (scene === 'yard' && dragPanRef.current.moved) || pendingPicks.current.has(slotId)) return;
    pendingPicks.current.add(slotId);
    let result;
    try { result = await onHarvestCrop(slotId); }
    finally { pendingPicks.current.delete(slotId); }
    if (!result || crisisRef.current || activeScene.current !== scene) return;
    if (result.cropType === 'apple' && canFeed.current) {
      setChain({kind:'feed', step:0});
    }

    if (!silentMode) playHarvestChime(result.rarity === 'rare');
    setLeafPulse((n) => n + 1);
    const popId = `${slotId}-${Date.now()}`;
    setFloatingPops((prev) => [
      ...prev,
      { id: popId, xPct, yPct, reward: result.reward, isRare: result.rarity === 'rare', fruitType: result.fruitType },
    ]);
    window.setTimeout(() => {
      setFloatingPops((prev) => prev.filter((item) => item.id !== popId));
    }, 1250);
  };

  const harvestPops = (
    <AnimatePresence>
      {floatingPops.map((pop) => (
        <div key={pop.id} className="pointer-events-none absolute inset-0 z-30">
        {pop.fruitType && pet.allowDecorativeMotion && (
          <motion.div
            initial={{left:pop.xPct+'%', top:pop.yPct+'%', scale:1, opacity:1}}
            animate={{
              left: (walk.position.xPct + 4) + '%',
              top: (100 - walk.position.bottomPct - 6) + '%',
              rotate: pop.xPct < walk.position.xPct ? 32 : -32,
              scale: .55, opacity: [1, 1, 0],
            }}
            transition={{
              duration: .5, ease: 'easeOut',
              top: { duration: .5, ease: [.45, 0, .78, .54] },
              opacity: { duration: .5, times: [0, .86, 1] },
            }}
            className="absolute h-8 w-8 -translate-x-1/2 -translate-y-1/2" aria-hidden>
            <FruitIcon fruitType={pop.fruitType} className="h-full w-full"/>
          </motion.div>
        )}
        <motion.div
          key={pop.id}
          initial={{ opacity: 1, y: 0 }}
          animate={{ opacity: [1,1,0], y: pet.allowDecorativeMotion ? -25 : 0 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 1.2, times:[0,.72,1], ease: 'easeOut' }}
          style={{ left: `${pop.xPct}%`, top: `${pop.yPct}%` }}
          className={`pointer-events-none absolute z-30 -translate-x-1/2 -translate-y-1/2 rounded-full border px-1.5 py-0.5 text-[11px] font-semibold shadow-2xs ${
            pop.isRare
              ? 'border-[#D4A56A] bg-[#FFF5D9]/95 text-[#6D4822]'
              : 'border-soft bg-elevated/95 text-ink'
          }`}
          aria-hidden="true"
        >
          <span className="inline-flex items-center gap-0.5 whitespace-nowrap">
            <DewLeafIcon className="h-3.5 w-3.5" /> +{pop.reward} 鳞光
          </span>
        </motion.div>
        </div>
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
  const isSnakeOnLoft = scene === 'attic' && loftSpot === 'loft' && canRest;
  const isSnakeOnTerrace = scene === 'attic' && loftSpot === 'terrace' && canRest;
  const isWarmDuskMood = scene !== 'yard' && (isRecording || isResponding || Boolean(latestReply));
  const activeGreenhouseSpot = canRest && !isScenePreview ? greenhouseSpot : 'rug';

  return (
    <div className="flex w-full flex-col gap-2.5">
      {/* Main 3:4 Hand-Drawn Diorama Stage — fills mobile cleanly without void & scales unclipped on short desktops */}
      <section
        style={{
          // Keep the twelve 44px circular targets separate even with the editor open.
          minWidth: scene === 'yard' ? 'min(100%, 290px)' : undefined,
          width: dockExpanded
            ? 'min(100%, max(250px, calc(min(540px, 100dvh - 365px) * 0.75)))'
            : 'min(100%, max(250px, calc(min(620px, 100dvh - 178px) * 0.75)))',
        }}
        className="storybook-frame relative mx-auto aspect-[3/4] overflow-hidden transition-[width] duration-200 ease-out motion-reduce:transition-none"
        aria-label={SCENE_META[scene].name}
      >
        <div className="relative h-full w-full overflow-hidden bg-elevated">
          {/* Scene Background + Scene-Bound Interactive Layer */}
          {scene === 'attic' ? (
            <img src={`${import.meta.env.BASE_URL}art/pet/${room}.webp`}
              alt="有小床、相册和街机的山丘洞屋" draggable={false}
              className="absolute inset-0 h-full w-full select-none object-cover" />
          ) : scene === 'greenhouse' ? (
            <>
              <GreenhouseBackdrop dim={dim} />
              <button className="paper-tag-btn absolute bg-elevated/95 right-3 top-[16%] z-20 px-2 py-1 text-xs"
                aria-pressed={rain !== 'off'} disabled={silentMode || crisis} onClick={toggleRain}>
                {silentMode ? '雨声已静音' : rain !== 'off' ? '关闭落雨声' : isScenePreview ? '试听落雨声（12s）' : '开启伴雨声'}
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
              {/* Keep the pots tappable above the transparent edges of the resting sprite. */}
              {GREENHOUSE_SLOT_ANCHORS.map(anchor => {
                const slot = garden.slots.find(s => s.slotId === anchor.id);
                if (!slot) return null;
                const stage = getSlotGrowthStage(slot, gardenNowMs);
                const name = GARDEN_CROPS[slot.cropType][slot.rarity === 'rare' ? 'rareName' : 'name'];
                return <button key={anchor.id} aria-label={`${name} · ${stage === 'ripe' ? '可采收' : '生长中'}`}
                  className="absolute z-[21] min-w-7 -translate-x-1/2 -translate-y-full rounded focus-visible:ring-2 focus-visible:ring-amber-100"
                  style={{ left: `${anchor.xPct}%`, top: `${anchor.yPct}%`, width: `${anchor.sizePct}%` }}
                  onClick={() => {
                    if (crisis) return;
                    if (isScenePreview || !greenhouseUnlocked) return showHint(previewHints.pot, anchor.xPct, anchor.yPct - 12);
                    if (stage !== 'ripe') return showHint(`${name}还没成熟`, anchor.xPct, anchor.yPct - 12);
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
              onKeyDownCapture={() => { dragPanRef.current.moved = false; }}
              onPointerCancel={() => { dragPanRef.current.active = false; }}
              onPointerUp={() => {
                dragPanRef.current.active = false;
              }}
              onPointerLeave={() => {
                dragPanRef.current.active = false;
              }}
              className="absolute inset-0 h-full w-full cursor-grab overflow-x-auto overflow-y-hidden touch-pan-x active:cursor-grabbing [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
              aria-label="可左右滑动浏览的苹果树小院全景"
            >
              <div className="relative h-full w-[200%] select-none">
                <motion.img
                  key="yard"
                  src={`${import.meta.env.BASE_URL}art/apple-hill.webp`}
                  alt="山丘洞屋上方的苹果树与石桥"
                  initial={pet.allowDecorativeMotion ? { opacity: 0.2 } : false}
                  animate={{ opacity: 1 }}
                  transition={{ duration: 0.24, ease: 'easeOut' }}
                  className="relative z-0 h-full w-full select-none object-cover"
                  draggable={false}
                />

                <AppleCanopy tree={garden.appleTree} onPick={handleHarvestSlot}/>
                {harvestPops}

                {/* Placed permanent yard decor anchors */}
                {yardDurables.map((item) =>
                  item.anchor ? (
                    <div
                      key={item.id}
                      style={{ left: '35%', top: '77%' }}
                      className="pointer-events-none absolute z-[13] -translate-x-1/2 -translate-y-1/2"
                      aria-label={`已摆放：${item.name}`}
                    >
                      <ShopItemArt itemId={item.id} className="h-11 w-11 drop-shadow-[0_2px_2px_rgba(61,47,38,0.22)]" />
                    </div>
                  ) : null,
                )}

                <button
                  type="button"
                  onClick={() => {
                    if (dragPanRef.current.moved) return;
                    onSceneChange('attic');
                  }}
                  className="group absolute top-[58%] left-[41%] z-[21] h-[17%] w-[11%] min-h-[44px] min-w-[44px] cursor-pointer rounded-full transition hover:bg-elevated/14 focus:outline-none focus-visible:ring-2 focus-visible:ring-focus"
                  aria-label="推开山丘圆木门回到室内洞屋"
                >
                  <span className="pointer-events-none absolute -bottom-2 left-1/2 -translate-x-1/2 rounded-md border border-soft bg-[#FAF2E4]/95 px-2 py-0.5 text-[10px] font-medium whitespace-nowrap text-ink opacity-0 shadow-2xs transition group-hover:opacity-100 group-focus-visible:opacity-100">
                    推门回洞屋
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    if (dragPanRef.current.moved) return;
                    moveTo(yardSpot === 'bench' ? 'courtyard' : 'bench');
                  }}
                  className="group absolute top-[66%] left-[58%] z-10 h-[10%] w-[12%] min-h-[36px] min-w-[36px] cursor-pointer rounded-2xl transition hover:bg-elevated/12 focus:outline-none focus-visible:ring-2 focus-visible:ring-focus"
                  aria-label={yardSpot === 'bench' ? '唤小蛇回到圆门前石板地' : '让小蛇去木长椅旁晒太阳'}
                >
                  <span className="pointer-events-none absolute -bottom-2 left-1/2 -translate-x-1/2 rounded-md border border-soft bg-elevated/94 px-1.5 py-0.5 text-[10px] whitespace-nowrap text-[#523B26] opacity-0 transition group-hover:opacity-100 group-focus-visible:opacity-100">
                    {yardSpot === 'bench' ? '回石板小院' : '去长椅晒太阳'}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    if (dragPanRef.current.moved) return;
                    moveTo(yardSpot === 'bridge' ? 'courtyard' : 'bridge');
                  }}
                  className="group absolute top-[63%] left-[71%] z-10 h-[15%] w-[24%] min-h-[44px] min-w-[44px] cursor-pointer rounded-2xl transition hover:bg-elevated/12 focus:outline-none focus-visible:ring-2 focus-visible:ring-focus"
                  aria-label={yardSpot === 'bridge' ? '唤小蛇回到圆门前石板地' : '让小蛇去小溪石拱桥边听水声'}
                >
                  <span className="pointer-events-none absolute -top-2 left-1/2 -translate-x-1/2 rounded-md border border-soft bg-elevated/94 px-1.5 py-0.5 text-[10px] whitespace-nowrap text-[#523B26] opacity-0 transition group-hover:opacity-100 group-focus-visible:opacity-100">
                    {yardSpot === 'bridge' ? '回石板小院' : '去石桥听水声'}
                  </span>
                </button>

                <button type="button" aria-label="让小蛇回到门前石板地"
                  onClick={() => moveTo('courtyard')}
                  className="absolute left-[40%] top-[77%] z-10 h-[10%] w-[16%] rounded-full focus-visible:ring-2 focus-visible:ring-focus" />
                <div className="pointer-events-none absolute z-20 -translate-x-1/2 origin-bottom transition-opacity duration-150 motion-reduce:transition-none"
                  style={{left: walk.position.xPct+'%', bottom: (walk.position.bottomPct-1)+'%',
                    opacity: walk.phase === 'walking' ? 0 : 1, scale: String(walk.position.scale)}}>
                  <StoryCompanion {...companion}
                    onTap={()=>{ if(!dragPanRef.current.moved) onTapSnake(); }}/>
                </div>
              </div>
            </div>
          )}

          {(scene !== 'greenhouse' || (greenhouseUnlocked && !isScenePreview)) && !isRecording && !isResponding && !dockExpanded && !latestReply?.isCrisis && (
            <button
              type="button"
              onClick={onOpenBreathwork}
              aria-label="打开极简呼吸与正念练习"
              className={`paper-tag-btn tactile-press absolute left-2.5 z-20 inline-flex min-h-[44px] items-center gap-1 bg-elevated/95 px-3 text-xs font-medium text-ink hover:bg-surface focus-visible:ring-2 focus-visible:ring-focus ${isScenePreview ? 'bottom-[5rem]' : 'bottom-2.5'}`}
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

          {scene === 'yard' && !dockExpanded && !isResponding && !latestReply && !garden.totalHarvested && garden.appleTree.apples.length > 0 && (
            <span className="pointer-events-none absolute bottom-3.5 left-1/2 z-10 -translate-x-1/2 rounded-full bg-[#493315]/75 px-2 py-1.5 text-[11px] whitespace-nowrap text-[#FFFAEB]">
              轻点摘苹果
            </span>
          )}

          {/* Glimmer balance and Hill Shop */}
          {scene === 'yard' && !dockExpanded && !isRecording && !isResponding && (
            <motion.button
              key={`leaf-pouch-${leafPulse}`}
              type="button"
              initial={pet.allowDecorativeMotion && leafPulse > 0 ? { scale: 1.06 } : false}
              animate={{ scale: 1 }}
              whileTap={motionPreset.tap}
              transition={{ duration: 0.18 }}
              onClick={onOpenShop}
              className="paper-tag-btn absolute right-2.5 bottom-2.5 z-20 inline-flex min-h-[44px] items-center gap-1.5 bg-elevated/94 px-3 py-1 text-xs font-medium text-ink shadow-2xs transition hover:border-focus hover:bg-elevated"
              aria-label={`打开山丘小铺，当前有 ${garden.dewLeaves} 枚鳞光`}
            >
              <DewLeafIcon className="h-3.5 w-3.5 shrink-0" />
              <span className="font-semibold tabular-nums">{garden.dewLeaves}</span>
              <span className="text-[#7D6C5D]">·</span>
              <span>小铺</span>
            </motion.button>
          )}

          {/* Gentle transient toast for rare harvests or feeding snacks (non-journal) */}
          <AnimatePresence>
            {companionToast && !latestReply && (
              <motion.div
                key={companionToast}
                variants={motionPreset.statusVariants}
                initial="initial"
                animate="animate"
                exit="exit"
                className="pointer-events-none absolute inset-x-4 top-16 z-30 flex justify-center"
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
            className={`pointer-events-none absolute inset-0 z-[5] transition-opacity duration-500 motion-reduce:transition-none ${
              isWarmDuskMood ? 'opacity-100' : 'opacity-0'
            }`}
            style={{
              background:
                'radial-gradient(circle at 50% 42%, rgba(255, 224, 178, 0.08) 0%, rgba(92, 76, 62, 0.10) 100%)',
            }}
          />

          {/* Top-left Hand-Cut Timber Door / Window Scene Switcher */}
          <div className="absolute top-1 left-1 z-20 min-[350px]:top-1.5 min-[350px]:left-1.5">
            <LayoutGroup id="world-scene-tabs">
              <div
                className="wood-plaque inline-flex items-center gap-0.5 p-0.5 shadow-2xs"
                role="tablist"
                aria-label="切换场景"
              >
                {([['attic', WoodDoorIcon], ['yard', LeafWindowIcon], ['greenhouse', GreenhouseIcon]] as const).map(([id, Icon]) => {
                  const locked = id === 'greenhouse' && !greenhouseUnlocked;
                  const selected = scene === id;
                  return (
                    <button
                      key={id}
                      type="button"
                      role="tab"
                      aria-selected={selected}
                      aria-label={locked ? '温室（¥9.90 扩展场景，可预览）' : undefined}
                      onClick={() => onSceneChange(id)}
                      className={`relative z-10 inline-flex min-h-[44px] items-center gap-0.5 rounded-full px-1.5 text-[11px] font-medium whitespace-nowrap transition-colors min-[360px]:gap-1 min-[360px]:px-2 min-[360px]:text-xs sm:px-2.5 ${
                        selected
                          ? 'text-ink'
                          : 'text-[#625243] hover:text-ink'
                      }`}
                    >
                      {selected && (
                        <motion.span
                          layoutId="world-scene-tab-indicator"
                          transition={motionPreset.tabTransition}
                          aria-hidden="true"
                          className="absolute inset-0 -z-10 rounded-full bg-warm shadow-2xs"
                        />
                      )}
                      <Icon />
                      <span>{SCENE_META[id].shortLabel}</span>
                      {locked && (
                        <span
                          aria-hidden="true"
                          className={`inline-flex items-center gap-0.5 rounded-full px-1.5 py-0.5 text-[10px] font-semibold leading-none ${
                            selected
                              ? 'bg-[#8F382E] text-[#FFFDF9]'
                              : 'border border-[#8F382E]/35 bg-[#FBF0ED] text-[#8F382E]'
                          }`}
                        >
                          <LockBadgeIcon />
                          <span className="hidden min-[380px]:inline">预览</span>
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            </LayoutGroup>
          </div>

          {/* Top-right Clothbound Keepsake Book Badge */}
          <button
            type="button"
            onClick={onOpenAlbum}
            className="cloth-badge tactile-press absolute top-1 right-1 z-20 inline-flex min-h-[44px] items-center gap-1 px-2 text-[11px] font-medium whitespace-nowrap text-ink shadow-2xs transition hover:-translate-y-0.5 focus-visible:ring-2 focus-visible:ring-focus min-[350px]:top-1.5 min-[350px]:right-1.5 min-[360px]:gap-1.5 min-[360px]:px-3 min-[360px]:text-xs"
            aria-label={`打开蜕皮纪念册（第${activeStageIndex}阶 ${Math.min(activeStageEntryCount, MOLT_THRESHOLD)}/${MOLT_THRESHOLD}）`}
          >
            <ClothBookIcon />
            <span className="font-storybook">纪念册</span>
            {!dockExpanded && (
              <span className="hidden text-[10.5px] font-normal text-[#6C5846] tabular-nums min-[350px]:inline">
                {Math.min(activeStageEntryCount, MOLT_THRESHOLD)}/{MOLT_THRESHOLD}
              </span>
            )}
          </button>

          {/* Gentle inline naming chip in attic if user skipped naming */}
          {scene !== 'yard' && !isScenePreview && !snakeName && (
            <div className="absolute top-16 left-2 z-20">
              {namingInline ? (
                <div className="flex items-center gap-1 rounded-2xl border border-soft bg-elevated/96 px-2.5 py-1 shadow-xs">
                  <input
                    type="text"
                    value={nameInput}
                    maxLength={16}
                    onChange={(e) => setNameInput(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.nativeEvent.isComposing || e.nativeEvent.keyCode === 229) return;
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

          {/* Hotspots are measured against each room independently. */}
          {scene === 'attic' && (
            <>
              {/* Placed permanent attic decor anchors */}
              {atticDurables.map((item) =>
                item.anchor ? (
                  <div
                    key={item.id}
                    style={homeDecor(item.id)}
                    className="pointer-events-none absolute z-[13] -translate-x-1/2 -translate-y-1/2"
                    aria-label={`已摆放：${item.name}`}
                  >
                    <ShopItemArt itemId={item.id} className="h-11 w-11 drop-shadow-[0_2px_2px_rgba(61,47,38,0.24)]" />
                  </div>
                ) : null,
              )}

              <button type="button" style={roomArea('bed')}
                onClick={() => setLoftSpot(isSnakeOnLoft ? 'rug' : 'loft')}
                className="absolute z-10 rounded-2xl focus-visible:ring-2 focus-visible:ring-focus"
                aria-label={isSnakeOnLoft ? '唤小蛇回到地毯' : '让小蛇到小床上打盹'} />
              <button type="button" style={roomArea('door')} onClick={() => onSceneChange('yard')}
                className="absolute z-10 rounded-full focus-visible:ring-2 focus-visible:ring-focus"
                aria-label="推开圆木门走出室外小院" />
              <button type="button" style={roomArea('book')} onClick={onOpenAlbum}
                className="absolute z-10 rounded-2xl focus-visible:ring-2 focus-visible:ring-focus"
                aria-label="点击地毯边的蜕皮纪念册" />
              <button type="button" style={roomArea('snack')}
                onClick={() => setLoftSpot(isSnakeOnTerrace ? 'rug' : 'terrace')}
                className="absolute z-10 rounded-2xl focus-visible:ring-2 focus-visible:ring-focus"
                aria-label={isSnakeOnTerrace ? '唤小蛇回到地毯' : '让小蛇到茶点旁歇息'} />
              <button type="button" style={roomArea('arcade')} onClick={onOpenArcade}
                className="absolute z-10 rounded-2xl focus-visible:ring-2 focus-visible:ring-focus"
                aria-label="走近下沉壁龛里的复古街机玩 Nokia 6230 贪吃蛇" />
              <StoryCompanion {...companion}
                spot={homeSpot(isSnakeOnLoft?'loft':isSnakeOnTerrace?'terrace':'rug')}
                onTap={()=>{setLoftSpot('rug');onTapSnake();}}/>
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
                  if (blocked || chain?.kind === 'reply') return;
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

          {scene === 'greenhouse' && (
            <StoryCompanion {...companion} spot={greenhouseSpots[activeGreenhouseSpot].anchor}
              onTap={() => {
                setGreenhouseSpot('rug');
                if (isScenePreview) showHint(previewHints.rug, 50, 66);
                else onTapSnake();
              }} />
          )}

        </div>
      </section>

      {/* Stage Molt Ceremony Parchment Card */}
      <AnimatePresence>
        {latestMoltNotice && !crisis && (!latestReply || showReply) && (
          <motion.div
            variants={motionPreset.confirmVariants}
            initial={still ? false : 'initial'}
            animate="animate"
            exit={still || crisis ? undefined : 'exit'}
            className="parchment-note p-3.5"
            role="status"
          >
            <div className="flex items-start justify-between gap-2.5">
              <div className="flex min-w-0 items-start gap-2.5">
                <span
                  className="mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl border bg-elevated p-1"
                  style={{ borderColor: FRUIT_META[latestMoltNotice.dominantFruit].moltColor }}
                >
                  <FruitIcon fruitType={latestMoltNotice.dominantFruit} className="h-7 w-7" />
                </span>
                <div className="min-w-0">
                  <p className="font-storybook text-[13px] font-semibold text-ink">
                    第 {latestMoltNotice.index} 阶段蜕皮完成 · {FRUIT_META[latestMoltNotice.dominantFruit].moltLabel}
                  </p>
                  <p className="mt-0.5 text-[11px] leading-relaxed text-muted">
                    旧皮和这五条记录已存入纪念册。
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={onDismissMoltNotice}
                className="inline-flex min-h-[44px] shrink-0 items-center rounded-xl px-2 text-xs text-muted transition hover:text-ink"
              >
                收好旧皮
              </button>
            </div>

            {latestMoltNotice.premiumScrollUnlocked ? (
              <div className="mt-3 rounded-2xl border border-[#2F4D53]/30 bg-[#ECF4F2] p-3">
                <div className="flex items-center justify-between gap-2">
                  <p className="font-storybook text-xs font-semibold text-[#253E43]">精装水彩长卷已装订 ✓</p>
                  <motion.button
                    type="button"
                    whileTap={motionPreset.tap}
                    onClick={() => {
                      onDismissMoltNotice();
                      onOpenExporter(latestMoltNotice, 'premium_scroll');
                    }}
                    className="min-h-[44px] shrink-0 rounded-2xl bg-[#2F4D53] px-3.5 text-xs font-semibold text-[#FFFDF9] hover:bg-[#253E43]"
                  >
                    导出精装画卷 ✓
                  </motion.button>
                </div>
              </div>
            ) : (
              <div className="mt-3 rounded-2xl border border-[#B68D65]/45 bg-surface/95 p-3">
                <div className="flex items-start gap-3">
                  <div className="relative aspect-[3/4] w-[50px] shrink-0 overflow-hidden rounded-xl border border-soft bg-elevated shadow-2xs">
                    <img
                      src={`${import.meta.env.BASE_URL}art/card4-keepsake-scroll-art.webp`}
                      alt=""
                      className="h-full w-full object-cover"
                    />
                    <span
                      aria-hidden="true"
                      className="absolute right-1 bottom-1 h-2.5 w-2.5 rounded-full border border-elevated"
                      style={{ backgroundColor: FRUIT_META[latestMoltNotice.dominantFruit].moltColor }}
                    />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-baseline justify-between gap-2">
                      <p className="font-storybook text-xs font-semibold text-ink">精装水彩长卷 + 3 套明信片</p>
                      <span className="font-storybook shrink-0 text-sm font-bold text-[#8F382E] tabular-nums">¥9.9</span>
                    </div>
                    <p className="mt-0.5 text-[11px] leading-snug text-muted">
                      私藏版与留白分享版 2x PNG · 单阶段买断
                    </p>
                    <div className="mt-2.5 grid grid-cols-2 gap-2">
                      <motion.button
                        type="button"
                        whileTap={motionPreset.tap}
                        onClick={() => {
                          onDismissMoltNotice();
                          onOpenExporter(latestMoltNotice, 'premium_scroll');
                        }}
                        className="min-h-[44px] rounded-2xl border border-soft bg-elevated px-2.5 text-xs font-medium text-ink transition hover:border-focus hover:bg-paper"
                      >
                        预览画卷
                      </motion.button>
                      <motion.button
                        type="button"
                        whileTap={motionPreset.tap}
                        onClick={() => {
                          onDismissMoltNotice();
                          onOpenPaywall(latestMoltNotice);
                        }}
                        className="min-h-[44px] rounded-2xl bg-[#8F382E] px-2.5 text-xs font-semibold text-[#FFFDF9] shadow-2xs transition hover:bg-[#7A2E25]"
                      >
                        ¥9.9 解锁
                      </motion.button>
                    </div>
                  </div>
                </div>
              </div>
            )}

            <div className="mt-2.5 grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => {
                  onDismissMoltNotice();
                  onOpenExporter(latestMoltNotice, 'free_card');
                }}
                className="tactile-press min-h-[44px] rounded-2xl border border-soft bg-elevated px-3 text-xs font-medium text-ink hover:border-focus hover:bg-surface"
              >
                免费轻分享卡
              </button>
              <button
                type="button"
                onClick={() => {
                  onDismissMoltNotice();
                  onOpenAlbum();
                }}
                className="tactile-press min-h-[44px] rounded-2xl border border-soft bg-elevated px-3 text-xs font-medium text-ink hover:border-focus hover:bg-surface"
              >
                翻开纪念册
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Crisis Support Card (Pre-LLM safety guard — always free & unblocked) */}
      <AnimatePresence>
        {latestReply?.isCrisis && (
          <motion.div
            initial={false}
            ref={replyCardRef}
            className="rounded-2xl border-2 border-[#8F382E] bg-elevated p-4 shadow-sm"
            role="alert"
          >
            <div className="flex items-start justify-between gap-2">
              <p className="text-xs font-semibold text-[#8F382E]">
                免费人工求助热线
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

      {/* Reserve the correction row as the editor folds, so the nod stays grounded. */}
      {!showReply && !crisis && !dockExpanded && (isResponding || replyId) && (
        <motion.div aria-hidden="true"
          initial={{ height: 0 }}
          animate={{ height: !silentMode && (isResponding || responseText) ? 54 : 40 }}
          transition={panelTransition}
        />
      )}

      {/* Leave just the correction control when there is no spoken reply. */}
        {showReply && latestReply && !latestReply.isCrisis && (
          <motion.div
            ref={replyCardRef}
            key={latestReply.entryId}
            initial={still ? false : { opacity: 0, y: 3 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: still ? 0 : 0.2, ease: 'easeOut' }}
            className={responseText ? 'parchment-note py-1.5 pl-3.5 pr-1' : undefined}
          >
            <div className="flex items-center justify-center gap-1">
              <p role="status" className={responseText ? 'font-storybook min-w-0 flex-1 pr-1 text-[14.5px] leading-relaxed text-ink [overflow-wrap:anywhere]' : 'sr-only'}>
                {responseText || '已存入日记。'}
                {latestReply.appleGrew && <span className="sr-only">树上多了一颗{FRUIT_META[displayedFruit].name}。</span>}
              </p>
              <button
                type="button"
                onClick={() => setFruitPickerOpen(open => !open)}
                aria-label={`${FRUIT_META[displayedFruit].name}，改选苹果`}
                aria-expanded={fruitPickerOpen}
                style={{ backgroundColor: FRUIT_META[displayedFruit].softColor }}
                className="inline-flex min-h-9 shrink-0 items-center gap-1 rounded-full border border-soft px-2.5 text-xs text-ink hover:border-focus"
              >
                {!latestReply.appleGrew && <FruitIcon fruitType={displayedFruit} className="h-5 w-5" />}
                <span>{FRUIT_META[displayedFruit].name}</span>
                <svg aria-hidden="true" className={`h-3 w-3 ${fruitPickerOpen ? 'rotate-180' : ''}`} viewBox="0 0 12 12" fill="none">
                  <path d="M2.5 4.5 6 8l3.5-3.5" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
              </button>
              <button
                type="button"
                onClick={() => {
                  setFruitPickerOpen(false);
                  onDismissReply();
                }}
                className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-xs text-muted hover:bg-[#3D2F26]/8 hover:text-ink"
                aria-label="收起回应"
              >
                ✕
              </button>
            </div>

            {fruitPickerOpen && (
              <div
                ref={fruitPickerRef}
                className="mt-2 grid grid-cols-2 gap-1.5 rounded-2xl border border-soft bg-surface/80 p-2"
                role="group"
                aria-label="改选这句记录的情绪苹果"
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
                      aria-label={meta.name}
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
    </div>
  );
}
