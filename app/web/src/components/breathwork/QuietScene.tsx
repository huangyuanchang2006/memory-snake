import { useImperativeHandle, useLayoutEffect, useRef, type Ref } from 'react';
import type { EmotionFruitType } from '../../types/domain';
import { paintHearth, paintPixelPet } from './hearth';
import { paintPet } from './paintPet';
import { restPose } from './pose';
import './scene.css';

export const SCENES = { afternoon: '日光地毯', hearth: '炉边暖意', moon: '荷叶小舟' };
export type Scene = keyof typeof SCENES;
export type SceneHandle = { draw: (ms: number, total: number, waitingMs?: number) => void };

// A single stable paper tooth, tiled on painted areas only. No per-frame random shimmer.
function paper(c: CanvasRenderingContext2D) {
  let seed = 617;
  const tile = document.createElement('canvas');
  tile.width = tile.height = 128;
  const t = tile.getContext('2d')!;
  const dots = t.createImageData(128, 128);
  for (let i = 0; i < dots.data.length; i += 4) {
    seed = Math.imul(seed, 1664525) + 1013904223 >>> 0;
    const tint = seed >>> 24;
    dots.data.set([tint, tint * 0.88, tint * 0.72, 41], i);
  }
  t.putImageData(dots, 0, 0);
  return c.createPattern(tile, 'repeat');
}

interface Props {
  ref?: Ref<SceneHandle>;
  scene: Scene;
  fruit: EmotionFruitType;
  still: boolean;
  backgroundOnly?: boolean;
}
export function QuietScene({ ref, scene, fruit, still, backgroundOnly = false }: Props) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const draw = useRef<SceneHandle['draw']>(() => {});
  const pixel = scene === 'hearth';
  useImperativeHandle(ref, () => ({ draw: (ms, total, idle) => draw.current(ms, total, idle) }), []);
  useLayoutEffect(() => {
    const c = canvas.current?.getContext('2d');
    if (backgroundOnly) {
      draw.current = () => {};
      if (pixel && c) {
        c.save();
        paintHearth(c);
        c.restore();
      }
      return;
    }
    if (!c) return;
    const texture = pixel ? null : paper(c);
    const room = document.createElement('canvas');
    if (pixel) {
      room.width = 152;
      room.height = 292;
      paintHearth(room.getContext('2d')!);
    }
    draw.current = (ms, total, idle) => {
      const pose = restPose(ms, total, still, idle);
      if (pixel) {
        c.drawImage(room, 0, 0);
        c.save();
        c.translate(0, 32);
        paintPixelPet(c, pose, fruit);
        c.restore();
      } else {
        c.clearRect(0, 0, 680, 380);
        c.save();
        c.scale(2, 2);
        paintPet(c, pose, fruit, scene === 'moon');
        c.restore();
        if (texture) {
          c.save();
          c.globalCompositeOperation = 'source-atop';
          c.fillStyle = texture;
          c.fillRect(0, 0, 680, 380);
          c.restore();
        }
      }
    };
    draw.current(0, 60000);
  }, [fruit, pixel, scene, still, backgroundOnly]);

  return (
    <div className="quiet-scene" data-scene={scene} aria-hidden="true">
      {!pixel && <img src={`${import.meta.env.BASE_URL}art/quiet/${scene}.webp`} alt="" draggable={false} />}
      {(pixel || !backgroundOnly) && <canvas ref={canvas} width={pixel ? 152 : 680} height={pixel ? 292 : 380} />}
    </div>
  );
}
