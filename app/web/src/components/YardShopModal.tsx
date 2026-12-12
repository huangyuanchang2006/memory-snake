import { useState } from 'react';
import { motion } from 'motion/react';
import {
  SHOP_ITEMS,
  type ShopItemDefinition,
  type ShopItemId,
  type ShopState,
} from '../lib/garden';
import { DewLeafIcon, ShopItemArt } from './GardenArt';

interface YardShopModalProps {
  dewLeaves: number;
  shop: ShopState;
  snakeName: string;
  onBuyItem: (itemId: ShopItemId) => { ok: boolean; reason?: 'insufficient_leaves' | 'already_owned' };
  onFeedSnack: (itemId: ShopItemId) => { ok: boolean; reaction?: string };
  onTogglePlaceDurable: (itemId: ShopItemId) => void;
  onClose: () => void;
}

export function YardShopModal({
  dewLeaves,
  shop,
  snakeName,
  onBuyItem,
  onFeedSnack,
  onTogglePlaceDurable,
  onClose,
}: YardShopModalProps) {
  const [notice, setNotice] = useState<string | null>(null);
  const consumables = SHOP_ITEMS.filter((item) => item.kind === 'consumable');
  const durables = SHOP_ITEMS.filter((item) => item.kind === 'durable');
  const displaySnake = snakeName || '小蛇';

  const handleBuy = (item: ShopItemDefinition) => {
    const res = onBuyItem(item.id);
    if (!res.ok) {
      setNotice(
        res.reason === 'already_owned'
          ? `${item.name}已经收进小屋啦。`
          : `露叶还差 ${Math.max(1, item.price - dewLeaves)} 片，等小院慢慢再长一些。`,
      );
      return;
    }
    setNotice(
      item.kind === 'durable'
        ? `已换回「${item.name}」，并轻轻摆在了${item.anchor?.label ?? '角落'}。`
        : `已换回一份「${item.name}」，随时可以递给${displaySnake}。`,
    );
  };

  const handleFeed = (item: ShopItemDefinition) => {
    const res = onFeedSnack(item.id);
    if (res.ok) {
      onClose();
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#2F2923]/55 p-3 backdrop-blur-xs"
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
        className="parchment-note flex max-h-[86dvh] w-full max-w-[420px] flex-col overflow-hidden bg-[#FAF5EB] p-4 shadow-2xl"
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-2 border-b border-[#3D2F26]/15 pb-3">
          <div>
            <div className="flex items-center gap-2">
              <h2 className="font-storybook text-base font-semibold text-[#3D2F26]">山丘小铺</h2>
              <span className="inline-flex items-center gap-1 rounded-full border border-[#3D2F26]/25 bg-[#F2EBE0] px-2 py-0.5 text-[11px] font-semibold text-[#3D2F26]">
                <DewLeafIcon className="h-3.5 w-3.5" />
                <span>{dewLeaves} 露叶</span>
              </span>
            </div>
            <p className="mt-1 text-[11px] leading-relaxed text-[#6C6156]">
              露叶全靠小院自然长成，不卖币也不催收；换点零嘴或小物陪{displaySnake}慢慢过日子。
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
          <div className="mt-2.5 rounded-xl border border-[#8FB9A4]/50 bg-[#EEF5F1] px-3 py-1.5 text-[11.5px] text-[#2F4E46]">
            {notice}
          </div>
        )}

        {/* Scrollable Catalog */}
        <div className="mt-3 flex-1 space-y-4 overflow-y-auto pr-0.5">
          {/* Section 1: Consumable Snacks */}
          <section>
            <div className="mb-2 flex items-baseline justify-between">
              <h3 className="text-xs font-semibold text-[#3D2F26]">小蛇零嘴 · 陪伴轻互动</h3>
              <span className="text-[10.5px] text-[#7D6C5D]">喂食不记入日记、不影响蜕皮</span>
            </div>
            <div className="space-y-2">
              {consumables.map((item) => {
                const count = shop.consumables[item.id] ?? 0;
                const canAfford = dewLeaves >= item.price;
                return (
                  <div
                    key={item.id}
                    className="flex items-center gap-3 rounded-2xl border border-[#3D2F26]/16 bg-[#F6EFE2]/80 p-2.5"
                  >
                    <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-[#3D2F26]/12 bg-[#FAF5EB]">
                      <ShopItemArt itemId={item.id} className="h-9 w-9" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5">
                        <span className="text-[12.5px] font-semibold text-[#3D2F26]">{item.name}</span>
                        {count > 0 && (
                          <span className="rounded-full bg-[#E8DFCE] px-1.5 py-0.5 text-[10px] font-medium text-[#5A4635]">
                            已有 {count}
                          </span>
                        )}
                      </div>
                      <p className="mt-0.5 text-[11px] leading-snug text-[#6C6156]">{item.description}</p>
                    </div>
                    <div className="flex shrink-0 flex-col items-end gap-1">
                      <button
                        type="button"
                        onClick={() => handleBuy(item)}
                        disabled={!canAfford}
                        className={`inline-flex min-h-[28px] items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-semibold transition ${
                          canAfford
                            ? 'bg-[#3D2F26] text-[#FAF5EB] hover:bg-[#523B26]'
                            : 'cursor-not-allowed bg-[#E7DFD3] text-[#8E7F70]'
                        }`}
                      >
                        <DewLeafIcon className="h-3 w-3" />
                        <span>{item.price}</span>
                      </button>
                      {count > 0 && (
                        <button
                          type="button"
                          onClick={() => handleFeed(item)}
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
              <h3 className="text-xs font-semibold text-[#3D2F26]">永久小物 · 洞屋与小院角落</h3>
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
                    className="flex items-center gap-3 rounded-2xl border border-[#3D2F26]/16 bg-[#F6EFE2]/80 p-2.5"
                  >
                    <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-[#3D2F26]/12 bg-[#FAF5EB]">
                      <ShopItemArt itemId={item.id} className="h-9 w-9" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5">
                        <span className="text-[12.5px] font-semibold text-[#3D2F26]">{item.name}</span>
                        {item.anchor && (
                          <span className="rounded-full bg-[#EFE7D9] px-1.5 py-0.5 text-[10px] text-[#6C6156]">
                            {item.anchor.label}
                          </span>
                        )}
                      </div>
                      <p className="mt-0.5 text-[11px] leading-snug text-[#6C6156]">{item.description}</p>
                    </div>
                    <div className="shrink-0">
                      {owned ? (
                        <button
                          type="button"
                          onClick={() => {
                            onTogglePlaceDurable(item.id);
                            setNotice(
                              placed
                                ? `已把「${item.name}」暂时收起来。`
                                : `已把「${item.name}」摆在${item.anchor?.label ?? '角落'}。`,
                            );
                          }}
                          className={`min-h-[30px] rounded-full px-2.5 py-1 text-[11px] font-semibold transition ${
                            placed
                              ? 'border border-[#4F7E7B]/55 bg-[#EEF5F3] text-[#2A4D50] hover:bg-[#E0EFEA]'
                              : 'border border-[#3D2F26]/30 bg-[#FAF5EB] text-[#3D2F26] hover:bg-[#F3EDE2]'
                          }`}
                        >
                          {placed ? '已摆出 · 收起' : '摆出来'}
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => handleBuy(item)}
                          disabled={!canAfford}
                          className={`inline-flex min-h-[30px] items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-semibold transition ${
                            canAfford
                              ? 'bg-[#3D2F26] text-[#FAF5EB] hover:bg-[#523B26]'
                              : 'cursor-not-allowed bg-[#E7DFD3] text-[#8E7F70]'
                          }`}
                        >
                          <DewLeafIcon className="h-3 w-3" />
                          <span>{item.price}</span>
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        </div>
      </motion.div>
    </div>
  );
}
