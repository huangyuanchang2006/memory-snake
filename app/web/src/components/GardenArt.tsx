import {
  GARDEN_CROPS,
  type GardenCropRarity,
  type GardenCropType,
  type GardenGrowthStage,
  type ShopItemId,
  getShopItem,
} from '../lib/garden';

/**
 * Lightweight Web Audio harvest pluck chime (silently ignored if blocked by browser policy).
 */
export function playHarvestChime(isRare: boolean): void {
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const now = ctx.currentTime;

    const notes = isRare ? [587.33, 880, 1174.66] : [523.25, 659.25];
    notes.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, now + idx * 0.055);
      gain.gain.setValueAtTime(0.001, now + idx * 0.055);
      gain.gain.exponentialRampToValueAtTime(isRare ? 0.075 : 0.055, now + idx * 0.055 + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.0008, now + idx * 0.055 + 0.16);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + idx * 0.055);
      osc.stop(now + idx * 0.055 + 0.18);
    });
    window.setTimeout(() => {
      void ctx.close().catch(() => {});
    }, 420);
  } catch {
    // Ignore audio context restrictions
  }
}

export function GlimmerIcon({ className = 'h-3.5 w-3.5' }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
      <path d="M3.3 9Q6.3 3.6 12 2.7Q17.1 3.3 20.9 8.9C20.6 15 16.4 20 12 21.6C7.7 19.8 3.6 15 3.3 9Z"
        fill="#efbc56" fillOpacity=".84" stroke="#a46c30" strokeWidth="1.35"/>
      <path d="M4.2 9.6Q12 3 19.8 9.6Q12 6.7 4.2 9.6" fill="#fff1ba"/>
      <path d="M5.1 12.2Q11.9 7.1 18.9 12.2M7.5 16Q12 12.3 16.5 16" stroke="#bc7e36" strokeWidth="1.35" strokeLinecap="round" opacity=".72"/>
      <path d="M7.4 7.4Q8.6 5.4 11.1 4.8" stroke="#fffae0" strokeWidth="1.7" strokeLinecap="round"/>
    </svg>
  );
}

// Legacy import name in the stage and greenhouse.
export const DewLeafIcon = GlimmerIcon;

function Blossom({ pink }: { pink: boolean }) {
  return <g fill={pink ? '#F8DBD7' : '#FFFBEB'}>
    {[0, 72, 144, 216, 288].map(angle =>
      <ellipse key={angle} transform={`rotate(${angle})`} cy="-2.4" rx="2" ry="2.6" />)}
    <circle r="1.8" fill="#EDC263" />
  </g>;
}

function StrawberryPlant({ stage }: { stage: GardenGrowthStage }) {
  return <>
    <path d="M24 48Q17 41 12 38M24 48Q27 38 35 35M24 47C16 41 9 50 2 44"
      fill="none" stroke="#788957" strokeWidth="1.6" />
    {[[12, 40, -22], [24, 39, 5], [36, 37, 18]].map(([x, y, tilt]) =>
      <g key={x} transform={`translate(${x} ${y}) rotate(${tilt})`}>
        {[-58, 0, 58].map(angle => <path key={angle} transform={`rotate(${angle})`}
          d="M0 0Q-6-2-5-7L-4-7-4-9-2-9 0-12Q7-9 4-4Z"
          fill={angle === 0 ? '#A3BC85' : '#88A574'} />)}
      </g>)}
    {stage !== 'resting' && [[14, 36], [31, 38]].map(([x, y]) =>
      <g key={x} transform={`translate(${x} ${y})`}>
        {stage === 'budding' ? <Blossom pink={false} /> : <>
          <path d="M0-3C-10-7-7 4-1 8C2 10 10-3 5-4Q2-5 0-3Z"
            fill={stage === 'ripe' ? '#DD6659' : '#C6D39D'} />
          <path d="M-4-4L0-3 3-5 2-2 5-1 1-1-1 1-1-2Z" fill="#739563" />
          <path d="M-4-1l-.5 2M2 1l-.5 1M-1 4v1" stroke="#FFF0BC" strokeOpacity=".95" />
        </>}
      </g>)}
  </>;
}

function RaspberryPlant({ stage }: { stage: GardenGrowthStage }) {
  return <>
    <path d="M7 44L6 12 9 11 10 44ZM38 44L39 8 42 9 41 44Z" fill="#BB936E" />
    <path d="M5 20L43 16V19L5 23Z" fill="#CCAC83" />
    <path d="M24 48Q22 8 12 15Q8 17 10 23M24 48Q29 4 35 10Q39 12 37 16"
      fill="none" stroke="#826C50" strokeWidth="2.3" />
    {[[19, 27, -22], [31, 19, 26], [26, 37, 32]].map(([x, y, tilt]) =>
      <g key={x} transform={`translate(${x} ${y}) rotate(${tilt})`} fill="#93AD7C">
        <path d="M0 1Q-8 0-9-6Q-3-7 0-1Q-5-5-5-10Q0-10 1-5Q1-11 5-13Q8-6 2-3Q6-7 10-6Q8-1 1 0Z" />
      </g>)}
    {stage !== 'resting' && [[11, 24], [36, 17]].map(([x, y]) =>
      <g key={x} transform={`translate(${x} ${y})`}>
        {stage === 'budding' ? <Blossom pink /> :
          <g fill={stage === 'ripe' ? '#D37185' : '#BED0A3'}>
            {[[0, 6], [-2, 3], [2, 3], [-3, 0], [1, -1], [4, 0]].map(([cx, cy]) =>
              <circle key={`${cx},${cy}`} cx={cx} cy={cy} r="2.8" />)}
            <circle cx="-3.5" cy="-1" r="1" fill="#FAE4CE" stroke="none" />
          </g>}
      </g>)}
  </>;
}

function BlackcurrantPlant({ stage }: { stage: GardenGrowthStage }) {
  return <>
    <path d="M22 48L21 39 12 30 22 36 26 24 25 38 36 31 26 42 26 48Z" fill="#9C795A" />
    <path d="M4 31Q-1 23 7 19Q6 10 16 11Q20 2 29 8Q37 5 40 15Q49 17 45 26Q49 34 38 37Q27 42 18 37Q8 40 4 31Z" fill="#809973" />
    <path d="M6 25Q4 18 12 17Q13 11 20 13Q25 6 31 12Q39 10 39 18Q47 22 40 28Q35 33 29 29Q22 36 16 29Q8 33 6 25Z" fill="#9CB482" />
    {stage !== 'resting' && [[12, 21], [26, 17], [37, 23]].map(([x, y]) =>
      <g key={x} transform={`translate(${x} ${y})`}>
        <path d="M0 0Q3 4-1 13" fill="none" stroke="#71825E" />
        {[[-2, 4], [3, 7], [-1, 12]].map(([cx, cy]) =>
          <g key={cy} transform={`translate(${cx} ${cy})`}>
            {stage === 'budding' ? <path d="M-1-2Q-3 0-2 2L0 1 2 2Q3-1 1-2Z" fill="#DFDEA5" /> : <>
              <circle r="3.3" fill={stage === 'ripe' ? '#534661' : '#ADBE86'} />
              <circle cx="-1" cy="-1.1" r=".9" fill="#F2E8E1" stroke="none" />
            </>}
          </g>)}
      </g>)}
  </>;
}

export function GardenCropArt({
  cropType,
  stage = 'ripe',
  rarity = 'normal',
  className = 'h-full w-full',
}: {
  cropType: GardenCropType;
  stage?: GardenGrowthStage;
  rarity?: GardenCropRarity;
  className?: string;
}) {
  const meta = GARDEN_CROPS[cropType];
  const stageOverride =
    stage === 'ripe' && rarity === 'rare'
      ? meta.stageAssets?.rare ?? meta.rareAssetPath ?? meta.assetPath
      : meta.stageAssets?.[stage] ?? (stage === 'ripe' ? meta.assetPath : undefined);

  if (stageOverride) {
    return (
      <img
        src={`${import.meta.env.BASE_URL}${stageOverride}`}
        alt={stage === 'ripe' && rarity === 'rare' ? meta.rareName : meta.name}
        className={`${className} object-contain select-none`}
        draggable={false}
      />
    );
  }

  const rare = stage === 'ripe' && rarity === 'rare';

  if (cropType === 'luminous_fern' || cropType === 'rain_orchid' || cropType === 'evening_primrose') {
    const height = { resting: 0.64, budding: 0.80, unripe: 0.88, ripe: 1 }[stage];
    const bloom = rare ? '#fff1b2' : cropType === 'rain_orchid' ? '#c2c8ed' : '#f0cc74';
    return (
      <svg strokeOpacity="0.55" viewBox="0 0 40 44" className={className} aria-hidden="true" strokeLinejoin="round">
        <g transform={`translate(20 33) scale(${height})`}>
          <path d="M0 1Q-4-12 3-25" fill="none" stroke="#54684c" strokeWidth="1.15" />
          {cropType === 'luminous_fern' ? (
            [0, 1, 2, 3, 4].map(i => (
              <g key={i} transform={`translate(${i / 2} ${-i * 4}) scale(${1 - i * .14})`}
                fill={rare ? '#dbedac' : stage === 'ripe' ? '#a9d9a4' : '#7da78a'} stroke="#506958" strokeWidth=".8">
                <path d="M0-3Q-13-2-16-14Q-6-13 0-3ZM0-4Q7-16 14-16Q12-6 0-4Z" />
              </g>
            ))
          ) : (
            <>
              <path d="M0 0Q-15-3-14-15Q-4-14 0 0ZM0-1Q4-16 15-17Q13-6 0-1Z" fill="#80a477" stroke="#53694a" />
              {stage === 'unripe' && <ellipse cx="3" cy="-24" rx="3" ry="5" fill={bloom} stroke="#788368" />}
              {stage === 'ripe' && <g transform="translate(3 -24)">
                {(cropType === 'rain_orchid' ? [0, 65, 145, 215, 295] : [0, 90, 180, 270]).map(angle =>
                  <ellipse key={angle} transform={`rotate(${angle})`} cy="-4" rx="3.3" ry="5" fill={bloom} stroke="#88785f" strokeWidth=".8" />)}
                <circle r="2.4" fill="#d89950" />
              </g>}
            </>
          )}
        </g>
        <path d="M11 32Q20 34 29 32L26 41Q20 44 14 41Z" fill="#bb8265" stroke="#654e41" />
        <ellipse cx="20" cy="32" rx="10" ry="2.1" fill="#916e55" stroke="#654e41" />
      </svg>
    );
  }

  const lowBed = cropType === 'strawberry';
  return (
    <svg viewBox={lowBed ? '0 22 48 26' : '0 0 48 48'} className={className} aria-hidden="true"
      overflow="visible" stroke="#6E5D4F" strokeOpacity="0.55" strokeWidth=".85" strokeLinejoin="round" strokeLinecap="round">
      <ellipse cx="24" cy="48" rx={lowBed ? 18 : 12} ry="1.8" fill="#6E5D4F" opacity=".18" stroke="none" />
      {lowBed && <StrawberryPlant stage={stage} />}
      {cropType === 'raspberry' && <RaspberryPlant stage={stage} />}
      {cropType === 'blackcurrant' && <BlackcurrantPlant stage={stage} />}
      {rare && <g transform={lowBed ? 'translate(34 31)' : 'translate(38 12)'}
        fill={cropType === 'blackcurrant' ? '#E7EFFB' : '#FFF1B6'}>
        <path d="M0-4Q0-1 3 0Q0 1 0 4Q-1 1-3 0Q-1-1 0-4Z" />
        <circle cx="4" cy="3" r="1" />
      </g>}
    </svg>
  );
}

export function ShopItemArt({
  itemId,
  className = 'h-9 w-9',
}: {
  itemId: ShopItemId;
  className?: string;
}) {
  const item = getShopItem(itemId);
  if (item.assetPath) {
    return (
      <img
        src={`${import.meta.env.BASE_URL}${item.assetPath}`}
        alt={item.name}
        className={`${className} object-contain select-none`}
        draggable={false}
      />
    );
  }

  const stroke = '#6E5D4F';
  switch (itemId) {
    case 'glass_wind_chime':
      return <svg strokeOpacity="0.55" viewBox="0 0 40 40" className={className} aria-hidden="true" stroke="#576f70" fill="none">
        <path d="M20 1v8m0 11v12" /><path d="M10 22Q11 7 20 8Q29 9 30 22Q21 26 10 22Z" fill="#a9d7cf" />
        <path d="M16 18q0-5 3-7" stroke="#f2f8e4" /><path d="m20 29 4 2-3 8-4-2Z" fill="#edd5a2" />
      </svg>;
    case 'moss_terrarium':
      return <svg strokeOpacity="0.55" viewBox="0 0 40 40" className={className} aria-hidden="true" stroke="#536957">
        <path d="M15 6h10v7q9 7 8 16-1 8-13 8T7 29q-1-9 8-16Z" fill="#c7ded5" />
        <path d="M9 27q5-10 12-3 7-6 10 3-1 8-11 8T9 27Z" fill="#799069" /><path d="M13 5h14v4H13Z" fill="#b99468" />
        <g fill="#ffeca4" stroke="none"><circle cx="16" cy="23" r="1.5"/><circle cx="25" cy="21" r="1.3"/></g>
      </svg>;
    case 'rain_osmanthus_cake':
      return <svg strokeOpacity="0.55" viewBox="0 0 40 40" className={className} aria-hidden="true" stroke="#86674b">
        <ellipse cx="20" cy="30" rx="17" ry="5" fill="#cad8ca" />
        <path d="m6 20 14-8 14 6-14 9Z" fill="#ffe4ac"/><path d="m6 20 14 7 14-9v7l-14 9-14-7Z" fill="#d9b788"/>
        <path d="m14 18 3 2 2-4m3 0 3 3 2-2" fill="none" stroke="#d69b35" strokeWidth="1.15"/>
      </svg>;
    case 'baked_apple_chips':
      return (
        <svg strokeOpacity="0.55" viewBox="0 0 40 40" fill="none" className={className} aria-hidden="true">
          <ellipse cx="20" cy="31" rx="12" ry="3.5" fill="#E8D9C3" stroke={stroke} strokeWidth="1.15" />
          <circle cx="15.5" cy="22.5" r="6.5" fill="#DFB889" stroke={stroke} strokeWidth="1.15" />
          <circle cx="15.5" cy="22.5" r="2.2" fill="#FAF5EB" stroke={stroke} strokeWidth="1.1" />
          <circle cx="24.5" cy="20.5" r="6.8" fill="#E6C79C" stroke={stroke} strokeWidth="1.15" />
          <circle cx="24.5" cy="20.5" r="2.3" fill="#FAF5EB" stroke={stroke} strokeWidth="1.1" />
          <path d="M15.5 21.5V23.5M24.5 19.5V21.5" stroke="#8C6545" strokeWidth="1.1" strokeLinecap="round" />
        </svg>
      );
    case 'honey_pine_nuts':
      return (
        <svg strokeOpacity="0.55" viewBox="0 0 40 40" fill="none" className={className} aria-hidden="true">
          <path
            d="M10 23C10 28.5 14.5 32 20 32C25.5 32 30 28.5 30 23H10Z"
            fill="#C7A17B"
            stroke={stroke}
            strokeWidth="1.15"
            strokeLinejoin="round"
          />
          <ellipse cx="16.2" cy="20.5" rx="3.2" ry="4.4" transform="rotate(-18 16.2 20.5)" fill="#E5C07B" stroke={stroke} strokeWidth="1.15" />
          <ellipse cx="23.5" cy="20.5" rx="3.2" ry="4.4" transform="rotate(18 23.5 20.5)" fill="#DDA95F" stroke={stroke} strokeWidth="1.15" />
          <ellipse cx="20" cy="18.2" rx="3" ry="4.2" fill="#ECCD8A" stroke={stroke} strokeWidth="1.15" />
        </svg>
      );
    case 'chamomile_tea':
      return (
        <svg strokeOpacity="0.55" viewBox="0 0 40 40" fill="none" className={className} aria-hidden="true">
          <path d="M15 11.5C14.2 9.5 15.8 8.2 15.2 6.5M21 10.8C20.2 8.8 21.8 7.5 21.2 5.8" stroke="#9A8674" strokeWidth="1.15" strokeLinecap="round" />
          <path
            d="M11 16H27V24.5C27 28.6 23.8 31.5 19 31.5C14.2 31.5 11 28.6 11 24.5V16Z"
            fill="#F5EFE3"
            stroke={stroke}
            strokeWidth="1.15"
            strokeLinejoin="round"
          />
          <path d="M27 18.5H29.6C31.2 18.5 32.2 19.6 32.2 21.3C32.2 23 31.1 24.2 29.4 24.2H27" stroke={stroke} strokeWidth="1.15" strokeLinecap="round" />
          <ellipse cx="19" cy="16.2" rx="7.2" ry="2.2" fill="#E3C77C" stroke={stroke} strokeWidth="1.15" />
          <circle cx="19" cy="23.8" r="2.1" fill="#E3C77C" stroke={stroke} strokeWidth="1.1" />
        </svg>
      );
    case 'warm_lantern':
      return (
        <svg strokeOpacity="0.55" viewBox="0 0 40 40" fill="none" className={className} aria-hidden="true">
          <ellipse cx="20" cy="34.5" rx="8.5" ry="2.4" fill="#6E5D4F" opacity="0.15" />
          <circle cx="20" cy="22.5" r="12" fill="#F2D08A" opacity="0.28" />
          <path d="M15.5 11.5C15.5 8.5 17.5 6.8 20 6.8C22.5 6.8 24.5 8.5 24.5 11.5" stroke={stroke} strokeWidth="1.15" strokeLinecap="round" />
          <path d="M13 13.5H27L25.2 11.2H14.8L13 13.5Z" fill="#7D5C43" stroke={stroke} strokeWidth="1.15" strokeLinejoin="round" />
          <rect x="13.8" y="13.8" width="12.4" height="16.4" rx="2.5" fill="#F7DC94" stroke={stroke} strokeWidth="1.15" />
          <path d="M20 14V30M14 22H26" stroke={stroke} strokeWidth="1.1" opacity="0.45" />
          <ellipse cx="20" cy="22.5" rx="2.4" ry="3.4" fill="#FFF7DC" />
          <rect x="12.5" y="30.2" width="15" height="3.2" rx="1.4" fill="#7D5C43" stroke={stroke} strokeWidth="1.15" />
        </svg>
      );
    case 'woven_basket':
      return (
        <svg strokeOpacity="0.55" viewBox="0 0 40 40" fill="none" className={className} aria-hidden="true">
          <ellipse cx="20" cy="34" rx="10" ry="2.5" fill="#6E5D4F" opacity="0.15" />
          <path d="M13 17.5C13 11.5 16 8.5 20 8.5C24 8.5 27 11.5 27 17.5" stroke={stroke} strokeWidth="1.15" strokeLinecap="round" />
          <path
            d="M10.5 17.5H29.5L27.2 31.8C27 32.8 26.1 33.4 25 33.4H15C13.9 33.4 13 32.8 12.8 31.8L10.5 17.5Z"
            fill="#CFA472"
            stroke={stroke}
            strokeWidth="1.15"
            strokeLinejoin="round"
          />
          <path d="M11.6 22.5H28.4M12.3 27.5H27.7M16.5 17.8L17.4 33M23.5 17.8L22.6 33" stroke="#7A5638" strokeWidth="1.15" opacity="0.7" />
        </svg>
      );
    case 'terracotta_succulent':
      return (
        <svg strokeOpacity="0.55" viewBox="0 0 40 40" fill="none" className={className} aria-hidden="true">
          <ellipse cx="20" cy="34" rx="8.5" ry="2.4" fill="#6E5D4F" opacity="0.15" />
          <path
            d="M20 21C16.5 15 17.5 10.5 20 8.5C22.5 10.5 23.5 15 20 21Z"
            fill="#86B8A3"
            stroke={stroke}
            strokeWidth="1.15"
            strokeLinejoin="round"
          />
          <path
            d="M19.5 21.5C13.5 19.5 10.5 15.5 11.5 12.2C15 12 18.2 15.5 19.5 21.5Z"
            fill="var(--yard-green)"
            stroke={stroke}
            strokeWidth="1.15"
            strokeLinejoin="round"
          />
          <path
            d="M20.5 21.5C26.5 19.5 29.5 15.5 28.5 12.2C25 12 21.8 15.5 20.5 21.5Z"
            fill="#7FA994"
            stroke={stroke}
            strokeWidth="1.15"
            strokeLinejoin="round"
          />
          <rect x="11.5" y="20.5" width="17" height="3.6" rx="1.5" fill="#C97E63" stroke={stroke} strokeWidth="1.15" />
          <path
            d="M13 24.1H27L25.4 33C25.2 33.7 24.6 34.2 23.9 34.2H16.1C15.4 34.2 14.8 33.7 14.6 33L13 24.1Z"
            fill="#BA7156"
            stroke={stroke}
            strokeWidth="1.15"
            strokeLinejoin="round"
          />
        </svg>
      );
  }
}
