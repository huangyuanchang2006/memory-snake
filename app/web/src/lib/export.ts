import type { JournalEntry, MoltStage } from '../types/domain';
import { FRUIT_META } from '../game/palettes';

export interface ExportPayload {
  snakeName: string;
  stages: MoltStage[];
  entries: JournalEntry[];
  exportedAt?: string;
}

export function formatLocalDateTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

export function exportEntriesToMarkdown(payload: ExportPayload): string {
  const exportedAt = payload.exportedAt ?? new Date().toISOString();
  const titleName = payload.snakeName.trim() || '未命名小蛇';
  const lines: string[] = [
    `# SnackSnake · 情绪贪吃蛇 陪伴记录导出`,
    ``,
    `- 副标：喂它一颗今日情绪，蜕下一段温柔时光`,
    `- 小蛇名字：${titleName}`,
    `- 导出时间：${formatLocalDateTime(exportedAt)}`,
    `- 记录总数：${payload.entries.length} 条`,
    `- 声明：仅作个人非医疗情绪记录与备份，原始文字完整保留。`,
    ``,
  ];

  const entriesByStage = new Map<string, JournalEntry[]>();
  for (const entry of payload.entries) {
    const list = entriesByStage.get(entry.stageId) ?? [];
    list.push(entry);
    entriesByStage.set(entry.stageId, list);
  }

  for (const stage of payload.stages) {
    const stageEntries = entriesByStage.get(stage.id) ?? [];
    const dominantName = stageEntries.some(entry => !entry.needsFruitReview)
      ? FRUIT_META[stage.dominantFruit].name : '色泽待确认';
    const statusLabel = stage.completedAt
      ? `已完成蜕皮（${formatLocalDateTime(stage.completedAt)}）`
      : '进行中';

    lines.push(`## 第 ${stage.index} 阶段 · ${dominantName}（${statusLabel}）`);
    lines.push(``);

    if (stageEntries.length === 0) {
      lines.push(`_本阶段暂无记录_`);
      lines.push(``);
      continue;
    }

    for (const entry of stageEntries) {
      const fruitName = entry.needsFruitReview ? '果实待确认' : FRUIT_META[entry.fruitType].name;
      const demoTag = entry.isSyntheticDemo ? '【合成示例】' : '';
      const sourceLabel = entry.source === 'voice' ? '语音' : '文字';
      lines.push(
        `### ${formatLocalDateTime(entry.createdAt)} · ${fruitName}（${sourceLabel}）${demoTag}`,
      );
      lines.push(``);
      lines.push(`- 整理文本：${entry.cleanedText}`);
      if (entry.rawText !== entry.cleanedText) {
        lines.push(`- 原始原文：${entry.rawText}`);
      }
      if (entry.reply) {
        lines.push(`- 小蛇回应：${entry.reply}`);
      }
      lines.push(``);
    }
  }

  return lines.join('\n');
}

export function exportEntriesToJson(payload: ExportPayload): string {
  return JSON.stringify(
    {
      schemaVersion: 1,
      exportedAt: payload.exportedAt ?? new Date().toISOString(),
      snakeName: payload.snakeName,
      stages: payload.stages,
      entries: payload.entries,
    },
    null,
    2,
  );
}

export function downloadTextFile(filename: string, content: string, mimeType: string): void {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  window.setTimeout(() => URL.revokeObjectURL(url), 10_000);
}
