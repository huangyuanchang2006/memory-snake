import { renderToStaticMarkup } from 'react-dom/server';
import { expect, it, vi } from 'vitest';
import { RecordDock } from '../components/RecordDock';
import { clearJournalData } from '../store/useSnakeStore';
import { createInitialGardenState, createInitialShopState } from './garden';
import { createSyntheticDemoPack } from './molt';

it('renders return and unlock controls in place of all composer and recording inputs', () => {
  const props = {
    aiMode: 'fallback' as const, silentMode: false, isSubmitting: false, composerOpen: true,
    onComposerOpenChange: vi.fn(), onRecordingChange: vi.fn(), onToggleSilentMode: vi.fn(),
    onReturn: vi.fn(), onUnlock: vi.fn(), onSubmitThought: vi.fn(),
  };
  const preview = renderToStaticMarkup(<RecordDock {...props} isScenePreview />);
  expect(preview).toContain('返回继续记录');
  expect(preview).toContain('解锁温室');
  expect(preview).not.toMatch(/<textarea|<input|重试语音/);
  const free = renderToStaticMarkup(<RecordDock {...props} isScenePreview={false} />);
  expect(free).toContain('<textarea');
  expect(free).not.toContain('解锁温室');
});

it('clears journal entries while preserving the greenhouse purchase, plants, balance and shelf items', () => {
  const pack = createSyntheticDemoPack();
  const before: Parameters<typeof clearJournalData>[0] = {
    ...pack, currentScene: 'greenhouse', unlockedScenes: ['greenhouse'],
    sceneOrderNos: { greenhouse: 'verified-order' }, onboardingDone: true, silentMode: true,
    garden: { ...createInitialGardenState(), dewLeaves: 54 },
    shop: { ...createInitialShopState(), consumables: { rain_osmanthus_cake: 2 },
      ownedDurables: ['glass_wind_chime'], placedDurables: ['glass_wind_chime'] },
  };
  const cleared = clearJournalData(before);
  expect(before.entries.length).toBeGreaterThan(0);
  expect(cleared.entries).toEqual([]);
  expect(cleared).toMatchObject({
    unlockedScenes: before.unlockedScenes, sceneOrderNos: before.sceneOrderNos,
    currentScene: 'greenhouse', garden: before.garden, shop: before.shop,
  });
});
