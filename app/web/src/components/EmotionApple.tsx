import { FRUIT_META } from '../game/palettes';
import type { EmotionFruitType } from '../types/domain';

// Fixed brush marks and broad translucent washes keep a 16px apple readable and
// avoid SVG filter / gradient references when a card is cloned for PNG export.
const wash: Record<EmotionFruitType, [string, string]> = {
  happy_apple: ['#a43f2b', '#ffb168'],
  calm_dew: ['#53783f', '#e8e589'],
  evening_wind: ['#752b39', '#dc7962'],
  amber_pinecone: ['#b57029', '#fff194'],
};

export function FruitIcon({ fruitType, className = 'h-5 w-5' }: {
  fruitType: EmotionFruitType;
  className?: string;
}) {
  const { fruitColor, name } = FRUIT_META[fruitType];
  const [dark, light] = wash[fruitType];
  return (
    <svg viewBox="0 0 40 40" className={`${className} shrink-0 select-none`} role="img" aria-label={name}>
      <path d="M19.7 14Q20.8 8 16.2 4.2" stroke="#724424" strokeWidth="2.6" strokeLinecap="round" fill="none"/>
      <path d="M20 9Q22 1.8 33 2.8C31 7.4 26.4 11 20 9" fill="#587332" stroke="#465521" strokeWidth=".8"/>
      <path d="M20.7 8.6Q24.4 2.3 32 3Q27.5 6.2 20.7 8.6" fill="#bbbd59"/>
      <path d="M20 12C12.5 8 4 11.4 3.8 20.5C3.7 28.3 9.9 39.3 17.1 37.1Q20 36 22.4 37.1C29.2 39.6 36.4 29 36 20.1C35.6 11.7 28.3 7.6 20 12Z"
        fill={fruitColor} stroke={dark} strokeWidth="1.5"/>
      <path d="M6.3 25.4C10 32.3 19.5 35.7 28.2 27.5Q34 21 31 12.3C40.1 19 31.5 39.9 22.5 36.5Q20.3 35.3 16.7 36.5Q10.5 37.2 6.3 25.4" fill={dark} opacity=".59"/>
      <path d="M7.6 25C4.2 19.2 9 9.3 16.6 12.3Q21 13.8 24 12Q20.2 16 15 17Q9.8 18.7 7.6 25" fill={light} opacity=".73"/>
      <path d="M10 20Q11.1 16.2 14.2 15.7" stroke="#fff4c0" strokeWidth="2.1" strokeLinecap="round" opacity=".78" fill="none"/>
      <path d="M15.6 12.5Q20 15.7 24.5 12.2" stroke={dark} strokeWidth="1.2" strokeLinecap="round" fill="none" opacity=".74"/>
      <g fill={light} opacity=".68"><circle cx="13" cy="26" r=".9"/><circle cx="16" cy="24" r=".6"/><circle cx="26" cy="18" r=".8"/><circle cx="24" cy="21" r=".5"/></g>
    </svg>
  );
}
