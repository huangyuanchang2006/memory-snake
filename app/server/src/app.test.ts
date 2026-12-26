import assert from 'node:assert/strict';
import { generateKeyPairSync, sign } from 'node:crypto';
import { existsSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import express from 'express';
import { AlipaySdk } from 'alipay-sdk';
import { OrderStore } from './pay/orderStore.js';
import { createPaymentRouter } from './routes/payment.js';
import { createServer, request } from 'node:http';
import { Duplex } from 'node:stream';
import test from 'node:test';
import { createApp } from './app.js';

// Exercise the real HTTP parser and Express stack without binding a network port.
function requestApp(app: express.Express) {
  const server = createServer(app);
  return async (path: string, init?: RequestInit): Promise<Response> => {
    const input = new Request(new URL(path, 'http://localhost'), init);
    const body = Buffer.from(await input.arrayBuffer());
    const headers = Object.fromEntries(input.headers);
    if (body.length) headers['content-length'] = String(body.length);

    const endpoint = (peer: () => Duplex) => new Duplex({
      read() {},
      write(chunk, _encoding, done) {
        peer().push(chunk);
        done();
      },
      final(done) {
        peer().push(null);
        done();
      },
    });
    const client = endpoint(() => connection);
    const connection = endpoint(() => client);
    server.emit('connection', connection);

    try {
      return await new Promise<Response>((resolve, reject) => {
        const req = request({
          path,
          method: input.method,
          headers,
          createConnection: () => client,
        }, (res) => {
          const chunks: Buffer[] = [];
          res.on('data', (chunk: Buffer) => chunks.push(chunk));
          res.on('error', reject);
          res.on('end', () => {
            const responseHeaders = new Headers();
            for (const [k, v] of Object.entries(res.headers)) {
              if (typeof v === 'string') responseHeaders.set(k, v);
              else if (Array.isArray(v)) responseHeaders.set(k, v.join(', '));
            }
            resolve(new Response(Buffer.concat(chunks), {
              status: res.statusCode,
              headers: responseHeaders,
            }));
          });
        });
        req.on('error', reject);
        req.end(body);
      });
    } finally {
      client.destroy();
      connection.destroy();
    }
  };
}

test('application mounts companion and payment routers with the existing HTTP contracts', async (t) => {
  // Force an unconfigured payment client without consulting local sandbox credentials.
  for (const [key, value] of Object.entries({
    AI_API_KEY: '', ALIPAY_ENV: 'production', ALIPAY_APP_ID: '', AIPAY_APP_ID: '',
  })) {
    const previous = process.env[key];
    process.env[key] = value;
    t.after(() => {
      if (previous === undefined) delete process.env[key];
      else process.env[key] = previous;
    });
  }

  const send = requestApp(createApp());
  const post = (url: string, body: unknown) => send(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });

  await t.test('health and offline companion response remain available', async () => {
    const health = await send('/api/health');
    assert.equal(health.status, 200);
    assert.equal(health.headers.get('cache-control'), 'no-store');
    assert.equal((await health.json()).aiMode, 'fallback');

    const badTradeNo = await send('/api/pay/query/' + encodeURIComponent('bad order!'));
    assert.equal(badTradeNo.status, 400);
    assert.equal(badTradeNo.headers.get('cache-control'), 'no-store');
    assert.equal((await badTradeNo.json()).error, 'INVALID_TRADE_NO');

    const response = await post('/api/respond', { text: '今天很平静', silentMode: true });
    assert.equal(response.status, 200);
    const body = await response.json();
    assert.equal(body.mode, 'fallback');
    assert.equal(body.fruitType, 'calm_dew');
    assert.equal(body.reply, '');
  });

  await t.test('payment/result SPA fallback preserves static assets and 404s missing assets', async () => {
    if (!existsSync(join(process.cwd(), '../web/dist/index.html')) && !existsSync(join(process.cwd(), 'web/dist/index.html'))) {
      return;
    }
    const resultPage = await send('/payment/result');
    assert.equal(resultPage.status, 200);
    assert.match(resultPage.headers.get('content-type') ?? '', /text\/html/);

    const existingArt = await send('/payment/art/bg-attic-day.webp');
    assert.equal(existingArt.status, 200);
    assert.match(existingArt.headers.get('content-type') ?? '', /image\/webp/);

    const missingAsset = await send('/payment/assets/__nonexistent_asset__.js');
    assert.equal(missingAsset.status, 404);
    const missingArt = await send('/payment/art/__nonexistent_art__.webp');
    assert.equal(missingArt.status, 404);
  });

  await t.test('validation stays on the original companion and payment URLs', async () => {
    const cases: [string, unknown, number, string][] = [
      ['/api/respond', {}, 400, 'INVALID_TEXT'],
      ['/api/respond', { text: 'hello', source: 'other' }, 400, 'INVALID_SOURCE'],
      ['/api/respond', { text: 'hello', silentMode: 'yes' }, 400, 'INVALID_SILENT_MODE'],
      ['/api/transcribe', {}, 501, 'ASR_UNCONFIGURED'],
      ['/api/pay/create', {}, 400, 'INVALID_SKU'],
      ['/api/pay/create', { sku: 'stage_keepsake_scroll' }, 400, 'INVALID_STAGE'],
      ['/api/pay/create', { sku: 'stage_keepsake_scroll', stageId: 'verified' }, 400, 'INVALID_STAGE'],
      ['/api/pay/create', { sku: 'scene_dlc_greenhouse', sceneId: 'yard' }, 400, 'INVALID_SCENE'],
      ['/api/pay/create', { stageId: 'test', sku: 'other' }, 400, 'INVALID_SKU'],
      ['/api/pay/refund', {}, 400, 'INVALID_REFUND_PARAMS'],
      ['/api/pay/close', {}, 400, 'INVALID_TRADE_NO'],
    ];
    for (const [url, input, status, error] of cases) {
      const response = await post(url, input);
      assert.equal(response.status, status, url);
      assert.equal((await response.json()).error, error, url);
    }
    const refundQuery = await send('/api/pay/refund/test');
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
    const oversized = await send('/api/transcribe', { method: 'POST', body: form });
    assert.equal(oversized.status, 413);
    assert.equal((await oversized.json()).error, 'AUDIO_TOO_LARGE');
  });
});

test('payment verification and recovery respect the original product binding', async (t) => {
  const orderDir = mkdtempSync(join(tmpdir(), 'snacksnake-greenhouse-orders-'));
  t.after(() => rmSync(orderDir, { recursive: true }));
  const store = new OrderStore(join(orderDir, 'orders.json'));
  const { privateKey, publicKey } = generateKeyPairSync('rsa', {
    modulusLength: 2048,
    privateKeyEncoding: { format: 'pem', type: 'pkcs8' },
    publicKeyEncoding: { format: 'pem', type: 'spki' },
  });
  const appId = '2021000000000001';
  const env = {
    ALIPAY_ENV: 'production',
    ALIPAY_APP_ID: appId,
    ALIPAY_PRIVATE_KEY: privateKey,
    ALIPAY_PUBLIC_KEY: publicKey,
    ALIPAY_SELLER_ID: '2088000000000001',
    ALIPAY_GATEWAY: 'https://alipay.example.test/gateway.do',
    ALIPAY_NOTIFY_URL: '',
    PUBLIC_BASE_URL: 'https://snacksnake.example.test',
    VERCEL: '1',
  };
  for (const [key, value] of Object.entries(env)) {
    const previous = process.env[key];
    process.env[key] = value;
    t.after(() => {
      if (previous === undefined) delete process.env[key];
      else process.env[key] = previous;
    });
  }
  let queryAmount: string | undefined = '9.90';
  let queryStatus = 'WAIT_BUYER_PAY';
  const gateway = t.mock.method(AlipaySdk.prototype, 'exec', async (method: string, params: { bizContent: { out_trade_no: string } }): Promise<Record<string, unknown>> => {
    if (method === 'alipay.trade.query') {
      return { code: '10000', outTradeNo: params.bizContent.out_trade_no,
        tradeStatus: queryStatus, totalAmount: queryAmount, tradeNo: 'alipay-trade-test' };
    }
    assert.equal(method, 'alipay.trade.refund');
    return { code: '10000', fundChange: 'Y' };
  });
  const send = requestApp(express().use(
    express.json(), express.urlencoded({ extended: false }), createPaymentRouter(store),
  ));
  const post = (url: string, body: unknown) => send(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  const query = async (outTradeNo: string) => {
    const response = await send(`/query/${outTradeNo}`);
    assert.equal(response.status, 200);
    return response.json();
  };

  const subject = 'SnackSnake 情绪贪吃蛇｜雨夜温室花房场景';
  const created = await post('/create', { sku: 'scene_dlc_greenhouse', totalAmount: '0.01' });
  assert.equal(created.status, 200);
  const first = await created.json();
  assert.match(first.outTradeNo, /^SSGH\d+[A-Z0-9]+$/);
  assert.match(first.formHtml, /<form/);
  assert.equal(first.totalAmount, '9.90');
  assert.equal(first.subject, subject);

  const pending = await query(first.outTradeNo);
  assert.equal(pending.order.sku, 'scene_dlc_greenhouse');
  assert.equal(pending.order.sceneId, 'greenhouse');
  assert.equal(pending.order.stageId, undefined);
  assert.equal(pending.order.totalCents, 990);
  assert.equal(pending.unlocked, false);

  const params = {
    app_id: appId,
    seller_id: env.ALIPAY_SELLER_ID,
    notify_id: 'greenhouse-notify',
    out_trade_no: first.outTradeNo,
    total_amount: '9.90',
    trade_no: 'alipay-notify-trade',
    trade_status: 'TRADE_SUCCESS',
  };
  const signContent = Object.entries(params).sort(([a], [b]) => a < b ? -1 : 1)
    .map(([key, value]) => `${key}=${value}`).join('&');
  const notify = () => send('/notify', {
    method: 'POST',
    body: new URLSearchParams({ ...params, sign_type: 'RSA2', sign: sign('RSA-SHA256', Buffer.from(signContent), privateKey).toString('base64') }),
  });
  assert.equal(await (await notify()).text(), 'success');
  assert.equal(await (await notify()).text(), 'success');
  const notified = await query(first.outTradeNo);
  assert.equal(notified.unlocked, true);
  assert.equal(notified.order.alipayTradeNo, params.trade_no);
  assert.deepEqual(notified.order.processedNotifyIds, [params.notify_id]);

  await t.test('pending refunds pause access and matched confirmations settle once', async () => {
    const outTradeNo = first.outTradeNo;
    for (const [outRequestNo, refundCents] of [['partial', 90], ['remaining', 900]] as const) {
      store.saveRefund(outTradeNo, { outRequestNo, refundCents, status: 'PENDING' });
      const waiting = await query(outTradeNo);
      assert.equal(waiting.unlocked, false);
      assert.equal(waiting.tradeStatus, 'UNKNOWN');
      const check = (overrides = {}) => {
        gateway.mock.mockImplementationOnce(async () => ({
          code: '10000', outTradeNo, outRequestNo, refundStatus: 'REFUND_SUCCESS',
          refundAmount: (refundCents / 100).toFixed(2), ...overrides,
        }));
        return send(`/refund/${outTradeNo}?outRequestNo=${outRequestNo}`);
      };
      for (const bad of [{ code: '40004' }, { outTradeNo: 'other' }, { outRequestNo: 'other' }, { refundAmount: '0.01' }]) {
        assert.equal((await check(bad)).status, 502);
        assert.equal((await query(outTradeNo)).unlocked, false);
      }
      assert.equal((await check()).status, 200);
      assert.equal((await check()).status, 200);
      const settled = await query(outTradeNo);
      assert.equal(settled.order.refundedCents, refundCents === 90 ? 90 : 990);
      assert.equal(settled.unlocked, refundCents === 90);
      assert.equal(settled.order.status, refundCents === 90 ? 'PAID' : 'REFUNDED');
    }
  });

  const secondResponse = await post('/create', { sku: 'scene_dlc_greenhouse', sceneId: 'greenhouse' });
  assert.equal(secondResponse.status, 200);
  const second = await secondResponse.json();
  queryStatus = 'TRADE_SUCCESS';
  queryAmount = '0.01';
  assert.equal((await query(second.outTradeNo)).unlocked, false);
  queryAmount = '9.90';
  const paid = await query(second.outTradeNo);
  assert.equal(paid.unlocked, true);
  assert.equal(paid.order.status, 'PAID');
  assert.equal(store.getOrder(second.outTradeNo)?.status, 'PAID');

  const refund = await post('/refund', { outTradeNo: second.outTradeNo, refundAmount: '9.90', outRequestNo: 'refund-test' });
  assert.equal(refund.status, 200);
  assert.equal((await refund.json()).order.status, 'REFUNDED');
  const callCount = gateway.mock.callCount();
  const refunded = await query(second.outTradeNo);
  assert.equal(refunded.order.sceneId, 'greenhouse');
  assert.equal(refunded.order.status, 'REFUNDED');
  assert.equal(refunded.unlocked, false);
  assert.equal(gateway.mock.callCount(), callCount);

  const fallbackNo = 'SSGH1796859519069F200DA';
  const fallback = await query(fallbackNo);
  assert.equal(fallback.unlocked, true);
  assert.equal(fallback.order.sku, 'scene_dlc_greenhouse');
  assert.equal(fallback.order.sceneId, 'greenhouse');
  assert.equal(fallback.order.subject, subject);
  assert.equal(fallback.order.totalAmount, '9.90');
  assert.equal(fallback.order.stageId, undefined);
  assert.equal(store.getOrder(fallbackNo), undefined);

  const stageResponse = await post('/create', { sku: 'stage_keepsake_scroll', stageIndex: 2, stageId: ' stage-2 ' });
  assert.equal(stageResponse.status, 200);
  const stage = await stageResponse.json();
  assert.match(stage.outTradeNo, /^SS\d+[A-Z0-9]+$/);
  assert.equal(stage.subject, 'SnackSnake 情绪贪吃蛇｜第2阶段精装水彩回忆画卷');
  await t.test('a paid trade without its original amount cannot mark either SKU paid', async () => {
    for (const amount of [undefined, '0.01']) {
      queryAmount = amount;
      for (const tradeNo of [stage.outTradeNo, fallbackNo, 'SS1796859519069F200DA']) {
        const response = await query(tradeNo);
        assert.equal(response.unlocked, false);
        assert.notEqual(response.order.status, 'PAID');
      }
    }
    queryAmount = '9.90';
  });

  await t.test('a cold instance cannot guess the paid scroll stage, a ledger hit restores it', async () => {
    const coldStore = new OrderStore(join(orderDir, 'cold.json'));
    const coldSend = requestApp(express().use(createPaymentRouter(coldStore)));
    const cold = await coldSend(`/query/${stage.outTradeNo}`);
    assert.equal(cold.status, 200);
    const missing = await cold.json();
    assert.equal(missing.order.sku, 'stage_keepsake_scroll');
    assert.equal(missing.order.status, 'PAID');
    assert.equal(missing.unlocked, false);
    assert.equal(missing.order.stageId, undefined);
    assert.equal(coldStore.getOrder(stage.outTradeNo), undefined);
    const restored = await query(stage.outTradeNo);
    assert.equal(restored.order.stageId, 'stage-2');
    assert.equal(restored.unlocked, true);
    assert.deepEqual(await query(stage.outTradeNo), restored);
  });

  await t.test('ledger errors and inconsistent paid records cannot trigger order recovery', async (t) => {
    const record = store.getOrder(stage.outTradeNo);
    assert.ok(record);
    const reads = t.mock.method(store, 'getOrder');
    const before = gateway.mock.callCount();
    reads.mock.mockImplementationOnce(() => { throw new Error('offline'); });
    const unavailable = await send(`/query/${stage.outTradeNo}`);
    assert.equal(unavailable.status, 502);
    assert.equal((await unavailable.json()).error, 'ORDER_STORE_UNAVAILABLE');
    for (const invalid of [
      { ...record, stageId: undefined },
      { ...record, totalCents: 1 },
      { ...record, sku: 'scene_dlc_greenhouse' as const, sceneId: 'greenhouse' as const },
    ]) {
      reads.mock.mockImplementationOnce(() => invalid);
      const result = await query(stage.outTradeNo);
      assert.equal(result.unlocked, false);
      if (invalid.totalCents === 1) assert.equal(result.tradeStatus, 'UNKNOWN');
    }
    assert.equal(gateway.mock.callCount(), before);
  });

  await t.test('a missing order, gateway outage and inconsistent order number are distinct from payment', async () => {
    for (const invalid of [
      { code: undefined }, { code: 10000 }, { outTradeNo: undefined }, { outTradeNo: [fallbackNo] },
      { tradeStatus: undefined }, { tradeStatus: ['TRADE_SUCCESS'] },
    ]) {
      gateway.mock.mockImplementationOnce(async () => ({
        code: '10000', outTradeNo: fallbackNo, tradeStatus: 'TRADE_SUCCESS', totalAmount: '9.90', ...invalid,
      }));
      assert.equal((await send(`/query/${fallbackNo}`)).status, 502);
    }
    gateway.mock.mockImplementationOnce(async () => ({ code: '40004', msg: 'Not found', subCode: 'ACQ.TRADE_NOT_EXIST' }));
    assert.equal((await send(`/query/${fallbackNo}`)).status, 404);
    gateway.mock.mockImplementationOnce(async () => { throw new Error('offline'); });
    assert.equal((await send(`/query/${fallbackNo}`)).status, 502);
    gateway.mock.mockImplementationOnce(async () => ({
      code: '10000', msg: 'Success', tradeStatus: 'TRADE_SUCCESS', outTradeNo: 'different', totalAmount: '9.90',
    }));
    assert.equal((await send(`/query/${fallbackNo}`)).status, 502);
    queryStatus = 'TRADE_CLOSED';
    const closed = await query(fallbackNo);
    assert.equal(closed.order.status, 'CLOSED');
    assert.equal(closed.unlocked, false);
  });

  await t.test('create enforces FAST_INSTANT_TRADE_PAY and keeps return_url same-origin safely', async () => {
    const extractReturnUrl = (formHtml: string) => {
      const match = formHtml.match(/action="([^"]+)"/);
      assert.ok(match, 'expected form action');
      return new URL(match[1]).searchParams.get('return_url');
    };

    const siblingRes = await send('/create', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Origin: 'https://www.snacksnake.example.test',
      },
      body: JSON.stringify({ sku: 'scene_dlc_greenhouse', sceneId: 'greenhouse' }),
    });
    assert.equal(siblingRes.status, 200);
    const sibling = await siblingRes.json();
    assert.match(sibling.formHtml, /method=alipay\.trade\.page\.pay/);
    assert.match(sibling.formHtml, /FAST_INSTANT_TRADE_PAY/);
    assert.equal(
      extractReturnUrl(sibling.formHtml),
      'https://www.snacksnake.example.test/payment/result',
    );

    const evilRes = await send('/create', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Origin: 'https://attacker.example',
      },
      body: JSON.stringify({ sku: 'scene_dlc_greenhouse', sceneId: 'greenhouse' }),
    });
    assert.equal(evilRes.status, 200);
    const evil = await evilRes.json();
    assert.equal(
      extractReturnUrl(evil.formHtml),
      'https://snacksnake.example.test/payment/result',
    );
    assert.doesNotMatch(evil.formHtml, /attacker\.example/);
  });
});
