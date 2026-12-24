export const previewHints = {
  chair: '解锁后，小蛇可以到藤椅上陪你听雨。',
  shelf: '解锁后，小蛇可以到花架旁歇脚，陪你照看室内植物。',
  pot: '解锁后可在这里种温室限定植物，采收双倍鳞光。',
  lamp: '已试过夜灯。解锁温室后可自由调节两档暖光。',
  rain: '试听结束了。解锁温室后，可以一直开着伴雨声。',
  rug: '解锁后，可以留在温室里和小蛇说说话。',
};

export function canAdjustLamp(preview: boolean, trialUsed: boolean) {
  return !preview || !trialUsed;
}
