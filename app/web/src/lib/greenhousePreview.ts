export const previewHints = {
  chair: '解锁温室后可在藤椅上休息。',
  shelf: '解锁温室后可在花架旁休息。',
  pot: '解锁温室后，采收植物可得双倍鳞光。',
  lamp: '解锁温室后可随时切换两档暖光。',
  rain: '试听结束。解锁温室后可持续播放雨声。',
  rug: '解锁后，可以留在温室里和小蛇说说话。',
};

export function canAdjustLamp(preview: boolean, trialUsed: boolean) {
  return !preview || !trialUsed;
}
