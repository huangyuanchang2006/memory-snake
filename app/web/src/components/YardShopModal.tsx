import { useRef, useState } from 'react';
import { motion } from 'motion/react';
import {
  SHOP_ITEMS,
  type ShopItemDefinition,
  type ShopItemId,
  type ShopState,
} from '../lib/garden';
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
  const consumables = SHOP_ITEMS.filter((item) => !item.requiresScene && item.kind === 'consumable');
  const durables = SHOP_ITEMS.filter((item) => !item.requiresScene && item.kind === 'durable');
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
          ? `${item.name}已经收进小屋啦。`
          : `还差 ${Math.max(1, item.price - dewLeaves)} 枚鳞光，改天再来看看吧。`,
      );
      return;
    }
    setNotice(
      item.kind === 'durable'
        ? `已换回「${item.name}」，并轻轻摆在了${item.anchor?.label ?? '角落'}。`
        : `已换回一份「${item.name}」，随时可以递给${displaySnake}。`,
    );
  });

  const handlePlace = (item: ShopItemDefinition, placed: boolean) => transact(async () => {
    if (!await onTogglePlaceDurable(item.id)) return setNotice('摆放未保存，请重试。');
    setNotice(placed ? `已把「${item.name}」收起来。` : `已把「${item.name}」摆在${item.anchor?.label ?? '角落'}。`);
  });

  const handleFeed = (item: ShopItemDefinition) => transact(async () => {
    const res = await onFeedSnack(item.id);
    if (res.ok) {
      onClose();
    } else {
      setNotice('这次没有递出零食，请检查库存后重试。');
    }
  });

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-ink/25 p-3 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-label="山丘小铺"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <motion.div
        initial={{ opacity: 0, y: 12, scale: 0.98 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        exit={{ opacity: 0, y: 8, scale: 0.98 }}
        transition={{ duration: 0.2, ease: 'easeOut' }}
        className="modal-surface parchment-note flex max-h-[86dvh] w-full max-w-[420px] flex-col overflow-hidden bg-elevated p-5"
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-2 border-b border-soft pb-3">
          <div>
            <div className="flex items-center gap-2">
              <h2 className="font-storybook text-base font-semibold text-ink">山丘小铺</h2>
              <span className="inline-flex items-center gap-1 rounded-full border border-soft bg-[#F2EBE0] px-2 py-0.5 text-[11px] font-semibold text-ink">
                <GlimmerIcon className="h-3.5 w-3.5" />
                <span>{dewLeaves} 鳞光</span>
              </span>
            </div>
            <p className="mt-1 text-[11px] leading-relaxed text-muted">
              每摘一颗苹果，{displaySnake}就送你一枚鳞光。可以换零嘴，也可以给家里添件小物。
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="paper-tag-btn shrink-0 px-2.5 py-1 text-xs text-[#5C4E41]"
            aria-label="关闭山丘小铺"
          >
            关闭
          </button>
        </div>

        {notice && (
          <div role="status" className="mt-2.5 rounded-2xl border border-[#86B8A3]/50 bg-[#EEF5F1] px-3 py-1.5 text-[11.5px] text-[#2F4E46]">
            {notice}
          </div>
        )}

        {/* Scrollable Catalog */}
        <div className="mt-3 flex-1 space-y-4 overflow-y-auto pr-0.5">
          {/* Section 1: Consumable Snacks */}
          <section>
            <div className="mb-2 flex items-baseline justify-between">
              <h3 className="text-xs font-semibold text-ink">小蛇零嘴</h3>
              <span className="text-[10.5px] text-[#7D6C5D]">喂食不记入日记、不影响蜕皮</span>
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
                    <div className="flex shrink-0 flex-col items-end gap-1">
                      <button
                        type="button"
                        onClick={() => handleBuy(item)}
                        aria-label={`用 ${item.price} 枚鳞光换取${item.name}`}
                        disabled={busy || !canAfford || count >= 99}
                        className={`inline-flex min-h-[38px] items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-semibold transition ${
                          canAfford
                            ? 'bg-warm text-ink hover:bg-warm/80'
                            : 'cursor-not-allowed bg-[#E7DFD3] text-[#8E7F70]'
                        }`}
                      >
                        <GlimmerIcon className="h-3 w-3" />
                        <span>{count >= 99 ? '已满' : item.price + ' 兑换'}</span>
                      </button>
                      {count > 0 && (
                        <button
                          type="button"
                          disabled={busy} onClick={() => handleFeed(item)}
                          className="rounded-full border border-[#4F7E7B]/50 bg-[#EEF5F3] px-2.5 py-0.5 text-[10.5px] font-medium text-[#2A4D50] transition hover:bg-[#E0EFEA]"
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
              <span className="text-[10.5px] text-[#7D6C5D]">换一次永久拥有，随时摆出或收起</span>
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
                          className={`min-h-[38px] rounded-full px-2.5 py-1 text-[11px] font-semibold transition ${
                            placed
                              ? 'border border-[#4F7E7B]/55 bg-[#EEF5F3] text-[#2A4D50] hover:bg-[#E0EFEA]'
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
                          className={`inline-flex min-h-[38px] items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-semibold transition ${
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
          <section className="space-y-2">
            <h3 className="text-xs font-semibold">温室限定货架</h3>
            {SHOP_ITEMS.filter(item => item.requiresScene).map(item => {
              const owned = shop.ownedDurables.includes(item.id);
              const count = shop.consumables[item.id] ?? 0;
              return <article key={item.id} className="flex items-center gap-2 rounded-2xl border border-[#859b89]/45 bg-[#edf1e9] p-2 text-xs">
                <ShopItemArt itemId={item.id} className="h-10 w-10 shrink-0" />
                <div className="flex-1"><strong>{item.name}</strong>
                  <span className="ml-1 rounded bg-[#d7e4d9] px-1 text-[10px]">温室专属</span>
                  <p className="mt-1 text-[11px]">{item.description}</p>
                  <small>{item.price} 鳞光{count > 0 && ` · 已有 ${count}`}</small>
                </div>
                <div className="grid gap-1">
                  {!greenhouseUnlocked ? <button className="paper-tag-btn p-1.5" onClick={onUnlock}>了解解锁</button>
                    : owned ? <button className="paper-tag-btn p-1.5" disabled={busy} onClick={() => handlePlace(item, shop.placedDurables.includes(item.id))}>
                      {shop.placedDurables.includes(item.id) ? '收起' : '摆出来'}</button>
                    : <button className="paper-tag-btn p-1.5" disabled={busy || dewLeaves < item.price || count >= 99} onClick={() => handleBuy(item)}>{count >= 99 ? '已满' : '兑换'}</button>}
                  {greenhouseUnlocked && count > 0 && <button disabled={busy} onClick={() => handleFeed(item)}>递给{displaySnake}</button>}
                </div>
              </article>;
            })}
          </section>
        </div>
      </motion.div>
    </div>
  );
}
