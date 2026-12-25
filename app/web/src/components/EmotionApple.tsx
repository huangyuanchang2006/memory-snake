import { FRUIT_META } from '../game/palettes';
import type { EmotionFruitType } from '../types/domain';

export function orchardArt(asset: EmotionFruitType | `branch-${EmotionFruitType}` | 'bud' | 'blossom') {
  return `${import.meta.env.BASE_URL}art/orchard/${asset}.webp`;
}

// Fruit without the surrounding bough stays legible in the album and on cards.
export function FruitIcon({ fruitType, className = 'h-5 w-5' }: {
  fruitType: EmotionFruitType;
  className?: string;
}) {
  return <img src={orchardArt(fruitType)} alt={FRUIT_META[fruitType].name} draggable={false}
    width={144} height={144} className={`${className} shrink-0 select-none object-contain`} />;
}
