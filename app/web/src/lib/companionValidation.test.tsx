import { renderToStaticMarkup } from 'react-dom/server';
import { expect, it, vi } from 'vitest';
import { KeepsakeAlbum } from '../components/KeepsakeAlbum';
import { isJournalEntry } from './companionValidation';
import { createSyntheticDemoPack } from './molt';

it('validates stored journal fields without rejecting silent or synthetic records', () => {
  const { entries } = createSyntheticDemoPack();
  expect(entries.every(isJournalEntry)).toBe(true);
  expect(isJournalEntry({ ...entries[0], reply: '', needsFruitReview: true })).toBe(true);
  for (const invalid of [{ rawText: null }, { source: 'unknown' }, { createdAt: 'bad' },
    { fruitType: '__proto__' }, { reply: [] }, { needsFruitReview: 'true' }]) {
    expect(isJournalEntry({ ...entries[0], ...invalid })).toBe(false);
  }
});

it('renders a legacy missing fruit, raw text and a flagged record alongside valid records', () => {
  const pack = createSyntheticDemoPack();
  const [bad, flagged, valid] = pack.entries;
  Object.assign(bad, { fruitType: undefined, cleanedText: {}, reply: {} });
  Object.assign(flagged, { needsFruitReview: true });
  Object.assign(pack.stages[0], { dominantFruit: undefined });
  const html = renderToStaticMarkup(<KeepsakeAlbum {...pack}
    onClose={vi.fn()} onOpenExporter={vi.fn()} onOpenPaywall={vi.fn()}
    onUpdateEntryFruit={vi.fn()} onUpdateEntryCleanedText={vi.fn()}
    onDeleteEntry={vi.fn()} onClearAll={vi.fn()} />);
  expect(html.match(/果实待确认/g)).toHaveLength(2);
  expect(html).toContain(bad.rawText);
  expect(html).toContain(valid.cleanedText);
  expect(html).toContain('免费导出 JSON');
});
