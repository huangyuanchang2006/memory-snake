import { companionLook } from '../lib/companionLook';
import { useEffect, useState } from 'react';
import type { SnakeMotionPhase } from '../lib/petMotion';
import type { EmotionFruitType } from '../types/domain';
import { FruitIcon } from './EmotionApple';
import { FRUIT_META } from '../game/palettes';

export const { room } = companionLook;
const { skin } = companionLook;
type RestSpot = 'rug' | 'loft' | 'terrace';
const rooms = {
  A3: {
    door:[29,30,24,19], bed:[1,46,35,15], book:[40,70,46,15],
    snack:[5,61,19,10], arcade:[74,27,25,32],
    rug:[48,65.6,43], loft:[19,59,32], terrace:[37,72,35],
    warm_lantern:[67,56], terracotta_succulent:[30,81],
  },
  B3: {
    door:[2,20,20,25], bed:[35,18,27,17], book:[42,73,54,18],
    snack:[34,48,16,11], arcade:[0,55,32,35],
    rug:[65,49.6,42], loft:[47,34,28], terrace:[57,63,35],
    warm_lantern:[26,45], terracotta_succulent:[84,61],
  },
};
export function roomArea(key:'door'|'bed'|'book'|'snack'|'arcade') {
  const [left,top,width,height] = rooms[room][key].map(n => n+'%');
  return {left,top,width,height};
}
export function homeSpot(spot: RestSpot) {
  const [x, y, width] = rooms[room][spot];
  return { x, y, width, sleep: spot === 'loft' };
}
export function homeDecor(item:string) {
  const [x,y]=rooms[room][item==='warm_lantern'?'warm_lantern':'terracotta_succulent'];
  return {left:x+'%',top:y+'%'};
}

// Each frame shares its floor line, with the sprite's contact just above the bottom edge.
const frames: Record<SnakeMotionPhase,number> = {
  idle:0, notice:2, listening:3, reply_nod:4, reply_release:1, feed_lean:2, feed_chew:6,
  feed_happy:7, settling:1, walking:0, molting:7,
};
interface Props {
  phase: SnakeMotionPhase;
  still: boolean;
  name: string;
  onTap: () => void;
  spot?: { x: number; y: number; width: number; sleep?: boolean };
  fruit?: EmotionFruitType;
  molt?: EmotionFruitType;
}
export function StoryCompanion({phase, still, name, onTap, spot, fruit, molt}:Props) {
  const [blink,setBlink] = useState(false);
  const sleep=spot?.sleep && phase==='idle';
  const idle=!sleep && phase==='idle' && !still;
  useEffect(()=>{
    if(!idle){setBlink(false); return}
    let pause:number;
    const interval=window.setInterval(()=>{
      setBlink(true);
      pause=window.setTimeout(()=>setBlink(false),160);
    },5100);
    return ()=>{ window.clearInterval(interval); window.clearTimeout(pause); };
  },[idle]);
  const frame=sleep?8:idle && blink?1:frames[phase];
  const sheet = `url(${import.meta.env.BASE_URL}art/pet/${skin}.webp)`;
  const position = `0 ${frame * 12.5}%`;
  return <button type="button" data-pose={sleep?'sleep':phase} data-skin={skin}
    aria-label={`轻唤${name || '小蛇'}`} onClick={onTap}
    style={spot?{left:spot.x+'%',top:spot.y+'%',width:spot.width+'%',transform:'translate(-50%, -89%)'}:undefined}
    className={`pointer-events-auto z-20 block min-h-11 rounded-full focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-100 ${spot?'absolute':'relative w-[98px] sm:w-[122px]'}`}>
    {molt && <span aria-hidden className="pointer-events-none absolute inset-x-2 bottom-[4%] h-1/3 rounded-full opacity-60 blur-md"
      style={{backgroundColor:FRUIT_META[molt].moltColor}}/>}
    <span aria-hidden className="relative block aspect-[19/10] w-full"
      style={{backgroundImage:sheet,backgroundSize:'100% 900%',backgroundPosition:position}}>
      {molt && !sleep && <span data-molt={molt} className="absolute inset-0" style={{
        maskImage:sheet, maskSize:'100% 900%', maskPosition:position,
        background:`linear-gradient(to right, ${FRUIT_META[molt].moltColor} 9%, transparent 39%)`,
      }}/>}
    </span>
    {fruit && <span aria-hidden data-fruit={fruit} className="pointer-events-none absolute left-[87%] bottom-[7%] w-[23%]">
      <FruitIcon fruitType={fruit} className="h-full w-full"/>
    </span>}
  </button>;
}
