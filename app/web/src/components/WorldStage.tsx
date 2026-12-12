import { useEffect, useRef, useState } from 'react';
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
import { GreenhouseBackdrop } from './GreenhouseBackdrop';
import { FRUIT_ORDER, MOLT_THRESHOLD } from '../lib/molt';
import {
  GARDEN_CROPS,
  GARDEN_SLOT_ANCHORS,
  SHOP_ITEMS,
  type GardenState,
  type HarvestResult,
  type ShopItemId,
  getSlotGrowthStage,
} from '../lib/garden';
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
  scene: SceneId;
  isScenePreview: boolean;
  greenhouseUnlocked: boolean;
  onOpenScenePaywall: () => void;
  snakeName: string;
  activeSnakeFruit: EmotionFruitType;
  activeStageIndex: number;
  activeStageEntryCount: number;
  silentMode: boolean;
  isResponding: boolean;
  isRecording: boolean;
  isComposing?: boolean;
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
  onHarvestCrop: (slotId: string) => HarvestResult | null;
  onOpenShop: () => void;
}

function WoodDoorIcon() {
  return (
    <svg viewBox="0 0 20 20" className="h-3.5 w-3.5 shrink-0" fill="none" aria-hidden="true">
      <circle cx="10" cy="10.5" r="6.5" fill="#D8A66E" stroke="#3D2F26" strokeWidth="1.5" />
      <path d="M10 4.2v12.6M7.2 5v11M12.8 5v11" stroke="#8C6545" strokeWidth="0.9" opacity="0.7" />
      <circle cx="13.2" cy="10.5" r="1.1" fill="#3D2F26" />
      <path d="M3 17h14" stroke="#3D2F26" strokeWidth="1.5" strokeLinecap="round" />
    </svg>
  );
}

function LeafWindowIcon() {
  return (
    <svg viewBox="0 0 20 20" className="h-3.5 w-3.5 shrink-0" fill="none" aria-hidden="true">
      <path
        d="M15.5 4.5C10.5 4.5 6 7.5 5 14.5c4.5-.5 9-3.2 10.5-10Z"
        fill="#9EB88C"
        stroke="#3D2F26"
        strokeWidth="1.5"
        strokeLinejoin="round"
      />
      <path d="M4.5 15.5c2.2-2.2 4.8-4.5 8-6.5" stroke="#3D2F26" strokeWidth="1.3" strokeLinecap="round" />
    </svg>
  );
}

function GreenhouseIcon() {
  return (
    <svg viewBox="0 0 20 20" className="h-3.5 w-3.5 shrink-0" aria-hidden="true">
      <path d="M3 17V8l7-5 7 5v9Z" fill="#a9b6ab" stroke="#3D2F26" strokeWidth="1.4" strokeLinejoin="round" />
      <path d="M3 9h14M10 3v14" fill="none" stroke="#3D2F26" strokeWidth="1.2" />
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
        fill="#C96458"
        stroke="#3D2F26"
        strokeWidth="1.5"
        strokeLinejoin="round"
      />
      <path
        d="M5 17.5A1.5 1.5 0 0 1 6.5 16h10v2.5h-10A1.5 1.5 0 0 1 5 17.5Z"
        fill="#FAF5EB"
        stroke="#3D2F26"
        strokeWidth="1.4"
      />
      <path d="M8 8.2h5.5M8 11h4" stroke="#FAF5EB" strokeWidth="1.3" strokeLinecap="round" />
    </svg>
  );
}

export function WorldStage({
  scene,
  isScenePreview,
  greenhouseUnlocked,
  onOpenScenePaywall,
  snakeName,
  activeSnakeFruit,
  activeStageIndex,
  activeStageEntryCount,
  silentMode,
  isResponding,
  isRecording,
  isComposing = false,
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
  const [yardSpot, setYardSpot] = useState<'courtyard' | 'bench' | 'bridge'>('courtyard');
  const [yardPanHintVisible, setYardPanHintVisible] = useState(true);
  const [floatingPops, setFloatingPops] = useState<
    Array<{ id: string; xPct: number; yPct: number; reward: number; isRare: boolean }>
  >([]);
  const [leafPulse, setLeafPulse] = useState(0);
  const [nudgeSlotId, setNudgeSlotId] = useState<string | null>(null);
  const [gardenNowMs, setGardenNowMs] = useState(() => Date.now());

  useEffect(() => {
    if (scene !== 'yard') return;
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
    if (scene !== 'yard' || isRecording || isResponding || isComposing || latestReply) {
      setYardSpot('courtyard');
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

  const handleHarvestSlot = (slotId: string, xPct: number, yPct: number) => {
    if (dragPanRef.current.moved) return;
    const result = onHarvestCrop(slotId);
    if (!result) return;

    playHarvestChime(result.rarity === 'rare');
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
        <div className="relative h-full w-full overflow-hidden bg-[#FAF5EB]">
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
            <GreenhouseBackdrop />
          ) : (
            /* Wide 3:2 Hobbiton Exterior Panorama — single-finger touch / mouse drag horizontal panning */
            <div
              ref={yardScrollerRef}
              onScroll={() => {
                if (yardPanHintVisible) setYardPanHintVisible(false);
              }}
              onPointerDown={(e) => {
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
                  className="h-full w-full select-none object-cover"
                  draggable={false}
                />

                {/* Perspective-locked multi-stage garden crops aligned 1:1 to tilled soil ridges */}
                {GARDEN_SLOT_ANCHORS.map((anchor) => {
                  const slot = garden.slots.find((item) => item.slotId === anchor.id);
                  if (!slot) return null;
                  const stage = getSlotGrowthStage(slot, gardenNowMs);
                  const isReady = stage === 'ready';
                  const meta = GARDEN_CROPS[slot.cropType];
                  const stageLabel =
                    stage === 'ready'
                      ? slot.rarity === 'rare'
                        ? meta.rareName
                        : meta.name
                      : stage === 'unripe'
                        ? `青涩的${meta.name}（快熟了）`
                        : stage === 'leafy'
                          ? `抽叶开花的${meta.name}`
                          : `刚冒芽的${meta.name}`;
                  const isNudged = nudgeSlotId === anchor.id;

                  return (
                    <div
                      key={anchor.id}
                      style={{
                        left: `${anchor.xPct}%`,
                        top: `${anchor.yPct}%`,
                        width: `${anchor.sizePct}%`,
                        zIndex: 10 + Math.round(anchor.yPct / 10),
                        transform: 'translate(-50%, -84%)',
                      }}
                      className="absolute aspect-square min-h-[26px] min-w-[26px]"
                    >
                      <motion.button
                        key={`${stage}-${slot.cropType}-${slot.rarity}`}
                        type="button"
                        initial={{ opacity: 0.25, scale: 0.82 }}
                        animate={
                          isNudged
                            ? {
                                opacity: 1,
                                scale: 1,
                                rotate: [
                                  anchor.tiltDeg ?? 0,
                                  (anchor.tiltDeg ?? 0) - 7,
                                  (anchor.tiltDeg ?? 0) + 6,
                                  anchor.tiltDeg ?? 0,
                                ],
                              }
                            : { opacity: 1, scale: 1, rotate: anchor.tiltDeg ?? 0 }
                        }
                        whileHover={isReady ? { scale: 1.1 } : { scale: 1.04 }}
                        whileTap={{ scale: 0.92 }}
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
                        className={`group flex h-full w-full items-end justify-center rounded-full transition focus:outline-none focus-visible:ring-2 focus-visible:ring-[#3D2F26] ${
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
                          className="h-full w-full"
                        />
                      </motion.button>
                    </div>
                  );
                })}

                {/* Floating +1 / +3 dew leaf harvest feedback */}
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
                          ? 'border-[#C59663] bg-[#FFF5D9]/95 text-[#6D4822]'
                          : 'border-[#3D2F26]/35 bg-[#FAF5EB]/95 text-[#3D2F26]'
                      }`}
                      aria-hidden="true"
                    >
                      +{pop.reward} 露叶
                    </motion.div>
                  ))}
                </AnimatePresence>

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
                    if (dragPanRef.current.moved) return;
                    onSceneChange('attic');
                  }}
                  className="group absolute top-[38.5%] left-[43.5%] z-10 h-[17.5%] w-[12.5%] min-h-[44px] min-w-[44px] cursor-pointer rounded-full transition hover:bg-[#FAF5EB]/14 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#3D2F26]"
                  aria-label="推开山丘圆木门回到室内洞屋"
                >
                  <span className="pointer-events-none absolute -bottom-2 left-1/2 -translate-x-1/2 rounded-md border border-[#3D2F26]/60 bg-[#FAF2E4]/95 px-2 py-0.5 text-[10px] font-medium whitespace-nowrap text-[#3D2F26] opacity-0 shadow-2xs transition group-hover:opacity-100 group-focus-visible:opacity-100">
                    推门回洞屋
                  </span>
                </button>

                {/* Courtyard Wooden Bench (x=60..69.5%, y=48..57%) -> Invite snake to sit by the bench */}
                <button
                  type="button"
                  onClick={() => {
                    if (dragPanRef.current.moved) return;
                    setYardSpot((spot) => (spot === 'bench' ? 'courtyard' : 'bench'));
                  }}
                  className="group absolute top-[48%] left-[60%] z-10 h-[9.5%] w-[9.5%] min-h-[36px] min-w-[36px] cursor-pointer rounded-xl transition hover:bg-[#FAF5EB]/12 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#3D2F26]"
                  aria-label={yardSpot === 'bench' ? '唤小蛇回到圆门前石板地' : '让小蛇去木长椅旁晒太阳'}
                >
                  <span className="pointer-events-none absolute -bottom-2 left-1/2 -translate-x-1/2 rounded-md border border-[#3D2F26]/55 bg-[#FAF5EB]/94 px-1.5 py-0.5 text-[10px] whitespace-nowrap text-[#523B26] opacity-0 transition group-hover:opacity-100 group-focus-visible:opacity-100">
                    {yardSpot === 'bench' ? '回石板小院' : '去长椅晒太阳'}
                  </span>
                </button>

                {/* Arched Stone Bridge over Stream (x=70..92%, y=69..87%) -> Invite snake near the bridge */}
                <button
                  type="button"
                  onClick={() => {
                    if (dragPanRef.current.moved) return;
                    setYardSpot((spot) => (spot === 'bridge' ? 'courtyard' : 'bridge'));
                  }}
                  className="group absolute top-[69%] left-[70%] z-10 h-[18%] w-[22%] min-h-[44px] min-w-[44px] cursor-pointer rounded-2xl transition hover:bg-[#FAF5EB]/12 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#3D2F26]"
                  aria-label={yardSpot === 'bridge' ? '唤小蛇回到圆门前石板地' : '让小蛇去小溪石拱桥边听水声'}
                >
                  <span className="pointer-events-none absolute -top-2 left-1/2 -translate-x-1/2 rounded-md border border-[#3D2F26]/55 bg-[#FAF5EB]/94 px-1.5 py-0.5 text-[10px] whitespace-nowrap text-[#523B26] opacity-0 transition group-hover:opacity-100 group-focus-visible:opacity-100">
                    {yardSpot === 'bridge' ? '回石板小院' : '去石桥听水声'}
                  </span>
                </button>

                {/* Yard Companion Snake Anchor — moves naturally with the wide panorama */}
                <div
                  className={`pointer-events-none absolute z-20 -translate-x-1/2 transition-[left,bottom] duration-300 ease-out ${
                    yardSpot === 'bench'
                      ? 'bottom-[39%] left-[64.5%]'
                      : yardSpot === 'bridge'
                        ? 'bottom-[17%] left-[81.5%]'
                        : 'bottom-[22%] left-[49.5%]'
                  }`}
                >
                  <div className="relative flex justify-center">
                    <AnimatePresence>
                      {latestReply && !latestReply.isCrisis && (
                        <motion.div
                          key={`yard-drop-${latestReply.entryId}-${displayedFruit}`}
                          initial={{ y: -22, opacity: 0, scale: 0.72 }}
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
                        posture={posture}
                        name={snakeName}
                        sizeClassName={
                          yardSpot === 'bench'
                            ? 'w-[62px] sm:w-[70px]'
                            : yardSpot === 'bridge'
                              ? 'w-[76px] sm:w-[88px]'
                              : 'w-[82px] sm:w-[94px]'
                        }
                        onClick={() => {
                          if (dragPanRef.current.moved) return;
                          if (yardSpot !== 'courtyard') setYardSpot('courtyard');
                          onTapSnake();
                        }}
                      />
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}

          {!isRecording && !isResponding && !dockExpanded && !latestReply?.isCrisis && (
            <button
              type="button"
              onClick={onOpenBreathwork}
              aria-label="打开极简呼吸与正念练习"
              className={`paper-tag-btn absolute left-2.5 z-20 inline-flex min-h-9 items-center gap-1 bg-[#FAF5EB]/95 px-2 text-xs font-medium text-[#3D2F26] hover:bg-[#F3EDE2] focus-visible:ring-2 focus-visible:ring-[#3D2F26] ${isScenePreview ? 'bottom-[5rem]' : 'bottom-2.5'}`}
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
              className="paper-tag-btn absolute right-2.5 bottom-3 z-20 inline-flex min-h-[34px] items-center gap-1.5 bg-[#FAF5EB]/92 px-2.5 py-1 text-[11.5px] font-medium text-[#3D2F26] shadow-2xs transition hover:border-[#3D2F26] hover:bg-[#FAF5EB]"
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
              <span className="rounded-full border border-[#3D2F26]/35 bg-[#FAF5EB]/88 px-2.5 py-0.5 text-[10px] text-[#523B26] shadow-2xs">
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
                <div className="parchment-note max-w-[330px] bg-[#FAF5EB]/95 px-3 py-1.5 text-center text-[11.5px] leading-snug text-[#3D2F26] shadow-sm">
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
                'radial-gradient(circle at 50% 42%, rgba(255, 224, 178, 0.08) 0%, rgba(45, 31, 22, 0.28) 100%)',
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
                    className={`inline-flex items-center gap-0.5 rounded-[8px] px-1.5 font-medium whitespace-nowrap transition ${dockExpanded ? 'min-h-7 text-[11px]' : 'min-h-[34px] text-xs'} ${
                      scene === id
                        ? 'bg-[#D6B180]/85 text-[#2F2923] shadow-[inset_0_1px_0_rgba(255,250,240,0.65)]'
                        : 'text-[#625243] hover:text-[#2F2923]'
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
            className={`cloth-badge absolute top-2 right-2 z-20 inline-flex items-center font-medium whitespace-nowrap text-[#2F2923] transition hover:-translate-y-0.5 focus-visible:ring-2 focus-visible:ring-[#3D2F26] ${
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
                <div className="flex items-center gap-1 rounded-xl border-[1.5px] border-[#3D2F26] bg-[#FAF5EB]/96 px-2.5 py-1 shadow-xs">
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
                    className="w-22 bg-transparent text-xs text-[#2F2923] outline-none"
                    autoFocus
                  />
                  <button
                    type="button"
                    onClick={commitInlineName}
                    className="rounded-lg bg-[#3D2F26] px-2 py-0.5 text-[10px] text-[#FAF5EB]"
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
                  className="min-h-[32px] rounded-xl border border-[#3D2F26]/45 bg-[#FAF5EB]/90 px-2.5 py-0.5 text-[11px] text-[#6C6156] hover:border-[#3D2F26] hover:text-[#2F2923]"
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
                onClick={() => setLoftSpot((spot) => (spot === 'loft' ? 'rug' : 'loft'))}
                className="group absolute top-[22%] left-[4%] z-10 h-[12%] w-[48%] min-h-[40px] cursor-pointer rounded-2xl transition hover:bg-[#FAF5EB]/10 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#3D2F26]"
                aria-label={isSnakeOnLoft ? '唤小蛇回到楼下石板地' : '让小蛇爬上 Loft 暖垫打盹'}
              >
                <span className="pointer-events-none absolute -bottom-2 left-3 rounded-md border border-[#3D2F26]/55 bg-[#FAF5EB]/94 px-1.5 py-0.5 text-[10px] whitespace-nowrap text-[#523B26] opacity-0 transition group-hover:opacity-100 group-focus-visible:opacity-100">
                  {isSnakeOnLoft ? '回楼下石板地' : '上 Loft 晒太阳'}
                </span>
              </button>

              {/* Center-left Hobbiton Green Round Door (x=21..41%, y=40..56%) — step out into the yard */}
              <button
                type="button"
                onClick={() => onSceneChange('yard')}
                className="group absolute top-[40%] left-[21%] z-10 h-[16%] w-[20%] min-h-[44px] min-w-[44px] cursor-pointer rounded-full transition hover:bg-[#FAF5EB]/14 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#3D2F26]"
                aria-label="推开绿色圆木门走出室外小院"
              >
                <span className="pointer-events-none absolute -bottom-2 left-1/2 -translate-x-1/2 rounded-md border border-[#3D2F26]/60 bg-[#FAF2E4]/95 px-2 py-0.5 text-[10px] font-medium whitespace-nowrap text-[#3D2F26] opacity-0 shadow-2xs transition group-hover:opacity-100 group-focus-visible:opacity-100">
                  推门去小院
                </span>
              </button>

              {/* Upper-right PHOTO ALBUM Wall Shelf (x=83..96%, y=39..50%) — open Keepsake Album */}
              <button
                type="button"
                onClick={onOpenAlbum}
                className="group absolute top-[39%] left-[83%] z-10 h-[11%] w-[13%] min-h-[44px] min-w-[44px] cursor-pointer rounded-xl transition hover:bg-[#FAF5EB]/14 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#3D2F26]"
                aria-label="点击右侧壁架上的蜕皮纪念册（PHOTO ALBUM）"
              >
                <span className="pointer-events-none absolute -bottom-2 right-0 rounded-md border border-[#3D2F26]/55 bg-[#FAF5EB]/94 px-1.5 py-0.5 text-[10px] whitespace-nowrap text-[#523B26] opacity-0 transition group-hover:opacity-100 group-focus-visible:opacity-100">
                  翻开纪念册
                </span>
              </button>

              {/* Mid-right Oval Cushion Stone Terrace (x=72..94%, y=47..55%) — 3rd snake resting spot */}
              <button
                type="button"
                onClick={() => setLoftSpot((spot) => (spot === 'terrace' ? 'rug' : 'terrace'))}
                className="group absolute top-[47%] left-[72%] z-10 h-[8%] w-[22%] min-h-[36px] cursor-pointer rounded-2xl transition hover:bg-[#FAF5EB]/12 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#3D2F26]"
                aria-label={isSnakeOnTerrace ? '唤小蛇回到楼下石板地' : '让小蛇趴到椭圆软垫石台歇息'}
              >
                <span className="pointer-events-none absolute -bottom-2 right-1 rounded-md border border-[#3D2F26]/55 bg-[#FAF5EB]/94 px-1.5 py-0.5 text-[10px] whitespace-nowrap text-[#523B26] opacity-0 transition group-hover:opacity-100 group-focus-visible:opacity-100">
                  {isSnakeOnTerrace ? '回楼下石板地' : '去软垫石台歇会'}
                </span>
              </button>

              {/* Lower-right Sunken Retro Arcade Alcove (x=67..92%, y=55..76%) — baked into master v5 */}
              <button
                type="button"
                onClick={onOpenArcade}
                className="group absolute top-[55%] left-[67%] z-10 h-[21%] w-[25%] min-h-[54px] min-w-[54px] cursor-pointer rounded-2xl transition hover:bg-[#FAF5EB]/10 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#3D2F26]"
                aria-label="走近下沉壁龛里的复古街机玩 Nokia 6230 贪吃蛇"
              >
                <span
                  className={`pointer-events-none absolute -bottom-2 left-1/2 -translate-x-1/2 rounded-[5px] border border-[#5A402A]/60 bg-[#EFE0C4]/94 font-medium whitespace-nowrap text-[#4A3524] shadow-2xs transition group-hover:bg-[#E5CEAA] ${
                    dockExpanded ? 'px-1.5 py-0.5 text-[8.5px]' : 'px-1.5 py-0.5 text-[9.5px]'
                  }`}
                >
                  游戏机 · 6230
                </span>
              </button>
            </>
          )}

          {scene === 'greenhouse' && !isScenePreview && (['rug', 'chair', 'shelf'] as const).map((id) => {
            const spot = greenhouseSpots[id];
            const label = id !== 'rug' && activeGreenhouseSpot === id ? '回地毯' : spot.label;
            return (
              <button
                key={id}
                type="button"
                onClick={() => setGreenhouseSpot((previous) => previous === id ? 'rug' : id)}
                className={`group absolute z-10 min-h-9 rounded-2xl focus-visible:ring-2 focus-visible:ring-[#FAF5EB] hover:bg-[#FAF5EB]/12 ${spot.hotspot}`}
                aria-label={`让小蛇${label === spot.label ? `去${label}歇息` : label}`}
              >
                <span className="pointer-events-none absolute right-0 -bottom-2 rounded-md bg-[#FAF5EB]/95 px-1.5 py-0.5 text-[10px] whitespace-nowrap opacity-0 transition group-hover:opacity-100 group-focus-visible:opacity-100">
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
                      initial={{ y: -22, opacity: 0, scale: 0.72 }}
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
                            'radial-gradient(ellipse at center, rgba(61, 47, 38, 0.32) 0%, transparent 74%)',
                        }}
                      />
                      <FruitIcon fruitType={displayedFruit} className="relative z-10 h-full w-full" />
                    </motion.div>
                  )}
                </AnimatePresence>

                <div className="flex w-full justify-center [&>button]:pointer-events-auto">
                  <SnakeCharacter
                    fruitType={activeSnakeFruit}
                    posture={posture}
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
                      onTapSnake();
                    }}
                  />
                </div>
              </div>
            </div>
          )}

          {isScenePreview && (
            <aside className="parchment-note absolute inset-x-2 bottom-2 z-30 px-2.5 py-1.5 text-[#3D2F26]">
              <p className="text-[10px] font-semibold">
                预览 · {SCENE_META.greenhouse.name}（单场景买断 ¥{SCENE_META.greenhouse.priceYuan}）
              </p>
              <div className="mt-1 flex gap-2 text-xs">
                <button
                  type="button"
                  onClick={onOpenScenePaywall}
                  disabled={latestReply?.isCrisis}
                  className="min-h-8 rounded-lg bg-[#8F382E] px-2.5 font-semibold text-[#FAF5EB] disabled:opacity-50"
                >
                  ¥9.9 解锁场景
                </button>
                <button
                  type="button"
                  onClick={() => onSceneChange('attic')}
                  className="min-h-8 rounded-lg border border-[#8C6545]/55 px-2.5"
                >
                  回洞屋
                </button>
              </div>
            </aside>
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
                <span className="rounded-full border border-[#3D2F26]/40 bg-[#FAF5EB]/94 px-3 py-1 text-[11px] text-[#523B26] shadow-2xs">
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
                className="mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border-2 bg-[#FAF5EB] p-1"
                style={{ borderColor: FRUIT_META[latestMoltNotice.dominantFruit].moltColor }}
              >
                <FruitIcon fruitType={latestMoltNotice.dominantFruit} className="h-7 w-7" />
              </span>
              <div className="min-w-0 flex-1">
                <p className="text-xs font-semibold text-[#2F2923]">
                  第 {latestMoltNotice.index} 阶段蜕皮完成 · 化作「
                  {FRUIT_META[latestMoltNotice.dominantFruit].name}」色泽
                </p>
                <p className="mt-0.5 text-[11px] leading-relaxed text-[#6C6156]">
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
                        : 'border-[#B68D65] bg-[#F7ECDA] text-[#5A4635] hover:border-[#8C6545]'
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
                    className="rounded-lg border border-[#3D2F26]/35 bg-[#FAF5EB] px-3 py-1 text-[11px] text-[#2F2923] hover:border-[#3D2F26]"
                  >
                    免费轻分享卡
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      onDismissMoltNotice();
                      onOpenAlbum();
                    }}
                    className="rounded-lg border border-[#3D2F26]/35 bg-[#FAF5EB] px-3 py-1 text-[11px] text-[#2F2923] hover:border-[#3D2F26]"
                  >
                    翻开纪念册
                  </button>
                  <button
                    type="button"
                    onClick={onDismissMoltNotice}
                    className="rounded-lg border border-[#3D2F26]/35 px-3 py-1 text-[11px] text-[#6C6156]"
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
            className="rounded-2xl border-2 border-[#8F382E] bg-[#FAF5EB] p-4 shadow-sm"
            role="alert"
          >
            <div className="flex items-start justify-between gap-2">
              <p className="text-xs font-semibold text-[#8F382E]">
                请先照顾好此刻的自己 · 免费人工求助热线
              </p>
              <button
                type="button"
                onClick={onDismissReply}
                className="-mr-2 -mt-2 flex min-h-[40px] min-w-[40px] items-center justify-center text-xs text-[#6C6156] hover:text-[#2F2923]"
              >
                收起
              </button>
            </div>
            <p className="mt-1 text-xs leading-relaxed text-[#2F2923]">{latestReply.reply}</p>
            <ul className="mt-2.5 space-y-1.5">
              {(latestReply.crisisResources ?? []).map((item) => (
                <li
                  key={item.phone}
                  className="flex flex-wrap items-baseline justify-between gap-1 rounded-xl border border-[#3D2F26]/20 bg-[#F3EDE2] px-3 py-1.5 text-xs"
                >
                  <span className="font-medium text-[#2F2923]">{item.name}</span>
                  <span className="font-mono font-semibold text-[#8F382E]">{item.phone}</span>
                  <span className="w-full text-[10px] text-[#6C6156]">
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
                <p className="font-storybook pt-1 text-[14.5px] leading-relaxed text-[#2F2923]">
                  {latestReply.reply}
                </p>
              ) : (
                <p className="pt-1 text-xs text-[#6C6156]">纯静默模式 · 小蛇用动作安静接住了你</p>
              )}
              <button
                type="button"
                onClick={() => {
                  setFruitPickerOpen(false);
                  onDismissReply();
                }}
                className="-mr-2 -mt-1 flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-xs text-[#6C6156] hover:bg-[#3D2F26]/8 hover:text-[#2F2923]"
                aria-label="收起回应"
              >
                ✕
              </button>
            </div>

            <div className="mt-1.5 flex items-center justify-between gap-2 border-t border-[#3D2F26]/12 pt-2">
              <button
                type="button"
                onClick={() => setFruitPickerOpen((open) => !open)}
                className="inline-flex min-h-[34px] items-center gap-1.5 rounded-full border border-[#3D2F26]/35 bg-[#FAF5EB] px-2.5 py-1 text-[11px] text-[#2F2923] hover:border-[#3D2F26]"
              >
                <FruitIcon fruitType={displayedFruit} className="h-4.5 w-4.5" />
                <span>化作一颗「{FRUIT_META[displayedFruit].name}」· 轻点可改</span>
              </button>
            </div>

            {fruitPickerOpen && (
              <div
                ref={fruitPickerRef}
                className="mt-2 grid grid-cols-2 gap-1.5 rounded-xl border border-[#3D2F26]/25 bg-[#EFE6D7]/80 p-2"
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
                      className={`flex min-h-[38px] items-center gap-2 rounded-xl border px-2.5 py-1 text-left text-[11px] transition ${
                        isSelected
                          ? 'border-[#3D2F26] bg-[#FAF5EB] font-semibold text-[#2F2923]'
                          : 'border-[#3D2F26]/20 bg-[#FAF5EB]/70 text-[#6C6156] hover:border-[#3D2F26]/60'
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
