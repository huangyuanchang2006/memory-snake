import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  buildLocalCompanionResponse,
  fetchHealth,
  queryAlipayOrder,
  requestAudioTranscription,
  requestCompanionResponse,
} from './api';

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

describe('companion response boundary', () => {
  const input = { text: '合成记录', source: 'text' } as const;
  const normal = buildLocalCompanionResponse(input.text);
  const crisis = buildLocalCompanionResponse('我不想活了');
  afterEach(() => vi.restoreAllMocks());

  it('drops narration from an older server without editing user text or the apple', async () => {
    const text = '我稳稳地接住了球。';
    const body = { ...normal, mode: 'siliconflow', cleanedText: text, fruitType: 'happy_apple',
      reply: '小蛇轻轻点头，稳稳地接住你。' };
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(Response.json(body));
    await expect(requestCompanionResponse({ ...input, text })).resolves.toEqual({ ...body, reply: '' });
  });

  it('keeps silent mode even when a server returns an ordinary line', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(Response.json({ ...normal, reply: '我也喜欢晒太阳。' }));
    await expect(requestCompanionResponse({ ...input, silentMode: true })).resolves.toEqual({ ...normal, reply: '' });
  });

  it.each([
    normal, { ...normal, mode: 'siliconflow' }, { ...normal, reply: '' }, crisis,
  ])('accepts a complete $mode response', async (body) => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(Response.json(body));
    await expect(requestCompanionResponse({ ...input, silentMode: !body.reply })).resolves.toEqual(body);
  });

  it.each([
    null, {}, [], { ...normal, fruitType: undefined }, { ...normal, fruitType: 'constructor' },
    { ...normal, isCrisis: 0 }, { ...normal, cleanedText: '  ' }, { ...normal, reply: {} },
    { ...normal, mode: 'crisis_guard' }, { ...normal, crisisResources: crisis.crisisResources },
    { ...crisis, mode: 'fallback' }, { ...crisis, reply: '' }, { ...crisis, crisisResources: [] },
    { ...crisis, crisisResources: [null] }, { ...crisis, crisisResources: [{ name: 'a', phone: {} }] },
    { ...crisis, crisisResources: [{ name: 'a', phone: 'b', hours: 'c', note: {} }] },
  ].map((body) => ({ body })))('rejects malformed JSON data (#$#)', async ({ body }) => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(Response.json(body));
    await expect(requestCompanionResponse(input)).rejects.toThrow('未记录');
  });

  it.each([
    new Response('{', { headers: { 'content-type': 'application/json' } }),
    new Response('<html></html>', { headers: { 'content-type': 'text/html' } }),
    new Response(null, { status: 204 }), new Response(null, { status: 400 }),
    new Response(null, { status: 403 }), new Response(null, { status: 500 }),
  ])('does not pass off HTTP $status as offline success', async (response) => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(response);
    await expect(requestCompanionResponse(input)).rejects.toThrow('未记录');
  });

  it.each(['INVALID_SOURCE', 'INVALID_SILENT_MODE', 'INVALID_TEXT'])('propagates %s independent of error wording', async (error) => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(Response.json({ error, message: '输入未通过校验' }, { status: 400 }));
    await expect(requestCompanionResponse(input)).rejects.toThrow('输入未通过校验');
  });

  it('retains the local offline path and never converts cancellation into a record', async () => {
    vi.spyOn(globalThis, 'fetch')
      .mockRejectedValueOnce(new TypeError('offline'))
      .mockRejectedValueOnce(new DOMException('cancelled', 'AbortError'));
    await expect(requestCompanionResponse(input)).resolves.toEqual(normal);
    await expect(requestCompanionResponse(input)).rejects.toMatchObject({ name: 'AbortError' });
  });

  it('shows local crisis help immediately even when muted and validates offline input length', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockRejectedValue(new TypeError('offline'));
    await expect(requestCompanionResponse({ ...input, text: crisis.cleanedText, silentMode: true })).resolves.toEqual(crisis);
    await expect(requestCompanionResponse({ ...input, text: 'a'.repeat(2001) })).rejects.toThrow('2000');
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it('passes the cancellation signal to the transcription upload', async () => {
    const controller = new AbortController();
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (_, options) => {
      expect(options?.signal).toBe(controller.signal);
      controller.abort();
      throw controller.signal.reason;
    });
    await expect(requestAudioTranscription(new Blob(['test']), 'test.webm', controller.signal))
      .rejects.toMatchObject({ name: 'AbortError' });
  });
});

describe('transcription response boundary', () => {
  afterEach(() => vi.restoreAllMocks());

  it.each([501, 502])('uses a text fallback for malformed HTTP %s errors', async (status) => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(Response.json({ message: {} }, { status }));
    await expect(requestAudioTranscription(new Blob())).resolves.toEqual({
      ok: false, unconfigured: status === 501, message: expect.any(String),
    });
  });

  it.each([null, {}, { rawText: {} }, { rawText: '   ' }])('rejects an invalid transcript (#$#)', async (body) => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(Response.json(body));
    await expect(requestAudioTranscription(new Blob())).resolves.toMatchObject({ ok: false, message: expect.any(String) });
  });

  it('returns the trimmed transcript on success', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(Response.json({ rawText: ' 合成转写 ' }));
    await expect(requestAudioTranscription(new Blob())).resolves.toEqual({ ok: true, rawText: '合成转写' });
  });
});

describe('payment query response boundary', () => {
  const outTradeNo = 'SS1234567890';
  const order = { outTradeNo, status: 'PAID', totalAmount: '9.90', sku: 'stage_keepsake_scroll' };
  const paid = { order, unlocked: true, tradeStatus: 'TRADE_SUCCESS' };
  afterEach(() => vi.restoreAllMocks());

  it.each([
    { ...paid, order: true },
    { ...paid, order: { ...order, stageId: 'stage-a', alipayTradeNo: {} } },
    { ...paid, order: { ...order, stageId: [] } },
    { ...paid, tradeStatus: {} },
    { ...paid, unlocked: 'true' },
  ])('refuses malformed order details before applying access (#$#)', async (body) => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(Response.json(body));
    await expect(queryAlipayOrder(outTradeNo)).rejects.toThrow('重新查询');
  });

  it('preserves a verified payment without a stage or creation time and a subsequent bound retry', async () => {
    const unbound = { ...paid, unlocked: false };
    const retry = { ...paid, order: { ...order, stageId: 'stage-a', alipayTradeNo: '12345' } };
    vi.spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(Response.json(unbound))
      .mockResolvedValueOnce(Response.json(retry));
    await expect(queryAlipayOrder(outTradeNo)).resolves.toMatchObject(unbound);
    await expect(queryAlipayOrder(outTradeNo)).resolves.toMatchObject(retry);
  });

  it('uses no-store cache policy for health and order queries and rejects blank order numbers', async () => {
    const fetchSpy = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(
        Response.json({ ok: true, aiMode: 'fallback', payMode: 'sandbox' }),
      )
      .mockResolvedValueOnce(Response.json(paid));

    const health = await fetchHealth();
    expect(health.payMode).toBe('sandbox');
    expect(fetchSpy).toHaveBeenNthCalledWith(1, '/api/health', expect.objectContaining({ cache: 'no-store' }));

    await expect(queryAlipayOrder('   ')).rejects.toThrow('商户订单号');
    expect(fetchSpy).toHaveBeenCalledTimes(1);

    await expect(queryAlipayOrder(`  ${outTradeNo}  `)).resolves.toMatchObject(paid);
    expect(fetchSpy).toHaveBeenNthCalledWith(
      2,
      `/api/pay/query/${outTradeNo}`,
      expect.objectContaining({ cache: 'no-store' }),
    );
  });
});
