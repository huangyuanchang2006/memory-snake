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
      '室内花盆 · 种夜光蕨、雨露兰和月见草。每次采收双倍露叶，稀有概率从 6% 升至 12%。',
      '温室限定货架 · 可用露叶兑换雨夜桂花糕、琉璃风铃和微光苔藓生态瓶。',
      '雨声与风灯 · 自由切换两档暖光，常驻玻璃落雨声，也可在呼吸练习中开启伴雨声。',
      '雨夜花房画框 · 为分享卡加上雨夜玻璃底纹与暖金边。默认羊皮纸轻分享卡永久免费。',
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
