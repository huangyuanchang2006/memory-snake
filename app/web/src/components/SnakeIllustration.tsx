import { useId } from 'react';
import type { SnakeMotionPhase } from '../lib/petMotion';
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

const PET_COLORS: Record<EmotionFruitType, [string, string]> = {
  calm_dew: ['#BCE8CE', '#83BFA8'], happy_apple: ['#FFC4AE', '#E99786'],
  evening_wind: ['#C9DEFA', '#9CB5D9'], amber_pinecone: ['#F9DBA2', '#DFB37F'],
};

export interface SnakeCharacterProps {
  fruitType: EmotionFruitType;
  posture: SnakePosture;
  onClick?: () => void;
  name?: string;
  sizeClassName?: string;
  motionPhase?: SnakeMotionPhase;
  facing?: 'left' | 'right';
  reducedMotion?: boolean;
  bubbleText?: string | null;
  isWalking?: boolean;
}

export function SnakeCharacter({
  fruitType, posture, onClick, name, motionPhase, facing = 'right', reducedMotion,
  bubbleText, isWalking, sizeClassName = 'w-[34%] min-w-[118px] max-w-[152px]',
}: SnakeCharacterProps) {
  const gradient = useId();
  const [light, shade] = PET_COLORS[fruitType];
  const phase = motionPhase ?? (isWalking ? 'walking' : posture === 'catching' ? 'reply_nod' : posture);
  const smiling = phase === 'feed_happy' || phase === 'reply_nod';
  return (
    <button type="button" onClick={onClick} data-phase={phase} data-still={!!reducedMotion}
      className={`pet relative block aspect-square ${sizeClassName} cursor-pointer rounded-3xl focus-visible:ring-2 focus-visible:ring-focus`}
      aria-label={name ? `轻点小蛇「${name}」开始倾诉` : '轻点小蛇开始倾诉'}>
      <svg viewBox="0 0 120 120" aria-hidden="true" className="h-full w-full overflow-visible"
        style={{ transform: facing === 'left' ? 'scaleX(-1)' : undefined }}>
        <defs>
          <linearGradient id={gradient} x2=".25" y2="1">
            <stop stopColor={light}/><stop offset="1" stopColor={shade}/>
          </linearGradient>
        </defs>
        <ellipse className="pet-shadow" cx="59" cy="116" rx="40" ry="4" fill="#66442B" opacity=".22"/>
        <g fill={`url(#${gradient})`} stroke="#6E5D4F" strokeOpacity=".58" strokeWidth="1.45" strokeLinejoin="round">
          <g className="pet-tail"><path d="M48 106C24 117 6 104 8 86Q9 81 12 87Q21 105 42 92Z"/></g>
          <g className="pet-body">
            <path d="M94 86C111 105 91 118 59 117C35 119 20 112 23 100C25 89 43 86 60 88C68 87 63 69 75 67Q91 63 94 86Z"/>
            <path d="M81 78Q81 99 65 104Q49 110 33 105C42 116 78 117 88 103Q96 92 91 80" fill="#FFF0D6" stroke="none"/>
            <path d="M30 101Q40 94 54 96" fill="none" stroke="#FFFAE6" strokeWidth="3.5" strokeLinecap="round"/>
          </g>
          <g className="pet-head">
            <path d="M41 64C39 45 51 30 69 28C88 25 101 36 104 52C106 59 115 62 112 73C109 86 90 91 70 87C54 85 43 78 41 64Z"/>
            <path d="M50 50Q54 37 69 35" fill="none" stroke="#FFF8DE" strokeWidth="4" strokeLinecap="round"/>
            <g fill="#F6AA9D" opacity=".76" stroke="none"><ellipse cx="63" cy="70" rx="7" ry="3.4"/><ellipse cx="104" cy="66" rx="4" ry="2.7"/></g>
            <g className="pet-gaze" stroke="none">
              <g className="pet-eyes" fill="#493B35">
                <ellipse cx="70" cy="59" rx="4.2" ry="5.4"/><ellipse cx="99" cy="56" rx="3.4" ry="4.5"/>
                <g fill="#FFF9ED"><circle cx="71" cy="57" r="1.5"/><circle cx="100" cy="54.5" r="1.2"/></g>
              </g>
            </g>
            <g className="pet-mouth"><path d={phase === 'feed_chew' ? 'M82 70q4 -3 7 0q-3 8 -7 0Z' :
              phase === 'listening' ? 'M82 71q4 1 7 -1' : smiling ? 'M80 69q6 10 13 -1' : 'M81 70q5 5 10 -1'}
              fill={phase === 'feed_chew' ? '#D59284' : 'none'} strokeOpacity=".9" strokeWidth="1.8" strokeLinecap="round"/></g>
          </g>
        </g>
      </svg>
      {bubbleText && !reducedMotion && <span className="pointer-events-none absolute bottom-[83%] left-1/2 -translate-x-1/2 whitespace-nowrap rounded-full border border-soft bg-[#fff9ec] px-2 py-1 text-xs text-ink">{bubbleText}</span>}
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
