import { SCENE_META } from '../lib/scenes';

export function GreenhouseBackdrop({ dim = false }: { dim?: boolean }) {
  return (
    <>
      <img src={`${import.meta.env.BASE_URL}${SCENE_META.greenhouse.artPath}`}
        alt="雨夜玻璃温室里的暖灯、藤椅与花架"
        className="absolute inset-0 h-full w-full select-none object-cover" draggable={false} />
      <svg aria-hidden="true" className="glass-rain pointer-events-none absolute inset-x-0 top-0 h-[49%] w-full overflow-hidden" viewBox="0 0 100 100" preserveAspectRatio="none">
        {[7, 17, 29, 36, 49, 62, 73, 86, 94].map((x, i) =>
          <path key={x} d={`M${x} ${8 + i % 3 * 16} q-0.6 2 -0.4 4`} fill="none" stroke="#dcf1ec" strokeWidth=".45" strokeLinecap="round"
            style={{ animationDelay: `-${i * 1.37}s`, animationDuration: `${3 + i % 4}s` }} />)}
      </svg>
      <div aria-hidden="true" className={`lamp-shade ${dim ? 'lamp-dim' : ''}`} />
    </>
  );
}
