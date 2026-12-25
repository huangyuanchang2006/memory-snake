import { useImperativeHandle, useLayoutEffect, useRef, type Ref } from 'react';
import { companionLook } from '../../lib/companionLook';
import type { EmotionFruitType } from '../../types/domain';
import { selectRestSpriteFrame, type Stage } from './restSprite';
import './scene.css';

export const SCENES = { afternoon: '日光地毯', moon: '荷叶小舟' };
export type Scene = keyof typeof SCENES;
export type SceneHandle = { draw: (ms: number, total: number, waitingMs?: number) => void };

interface Props {
  ref?: Ref<SceneHandle>;
  scene: Scene;
  fruit: EmotionFruitType;
  still: boolean;
  backgroundOnly?: boolean;
  stage?: Stage;
  skin?: 'plum' | 'pear';
  interactive?: boolean;
}

export function QuietScene({ ref, scene, still, backgroundOnly, stage = 'active',
  skin = companionLook.skin, interactive }: Props) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const draw = useRef<SceneHandle['draw']>(() => {});
  const last = useRef<[number, number, number]>([0, 60000, 0]);
  const tapped = useRef(-Infinity);
  useImperativeHandle(ref, () => ({ draw: (ms, total, idle = 0) => draw.current(ms, total, idle) }), []);

  const sprite = useRef<HTMLImageElement>(null);
  useLayoutEffect(() => {
    const image = new Image();
    sprite.current = image;
    image.onload = () => draw.current(...last.current);
    image.src = `${import.meta.env.BASE_URL}art/pet/${skin}.webp`;
    return () => { image.onload = null; };
  }, [skin]);

  useLayoutEffect(() => {
    if (stage !== 'choose') tapped.current = -Infinity;
    const c = canvas.current?.getContext('2d');
    if (!c) return;
    const image = sprite.current!;
    const moon = scene === 'moon';
    let previous = -1;
    draw.current = (ms, total, idle = 0) => {
      last.current = [ms, total, idle];
      if (!image.naturalWidth) return;
      const { frame, lift } = selectRestSpriteFrame(stage, ms, total, still, idle, idle - tapped.current);
      if (previous === frame + lift) return;
      previous = frame + lift;
      const dy = frame === 8 ? (skin === 'pear' ? 22 : 44) : 0;
      const rx = frame === 8 ? (skin === 'pear' ? 128 : 140) : 196;
      c.clearRect(0, 0, 456, 264);
      c.save();
      c.translate(228, 222);
      c.scale(1, .12);
      const shadow = c.createRadialGradient(0, 0, 0, 0, 0, rx);
      shadow.addColorStop(0, moon ? '#070e32aa' : '#60321e66');
      shadow.addColorStop(1, 'transparent');
      c.fillStyle = shadow;
      c.fillRect(-rx, -rx, rx * 2, rx * 2);
      c.restore();
      c.drawImage(image, 0, frame * 240, 456, 240, 0, dy, 456, 240);
      if (moon) {
        c.globalCompositeOperation = 'source-atop';
        c.fillStyle = '#354e951c';
        c.fillRect(0, dy, 456, 240);
        c.globalCompositeOperation = 'source-over';
      }
      canvas.current!.style.marginTop = `-${lift}px`;
    };
    draw.current(...last.current);
    return () => { draw.current = () => {}; };
  }, [skin, stage, scene, still, backgroundOnly]);

  function reactToTap() {
    const idle = last.current[2];
    if (idle - tapped.current < 1400) return;
    tapped.current = idle;
    draw.current(...last.current);
  }

  return <div className="quiet-scene" data-scene={scene}>
    <img src={`${import.meta.env.BASE_URL}art/quiet/${scene}.webp`} alt="" draggable={false} />
    {!backgroundOnly && <canvas ref={canvas} width={456} height={264} aria-hidden="true" />}
    {interactive && <button className="quiet-pet" type="button" aria-label="轻触小蛇" onClick={reactToTap} />}
  </div>;
}
