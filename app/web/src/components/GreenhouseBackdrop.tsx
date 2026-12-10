import { SCENE_META } from '../lib/scenes';

const useWatercolorMaster = true;

export function GreenhouseBackdrop() {
  const artPath = useWatercolorMaster
    ? SCENE_META.greenhouse.artPath
    : 'art/bg-greenhouse-rain-placeholder.svg';

  return (
    <>
      <img
        src={`${import.meta.env.BASE_URL}${artPath}`}
        alt="雨夜玻璃温室里的暖灯、藤椅与花架"
        className="absolute inset-0 h-full w-full select-none object-cover"
        draggable={false}
      />
      {!useWatercolorMaster && (
        <span className="pointer-events-none absolute top-14 right-2 z-10 rounded-sm bg-[#FAF5EB]/85 px-1.5 py-0.5 text-[9px] text-[#5C4E41]">
          水彩母图待置入
        </span>
      )}
    </>
  );
}
