import type { AppleTree } from '../lib/appleTree';
import { FRUIT_META } from '../game/palettes';
import { FruitIcon } from './EmotionApple';

// Percentages in apple-hill.webp. Distribute the first five across the crown.
// A socket keeps its location after picking. Color never controls ripeness.
const boughs = [[31,31],[42,18],[59,33],[54,17],[39,39],[65,21],
  [49,38],[30,19],[63,41],[37,27],[47,28],[56,26]] as const;

export function AppleCanopy({tree,onPick}:{
  tree:AppleTree;
  onPick:(id:string,x:number,y:number)=>void;
}){
  const next = boughs.findIndex((_,i)=>!tree.apples.some(a=>a.spot===i));
  return <div role="group" aria-label={`苹果树，已有 ${tree.apples.length} 颗成熟苹果`}
    className="pointer-events-none absolute inset-0 z-10">
    {boughs.map(([x,y],spot)=>{
      const apple=tree.apples.find(a=>a.spot===spot);
      const position={left:x+'%',top:y+'%',transform:'translate(-50%,-50%)'};
      if(!apple) return <span key={spot} style={position} className="absolute" aria-hidden>
        {spot===next ? <svg width="18" height="22" viewBox="0 0 18 22">
          <path d="M8 13Q10 5 7 1" fill="none" stroke="#714727" strokeWidth="1.7"/>
          <path d="M9 9Q9 1 18 4Q15 10 9 9" fill="#b7bc60"/>
          <ellipse cx="8" cy="15" rx="5" ry="6" fill="#a4af57" stroke="#657132"/>
          <path d="M5 14l1-2" stroke="#ffedb8" strokeLinecap="round"/>
        </svg> : <svg width="15" height="15" viewBox="-9 -9 18 18">
          {[0,72,144,216,288].map(a=><ellipse key={a} transform={`rotate(${a})`} cy="-4" rx="2.8" ry="4" fill="#fbe6bf"/>)}
          <circle r="2.3" fill="#d99337"/></svg>}
      </span>;
      return <button key={apple.id} type="button" aria-label={'采收'+FRUIT_META[apple.fruitType].name}
        onClick={()=>onPick(apple.id,x,y)} style={position}
        className="absolute pointer-events-auto grid h-11 w-11 place-items-center rounded-full focus-visible:ring-2 focus-visible:ring-white">
        <span className="block h-9 w-9 transition-transform hover:scale-110 active:scale-90 motion-reduce:transition-none" style={{filter:'drop-shadow(1px 3px 2px #3c251975)'}}>
          <FruitIcon fruitType={apple.fruitType} className="h-full w-full"/>
        </span>
      </button>;
    })}
  </div>;
}
