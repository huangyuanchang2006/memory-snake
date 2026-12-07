import { describe, expect, it, vi } from 'vitest';
import { buildLocalCompanionResponse, requestCompanionResponse } from './api';

describe('offline companion fallback (static Pages support)', () => {
  it('triggers free crisis hotlines before normal emotion matching', () => {
    const res = buildLocalCompanionResponse('我不想活了');
    expect(res.isCrisis).toBe(true);
    expect(res.mode).toBe('crisis_guard');
    expect(res.crisisResources?.some((item) => item.phone === '12356')).toBe(true);
  });

  it('classifies emotion keywords and respects silentMode locally', () => {
    const happy = buildLocalCompanionResponse('今天很开心，晒了太阳');
    expect(happy.isCrisis).toBe(false);
    expect(happy.fruitType).toBe('happy_apple');
    expect(happy.reply.length).toBeGreaterThan(0);

    const silent = buildLocalCompanionResponse('有点焦虑和压力', true);
    expect(silent.fruitType).toBe('amber_pinecone');
    expect(silent.reply).toBe('');
  });

  it('falls back seamlessly when static host returns 404 for /api/respond', async () => {
    const fetchSpy = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(new Response('Not Found', { status: 404 }));
    try {
      const res = await requestCompanionResponse({ text: '今天有点累', source: 'text' });
      expect(res.mode).toBe('fallback');
      expect(res.fruitType).toBe('evening_wind');
      expect(res.isCrisis).toBe(false);
    } finally {
      fetchSpy.mockRestore();
    }
  });
});
