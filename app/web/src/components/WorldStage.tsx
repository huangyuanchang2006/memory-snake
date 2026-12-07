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
import { FRUIT_ORDER, MOLT_THRESHOLD } from '../lib/molt';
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
  onOpenArcade: () => void;
  onChangeReplyFruit: (entryId: string, fruitType: EmotionFruitType) => void;
  onDismissReply: () => void;
  onDismissMoltNotice: () => void;
  onSaveSnakeName: (name: string) => void;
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
  onOpenArcade,
  onChangeReplyFruit,
  onDismissReply,
  onDismissMoltNotice,
  onSaveSnakeName,
}: WorldStageProps) {
  const [fruitPickerOpen, setFruitPickerOpen] = useState(false);
  const [namingInline, setNamingInline] = useState(false);
  const [nameInput, setNameInput] = useState(snakeName);
  const [loftSpot, setLoftSpot] = useState<'rug' | 'loft'>('rug');
  const replyCardRef = useRef<HTMLDivElement | null>(null);
  const fruitPickerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (scene !== 'attic' || isRecording || isResponding || isComposing || latestReply) {
      setLoftSpot('rug');
    }
  }, [scene, isRecording, isResponding, isComposing, latestReply]);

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

  const commitInlineName = () => {
    const trimmed = nameInput.trim();
    if (trimmed) {
      onSaveSnakeName(trimmed);
    }
    setNamingInline(false);
  };

  const dockExpanded = isComposing || isRecording;
  const isSnakeOnLoft = scene === 'attic' && loftSpot === 'loft' && posture === 'idle';

  return (
    <div className="flex w-full flex-col gap-2.5">
      {/* Main 3:4 Hand-Drawn Diorama Stage — fills mobile cleanly without void & scales unclipped on short desktops */}
      <section
        style={{
          width: dockExpanded
            ? 'min(100%, calc(min(540px, 100dvh - 365px) * 0.75))'
            : 'min(100%, calc(min(620px, 100dvh - 172px) * 0.75))',
        }}
        className="storybook-frame relative mx-auto aspect-[3/4] overflow-hidden transition-[width] duration-200 ease-out"
        aria-label={scene === 'attic' ? '室内半地穴弧顶 Loft 洞屋场景' : '室外山丘苹果树小院场景'}
      >
        <div className="relative h-full w-full overflow-hidden bg-[#FAF5EB]">
          {/* Full-clarity character-free watercolor background */}
          <AnimatePresence mode="wait">
            <motion.img
              key={scene}
              src={
                scene === 'attic'
                  ? `${import.meta.env.BASE_URL}art/bg-attic-day.png`
                  : `${import.meta.env.BASE_URL}art/bg-yard-hill.png`
              }
              alt={scene === 'attic' ? '手绘室内半地穴弧顶 Loft 洞屋底图' : '手绘室外山丘苹果树小院底图'}
              initial={{ opacity: 0.2 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0.2 }}
              transition={{ duration: 0.24, ease: 'easeOut' }}
              className="absolute inset-0 h-full w-full select-none object-cover"
              draggable={false}
            />
          </AnimatePresence>

          {/* Top-left Hand-Cut Timber Door / Window Scene Switcher */}
          <div className="absolute top-2 left-2 z-20">
            <div
              className="wood-plaque inline-flex items-center p-0.5"
              role="tablist"
              aria-label="切换室内洞屋与室外小院"
            >
              <button
                type="button"
                role="tab"
                aria-selected={scene === 'attic'}
                onClick={() => onSceneChange('attic')}
                className={`inline-flex items-center gap-1 rounded-[8px] font-medium whitespace-nowrap transition ${
                  dockExpanded ? 'min-h-[28px] px-1.5 py-0.5 text-[11px]' : 'min-h-[34px] px-2.5 py-1 text-xs'
                } ${
                  scene === 'attic'
                    ? 'bg-[#D6B180]/85 text-[#2F2923] shadow-[inset_0_1px_0_rgba(255,250,240,0.65)]'
                    : 'text-[#625243] hover:text-[#2F2923]'
                }`}
              >
                <WoodDoorIcon />
                <span>洞屋</span>
              </button>
              <span className="mx-0.5 h-3.5 w-px bg-[#3D2F26]/22" aria-hidden="true" />
              <button
                type="button"
                role="tab"
                aria-selected={scene === 'yard'}
                onClick={() => onSceneChange('yard')}
                className={`inline-flex items-center gap-1 rounded-[8px] font-medium whitespace-nowrap transition ${
                  dockExpanded ? 'min-h-[28px] px-1.5 py-0.5 text-[11px]' : 'min-h-[34px] px-2.5 py-1 text-xs'
                } ${
                  scene === 'yard'
                    ? 'bg-[#C7DAA8]/85 text-[#2F2923] shadow-[inset_0_1px_0_rgba(255,252,245,0.65)]'
                    : 'text-[#625243] hover:text-[#2F2923]'
                }`}
              >
                <LeafWindowIcon />
                <span>小院</span>
              </button>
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
              <span className="text-[10px] font-normal text-[#6C5846]">
                {Math.min(activeStageEntryCount, MOLT_THRESHOLD)}/{MOLT_THRESHOLD}
              </span>
            )}
          </button>

          {/* Gentle inline naming chip in attic if user skipped naming */}
          {scene === 'attic' && !snakeName && (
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

          {/* Hobbiton Loft Direct Interactive Props: Loft Quilt Nook, Left Bookshelf, Center Round Door & Right Arcade Cabinet */}
          {scene === 'attic' && (
            <>
              {/* Upper-left Loft Quilt Nook — lets user invite the snake up to nap on the sunlit loft */}
              <button
                type="button"
                onClick={() => setLoftSpot((spot) => (spot === 'loft' ? 'rug' : 'loft'))}
                className="group absolute top-[27%] left-[2%] z-10 h-[14%] w-[32%] min-h-[40px] cursor-pointer rounded-2xl focus:outline-none focus-visible:ring-2 focus-visible:ring-[#3D2F26]"
                aria-label={isSnakeOnLoft ? '唤小蛇回到楼下地毯' : '让小蛇爬上 Loft 暖垫打盹'}
              >
                <span className="pointer-events-none absolute -bottom-2 left-2 rounded-md border border-[#3D2F26]/55 bg-[#FAF5EB]/94 px-1.5 py-0.5 text-[10px] whitespace-nowrap text-[#523B26] opacity-0 transition group-hover:opacity-100 group-focus-visible:opacity-100">
                  {isSnakeOnLoft ? '回楼下地毯' : '上 Loft 晒太阳'}
                </span>
              </button>

              {/* Left Ground-Floor Keepsake Bookshelf Hit Area (aligned to x=5..29%, y=51..68%) */}
              <button
                type="button"
                onClick={onOpenAlbum}
                className="group absolute top-[49%] left-[4%] z-10 h-[20%] w-[26%] min-h-[44px] min-w-[44px] cursor-pointer rounded-2xl focus:outline-none focus-visible:ring-2 focus-visible:ring-[#3D2F26]"
                aria-label="点击木架上的红布蜕皮纪念册"
              >
                <span className="pointer-events-none absolute -bottom-1 left-1 rounded-md border border-[#3D2F26]/55 bg-[#FAF5EB]/94 px-1.5 py-0.5 text-[10px] whitespace-nowrap text-[#523B26] opacity-0 transition group-hover:opacity-100 group-focus-visible:opacity-100">
                  翻开纪念册
                </span>
              </button>

              {/* Center-Back Hobbiton Round Wooden Door Hit Area (aligned to x=41..65%, y=37..56%) — click door to step out into the yard */}
              <button
                type="button"
                onClick={() => onSceneChange('yard')}
                className="group absolute top-[37%] left-[41%] z-10 h-[20%] w-[24%] min-h-[44px] min-w-[44px] cursor-pointer rounded-full transition hover:bg-[#FAF5EB]/14 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#3D2F26]"
                aria-label="推开圆木门走出室外小院"
              >
                <span className="pointer-events-none absolute -bottom-2 left-1/2 -translate-x-1/2 rounded-md border border-[#3D2F26]/60 bg-[#FAF2E4]/95 px-2 py-0.5 text-[10px] font-medium whitespace-nowrap text-[#3D2F26] opacity-0 shadow-2xs transition group-hover:opacity-100 group-focus-visible:opacity-100">
                  推门去小院
                </span>
              </button>

              {/* Separate layered hand-painted honey-oak vintage arcade cabinet in right corner (Hobbit-scale) */}
              <button
                type="button"
                onClick={onOpenArcade}
                className="group absolute right-[4.5%] bottom-[27%] z-10 w-[21%] min-w-[58px] max-w-[92px] cursor-pointer rounded-2xl transition-transform duration-200 hover:-translate-y-1 hover:scale-[1.02] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#3D2F26]"
                aria-label="走近复古落地游戏机玩 Nokia 6230 贪吃蛇"
              >
                <div className="relative w-full">
                  {/* Tight foot-contact shadow pinned directly under the cabinet base */}
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute bottom-[0.5%] left-1/2 h-[7%] w-[82%] -translate-x-1/2 rounded-full mix-blend-multiply"
                    style={{
                      background:
                        'radial-gradient(ellipse at center, rgba(61, 47, 38, 0.44) 0%, rgba(61, 47, 38, 0.16) 58%, transparent 78%)',
                    }}
                  />
                  <img
                    src={`${import.meta.env.BASE_URL}art/prop-arcade-cabinet.png`}
                    alt="水彩手绘复古落地游戏机"
                    draggable={false}
                    className="relative z-10 w-full select-none object-contain"
                  />
                </div>
                {/* Quiet brass-wood maker's plate tucked flush below cabinet feet */}
                <span
                  className={`relative z-20 -mt-1.5 inline-block rounded-[5px] border border-[#5A402A]/55 bg-[#EFE0C4]/92 font-medium whitespace-nowrap text-[#4A3524] transition group-hover:bg-[#E5CEAA] ${
                    dockExpanded ? 'px-1.5 py-0.5 text-[8.5px]' : 'px-1.5 py-0.5 text-[9.5px]'
                  }`}
                >
                  游戏机 · 6230
                </span>
              </button>
            </>
          )}

          {/* Scene-aware Companion Snake Anchor (rug center / Loft quilt nook / yard sunlit clearing) */}
          <div
            className={`pointer-events-none absolute z-20 flex w-full -translate-x-1/2 justify-center transition-[left,bottom] duration-300 ease-out ${
              isSnakeOnLoft
                ? 'bottom-[64.5%] left-[18.5%]'
                : scene === 'attic'
                  ? 'bottom-[13%] left-[49%]'
                  : 'bottom-[14.5%] left-1/2'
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
                    className="pointer-events-none absolute bottom-[6%] left-[68%] z-30 h-9 w-9 sm:h-10 sm:w-10"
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

              <div className="pointer-events-auto flex w-full justify-center">
                <SnakeCharacter
                  fruitType={activeSnakeFruit}
                  posture={posture}
                  name={snakeName}
                  sizeClassName={
                    isSnakeOnLoft
                      ? 'w-[17%] min-w-[52px] max-w-[74px]'
                      : 'w-[36%] min-w-[88px] max-w-[164px]'
                  }
                  onClick={() => {
                    if (isSnakeOnLoft) {
                      setLoftSpot('rug');
                    }
                    onTapSnake();
                  }}
                />
              </div>
            </div>
          </div>

          {/* Show transient listening/responding cue ONLY during active listening — zero idle pill clutter */}
          <AnimatePresence>
            {(isRecording || isResponding) && (
              <motion.div
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: 6 }}
                className="pointer-events-none absolute inset-x-4 bottom-2.5 z-20 flex justify-center"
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
                      onOpenAlbum();
                    }}
                    className="rounded-lg border border-[#3D2F26] bg-[#3D2F26] px-3 py-1 text-[11px] text-[#FAF5EB]"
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
