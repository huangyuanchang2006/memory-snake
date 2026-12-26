import { useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  SHOP_ITEMS,
  type ShopItemDefinition,
  type ShopItemId,
  type ShopState,
} from '../lib/garden';
import { useRestrainedMotion } from '../lib/motion';
import { GlimmerIcon, ShopItemArt } from './GardenArt';

interface YardShopModalProps {
  greenhouseUnlocked: boolean;
  onUnlock: () => void;
  dewLeaves: number;
  shop: ShopState;
  snakeName: string;
  onBuyItem: (itemId: ShopItemId) => Promise<{ ok: boolean; reason?: 'insufficient_leaves' | 'already_owned' | 'scene_locked' }>;
  onFeedSnack: (itemId: ShopItemId) => Promise<{ ok: boolean; reaction?: string }>;
  onTogglePlaceDurable: (itemId: ShopItemId) => Promise<boolean>;
  onClose: () => void;
}

export function YardShopModal({
  greenhouseUnlocked,
  onUnlock,
  dewLeaves,
  shop,
  snakeName,
  onBuyItem,
  onFeedSnack,
  onTogglePlaceDurable,
  onClose,
}: YardShopModalProps) {
  const [notice, setNotice] = useState<string | null>(null);
  const motionPreset = useRestrainedMotion();
  const consumables = SHOP_ITEMS.filter((item) => !item.requiresScene && item.kind === 'consumable');
  const durables = SHOP_ITEMS.filter((item) => !item.requiresScene && item.kind === 'durable');
  const greenhouseItems = SHOP_ITEMS.filter((item) => item.requiresScene);
  const displaySnake = snakeName || '小蛇';

  // A ref also covers two pointer events dispatched before the next render.
  const pending = useRef(false);
  const lastBuy = useRef<{ at: number; item: ShopItemId } | null>(null);
  const [busy, setBusy] = useState(false);
  const transact = async (operation: () => Promise<void>) => {
    if (pending.current) return;
    pending.current = true;
    setBusy(true);
    try {
      await operation();
    } catch {
      setNotice('暂时无法更新小铺，请核对余额和库存后再试。');
    } finally {
      pending.current = false;
      setBusy(false);
    }
  };
  const handleBuy = (item: ShopItemDefinition) => transact(async () => {
    const now = performance.now();
    if (lastBuy.current?.item === item.id && now - lastBuy.current.at < 450) return;
    lastBuy.current = { at: now, item: item.id };
    const res = await onBuyItem(item.id);
    if (!res.ok && !res.reason) return setNotice('购买未保存，请重试。');
    if (res.reason === 'scene_locked') {
      onUnlock();
      return;
    }
    if (!res.ok) {
      setNotice(
        res.reason === 'already_owned'
          ? `已拥有${item.name}。`
          : `还差 ${Math.max(1, item.price - dewLeaves)} 枚鳞光。`,
      );
      return;
    }
    setNotice(
      item.kind === 'durable'
        ? `${item.name}已摆在${item.anchor?.label ?? '角落'}。`
        : `${item.name} +1`,
    );
  });

  const handlePlace = (item: ShopItemDefinition, placed: boolean) => transact(async () => {
    if (!await onTogglePlaceDurable(item.id)) return setNotice('摆放未保存，请重试。');
    setNotice(placed ? `${item.name}已收起。` : `${item.name}已摆在${item.anchor?.label ?? '角落'}。`);
  });

  const handleFeed = (item: ShopItemDefinition) => transact(async () => {
    const res = await onFeedSnack(item.id);
    if (res.ok) {
      onClose();
    } else {
      setNotice('喂食失败，请核对剩余份数后重试。');
    }
  });

  return (
    <motion.div
      variants={motionPreset.backdropVariants}
      initial="initial"
      animate="animate"
      exit="exit"
      className="fixed inset-0 z-50 flex items-center justify-center bg-ink/25 p-3 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-label="山丘小铺"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <motion.div
        variants={motionPreset.panelVariants}
        className="modal-surface parchment-note flex max-h-[88dvh] w-full max-w-[420px] flex-col overflow-hidden bg-elevated p-4 sm:p-5"
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-2 border-b border-soft pb-3">
          <div>
            <div className="flex items-center gap-2">
              <h2 className="font-storybook text-base font-semibold text-ink">山丘小铺</h2>
              <span className="inline-flex items-center gap-1 rounded-full border border-soft bg-[#F2EBE0] px-2.5 py-0.5 text-[11px] font-semibold text-ink tabular-nums">
                <GlimmerIcon className="h-3.5 w-3.5" />
                <span>{dewLeaves} 鳞光</span>
              </span>
            </div>
            <p className="mt-1 text-[11px] leading-relaxed text-muted">
              每摘一颗苹果得一枚鳞光，可以换零嘴和小物。
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="paper-tag-btn tactile-press inline-flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center px-3 text-xs font-medium text-[#5C4E41]"
            aria-label="关闭山丘小铺"
          >
            关闭
          </button>
        </div>

        <AnimatePresence>
          {notice && (
            <motion.div
              key={notice}
              variants={motionPreset.statusVariants}
              initial="initial"
              animate="animate"
              exit="exit"
              role="status"
              className="mt-2.5 rounded-2xl border border-[#86B8A3]/50 bg-[#EEF5F1] px-3 py-2 text-[11.5px] text-[#2F4E46]"
            >
              {notice}
            </motion.div>
          )}
        </AnimatePresence>

        {/* Scrollable Catalog */}
        <div className="mt-3 flex-1 space-y-4 overflow-y-auto pr-0.5">
          {/* Section 1: Consumable Snacks */}
          <section>
            <div className="mb-2 flex items-baseline justify-between">
              <h3 className="text-xs font-semibold text-ink">小蛇零嘴</h3>
            </div>
            <div className="space-y-2">
              {consumables.map((item) => {
                const count = shop.consumables[item.id] ?? 0;
                const canAfford = dewLeaves >= item.price;
                return (
                  <div
                    key={item.id}
                    className="flex items-center gap-3 rounded-2xl border border-soft bg-[#F6EFE2]/80 p-2.5"
                  >
                    <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl border border-soft bg-elevated">
                      <ShopItemArt itemId={item.id} className="h-9 w-9" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5">
                        <span className="text-[12.5px] font-semibold text-ink">{item.name}</span>
                        {count > 0 && (
                          <span className="rounded-full bg-[#E8DFCE] px-1.5 py-0.5 text-[10px] font-medium text-[#5A4635]">
                            已有 {count}
                          </span>
                        )}
                      </div>
                      <p className="mt-0.5 text-[11px] leading-snug text-muted">{item.description}</p>
                    </div>
                    <div className="flex shrink-0 flex-col items-end gap-1.5">
                      <button
                        type="button"
                        onClick={() => handleBuy(item)}
                        aria-label={`用 ${item.price} 枚鳞光换取${item.name}`}
                        disabled={busy || !canAfford || count >= 99}
                        className={`tactile-press inline-flex min-h-[44px] items-center gap-1 whitespace-nowrap rounded-full px-3 text-[11.5px] font-semibold ${
                          canAfford
                            ? 'bg-warm text-ink hover:bg-warm/80'
                            : 'cursor-not-allowed bg-[#E7DFD3] text-[#8E7F70]'
                        }`}
                      >
                        <GlimmerIcon className="h-3 w-3" />
                        <span>{count >= 99 ? '已满' : `${item.price} 兑换`}</span>
                      </button>
                      {count > 0 && (
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => handleFeed(item)}
                          className="tactile-press inline-flex min-h-[44px] items-center whitespace-nowrap rounded-full border border-[#2F4D53]/40 bg-[#ECF4F2] px-3 text-[11px] font-medium text-[#253E43] hover:bg-[#DFECE9]"
                        >
                          递给{displaySnake}
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </section>

          {/* Section 2: Durable Decor */}
          <section>
            <div className="mb-2 flex items-baseline justify-between">
              <h3 className="text-xs font-semibold text-ink">永久小物</h3>
              <span className="text-[10.5px] text-[#7D6C5D]">随时摆出或收起</span>
            </div>
            <div className="space-y-2">
              {durables.map((item) => {
                const owned = shop.ownedDurables.includes(item.id);
                const placed = shop.placedDurables.includes(item.id);
                const canAfford = dewLeaves >= item.price;
                return (
                  <div
                    key={item.id}
                    className="flex items-center gap-3 rounded-2xl border border-soft bg-[#F6EFE2]/80 p-2.5"
                  >
                    <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl border border-soft bg-elevated">
                      <ShopItemArt itemId={item.id} className="h-9 w-9" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5">
                        <span className="text-[12.5px] font-semibold text-ink">{item.name}</span>
                        {item.anchor && (
                          <span className="rounded-full bg-[#EFE7D9] px-1.5 py-0.5 text-[10px] text-muted">
                            {item.anchor.label}
                          </span>
                        )}
                      </div>
                      <p className="mt-0.5 text-[11px] leading-snug text-muted">{item.description}</p>
                    </div>
                    <div className="shrink-0">
                      {owned ? (
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => handlePlace(item, placed)}
                          className={`tactile-press min-h-[44px] whitespace-nowrap rounded-full px-3 text-[11.5px] font-semibold ${
                            placed
                              ? 'border border-[#2F4D53]/40 bg-[#ECF4F2] text-[#253E43] hover:bg-[#DFECE9]'
                              : 'border border-soft bg-elevated text-ink hover:bg-surface'
                          }`}
                        >
                          {placed ? '已摆出 · 收起' : '摆出来'}
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => handleBuy(item)}
                          aria-label={`用 ${item.price} 枚鳞光换取${item.name}`}
                          disabled={busy || !canAfford}
                          className={`tactile-press inline-flex min-h-[44px] items-center gap-1 whitespace-nowrap rounded-full px-3 text-[11.5px] font-semibold ${
                            canAfford
                              ? 'bg-warm text-ink hover:bg-warm/80'
                              : 'cursor-not-allowed bg-[#E7DFD3] text-[#8E7F70]'
                          }`}
                        >
                          <GlimmerIcon className="h-3 w-3" />
                          <span>{item.price} 兑换</span>
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </section>

          {/* Section 3: Greenhouse Exclusive Shelf */}
          <section className="rounded-2xl border border-[#2F4D53]/25 bg-[#F1F6F3] p-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5">
                <h3 className="font-storybook text-[13px] font-semibold text-[#253E43]">温室限定货架</h3>
                <span className="rounded-full bg-[#E1ECE6] px-2 py-0.5 text-[10px] font-medium text-[#253E43]">
                  {greenhouseUnlocked ? '已解锁 · 鳞光兑换' : '雨夜温室专属'}
                </span>
              </div>
              {!greenhouseUnlocked && (
                <span className="font-storybook text-xs font-bold text-[#8F382E] tabular-nums">
                  ¥9.90 买断
                </span>
              )}
            </div>

            {!greenhouseUnlocked && (
              <div className="mt-2.5 rounded-2xl border border-[#2F4D53]/20 bg-elevated p-3">
                <p className="text-[11.5px] leading-relaxed text-ink">
                  解锁雨夜温室后，下方三件限定小物均可直接用免费鳞光兑换，在温室内摆放或喂给{displaySnake}。
                </p>
                <motion.button
                  type="button"
                  whileTap={motionPreset.tap}
                  onClick={onUnlock}
                  className="mt-2.5 min-h-[44px] w-full rounded-2xl bg-[#2F4D53] px-3.5 text-xs font-semibold text-[#FFFDF9] shadow-2xs transition hover:bg-[#253E43]"
                >
                  ¥9.90 解锁雨夜温室
                </motion.button>
              </div>
            )}

            <div className="mt-2.5 space-y-2">
              {greenhouseItems.map((item) => {
                const owned = shop.ownedDurables.includes(item.id);
                const placed = shop.placedDurables.includes(item.id);
                const count = shop.consumables[item.id] ?? 0;
                const canAfford = dewLeaves >= item.price;
                return (
                  <article
                    key={item.id}
                    className="flex items-center gap-2.5 rounded-2xl border border-[#2F4D53]/18 bg-elevated/95 p-2.5 text-xs sm:gap-3"
                  >
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl border border-[#2F4D53]/15 bg-[#EDF3EF] sm:h-11 sm:w-11">
                      <ShopItemArt itemId={item.id} className="h-8 w-8 sm:h-9 sm:w-9" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <strong className="text-[12.5px] font-semibold text-ink">{item.name}</strong>
                        <span className="rounded-full bg-[#E3EDE7] px-1.5 py-0.5 text-[10px] font-medium text-[#253E43]">
                          温室专属
                        </span>
                      </div>
                      <p className="mt-0.5 text-[11px] leading-snug text-muted">{item.description}</p>
                      <div className="mt-1 inline-flex items-center gap-1 text-[11px] font-medium text-[#4A3F35] tabular-nums">
                        <GlimmerIcon className="h-3 w-3" />
                        <span>{item.price} 鳞光</span>
                        {count > 0 && <span className="text-muted">· 已有 {count}</span>}
                      </div>
                    </div>
                    <div className="flex shrink-0 flex-col items-end gap-1.5">
                      {!greenhouseUnlocked ? (
                        <button
                          type="button"
                          onClick={onUnlock}
                          className="tactile-press min-h-[44px] whitespace-nowrap rounded-full border border-[#2F4D53]/30 bg-[#ECF4F2] px-3 text-[11px] font-medium text-[#253E43] hover:bg-[#DFECE9]"
                        >
                          了解解锁
                        </button>
                      ) : owned ? (
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => handlePlace(item, placed)}
                          className={`tactile-press min-h-[44px] whitespace-nowrap rounded-full px-3 text-[11.5px] font-semibold ${
                            placed
                              ? 'border border-[#2F4D53]/40 bg-[#ECF4F2] text-[#253E43] hover:bg-[#DFECE9]'
                              : 'border border-soft bg-elevated text-ink hover:bg-surface'
                          }`}
                        >
                          {placed ? '收起' : '摆出来'}
                        </button>
                      ) : (
                        <button
                          type="button"
                          disabled={busy || !canAfford || count >= 99}
                          onClick={() => handleBuy(item)}
                          className={`tactile-press inline-flex min-h-[44px] items-center gap-1 whitespace-nowrap rounded-full px-3 text-[11.5px] font-semibold ${
                            canAfford && count < 99
                              ? 'bg-warm text-ink hover:bg-warm/80'
                              : 'cursor-not-allowed bg-[#E7DFD3] text-[#8E7F70]'
                          }`}
                        >
                          <GlimmerIcon className="h-3 w-3" />
                          <span>{count >= 99 ? '已满' : '兑换'}</span>
                        </button>
                      )}
                      {greenhouseUnlocked && count > 0 && (
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => handleFeed(item)}
                          className="tactile-press inline-flex min-h-[44px] items-center whitespace-nowrap rounded-full border border-[#2F4D53]/40 bg-[#ECF4F2] px-3 text-[11px] font-medium text-[#253E43] hover:bg-[#DFECE9]"
                        >
                          递给{displaySnake}
                        </button>
                      )}
                    </div>
                  </article>
                );
              })}
            </div>
          </section>
        </div>
      </motion.div>
    </motion.div>
  );
}
