import { renderToStaticMarkup } from 'react-dom/server';
import { expect, it, vi } from 'vitest';
import { JournalReply } from '../components/JournalReply';
import { KeepsakeAlbum } from '../components/KeepsakeAlbum';
import { exportEntriesToJson, exportEntriesToMarkdown } from './export';
import { createSyntheticDemoPack } from './molt';

it('hides the entire reply line for silent entries and legacy narration', () => {
  for (const reply of ['', '「豆豆」安静地陪着你。', '小蛇轻轻点了点头，稳稳地接住了你。']) {
    expect(renderToStaticMarkup(<JournalReply className="test" reply={reply} />)).toBe('');
  }
  expect(renderToStaticMarkup(<JournalReply className="test" reply="我喜欢晚风。" />))
    .toContain('小蛇：我喜欢晚风。');
});

it('filters the album display only, preserving the writer’s words and both backups', () => {
  const pack = createSyntheticDemoPack();
  const text = '我画了一条小蛇。';
  const reply = '小蛇轻轻点了点头。';
  const entry = { ...pack.entries[0], rawText: text, cleanedText: text, reply };
  const data = { ...pack, entries: [entry] };
  const html = renderToStaticMarkup(<KeepsakeAlbum {...data}
    onClose={vi.fn()} onOpenExporter={vi.fn()} onOpenPaywall={vi.fn()}
    onUpdateEntryFruit={vi.fn()} onUpdateEntryCleanedText={vi.fn()}
    onDeleteEntry={vi.fn()} onClearAll={vi.fn()} />);
  expect(html).toContain(text);
  expect(html).not.toContain(reply);
  expect(html).not.toContain('小蛇：');
  expect(JSON.parse(exportEntriesToJson(data)).entries[0]).toEqual(entry);
  expect(exportEntriesToMarkdown(data)).toContain(reply);
});
