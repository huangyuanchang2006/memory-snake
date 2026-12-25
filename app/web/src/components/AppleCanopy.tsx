import type { AppleTree } from '../lib/appleTree';
import { FRUIT_META } from '../game/palettes';
import { orchardArt } from './EmotionApple';
import './apple-canopy.css';

// Centers of the *fruit*, in percentages of apple-hill.webp. The first five
// span both sides of the crown. Depth and tilt belong to the branch, not mood.
const boughs = [
  // x,    y,   size, tilt
  [27.3, 33.9,  43, -7],
  [41.1, 21.8,  44,  3],
  [62.4, 29.5,  46,  7],
  [57.2, 18.4,  41, -8],
  [37.8, 38.8,  45,  9],
  [66.7, 19.3,  39, -6],
  [55.9, 41.1,  42,  4],
  [29.0, 19.1,  39,  8],
  [64.1, 41.0,  40, -9],
  [34.3, 28.1,  38,  2],
  [48.7, 18.3,  39, -3],
  [54.2, 29.5,  39,  6],
] as const;

// Offset the leaf canopy so each variety's edible center sits under the finger.
const offset = {
  happy_apple: '-10% -17%',
  calm_dew: '7% -21%',
  evening_wind: '-1% -16%',
  amber_pinecone: '-4% -16%',
};

export function AppleCanopy({ tree, onPick }: {
  tree: AppleTree;
  onPick: (id: string, x: number, y: number) => void;
}) {
  const apples = new Map(tree.apples.map(apple => [apple.spot, apple]));
  const next = boughs.findIndex((_, spot) => !apples.has(spot));
  return (
    <div role="group" aria-label={`苹果树，已有 ${tree.apples.length} 颗成熟苹果`}
      className="pointer-events-none absolute inset-0 z-10">
      {boughs.map(([x, y, size, tilt], spot) => {
        const apple = apples.get(spot);
        const position = { left: x + '%', top: y + '%', transform: 'translate(-50%, -50%)' };
        if (!apple) {
          const growing = spot === next;
          const width = growing ? 34 : 18 + spot % 3 * 2;
          return <img key={spot} src={orchardArt(growing ? 'bud' : 'blossom')} alt="" draggable={false}
            className="absolute" width={width} height={width} style={{ ...position, transform: position.transform + ' rotate(' + tilt * 2 + 'deg)' }} />;
        }
        return (
          <button key={apple.id} type="button" aria-label={'采收' + FRUIT_META[apple.fruitType].name}
            onClick={() => onPick(apple.id, x, y)} style={position}
            className="orchard-apple absolute pointer-events-auto grid h-11 w-11 place-items-center rounded-full focus-visible:ring-2 focus-visible:ring-white">
            <img src={orchardArt(`branch-${apple.fruitType}`)} alt="" draggable={false}
              width={size} height={size} style={{ translate: offset[apple.fruitType], rotate: tilt + 'deg' }} />
          </button>
        );
      })}
    </div>
  );
}
