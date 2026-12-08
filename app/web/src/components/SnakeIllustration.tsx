import { useEffect } from 'react';
import { motion } from 'motion/react';
import type { EmotionFruitType } from '../types/domain';
import { FRUIT_META } from '../game/palettes';

export type SnakePosture = 'idle' | 'listening' | 'catching' | 'molting';

const ART_BASE = `${import.meta.env.BASE_URL}art/`;

export const SNAKE_SPRITE_PATH: Record<EmotionFruitType, string> = {
  calm_dew: `${ART_BASE}snake-calm_dew.webp`,
  happy_apple: `${ART_BASE}snake-happy_apple.webp`,
  evening_wind: `${ART_BASE}snake-evening_wind.webp`,
  amber_pinecone: `${ART_BASE}snake-amber_pinecone.webp`,
};

export const SNAKE_LISTENING_SPRITE_PATH: Record<EmotionFruitType, string> = {
  calm_dew: `${ART_BASE}snake-calm_dew-listening.webp`,
  happy_apple: `${ART_BASE}snake-happy_apple-listening.webp`,
  evening_wind: `${ART_BASE}snake-evening_wind-listening.webp`,
  amber_pinecone: `${ART_BASE}snake-amber_pinecone-listening.webp`,
};

export const FRUIT_SPRITE_PATH: Record<EmotionFruitType, string> = {
  happy_apple: `${ART_BASE}fruit-happy_apple.webp`,
  calm_dew: `${ART_BASE}fruit-calm_dew.webp`,
  evening_wind: `${ART_BASE}fruit-evening_wind.webp`,
  amber_pinecone: `${ART_BASE}fruit-amber_pinecone.webp`,
};

interface SnakeCharacterProps {
  fruitType: EmotionFruitType;
  posture: SnakePosture;
  onClick?: () => void;
  name?: string;
  sizeClassName?: string;
}

export function SnakeCharacter({
  fruitType,
  posture,
  onClick,
  name,
  sizeClassName = 'w-[34%] min-w-[118px] max-w-[152px]',
}: SnakeCharacterProps) {
  const meta = FRUIT_META[fruitType];
  const isAttentive = posture === 'listening' || posture === 'catching';

  useEffect(() => {
    const img = new Image();
    img.src = SNAKE_LISTENING_SPRITE_PATH[fruitType];
  }, [fruitType]);

  const bodyAnimate =
    posture === 'listening'
      ? { y: [0, -1.5, 0], scaleY: [1, 1.016, 1] }
      : posture === 'catching'
        ? { y: [0, -4, 0], rotate: [0, -1.2, 1.0, 0] }
        : posture === 'molting'
          ? { scale: [1, 1.05, 1], opacity: [0.92, 1, 0.92] }
          : { scaleY: [1, 1.018, 1], y: [0, -1.2, 0] };

  const bodyTransition =
    posture === 'catching'
      ? { duration: 0.7, ease: 'easeInOut' as const }
      : { duration: 3.8, repeat: Infinity, ease: 'easeInOut' as const };

  return (
    <button
      type="button"
      onClick={onClick}
      className={`group relative block aspect-square ${sizeClassName} cursor-pointer rounded-3xl focus:outline-none focus-visible:ring-2 focus-visible:ring-[#3D2F26] focus-visible:ring-offset-2 focus-visible:ring-offset-[#FAF5EB]`}
      aria-label={name ? `轻点小蛇「${name}」开始倾诉` : '轻点小蛇开始倾诉'}
    >
      {/* Tight grounded contact shadow kissing the painted coil baseline (y≈94.4% -> bottom 5.5%) */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute bottom-[3.2%] left-1/2 h-[7.5%] w-[68%] -translate-x-1/2 rounded-full mix-blend-multiply"
        style={{
          background:
            'radial-gradient(ellipse at center, rgba(61, 47, 38, 0.18) 0%, transparent 72%)',
        }}
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute bottom-[4.6%] left-1/2 h-[4.4%] w-[56%] -translate-x-1/2 rounded-full mix-blend-multiply"
        style={{
          background:
            'radial-gradient(ellipse at center, rgba(61, 47, 38, 0.42) 0%, rgba(61, 47, 38, 0.18) 58%, transparent 78%)',
        }}
      />

      <motion.div
        key={fruitType}
        initial={{ opacity: 0.78, scale: 0.98 }}
        animate={{ opacity: 1, ...bodyAnimate }}
        transition={bodyTransition}
        className="relative z-10 h-full w-full origin-bottom transition-transform duration-150 group-active:scale-96"
      >
        <img
          src={SNAKE_SPRITE_PATH[fruitType]}
          alt={`${name || '陪伴小蛇'}（${meta.name}色泽）`}
          draggable={false}
          className={`h-full w-full select-none object-contain transition-opacity duration-100 ${
            isAttentive ? 'opacity-0' : 'opacity-100'
          }`}
        />
        <img
          src={SNAKE_LISTENING_SPRITE_PATH[fruitType]}
          alt={isAttentive ? `${name || '陪伴小蛇'}抬头倾听中（${meta.name}色泽）` : ''}
          aria-hidden={!isAttentive}
          draggable={false}
          className={`pointer-events-none absolute inset-0 h-full w-full select-none object-contain transition-opacity duration-100 ${
            isAttentive ? 'opacity-100' : 'opacity-0'
          }`}
        />
      </motion.div>
    </button>
  );
}

export function FruitIcon({
  fruitType,
  className = 'h-5 w-5',
}: {
  fruitType: EmotionFruitType;
  className?: string;
}) {
  const meta = FRUIT_META[fruitType];
  return (
    <img
      src={FRUIT_SPRITE_PATH[fruitType]}
      alt={meta.name}
      draggable={false}
      className={`${className} shrink-0 select-none object-contain`}
    />
  );
}
