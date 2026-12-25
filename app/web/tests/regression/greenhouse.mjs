// Run against a local build. Each scenario owns a disposable synthetic journal.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { mkdir } from 'node:fs/promises';
import { resolve } from 'node:path';
const { chromium } = createRequire(new URL('../breathwork/package.json', import.meta.url))('playwright');
const base = new URL(process.env.SNACK_URL || 'http://127.0.0.1:3001');
assert(['127.0.0.1', 'localhost'].includes(base.hostname));
const output = process.argv[2];
if (output) await mkdir(output, { recursive: true });
const browser = await chromium.launch({ channel: 'chrome' });

async function check(width, skin, reduced) {
  const context = await browser.newContext({
    viewport: { width, height: width === 320 ? 568 : width === 360 ? 800 : 844 }, isMobile: true, hasTouch: true,
    reducedMotion: reduced ? 'reduce' : 'no-preference', serviceWorkers: 'block',
  });
  const p = await context.newPage();
  p.setDefaultTimeout(5000);
  const errors = [];
  p.on('pageerror', e => errors.push(e.message));
  await p.route('**/*', route => {
    const url = new URL(route.request().url());
    if (url.origin !== base.origin) return route.abort();
    if (!url.pathname.startsWith('/api/')) return route.continue();
    if (url.pathname === '/api/health') return route.fulfill({ json: { ok: true, aiMode: 'fallback', payMode: 'unconfigured' } });
    if (url.pathname === '/api/respond') return route.fulfill({ json: {
      cleanedText: '合成测试', isCrisis: false, mode: 'fallback', fruitType: 'calm_dew', reply: '合成回应',
    } });
    errors.push(url.pathname);
    return route.abort();
  });
  const shot = tag => output && p.screenshot({ path: resolve(output, [skin, width, tag].join('-') + '.png') });
  const tap = name => p.getByRole('button', { name }).tap();
  const enter = () => p.getByRole('tab', { name: /温室/ }).tap();
  const pet = p.locator('[data-pose]');
  async function pose(expected) {
    await p.locator('[data-pose="' + expected + '"]').waitFor();
    assert.equal(await pet.getAttribute('data-skin'), skin);
    const sheet = await pet.locator('span[style*="background-image"]').evaluate(el => getComputedStyle(el).backgroundImage);
    assert(sheet.includes('/art/pet/' + skin + '.webp'), sheet);
    assert.equal(await p.locator('.pet-head').count(), 0);
  }
  try {
    await p.goto(skin === 'pear' ? new URL('?skin=pear&room=B3', base).href : base.href, { waitUntil: 'networkidle' });
    await tap(/先逛逛/);
    await pose('idle');
    await enter();
    await pose('idle');
    await p.getByRole('img', { name: /雨夜玻璃温室/ }).evaluate(img => img.decode());
    await shot('preview');
    await pet.tap();
    await p.getByText(/解锁后，可以留在温室/).waitFor();
    assert.equal(await p.locator('textarea').count(), 0);
    await p.evaluate(() => {
      const key = 'memory-snake-world-v1';
      const data = JSON.parse(localStorage.getItem(key));
      data.unlockedScenes = ['greenhouse'];
      data.sceneOrderNos = { greenhouse: 'synthetic-greenhouse' };
      data.entries = Array.from({ length: 4 }, (_, i) => ({
        id: 'synthetic-' + i, stageId: data.activeStageId, source: 'text', rawText: '合成记录',
        cleanedText: '合成记录', createdAt: new Date().toISOString(), fruitType: 'evening_wind', reply: '',
      }));
      localStorage.setItem(key, JSON.stringify(data));
    });
    await p.reload({ waitUntil: 'networkidle' });
    await enter();
    await tap(/去藤椅歇息/);
    await pose('sleep');
    await shot('chair');
    await tap(/去花架歇息/);
    await pose('idle');
    const shelf = await pet.boundingBox();
    assert(shelf.x > width / 2);
    await shot('shelf');
    const pots = p.getByRole('button', { name: /可采收|生长中/ });
    assert.equal(await pots.count(), 3);
    for (const button of await pots.all()) await button.tap({ trial: true });
    await pet.tap();
    await pose('listening');
    await p.locator('textarea').fill('合成测试');
    await p.getByRole('button', { name: '送给小蛇' }).waitFor();
    await p.waitForTimeout(300);
    assert((await pet.boundingBox()).width > shelf.width);
    await shot('listen');
    await tap(/送给小蛇/);
    await pose('reply_nod');
    await p.getByRole('button', { name: '收起回应' }).waitFor();
    await pose('reply_nod');
    const apple = pet.locator('[data-fruit="calm_dew"]');
    await apple.waitFor();
    assert(await apple.evaluate(node => node.clientWidth > 0 && node.clientHeight > 0));
    assert.doesNotMatch(await p.locator('main').innerText(), /接住|靠过来|尾尖染上|这一刻化作/);
    await p.waitForTimeout(210);
    await shot('nod');
    await pose('molting');
    await pet.locator('[data-molt="evening_wind"]').waitFor();
    await tap(/收好旧皮/);
    await tap(/收起回应/);
    await pose('idle');
    assert.equal(await p.evaluate(() => JSON.parse(localStorage.getItem('memory-snake-world-v1')).entries.length), 5);
    assert.deepEqual(errors, []);
    console.log('PASS', width, skin, reduced ? 'reduced' : 'normal');
  } catch (error) {
    await shot('failure');
    throw error;
  } finally { await context.close(); }
}

try {
  await check(320, 'plum', false);
  for (const width of [390, 360]) {
    await check(width, 'plum', width === 360);
    await check(width, 'pear', width === 390);
  }
} finally { await browser.close(); }
