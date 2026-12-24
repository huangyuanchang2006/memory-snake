// Synthetic journal regression. Every scenario uses a fresh, disposable browser context.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
const { chromium } = createRequire(new URL('../breathwork/package.json', import.meta.url))('playwright');
const base = new URL(process.env.SNACK_URL || 'http://127.0.0.1:49362');
assert(['localhost', '127.0.0.1', '[::1]'].includes(base.hostname) && ['http:', 'https:'].includes(base.protocol));
const output = process.argv[2];
if (output) await mkdir(output, { recursive: true });
const key = 'memory-snake-world-v1';
const iso = '2026-01-03T00:00:00.000Z';
const stage = { id: 'synthetic-stage', index: 1, startedAt: iso, dominantFruit: 'calm_dew',
  premiumScrollUnlocked: true, unlockedOrderNo: 'SS102030' };
const entry = { id: 'synthetic-one', source: 'text', rawText: '合成记录 · 在阳台读书', cleanedText: '合成记录 · 在阳台读书',
  fruitType: 'happy_apple', reply: '合成测试', stageId: stage.id, createdAt: iso };
const seed = { onboardingDone: true, snakeName: '测试', unlockedScenes: ['greenhouse'], sceneOrderNos: { greenhouse: 'SSGH12345' },
  entries: [entry], stages: [stage], activeStageId: stage.id, garden: { dewLeaves: 555 },
  shop: { consumables: { baked_apple_chips: 2 } }, currentScene: 'attic' };
const raw = page => page.evaluate(k => localStorage.getItem(k), key);
const saved = async page => JSON.parse(await raw(page));
const button = (p, name) => p.getByRole('button', { name, exact: typeof name === 'string' });
const click = (p, name) => button(p, name).click();
const album = p => click(p, /打开蜕皮纪念册/);
const send = async (p, value) => {
  await click(p, /写一句/);
  await p.locator('textarea').fill(value);
  await click(p, '送给小蛇');
};
async function count(p, n) {
  await p.waitForFunction(([key, n]) => JSON.parse(localStorage.getItem(key))?.entries.length === n, [key, n]);
}
async function clear(p) {
  await album(p);
  await click(p, '清空本机记录');
  await click(p, '确认清空');
  await count(p, 0);
}
async function capture(p, name) {
  if (!output) return;
  await p.evaluate(() => Promise.all(document.getAnimations().filter(a =>
    Number.isFinite(a.effect?.getComputedTiming().endTime)).map(a => a.finished.catch(() => {}))));
  await p.screenshot({ path: resolve(output, name + '.png') });
}
const browser = await chromium.launch({ channel: 'chrome' });
const results = [];
async function scenario(name, check, { initial = seed, noLocks = false, width = 390 } = {}) {
  const context = await browser.newContext({ viewport: { width, height: width === 360 ? 800 : 844 },
    isMobile: true, hasTouch: true, serviceWorkers: 'block' });
  context.setDefaultTimeout(6500);
  const errors = [];
  const api = { requests: [], status: 200, response: undefined };
  context.on('page', page => page.on('pageerror', e => errors.push(e.message)));
  await context.routeWebSocket('**/*', () => {});
  await context.route('**/*', async route => {
    const url = new URL(route.request().url());
    if (url.origin !== base.origin) return route.abort();
    if (!url.pathname.startsWith('/api/')) return route.continue();
    if (url.pathname === '/api/health') return route.fulfill({ json: { ok: true, aiMode: 'fallback', payMode: 'unconfigured' } });
    if (url.pathname !== '/api/respond') { errors.push(url.pathname); return route.abort(); }
    const { text } = route.request().postDataJSON();
    api.requests.push(text);
    if (api.wait) await api.wait;
    return route.fulfill({ status: api.status, json: api.response ?? {
      cleanedText: text, isCrisis: false, mode: 'fallback', fruitType: 'calm_dew', reply: '合成回应',
    } });
  });
  await context.addInitScript(({ key, initial, noLocks }) => {
    if (location.protocol === 'about:') return;
    if (noLocks) Object.defineProperty(navigator, 'locks', { value: undefined });
    if (initial && localStorage.getItem(key) === null) localStorage.setItem(key, JSON.stringify(initial));
  }, { key, initial, noLocks });
  const open = async () => { const page = await context.newPage(); await page.goto(base.href); return page; };
  const page = await open();
  try {
    const observations = await check(page, api, open);
    assert.deepEqual(errors, []);
    results.push({ name, passed: true, observations });
    console.log('PASS', name);
  } catch (e) {
    console.error('FAIL', name, String(e), errors);
    results.push({ name, passed: false, error: String(e) });
    if (output) await page.screenshot({ path: resolve(output, name + '-failure.png') }).catch(() => {});
  } finally { await context.close(); }
}
try {
  await scenario('demo', async (page, api) => {
    const start = await raw(page);
    const enter = async () => {
      await click(page, /体验工具/);
      await page.getByRole('menuitem', { name: /载入 7 天/ }).click();
      await button(page, '退出体验').waitFor();
    };
    await enter();
    await album(page);
    await page.getByText(/共 9 条记录/).waitFor();
    assert(!await page.getByText(entry.rawText).count());
    await capture(page, 'demo-sample');
    await click(page, '关闭');
    await click(page, /体验工具/);
    await page.getByRole('menuitem', { name: /立即体验/ }).click();
    assert.equal(await raw(page), start);
    await click(page, '退出体验');
    await button(page, /精装画卷 ✓/).waitFor();
    await album(page);
    await page.getByText(entry.rawText).waitFor();
    await capture(page, 'demo-return');
    await page.reload();
    await enter();
    await click(page, /精装画卷/);
    assert.equal(await page.getByRole('dialog').count(), 0);
    await send(page, '体验中输入的合成文字');
    await page.getByRole('button', { name: '收起回应' }).waitFor();
    assert.equal(api.requests.length, 0);
    await page.reload();
    await button(page, /精装画卷 ✓/).waitFor();
    assert.equal(await raw(page), start);
    return { sampleCount: 9, realCount: 1, unchangedBytes: true, demoPosts: api.requests.length };
  });

  await scenario('demo-previews', async p => {
    await p.evaluate(() => localStorage.setItem('snake6230-sound', 'false'));
    const storage = () => p.evaluate(() => [Object.entries(localStorage).sort(), Object.entries(sessionStorage).sort()]);
    const before = await storage();
    await click(p, /体验工具/);
    await p.getByRole('menuitem', { name: /载入 7 天/ }).click();
    await click(p, /复古街机玩 Nokia/);
    await click(p, '开启音效');
    await button(p, '关闭音效').waitFor();
    await click(p, '离开机台');
    await p.getByRole('tab', { name: /温室/ }).click();
    await click(p, /落地风灯/);
    await button(p, /落地风灯 · 柔暗夜灯/).waitFor();
    await click(p, '退出体验');
    await button(p, /精装画卷 ✓/).waitFor();
    assert.deepEqual(await storage(), before);
    return { unchangedLocalAndSessionStorage: true };
  });
  for (const noLocks of [false, true]) {
    await scenario(noLocks ? 'clear-without-web-locks' : 'clear', async (first, api, open) => {
      const other = await open();
      await button(other, /纯静默/).waitFor();
      // Block event delivery in one tab: write-time refresh must protect even a suspended page.
      await other.evaluate(() => window.addEventListener('storage', e => e.stopImmediatePropagation(), true));
      await clear(first);
      await click(other, /纯静默/);
      await other.waitForFunction(key => JSON.parse(localStorage.getItem(key)).silentMode, key);
      await other.reload();
      await album(other);
      const data = await saved(other);
      assert.equal(data.entries.length, 0);
      assert.equal(data.garden.dewLeaves, 555);
      assert.equal(data.shop.consumables.baked_apple_chips, 2);
      assert.deepEqual(data.sceneOrderNos, seed.sceneOrderNos);
      if (!noLocks) await capture(other, 'old-tab-after-clear');
      return { before: 1, afterClear: 0, afterStaleWrite: data.entries.length, dewLeaves: data.garden.dewLeaves };
    }, { noLocks, width: 360 });
    await scenario(noLocks ? 'concurrent-without-web-locks' : 'concurrent', async (a, api, open) => {
      const b = await open();
      let release;
      api.wait = new Promise(r => { release = r; });
      await Promise.all([send(a, '并发记录甲'), send(b, '并发记录乙')]);
      release();
      await count(a, 3);
      const data = await saved(a);
      assert.deepEqual(data.entries.map(row => row.rawText).sort(), [entry.rawText, '并发记录甲', '并发记录乙'].sort());
      await album(b);
      await b.getByText(/共 3 条记录/).waitFor();
      await button(b, '删除').first().click();
      await count(a, 2);
      await click(a, /纯静默/);
      await a.waitForFunction(key => JSON.parse(localStorage.getItem(key)).silentMode, key);
      const final = await saved(a);
      assert.equal(final.entries.length, 2);
      return { simultaneousWrites: 2, beforeDelete: 3, afterDeleteAndOtherWrite: 2 };
    }, { noLocks });
  }
  await scenario('late-reply-after-clear', async (first, api, open) => {
    const other = await open();
    let release;
    api.wait = new Promise(r => { release = r; });
    await send(first, '待响应的旧记录');
    await clear(other);
    release();
    await first.getByText(/记录未保存/).first().waitFor();
    await count(first, 0);
    return { lateReplySaved: false };
  });
  await scenario('invalid-response', async (p, api) => {
    const before = await raw(p);
    api.response = {};
    await send(p, '接口异常时保留这句合成草稿');
    await p.getByText(/回应不完整/).waitFor();
    await p.locator('textarea').waitFor();
    assert.equal(await p.locator('textarea').inputValue(), '接口异常时保留这句合成草稿');
    assert.equal(await raw(p), before);
    await capture(p, 'invalid-response');
    await click(p, '收起');
    await album(p);
    await p.getByText(entry.rawText).waitFor();
    await click(p, '关闭');
    api.status = 400;
    api.response = { message: '合成业务错误' };
    await send(p, '业务错误不存为日记');
    await p.getByText('合成业务错误').waitFor();
    assert.equal(await raw(p), before);
    api.response = undefined;
    api.status = 200;
    await click(p, '送给小蛇');
    await count(p, 2);
    const final = await saved(p);
    assert.equal(final.entries[1].rawText, '业务错误不存为日记');
    return { afterInvalid: 1, draftKept: true, after400: 1, afterRetry: final.entries.length };
  });
  await scenario('support-card', async (p, api) => {
    api.response = { cleanedText: '模拟文字', isCrisis: true, mode: 'crisis_guard', fruitType: 'evening_wind',
      reply: '模拟支持卡', crisisResources: [{ name: '测试资源', phone: 'TEST', hours: '仅供测试' }] };
    await send(p, '测试支持卡');
    await p.getByText('模拟支持卡').waitFor();
    await p.getByRole('tab', { name: /温室/ }).click();
    const rain = button(p, /试听落雨声/);
    await rain.waitFor();
    assert(await rain.isDisabled());
    await click(p, '收起');
    assert(await rain.isEnabled());
    assert.equal((await saved(p)).entries.length, 1);
    return { added: 0, rainDisabledWhileOpen: true };
  }, { initial: { ...seed, unlockedScenes: [], sceneOrderNos: {} } });
  await scenario('legacy-entry', async p => {
    await album(p);
    await p.getByText(entry.rawText).waitFor();
    await button(p, /果实待确认/).waitFor();
    await capture(p, 'legacy');
    await click(p, /果实待确认/);
    await click(p, /富士苹果/);
    await p.waitForFunction(k => JSON.parse(localStorage.getItem(k)).entries[0].fruitType === 'happy_apple', key);
    await p.reload();
    await album(p);
    await p.getByText(entry.rawText).waitFor();
    const [row] = (await saved(p)).entries;
    assert.equal(row.rawText, entry.rawText);
    assert.equal(row.needsFruitReview, undefined);
    return { editable: true, afterReload: row.fruitType, rawTextIntact: true };
  }, { initial: { ...seed, entries: [{ ...entry, cleanedText: ' ', fruitType: undefined, reply: undefined }] } });
  await scenario('damaged-save', async p => {
    await p.getByText(/本机存档暂时无法打开/).waitFor();
    const before = await raw(p);
    assert.equal(JSON.parse(before).garden.dewLeaves, 555);
    await capture(p, 'damaged-save');
    const file = p.waitForEvent('download');
    await click(p, '导出原始存档');
    const download = await file;
    assert.equal(await readFile(await download.path(), 'utf8'), before);
    await p.reload();
    await p.getByText(/本机存档暂时无法打开/).waitFor();
    assert.equal(await raw(p), before);
    return { exportedBytesMatch: true, retainedAfterReload: true };
  }, { initial: { ...seed, stages: [] } });
  await scenario('quota-and-retry', async p => {
    await p.evaluate(() => {
      const original = Storage.prototype.setItem;
      Storage.prototype.setItem = function (k, v) {
        if (window.blockSave) throw new DOMException('Synthetic quota', 'QuotaExceededError');
        return original.call(this, k, v);
      };
      window.blockSave = true;
    });
    await send(p, '空间恢复后只存一次');
    await p.getByText(/本次更改未保存/).waitFor();
    await p.locator('textarea').waitFor();
    assert.equal(await p.locator('textarea').inputValue(), '空间恢复后只存一次');
    await count(p, 1);
    await p.evaluate(() => { window.blockSave = false; });
    await click(p, '送给小蛇');
    await count(p, 2);
    return { failedWriteAdded: 0, afterRetryAdded: 1 };
  });
  await scenario('garden-and-shop', async p => {
    await p.getByRole('tab', { name: /小院/ }).click();
    await button(p, /^采收/).first().click();
    await p.waitForFunction(k => JSON.parse(localStorage.getItem(k)).garden.totalHarvested === 1, key);
    await click(p, /打开山丘小铺/);
    await click(p, /递给测试/);
    await p.waitForFunction(k => JSON.parse(localStorage.getItem(k)).shop.consumables.baked_apple_chips === 1, key);
    await p.reload();
    await button(p, /打开山丘小铺/).waitFor();
    const { entries, garden, shop } = await saved(p);
    assert.deepEqual(entries, [entry]);
    assert.equal(garden.totalHarvested, 1);
    assert.equal(garden.dewLeaves, seed.garden.dewLeaves + 1);
    assert.equal(shop.consumables.baked_apple_chips, 1);
    return { harvested: 1, snacksLeft: 1, journalUnchanged: true };
  });
  await scenario('practice-clear-other-tab', async (page, _api, open) => {
    const other = await open();
    await click(page, /打开极简呼吸/);
    await click(page, '1 分钟');
    await page.waitForTimeout(5300);
    await click(page, '暂停');
    await click(page, '到这里就好');
    await page.getByText(/屋顶的树上熟了/).waitFor();
    const before = await saved(page);
    assert.equal(before.garden.appleTree.apples.length, 6);
    assert.deepEqual(before.entries, [entry]);
    await clear(other);
    await page.locator('dialog').waitFor({ state: 'detached' });
    await page.reload();
    const after = await saved(page);
    assert.equal(after.entries.length, 0);
    assert.equal(after.garden.appleTree.apples.length, 6);
    assert.equal(after.garden.appleTree.practices.length, 0);
    assert.deepEqual(after.clearedScrollOrders, [{stageId:stage.id,orderNo:stage.unlockedOrderNo}]);
    assert.equal(after.stages[0].premiumScrollUnlocked,false);
    return {before:6, after:6, journalCleared:true};
  });
  await scenario('first-visit', async (p, api, open) => {
    const b = await open();
    await Promise.all([p, b].map(async page => {
      await click(page, '跳过起名，说一句');
      await page.locator('textarea').fill(page === b ? '合成初次乙' : '合成初次甲');
    }));
    let release;
    api.wait = new Promise(r => { release = r; });
    await Promise.all([p, b].map(page => click(page, '说给它听')));
    release();
    await count(p, 2);
    const world = await saved(p);
    assert(world.entries.every(e => e.stageId === world.activeStageId));
    return { entries: 2, sameStage: true };
  }, { initial: null });
} finally {
  await browser.close();
  if (output) await writeFile(resolve(output, 'journal-results.json'), JSON.stringify({ synthetic: true, results }, null, 2));
}
if (results.some(r => !r.passed)) process.exitCode = 1;
