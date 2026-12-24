import { canAdjustLamp, previewHints } from './greenhousePreview';
import { describe, expect, it } from 'vitest';
import { getDlcSceneMeta, isDlcScene, isSceneUnlocked, resolveDlcSceneFromSku } from './scenes';

describe('scene entitlements', () => {
  it('keeps the two free scenes available and requires the greenhouse entitlement', () => {
    expect(isSceneUnlocked('attic', [])).toBe(true);
    expect(isSceneUnlocked('yard', [])).toBe(true);
    expect(isSceneUnlocked('greenhouse', [])).toBe(false);
    expect(isSceneUnlocked('greenhouse', ['greenhouse'])).toBe(true);
    expect(isSceneUnlocked('unknown', ['greenhouse'])).toBe(false);
  });

  it('only recognizes the greenhouse DLC and its SKU', () => {
    expect(['attic', 'yard', 'greenhouse', null, 'other'].filter(isDlcScene)).toEqual(['greenhouse']);
    expect(getDlcSceneMeta('greenhouse')).toMatchObject({
      id: 'greenhouse',
      name: '雨夜温室花房',
      shortLabel: '温室',
      sku: 'scene_dlc_greenhouse',
      priceYuan: '9.90',
      artPath: 'art/bg-greenhouse-rain.webp',
    });
    expect(getDlcSceneMeta('attic')).toBeUndefined();
    expect(resolveDlcSceneFromSku('scene_dlc_greenhouse')).toBe('greenhouse');
    expect(resolveDlcSceneFromSku('stage_keepsake_scroll')).toBeUndefined();
    expect(resolveDlcSceneFromSku('other')).toBeUndefined();
  });
});

describe('greenhouse window shopping', () => {
  it('allows one lamp adjustment in preview and unlimited adjustments after purchase', () => {
    expect(canAdjustLamp(true, false)).toBe(true);
    expect(canAdjustLamp(true, true)).toBe(false);
    expect(canAdjustLamp(false, true)).toBe(true);
  });

  it('explains the corresponding benefit at each locked interaction', () => {
    expect(previewHints.chair).toContain('藤椅');
    expect(previewHints.shelf).toContain('花架');
    expect(previewHints.pot).toContain('双倍鳞光');
    expect(previewHints.lamp).toContain('两档暖光');
  });
});
