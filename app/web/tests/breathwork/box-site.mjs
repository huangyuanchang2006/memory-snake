// Smoke a built site in a disposable profile. No API writes, microphone, payment or user storage.
import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { resolve } from 'node:path';
import { chromium } from 'playwright';

const base = new URL(process.env.QUIET_URL ?? 'http://127.0.0.1:5196');
const out = process.argv[2];
if (out) await mkdir(out, { recursive: true });
const browser = await chromium.launch({ channel: 'chrome' });
try {
  const page = await browser.newPage({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.route('**/*', route => {
    const request = route.request();
    if (request.method() === 'GET' && new URL(request.url()).origin === base.origin) return route.continue();
    errors.push('Unexpected request: ' + request.method());
    return route.abort();
  });
  const click = name => page.getByRole('button', { name, exact: typeof name === 'string' }).click();
  const shot = async name => { if (out) await page.screenshot({ path: resolve(out, name + '.png') }); };
  const world = () => page.evaluate(() => JSON.parse(localStorage.getItem('memory-snake-world-v1')));
  const apples = async () => (await world()).garden.appleTree.apples.length;
  await page.goto(base.href, { waitUntil: 'domcontentloaded', timeout: 45000 });
  await click('先逛逛');
  await click('打开极简呼吸与正念练习');
  await page.getByRole('button', { name: /盒子呼吸/ }).waitFor();
  await page.evaluate(() => Promise.all([...document.querySelectorAll('dialog img')].map(i => i.decode())));
  await shot('entry');
  const before = await apples();
  await click('盒子呼吸 · 4-4-4-4');
  await shot('box');
  await click('按轮数练习');
  await click(/3 轮/);
  const board = page.locator('.quiet-box');
  const art = () => board.locator('canvas').evaluate(c => c.toDataURL());
  let previous;
  for (const label of ['轻吸气', '轻屏息', '缓呼气', '静停顿']) {
    await board.getByText(label).waitFor({ timeout: 6000 });
    await page.waitForTimeout(650);
    const current = await art();
    assert.ok(current !== previous, label);
    previous = current;
    await shot(label);
  }
  await click('暂停');
  await click('到这里就好');
  await page.getByText(/屋顶的树上熟了/).waitFor();
  assert.equal(await apples(), before + 1);
  assert.equal((await world()).entries.length, 0);
  await shot('finish');
  await page.getByRole('button', { name: '把这次练习存入日记' }).evaluate(el => { el.click(); el.click(); });
  await page.getByText('已存入日记').waitFor();
  const entries = (await world()).entries;
  assert.equal(entries.length, 1);
  assert.match(entries[0].rawText, /练习了 盒子呼吸 · 4-4-4-4/);
  assert.equal(await apples(), before + 1);
  assert.deepEqual(errors, []);
  console.log('PASS', base.origin, 'four phases, one apple, optional local save, no duplicate or API write');
} finally {
  await browser.close();
}
