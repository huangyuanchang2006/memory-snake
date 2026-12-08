import assert from 'node:assert/strict';
import { once } from 'node:events';
import type { AddressInfo } from 'node:net';
import test from 'node:test';
import { createApp } from './app.js';

test('application mounts companion and payment routers with the existing HTTP contracts', async (t) => {
  const originalKey = process.env.AI_API_KEY;
  process.env.AI_API_KEY = '';
  t.after(() => {
    if (originalKey === undefined) delete process.env.AI_API_KEY;
    else process.env.AI_API_KEY = originalKey;
  });

  const server = createApp().listen(0, '127.0.0.1');
  t.after(() => new Promise<void>((resolve, reject) => {
    server.close((error) => error ? reject(error) : resolve());
    server.closeAllConnections();
  }));
  await once(server, 'listening');
  const baseUrl = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  const post = (url: string, body: unknown) => fetch(baseUrl + url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });

  await t.test('health and offline companion response remain available', async () => {
    const health = await fetch(baseUrl + '/api/health');
    assert.equal(health.status, 200);
    assert.equal((await health.json()).aiMode, 'fallback');

    const response = await post('/api/respond', { text: '今天很平静', silentMode: true });
    assert.equal(response.status, 200);
    const body = await response.json();
    assert.equal(body.mode, 'fallback');
    assert.equal(body.fruitType, 'calm_dew');
    assert.equal(body.reply, '');
  });

  await t.test('validation stays on the original companion and payment URLs', async () => {
    const cases: [string, unknown, number, string][] = [
      ['/api/respond', {}, 400, 'INVALID_TEXT'],
      ['/api/respond', { text: 'hello', source: 'other' }, 400, 'INVALID_SOURCE'],
      ['/api/respond', { text: 'hello', silentMode: 'yes' }, 400, 'INVALID_SILENT_MODE'],
      ['/api/transcribe', {}, 501, 'ASR_UNCONFIGURED'],
      ['/api/pay/create', {}, 400, 'INVALID_STAGE'],
      ['/api/pay/create', { stageId: 'test', sku: 'other' }, 400, 'INVALID_SKU'],
      ['/api/pay/refund', {}, 400, 'INVALID_REFUND_PARAMS'],
      ['/api/pay/close', {}, 400, 'INVALID_TRADE_NO'],
    ];
    for (const [url, input, status, error] of cases) {
      const response = await post(url, input);
      assert.equal(response.status, status, url);
      assert.equal((await response.json()).error, error, url);
    }
    const refundQuery = await fetch(baseUrl + '/api/pay/refund/test');
    assert.equal(refundQuery.status, 400);
    assert.equal((await refundQuery.json()).error, 'MISSING_PARAMS');
    const notify = await post('/api/pay/notify', {});
    assert.equal(await notify.text(), 'fail');
  });

  await t.test('multipart failures reach the shared upload error middleware', async () => {
    // A configured marker enables upload parsing; malformed uploads never reach the provider.
    process.env.AI_API_KEY = 'test-upload-validation';
    const missing = await post('/api/transcribe', {});
    assert.equal(missing.status, 400);
    assert.equal((await missing.json()).error, 'AUDIO_REQUIRED');

    const form = new FormData();
    form.append('audio', new Blob([new Uint8Array(15 * 1024 * 1024 + 1)]), 'large.webm');
    const oversized = await fetch(baseUrl + '/api/transcribe', { method: 'POST', body: form });
    assert.equal(oversized.status, 413);
    assert.equal((await oversized.json()).error, 'AUDIO_TOO_LARGE');
  });
});
