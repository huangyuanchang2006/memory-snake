// Synthetic browser regression; run against an already running localhost server.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { mkdir, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
const require = createRequire(new URL('../breathwork/package.json', import.meta.url));
const { chromium } = require('playwright');
const base = new URL(process.env.SNACK_URL || 'http://127.0.0.1:49362');
assert(['localhost', '127.0.0.1', '[::1]'].includes(base.hostname) && ['http:', 'https:'].includes(base.protocol), 'SNACK_URL must be localhost');
const output = process.argv[2];
if (output) await mkdir(output, { recursive: true });
const key = 'memory-snake-world-v1';
const stages = ['synthetic-stage-a', 'synthetic-stage-b'].map((id, i) => ({ id, index: i + 1, startedAt: '2026-01-01T00:00:00.000Z', dominantFruit: 'calm_dew', premiumScrollUnlocked: false }));
const seed = { onboardingDone: true, snakeName: '测试', currentScene: 'attic', unlockedScenes: [], entries: [], stages, activeStageId: stages[1].id };
const browser = await chromium.launch({ channel: 'chrome' });
const results = [];
async function scenario(name, run) {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  let response, calls = 0;
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await context.route('**/*', route => {
    const url = new URL(route.request().url());
    if (url.origin !== base.origin) return route.abort();
    if (url.pathname.startsWith('/api/')) {
      if (url.pathname.startsWith('/api/pay/query/')) { calls++; return route.fulfill({ json: response }); }
      return route.fulfill({ json: { ok: true, aiMode: 'fallback' } });
    }
    return route.continue();
  });
  await context.addInitScript(({ key, seed }) => {
    const original = Storage.prototype.setItem;
    Storage.prototype.setItem = function(k, v) {
      if (k === key && window.__failStorage) throw new DOMException('synthetic quota', 'QuotaExceededError');
      return original.call(this, k, v);
    };
    if (!sessionStorage.getItem('seeded')) { original.call(localStorage, key, JSON.stringify(seed)); sessionStorage.setItem('seeded', 'yes'); }
  }, { key, seed });
  const order = (no, stageId, sku = 'stage_keepsake_scroll') => ({ order: { outTradeNo: no, status: 'PAID', totalAmount: '9.90', sku, ...(sku === 'scene_dlc_greenhouse' ? { sceneId: 'greenhouse' } : { stageId }) }, tradeStatus: 'TRADE_SUCCESS', unlocked: true });
  const saved = () => page.evaluate(k => JSON.parse(localStorage.getItem(k)), key);
  const go = async no => page.goto(new URL('/payment/result?out_trade_no=' + no, base).href);
  const text = async value => page.getByText(value, { exact: false }).first().waitFor({ state: 'visible', timeout: 8000 });
  const noSuccess = async () => { assert.equal(await page.getByText('已核验付款成功').count(), 0); assert.equal(await page.getByRole('button', { name: /立即查看并导出|立即进入/ }).count(), 0); };
  try {
    await run({ page, order, saved, go, text, noSuccess, setResponse: x => { response = x; }, calls: () => calls,
      capture: file => output && page.screenshot({ path: resolve(output, file) }) });
    assert.deepEqual(errors, []);
    if (output) await page.screenshot({ path: resolve(output, `${name}.png`) });
    const world = await saved();
    results.push({ name, passed: true, queryCount: calls,
      unlockedStages: world.stages.filter(s => s.premiumScrollUnlocked).map(s => s.id), scenes: world.unlockedScenes });
  } catch (e) {
    results.push({ name, passed: false, error: String(e) });
    if (output) await page.screenshot({ path: resolve(output, `${name}-failure.png`) }).catch(() => {});
  } finally { await context.close(); }
}
try {
  await scenario('unbound-retry', async ({ page, order, saved, go, text, noSuccess, setResponse, calls, capture }) => {
    const no = 'SS1234567890'; setResponse({ ...order(no), unlocked: false }); await go(no); await text('画卷尚未解锁'); await noSuccess();
    await capture('unbound-paid.png');
    setResponse(order(no, 'verified'));
    await page.getByRole('button', { name: '重新查询订单状态' }).click();
    await text('画卷尚未解锁'); await noSuccess();
    assert((await saved()).stages.every(s => !s.premiumScrollUnlocked));
    setResponse(order(no, 'synthetic-stage-a')); await page.getByRole('button', { name: '重新查询订单状态' }).click(); await text('已核验付款成功');
    const world = await saved(); assert.equal(world.stages[0].premiumScrollUnlocked, true); assert.equal(world.stages[0].unlockedOrderNo, no); assert.equal(world.stages[1].premiumScrollUnlocked, false); assert(calls() >= 2);
    await page.reload(); await text('已核验付款成功'); assert.equal((await saved()).stages[0].unlockedOrderNo, no);
    await capture('bound-success.png');
    await page.getByRole('button', { name: /立即查看并导出/ }).click();
    await page.getByRole('dialog', { name: /分享卡与精装回忆画卷导出/ }).waitFor({ timeout: 8000 });
    await text('第 1 阶段 · 轻分享卡与精装画卷');
    await text('含文字私藏版');
    await page.waitForFunction(() => {
      const panel = document.querySelector('[role="dialog"] > div');
      return panel && getComputedStyle(panel).opacity === '1';
    }, undefined, { timeout: 4000 });
  });
  await scenario('unconfirmed', async ({ order, saved, go, text, noSuccess, setResponse }) => {
    const no = 'SS1234567893';
    setResponse({ ...order(no, 'synthetic-stage-a'), tradeStatus: 'UNKNOWN', unlocked: false });
    await go(no);
    await text('暂未确认支付结果');
    await noSuccess();
    assert((await saved()).stages.every(s => !s.premiumScrollUnlocked));
  });
  await scenario('missing-stage', async ({ order, saved, go, text, noSuccess, setResponse }) => {
    const no = 'SS1234567891'; setResponse(order(no, 'synthetic-missing')); await go(no); await text('本机找不到对应阶段'); await noSuccess(); assert((await saved()).stages.every(s => !s.premiumScrollUnlocked));
  });
  await scenario('greenhouse', async ({ page, order, saved, go, text, setResponse }) => {
    const no = 'SSGH1234567890'; setResponse(order(no, null, 'scene_dlc_greenhouse')); await go(no); await text('已核验付款成功');
    let world = await saved(); assert(world.unlockedScenes.includes('greenhouse')); assert.equal(world.sceneOrderNos.greenhouse, no); assert(world.stages.every(s => !s.premiumScrollUnlocked));
    await page.reload(); await text('已核验付款成功'); world = await saved(); assert.equal(world.sceneOrderNos.greenhouse, no);
  });
  await scenario('storage-failure-recovery', async ({ page, order, saved, go, text, noSuccess, setResponse, capture }) => {
    const no = 'SS1234567892'; setResponse(order(no, 'synthetic-stage-b'));
    await page.addInitScript(() => { window.__failStorage = !sessionStorage.getItem('recovered'); });
    await go(no); await text('本机未能保存解锁信息'); await noSuccess(); assert((await saved()).stages.every(s => !s.premiumScrollUnlocked));
    await capture('storage-error.png');
    await page.evaluate(() => { window.__failStorage = false; }); await page.getByRole('button', { name: '重新查询订单状态' }).click(); await text('已核验付款成功');
    assert.equal((await saved()).stages[1].unlockedOrderNo, no);
    // Clear the injected failure for the next document, then confirm durable recovery.
    await page.evaluate(() => sessionStorage.setItem('recovered', 'yes'));
    await page.reload(); await text('已核验付款成功'); assert.equal((await saved()).stages[1].unlockedOrderNo, no);
  });
} finally {
  await browser.close();
  if (output) await writeFile(resolve(output, 'payment-results.json'), JSON.stringify({ synthetic: true, results }, null, 2));
  console.log(JSON.stringify({ synthetic: true, results }, null, 2));
}
if (results.some(r => !r.passed)) process.exitCode = 1;
