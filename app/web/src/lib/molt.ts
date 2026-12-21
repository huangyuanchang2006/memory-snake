import type { EmotionFruitType, JournalEntry, MoltStage } from '../types/domain';

export const MOLT_THRESHOLD = 5;

export const FRUIT_ORDER: EmotionFruitType[] = [
  'happy_apple',
  'calm_dew',
  'evening_wind',
  'amber_pinecone',
];

export function createEmptyFruitCounts(): Record<EmotionFruitType, number> {
  return {
    happy_apple: 0,
    calm_dew: 0,
    evening_wind: 0,
    amber_pinecone: 0,
  };
}

export function countStageFruits(
  entries: JournalEntry[],
  stageId: string,
): Record<EmotionFruitType, number> {
  const counts = createEmptyFruitCounts();
  for (const entry of entries) {
    if (entry.stageId === stageId && !entry.needsFruitReview) {
      counts[entry.fruitType] += 1;
    }
  }
  return counts;
}

/**
 * Compute dominant fruit for a stage.
 * Ties are broken deterministically in favor of the latest entry among tied fruits.
 */
export function computeDominantFruit(
  entries: JournalEntry[],
  stageId: string,
  fallback: EmotionFruitType = 'calm_dew',
): EmotionFruitType {
  const stageEntries = entries.filter((entry) => entry.stageId === stageId && !entry.needsFruitReview);
  if (stageEntries.length === 0) return fallback;

  const counts = createEmptyFruitCounts();
  for (const entry of stageEntries) {
    counts[entry.fruitType] += 1;
  }

  let maxCount = 0;
  for (const fruit of FRUIT_ORDER) {
    if (counts[fruit] > maxCount) {
      maxCount = counts[fruit];
    }
  }

  // Sort by createdAt descending (preserving later array item on identical timestamps)
  const ordered = stageEntries
    .map((entry, idx) => ({ entry, idx }))
    .sort((a, b) => {
      const diff = Date.parse(b.entry.createdAt) - Date.parse(a.entry.createdAt);
      return diff !== 0 ? diff : b.idx - a.idx;
    });

  for (const { entry } of ordered) {
    if (counts[entry.fruitType] === maxCount) {
      return entry.fruitType;
    }
  }

  return fallback;
}

export function createStage(index: number, startedAt: string): MoltStage {
  return {
    id: `stage-${index}-${Date.parse(startedAt) || index}`,
    index,
    startedAt,
    dominantFruit: 'calm_dew',
    fruitCounts: createEmptyFruitCounts(),
    premiumScrollUnlocked: false,
  };
}

export function reconcileStages(stages: MoltStage[], entries: JournalEntry[]): MoltStage[] {
  return stages.map((stage) => {
    const fruitCounts = countStageFruits(entries, stage.id);
    const dominantFruit = computeDominantFruit(entries, stage.id, stage.dominantFruit);
    return {
      ...stage,
      fruitCounts,
      dominantFruit,
    };
  });
}

export function getActiveSnakeFruit(stages: MoltStage[], activeStageId: string): EmotionFruitType {
  const completed = stages.filter((s) => Boolean(s.completedAt));
  if (completed.length > 0) {
    return completed[completed.length - 1].dominantFruit;
  }
  const active = stages.find((s) => s.id === activeStageId);
  return active?.dominantFruit ?? 'calm_dew';
}

export interface SyntheticDemoPack {
  snakeName: string;
  entries: JournalEntry[];
  stages: MoltStage[];
  activeStageId: string;
}

/**
 * 7-day synthetic demo pack clearly flagged with isSyntheticDemo: true.
 * Includes 1 completed molt stage (5 entries -> calm_dew) and 1 active stage (4/5 entries),
 * so recording 1 more thought triggers the next molt immediately.
 */
export function createSyntheticDemoPack(now: Date = new Date()): SyntheticDemoPack {
  const dayMs = 24 * 60 * 60 * 1000;
  const isoDaysAgo = (daysAgo: number, hour: number, minute: number) => {
    const d = new Date(now.getTime() - daysAgo * dayMs);
    d.setHours(hour, minute, 0, 0);
    return d.toISOString();
  };

  const stage1Id = 'demo-stage-1';
  const stage2Id = 'demo-stage-2';

  const entries: JournalEntry[] = [
    {
      id: 'demo-entry-1',
      createdAt: isoDaysAgo(6, 21, 15),
      source: 'voice',
      rawText: '今晚下了一点小雨，散步回来煮了杯热茶，感觉脑子终于静下来了。',
      cleanedText: '今晚下了一点小雨，散步回来煮了杯热茶，感觉脑子终于静下来了。',
      fruitType: 'calm_dew',
      reply: '雨声和热茶都很轻，我就在窗边陪着你慢慢歇一会儿。',
      stageId: stage1Id,
      isSyntheticDemo: true,
    },
    {
      id: 'demo-entry-2',
      createdAt: isoDaysAgo(5, 18, 40),
      source: 'text',
      rawText: '楼下面包店正好出炉最后一只海盐卷，咬下去热乎乎的，今天瞬间值了。',
      cleanedText: '楼下面包店正好出炉最后一只海盐卷，咬下去热乎乎的，今天瞬间值了。',
      fruitType: 'happy_apple',
      reply: '热乎乎的海盐卷香气好像也飘进阁楼里了，替你记下这份小确幸。',
      stageId: stage1Id,
      isSyntheticDemo: true,
    },
    {
      id: 'demo-entry-3',
      createdAt: isoDaysAgo(4, 22, 10),
      source: 'voice',
      rawText: '开完一长串会其实有点泄气，说不上哪件事特别糟，就是整个人空落落的。',
      cleanedText: '开完一长串会其实有点泄气，说不上哪件事特别糟，就是整个人空落落的。',
      fruitType: 'evening_wind',
      reply: '累了就不用硬撑着找理由，今晚把这份疲惫先放我这儿。',
      stageId: stage1Id,
      isSyntheticDemo: true,
    },
    {
      id: 'demo-entry-4',
      createdAt: isoDaysAgo(3, 14, 20),
      source: 'text',
      rawText: '午后在窗台晒了十分钟太阳，什么也没想，只是看树影慢慢晃。',
      cleanedText: '午后在窗台晒了十分钟太阳，什么也没想，只是看树影慢慢晃。',
      fruitType: 'calm_dew',
      reply: '发呆的十分钟也是好好度过的时间，我也在旁边一起晒着呢。',
      stageId: stage1Id,
      isSyntheticDemo: true,
    },
    {
      id: 'demo-entry-5',
      createdAt: isoDaysAgo(2, 20, 5),
      source: 'text',
      rawText: '把拖了一周的小事都划掉了，心里松了一口气，晚上打算早点睡。',
      cleanedText: '把拖了一周的小事都划掉了，心里松了一口气，晚上打算早点睡。',
      fruitType: 'calm_dew',
      reply: '一件件落定下来的感觉很踏实，今晚可以安心合上眼了。',
      stageId: stage1Id,
      isSyntheticDemo: true,
    },
    {
      id: 'demo-entry-6',
      createdAt: isoDaysAgo(2, 22, 30),
      source: 'voice',
      rawText: '待办越列越长，突然有点怕明天做不完，心里像缠了一团毛线。',
      cleanedText: '待办越列越长，突然有点怕明天做不完，心里像缠了一团毛线。',
      fruitType: 'amber_pinecone',
      reply: '思绪打结的时候确实不好受，我稳稳接住这团乱麻，你先喘口气。',
      stageId: stage2Id,
      isSyntheticDemo: true,
    },
    {
      id: 'demo-entry-7',
      createdAt: isoDaysAgo(1, 19, 15),
      source: 'text',
      rawText: '通勤路上耳机没电了，地铁很挤，回家只想窝在沙发里不说话。',
      cleanedText: '通勤路上耳机没电了，地铁很挤，回家只想窝在沙发里不说话。',
      fruitType: 'evening_wind',
      reply: '喧闹了一天，现在回到安静的小屋了，不想说话也可以只靠着。',
      stageId: stage2Id,
      isSyntheticDemo: true,
    },
    {
      id: 'demo-entry-8',
      createdAt: isoDaysAgo(1, 21, 50),
      source: 'text',
      rawText: '朋友顺手给我带了颗橘子，剥开的时候手心全是香的。',
      cleanedText: '朋友顺手给我带了颗橘子，剥开的时候手心全是香的。',
      fruitType: 'happy_apple',
      reply: '被悄悄惦记的橘子香真好闻，这颗亮晶晶的果子我收好啦。',
      stageId: stage2Id,
      isSyntheticDemo: true,
    },
    {
      id: 'demo-entry-9',
      createdAt: isoDaysAgo(0, 11, 20),
      source: 'voice',
      rawText: '今天阴天，有点提不起劲，但还是给自己倒了杯温水坐下来了。',
      cleanedText: '今天阴天，有点提不起劲，但还是给自己倒了杯温水坐下来了。',
      fruitType: 'evening_wind',
      reply: '阴天里慢一点也没关系，喝口温水，我已经在这儿听见你了。',
      stageId: stage2Id,
      isSyntheticDemo: true,
    },
  ];

  const stages: MoltStage[] = reconcileStages(
    [
      {
        id: stage1Id,
        index: 1,
        startedAt: isoDaysAgo(6, 21, 15),
        completedAt: isoDaysAgo(2, 20, 5),
        dominantFruit: 'calm_dew',
        fruitCounts: createEmptyFruitCounts(),
        premiumScrollUnlocked: false,
      },
      {
        id: stage2Id,
        index: 2,
        startedAt: isoDaysAgo(2, 22, 30),
        dominantFruit: 'evening_wind',
        fruitCounts: createEmptyFruitCounts(),
        premiumScrollUnlocked: false,
      },
    ],
    entries,
  );

  return {
    snakeName: '青苔',
    entries,
    stages,
    activeStageId: stage2Id,
  };
}
