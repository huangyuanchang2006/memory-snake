import { createRef } from 'react';
import { createRoot } from 'react-dom/client';
import { flushSync } from 'react-dom';
import { QuietScene, type SceneHandle, type Scene } from '../../src/components/breathwork/QuietScene';

const params = new URLSearchParams(location.search);
const scene = (params.get('scene') || 'afternoon') as Scene;
const ref = createRef<SceneHandle>();
const root = createRoot(document.getElementById('root')!);
flushSync(() => root.render(<QuietScene ref={ref} scene={scene} fruit="calm_dew" still={false} />));
const start = performance.now();
const draw = (ms:number) => ref.current!.draw(ms, 60000);
function play(now:number) {
  draw(Math.min(60000, now - start));
  if (now - start < 60000) requestAnimationFrame(play);
}
if (params.has('at')) draw(Number(params.get('at')));
else requestAnimationFrame(play);
Object.assign(window, { draw });
