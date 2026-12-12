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

export function DewLeafIcon({ className = 'h-3.5 w-3.5' }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
      <path
        d="M5.5 18.5C6.2 11.2 11.2 6.2 18.8 5.2C18.2 12.6 13.4 17.8 5.5 18.5Z"
        fill="#9EB88C"
        stroke="#3D2F26"
        strokeWidth="1.6"
        strokeLinejoin="round"
      />
      <path d="M5.5 18.5C9.2 14.8 12.5 11.4 15.8 8.3" stroke="#3D2F26" strokeWidth="1.35" strokeLinecap="round" />
      <circle cx="14.2" cy="9.4" r="1.5" fill="#FAF5EB" opacity="0.88" />
    </svg>
  );
}

/**
 * 4-stage botanical artwork for all 5 hilltop crops (sprout -> leafy -> unripe -> ready/rare).
 * Every stage sits on a soft soil contact shadow at y≈31 so root alignment locks onto the tilled beds.
 */
export function GardenCropArt({
  cropType,
  stage = 'ready',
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
    stage === 'ready' && rarity === 'rare'
      ? meta.stageAssets?.rare ?? meta.rareAssetPath ?? meta.assetPath
      : meta.stageAssets?.[stage] ?? (stage === 'ready' ? meta.assetPath : undefined);

  if (stageOverride) {
    return (
      <img
        src={`${import.meta.env.BASE_URL}${stageOverride}`}
        alt={stage === 'ready' && rarity === 'rare' ? meta.rareName : meta.name}
        className={`${className} object-contain select-none`}
        draggable={false}
      />
    );
  }

  const stroke = '#3D2F26';
  const rare = stage === 'ready' && rarity === 'rare';

  // Stage 1: Sprout — fresh tiny twin cotyledons poking out of warm soil (or tiny grass bud under apple tree)
  if (stage === 'sprout') {
    if (cropType === 'small_apple') {
      return (
        <svg viewBox="0 0 36 36" fill="none" className={className} aria-hidden="true">
          <ellipse cx="18" cy="31" rx="7.5" ry="2.2" fill="#3D2F26" opacity="0.22" />
          <path
            d="M18 30.2C14.5 29.5 12 26.8 13.2 23.8C16 23.6 17.8 26 18 30.2Z"
            fill="#9BB87A"
            stroke={stroke}
            strokeWidth="1.35"
            strokeLinejoin="round"
          />
          <path
            d="M18 30.2C21.5 29.5 24 26.8 22.8 23.8C20 23.6 18.2 26 18 30.2Z"
            fill="#87A668"
            stroke={stroke}
            strokeWidth="1.35"
            strokeLinejoin="round"
          />
        </svg>
      );
    }
    return (
      <svg viewBox="0 0 36 36" fill="none" className={className} aria-hidden="true">
        <ellipse cx="18" cy="31.2" rx="7.2" ry="2.2" fill="#3D2F26" opacity="0.28" />
        <path d="M18 30.8V24.2" stroke={stroke} strokeWidth="1.45" strokeLinecap="round" />
        <path
          d="M18 25.5C14.2 25.2 12 22.8 12.8 20.6C15.5 20.4 17.6 22.4 18 25.5Z"
          fill="#A9C48E"
          stroke={stroke}
          strokeWidth="1.35"
          strokeLinejoin="round"
        />
        <path
          d="M18 25.5C21.8 25.2 24 22.8 23.2 20.6C20.5 20.4 18.4 22.4 18 25.5Z"
          fill="#94B57E"
          stroke={stroke}
          strokeWidth="1.35"
          strokeLinejoin="round"
        />
      </svg>
    );
  }

  // Stage 2: Leafy — fuller hand-painted foliage cluster + tiny warm-white blossoms
  if (stage === 'leafy') {
    if (cropType === 'small_apple') {
      return (
        <svg viewBox="0 0 36 36" fill="none" className={className} aria-hidden="true">
          <ellipse cx="18" cy="31" rx="7.5" ry="2.2" fill="#3D2F26" opacity="0.24" />
          <path d="M18 25.5C14.5 24 12.5 27.5 14.5 29.8C16.5 31.2 19.5 31.2 21.5 29.8C23.5 27.5 21.5 24 18 25.5Z" fill="#A9C284" stroke={stroke} strokeWidth="1.4" />
          <path d="M18 25.2C18.4 23.2 19.5 22 20.8 21.4" stroke={stroke} strokeWidth="1.35" strokeLinecap="round" />
          <circle cx="14.5" cy="21" r="2.1" fill="#FAF5EB" stroke={stroke} strokeWidth="1.15" />
          <circle cx="14.5" cy="21" r="0.8" fill="#E3B965" />
        </svg>
      );
    }
    return (
      <svg viewBox="0 0 36 36" fill="none" className={className} aria-hidden="true">
        <ellipse cx="18" cy="31.2" rx="9.5" ry="2.5" fill="#3D2F26" opacity="0.28" />
        <path
          d="M18 29.5C11.5 28.5 8 24 10 19.2C14.2 19 17.4 22.5 18 29.5Z"
          fill="#8FAF7B"
          stroke={stroke}
          strokeWidth="1.45"
          strokeLinejoin="round"
        />
        <path
          d="M18 29.5C24.5 28.5 28 24 26 19.2C21.8 19 18.6 22.5 18 29.5Z"
          fill="#7FA16D"
          stroke={stroke}
          strokeWidth="1.45"
          strokeLinejoin="round"
        />
        <path
          d="M18 27.5C15 22 15.2 16.5 18 13.8C20.8 16.5 21 22 18 27.5Z"
          fill="#9FBD8A"
          stroke={stroke}
          strokeWidth="1.4"
          strokeLinejoin="round"
        />
        <circle cx="14" cy="18.2" r="2.2" fill="#FAF5EB" stroke={stroke} strokeWidth="1.15" />
        <circle cx="14" cy="18.2" r="0.8" fill="#E3B965" />
        <circle cx="22.5" cy="19.6" r="1.9" fill="#FAF5EB" stroke={stroke} strokeWidth="1.15" />
        <circle cx="22.5" cy="19.6" r="0.7" fill="#E3B965" />
      </svg>
    );
  }

  // Stage 3: Unripe — lush leaves with green / blushing almost-ripe young fruits
  if (stage === 'unripe') {
    if (cropType === 'small_apple') {
      return (
        <svg viewBox="0 0 36 36" fill="none" className={className} aria-hidden="true">
          <ellipse cx="18" cy="31" rx="8.5" ry="2.4" fill="#3D2F26" opacity="0.26" />
          <path
            d="M18 16.2C13.6 14.5 9.8 17.8 10.3 23.2C10.8 27.8 14.2 30.6 18 29.9C21.8 30.6 25.2 27.8 25.7 23.2C26.2 17.8 22.4 14.5 18 16.2Z"
            fill="#AFC47E"
            stroke={stroke}
            strokeWidth="1.55"
            strokeLinejoin="round"
          />
          <path d="M18 16.2C18.3 13.8 19.5 12.2 21 11.4" stroke={stroke} strokeWidth="1.45" strokeLinecap="round" />
          <path d="M18.5 14C21 12.5 23.5 13 24.2 15C22 15.8 19.8 15.4 18.5 14Z" fill="#8FB9A4" stroke={stroke} strokeWidth="1.2" />
          <path d="M13.5 20C13.3 21.8 13.8 23.5 14.8 24.6" stroke="#FAF5EB" strokeWidth="1.3" strokeLinecap="round" opacity="0.65" />
        </svg>
      );
    }
    const youngTint =
      cropType === 'dew_leaf'
        ? '#9FC088'
        : cropType === 'blackcurrant'
          ? '#8B9A7D'
          : '#C6B77E';
    return (
      <svg viewBox="0 0 36 36" fill="none" className={className} aria-hidden="true">
        <ellipse cx="18" cy="31.2" rx="10.5" ry="2.6" fill="#3D2F26" opacity="0.3" />
        <path
          d="M18 29.5C10.5 29 6.5 23.8 9 18C13.8 17.6 17.4 21.8 18 29.5Z"
          fill="#84A672"
          stroke={stroke}
          strokeWidth="1.45"
          strokeLinejoin="round"
        />
        <path
          d="M18 29.5C25.5 29 29.5 23.8 27 18C22.2 17.6 18.6 21.8 18 29.5Z"
          fill="#769964"
          stroke={stroke}
          strokeWidth="1.45"
          strokeLinejoin="round"
        />
        <path
          d="M18 26.8C14.8 20.8 15 14.8 18 11.8C21 14.8 21.2 20.8 18 26.8Z"
          fill="#98B884"
          stroke={stroke}
          strokeWidth="1.4"
          strokeLinejoin="round"
        />
        <circle cx="13.5" cy="23.5" r="2.8" fill={youngTint} stroke={stroke} strokeWidth="1.35" />
        <circle cx="22.4" cy="23.8" r="2.6" fill={youngTint} stroke={stroke} strokeWidth="1.35" />
        <circle cx="18.2" cy="20.4" r="2.4" fill={youngTint} stroke={stroke} strokeWidth="1.35" />
      </svg>
    );
  }

  // Stage 4: Ready — full ripe botanical cluster seated naturally on foliage + soil shadow
  switch (cropType) {
    case 'small_apple':
      return (
        <svg viewBox="0 0 36 36" fill="none" className={className} aria-hidden="true">
          <ellipse cx="18" cy="31.2" rx="9" ry="2.6" fill="#3D2F26" opacity="0.28" />
          <path
            d="M18 13C13.2 11 8.5 14.6 9 20.8C9.5 26.2 13.6 29.8 18 29C22.4 29.8 26.5 26.2 27 20.8C27.5 14.6 22.8 11 18 13Z"
            fill={rare ? '#E3B965' : '#C96458'}
            stroke={stroke}
            strokeWidth="1.65"
            strokeLinejoin="round"
          />
          <path d="M18 13C18.3 10.2 19.6 8.5 21.4 7.6" stroke={stroke} strokeWidth="1.55" strokeLinecap="round" />
          <path
            d="M18.6 10.6C21.4 8.8 24.2 9.4 25 11.6C22.6 12.5 20 12.1 18.6 10.6Z"
            fill={rare ? '#C9D69B' : '#8FB9A4'}
            stroke={stroke}
            strokeWidth="1.3"
            strokeLinejoin="round"
          />
          <path d="M12.8 16.8C12.5 18.8 12.9 20.8 14 22.2" stroke="#FAF5EB" strokeWidth="1.45" strokeLinecap="round" opacity="0.72" />
          {rare && <circle cx="25.2" cy="13.2" r="2.2" fill="#FFF7D6" opacity="0.94" />}
        </svg>
      );
    case 'dew_leaf':
      return (
        <svg viewBox="0 0 36 36" fill="none" className={className} aria-hidden="true">
          <ellipse cx="18" cy="31.2" rx="10.2" ry="2.6" fill="#3D2F26" opacity="0.3" />
          <path d="M18 30.2V19.5" stroke={stroke} strokeWidth="1.55" strokeLinecap="round" />
          <path
            d="M18 23.2C11.2 22.5 6.8 18 8.8 13C13.6 12.5 17.6 16.2 18 23.2Z"
            fill={rare ? '#DFC16E' : '#94B680'}
            stroke={stroke}
            strokeWidth="1.55"
            strokeLinejoin="round"
          />
          <path
            d="M18 23.2C24.8 22.5 29.2 18 27.2 13C22.4 12.5 18.4 16.2 18 23.2Z"
            fill={rare ? '#E8CF84' : '#80A876'}
            stroke={stroke}
            strokeWidth="1.55"
            strokeLinejoin="round"
          />
          <path
            d="M18 20.8C15.2 15 15.2 10 18 7.2C20.8 10 20.8 15 18 20.8Z"
            fill={rare ? '#F2DF9F' : '#A9C692'}
            stroke={stroke}
            strokeWidth="1.5"
            strokeLinejoin="round"
          />
          <circle cx="13.8" cy="16.2" r="1.5" fill="#FAF5EB" opacity="0.9" />
          {rare && <circle cx="23.2" cy="12" r="2.1" fill="#FFF7D6" opacity="0.94" />}
        </svg>
      );
    case 'strawberry':
      return (
        <svg viewBox="0 0 36 36" fill="none" className={className} aria-hidden="true">
          <ellipse cx="18" cy="31.4" rx="10.8" ry="2.6" fill="#3D2F26" opacity="0.32" />
          {/* Backing bush leaves rooted in soil */}
          <path
            d="M17.5 29.2C10 28.6 6.2 23.5 8.5 17.8C13.2 17.2 17 21.5 17.5 29.2Z"
            fill="#84A672"
            stroke={stroke}
            strokeWidth="1.4"
            strokeLinejoin="round"
          />
          <path
            d="M18.5 29.2C26 28.6 29.8 23.5 27.5 17.8C22.8 17.2 19 21.5 18.5 29.2Z"
            fill="#759864"
            stroke={stroke}
            strokeWidth="1.4"
            strokeLinejoin="round"
          />
          {/* Ripe strawberries nestled in the foliage */}
          <path
            d="M15 16.8C11.5 16.8 10 19.6 11 23.2C11.8 26 13.7 28 15 28C16.3 28 18.2 26 19 23.2C20 19.6 18.5 16.8 15 16.8Z"
            fill={rare ? '#E3A474' : '#D46A5A'}
            stroke={stroke}
            strokeWidth="1.45"
            strokeLinejoin="round"
          />
          <path
            d="M22.5 19.2C19.6 19.2 18.4 21.4 19.2 24.4C19.8 26.8 21.4 28.4 22.5 28.4C23.6 28.4 25.2 26.8 25.8 24.4C26.6 21.4 25.4 19.2 22.5 19.2Z"
            fill={rare ? '#EBC08A' : '#C95A4C'}
            stroke={stroke}
            strokeWidth="1.45"
            strokeLinejoin="round"
          />
          <circle cx="13.8" cy="21" r="0.8" fill="#FAF5EB" />
          <circle cx="16.2" cy="23.5" r="0.8" fill="#FAF5EB" />
          <circle cx="22.4" cy="23.2" r="0.8" fill="#FAF5EB" />
          {rare && <circle cx="24.8" cy="14.5" r="2.1" fill="#FFF7D6" opacity="0.94" />}
        </svg>
      );
    case 'raspberry':
      return (
        <svg viewBox="0 0 36 36" fill="none" className={className} aria-hidden="true">
          <ellipse cx="18" cy="31.4" rx="10.8" ry="2.6" fill="#3D2F26" opacity="0.32" />
          <path
            d="M18 29.2C10.4 28.4 6.6 23 9.2 17C14 16.8 17.5 21.2 18 29.2Z"
            fill="#83A572"
            stroke={stroke}
            strokeWidth="1.4"
            strokeLinejoin="round"
          />
          <path
            d="M18 29.2C25.6 28.4 29.4 23 26.8 17C22 16.8 18.5 21.2 18 29.2Z"
            fill="#739562"
            stroke={stroke}
            strokeWidth="1.4"
            strokeLinejoin="round"
          />
          <g fill={rare ? '#D89A82' : '#B85D6E'} stroke={stroke} strokeWidth="1.35">
            <circle cx="15.5" cy="18.5" r="2.9" />
            <circle cx="20.5" cy="18.5" r="2.9" />
            <circle cx="14.5" cy="22.8" r="2.8" />
            <circle cx="18" cy="22.5" r="2.9" />
            <circle cx="21.5" cy="22.8" r="2.8" />
            <circle cx="18" cy="26.4" r="2.7" />
          </g>
          <circle cx="16.2" cy="17.8" r="0.9" fill="#FAF5EB" opacity="0.82" />
          {rare && <circle cx="24.5" cy="13.8" r="2" fill="#FFF7D6" opacity="0.94" />}
        </svg>
      );
    case 'blackcurrant':
      return (
        <svg viewBox="0 0 36 36" fill="none" className={className} aria-hidden="true">
          <ellipse cx="18" cy="31.4" rx="10.8" ry="2.6" fill="#3D2F26" opacity="0.32" />
          <path
            d="M18 29.2C10.5 28.4 6.8 23.2 9.4 17.2C14.2 17 17.5 21.4 18 29.2Z"
            fill="#84A473"
            stroke={stroke}
            strokeWidth="1.4"
            strokeLinejoin="round"
          />
          <path
            d="M18 29.2C25.5 28.4 29.2 23.2 26.6 17.2C21.8 17 18.5 21.4 18 29.2Z"
            fill="#729362"
            stroke={stroke}
            strokeWidth="1.4"
            strokeLinejoin="round"
          />
          <g fill={rare ? '#7E8DB5' : '#535578'} stroke={stroke} strokeWidth="1.4">
            <circle cx="13.8" cy="22.2" r="3.1" />
            <circle cx="22.2" cy="22.5" r="3.0" />
            <circle cx="18" cy="19.2" r="3.0" />
            <circle cx="17.8" cy="25.8" r="3.2" />
          </g>
          <circle cx="12.9" cy="21.1" r="0.95" fill="#FAF5EB" opacity="0.82" />
          <circle cx="17.1" cy="24.6" r="0.95" fill="#FAF5EB" opacity="0.82" />
          {rare && <circle cx="24.6" cy="14.5" r="2" fill="#FFF7D6" opacity="0.94" />}
        </svg>
      );
  }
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

  const stroke = '#3D2F26';
  switch (itemId) {
    case 'baked_apple_chips':
      return (
        <svg viewBox="0 0 40 40" fill="none" className={className} aria-hidden="true">
          <ellipse cx="20" cy="31" rx="12" ry="3.5" fill="#E8D9C3" stroke={stroke} strokeWidth="1.5" />
          <circle cx="15.5" cy="22.5" r="6.5" fill="#DFB889" stroke={stroke} strokeWidth="1.5" />
          <circle cx="15.5" cy="22.5" r="2.2" fill="#FAF5EB" stroke={stroke} strokeWidth="1.1" />
          <circle cx="24.5" cy="20.5" r="6.8" fill="#E6C79C" stroke={stroke} strokeWidth="1.5" />
          <circle cx="24.5" cy="20.5" r="2.3" fill="#FAF5EB" stroke={stroke} strokeWidth="1.1" />
          <path d="M15.5 21.5V23.5M24.5 19.5V21.5" stroke="#8C6545" strokeWidth="1.1" strokeLinecap="round" />
        </svg>
      );
    case 'honey_pine_nuts':
      return (
        <svg viewBox="0 0 40 40" fill="none" className={className} aria-hidden="true">
          <path
            d="M10 23C10 28.5 14.5 32 20 32C25.5 32 30 28.5 30 23H10Z"
            fill="#C7A17B"
            stroke={stroke}
            strokeWidth="1.6"
            strokeLinejoin="round"
          />
          <ellipse cx="16.2" cy="20.5" rx="3.2" ry="4.4" transform="rotate(-18 16.2 20.5)" fill="#E5C07B" stroke={stroke} strokeWidth="1.4" />
          <ellipse cx="23.5" cy="20.5" rx="3.2" ry="4.4" transform="rotate(18 23.5 20.5)" fill="#DDA95F" stroke={stroke} strokeWidth="1.4" />
          <ellipse cx="20" cy="18.2" rx="3" ry="4.2" fill="#ECCD8A" stroke={stroke} strokeWidth="1.4" />
        </svg>
      );
    case 'chamomile_tea':
      return (
        <svg viewBox="0 0 40 40" fill="none" className={className} aria-hidden="true">
          <path d="M15 11.5C14.2 9.5 15.8 8.2 15.2 6.5M21 10.8C20.2 8.8 21.8 7.5 21.2 5.8" stroke="#9A8674" strokeWidth="1.35" strokeLinecap="round" />
          <path
            d="M11 16H27V24.5C27 28.6 23.8 31.5 19 31.5C14.2 31.5 11 28.6 11 24.5V16Z"
            fill="#F5EFE3"
            stroke={stroke}
            strokeWidth="1.6"
            strokeLinejoin="round"
          />
          <path d="M27 18.5H29.6C31.2 18.5 32.2 19.6 32.2 21.3C32.2 23 31.1 24.2 29.4 24.2H27" stroke={stroke} strokeWidth="1.6" strokeLinecap="round" />
          <ellipse cx="19" cy="16.2" rx="7.2" ry="2.2" fill="#E3C77C" stroke={stroke} strokeWidth="1.3" />
          <circle cx="19" cy="23.8" r="2.1" fill="#E3C77C" stroke={stroke} strokeWidth="1.1" />
        </svg>
      );
    case 'warm_lantern':
      return (
        <svg viewBox="0 0 40 40" fill="none" className={className} aria-hidden="true">
          <ellipse cx="20" cy="34.5" rx="8.5" ry="2.4" fill="#3D2F26" opacity="0.22" />
          <circle cx="20" cy="22.5" r="12" fill="#F2D08A" opacity="0.28" />
          <path d="M15.5 11.5C15.5 8.5 17.5 6.8 20 6.8C22.5 6.8 24.5 8.5 24.5 11.5" stroke={stroke} strokeWidth="1.6" strokeLinecap="round" />
          <path d="M13 13.5H27L25.2 11.2H14.8L13 13.5Z" fill="#7D5C43" stroke={stroke} strokeWidth="1.5" strokeLinejoin="round" />
          <rect x="13.8" y="13.8" width="12.4" height="16.4" rx="2.5" fill="#F7DC94" stroke={stroke} strokeWidth="1.6" />
          <path d="M20 14V30M14 22H26" stroke={stroke} strokeWidth="1.1" opacity="0.45" />
          <ellipse cx="20" cy="22.5" rx="2.4" ry="3.4" fill="#FFF7DC" />
          <rect x="12.5" y="30.2" width="15" height="3.2" rx="1.4" fill="#7D5C43" stroke={stroke} strokeWidth="1.5" />
        </svg>
      );
    case 'woven_basket':
      return (
        <svg viewBox="0 0 40 40" fill="none" className={className} aria-hidden="true">
          <ellipse cx="20" cy="34" rx="10" ry="2.5" fill="#3D2F26" opacity="0.22" />
          <path d="M13 17.5C13 11.5 16 8.5 20 8.5C24 8.5 27 11.5 27 17.5" stroke={stroke} strokeWidth="1.7" strokeLinecap="round" />
          <path
            d="M10.5 17.5H29.5L27.2 31.8C27 32.8 26.1 33.4 25 33.4H15C13.9 33.4 13 32.8 12.8 31.8L10.5 17.5Z"
            fill="#CFA472"
            stroke={stroke}
            strokeWidth="1.65"
            strokeLinejoin="round"
          />
          <path d="M11.6 22.5H28.4M12.3 27.5H27.7M16.5 17.8L17.4 33M23.5 17.8L22.6 33" stroke="#7A5638" strokeWidth="1.2" opacity="0.7" />
        </svg>
      );
    case 'terracotta_succulent':
      return (
        <svg viewBox="0 0 40 40" fill="none" className={className} aria-hidden="true">
          <ellipse cx="20" cy="34" rx="8.5" ry="2.4" fill="#3D2F26" opacity="0.2" />
          <path
            d="M20 21C16.5 15 17.5 10.5 20 8.5C22.5 10.5 23.5 15 20 21Z"
            fill="#8FB9A4"
            stroke={stroke}
            strokeWidth="1.5"
            strokeLinejoin="round"
          />
          <path
            d="M19.5 21.5C13.5 19.5 10.5 15.5 11.5 12.2C15 12 18.2 15.5 19.5 21.5Z"
            fill="#9EB88C"
            stroke={stroke}
            strokeWidth="1.5"
            strokeLinejoin="round"
          />
          <path
            d="M20.5 21.5C26.5 19.5 29.5 15.5 28.5 12.2C25 12 21.8 15.5 20.5 21.5Z"
            fill="#7FA994"
            stroke={stroke}
            strokeWidth="1.5"
            strokeLinejoin="round"
          />
          <rect x="11.5" y="20.5" width="17" height="3.6" rx="1.5" fill="#C97E63" stroke={stroke} strokeWidth="1.55" />
          <path
            d="M13 24.1H27L25.4 33C25.2 33.7 24.6 34.2 23.9 34.2H16.1C15.4 34.2 14.8 33.7 14.6 33L13 24.1Z"
            fill="#BA7156"
            stroke={stroke}
            strokeWidth="1.55"
            strokeLinejoin="round"
          />
        </svg>
      );
  }
}
