import type { DlcSceneId, SceneId } from '../types/domain';

export const SCENE_META = {
  attic: { id: 'attic', name: '室内半地穴弧顶 Loft 洞屋场景', shortLabel: '洞屋' },
  yard: { id: 'yard', name: '室外山丘苹果树小院场景', shortLabel: '小院' },
  greenhouse: {
    id: 'greenhouse',
    name: '雨夜温室花房',
    shortLabel: '温室',
    sku: 'scene_dlc_greenhouse',
    priceYuan: '9.90',
    artPath: 'art/bg-greenhouse-rain.webp',
    highlights: [
      '地毯、藤椅、花架三处歇脚点',
      '雨夜玻璃屋顶与暖灯氛围',
      '一次买断，永久进入花房',
      '支持原位倾诉、喂果与极简呼吸',
    ],
  },
} as const;

export function isDlcScene(scene: unknown): scene is DlcSceneId {
  return scene === SCENE_META.greenhouse.id;
}

export function isSceneUnlocked(scene: unknown, unlockedScenes: readonly DlcSceneId[]): scene is SceneId {
  return scene === 'attic' || scene === 'yard' || (isDlcScene(scene) && unlockedScenes.includes(scene));
}

export function getDlcSceneMeta(scene: unknown) {
  return isDlcScene(scene) ? SCENE_META[scene] : undefined;
}

export function resolveDlcSceneFromSku(sku: unknown): DlcSceneId | undefined {
  return sku === SCENE_META.greenhouse.sku ? SCENE_META.greenhouse.id : undefined;
}
