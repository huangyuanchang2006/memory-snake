import { useEffect, useRef, useState } from 'react';
import { YARD_NODES, type YardSpotId } from '../lib/yardPath';

// A small scene cut rather than sliding a full-body illustration along the path.
// Position and selected hot spot always come from the same committed destination.
export function useYardWalk(inYard:boolean, paused:boolean, instant:boolean) {
  const [target,setTarget]=useState<YardSpotId>('courtyard');
  const [phase,setPhase]=useState<'idle'|'walking'|'settling'>('idle');
  const timer=useRef(0);
  const stop=()=>window.clearTimeout(timer.current);
  useEffect(()=>{
    if(!inYard || paused || instant){
      stop();
      setPhase('idle');
      if(!inYard)setTarget('courtyard');
    }
    return stop;
  },[inYard,paused,instant]);
  function walk(to:YardSpotId){
    if(!inYard || paused)return;
    stop();
    if(instant || to===target){setTarget(to);setPhase('idle');return}
    setPhase('walking');
    timer.current=window.setTimeout(()=>{
      setTarget(to);
      setPhase('settling');
      timer.current=window.setTimeout(()=>setPhase('idle'),360);
    },160);
  }
  return {position:YARD_NODES[target],target,phase,walk};
}
