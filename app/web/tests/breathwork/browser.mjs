// Local smoke tests. An optional directory argument saves the actual viewport at each checkpoint.
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { mkdir } from 'node:fs/promises';
import { chromium } from 'playwright';

const output = process.argv[2];
if (output) await mkdir(output, { recursive: true });
const base = process.env.QUIET_URL ?? 'http://127.0.0.1:5196';
const browser = await chromium.launch({ channel: 'chrome' });
const errors = [];
const natural = '自然呼吸 · 正念静坐';
const box = '盒子呼吸 · 4-4-4-4';
const relax = '放松呼吸 · 4-7-8';
async function setup(fixture = false, controlled = false) {
  const p = await browser.newPage({ isMobile: true, hasTouch: true, viewport: { width: 390, height: 844 } });
  const button = name => p.getByRole('button', { name, exact: true });
  const click = name => button(name).click();
  p.on('pageerror', e => { errors.push(e.message); console.error(e.message); });
  p.setDefaultTimeout(5500);
  if (controlled) {
    await p.clock.install({ time: new Date('2026-12-25T00:00:00Z') });
    await p.clock.pauseAt(new Date('2026-12-25T00:01:00Z'));
  }
  await p.routeWebSocket('**/*', () => {});
  await p.route('**/api/**', route => {
    if (!route.request().url().endsWith('/health')) errors.push('Unexpected API call');
    return route.fulfill({ json: { ok: true, aiMode: 'fallback' } });
  });
  await p.goto(fixture ? base + '/tests/breathwork/harness.html' : base);
  if (!fixture) {
    await click('先逛逛');
    await click('打开极简呼吸与正念练习');
  }
  const modal = p.locator('dialog');
  await modal.waitFor();
  const picture = async name => {
    await p.evaluate(() => Promise.all([...document.querySelectorAll('dialog img')].map(i => i.decode())));
    if (output) {
      await p.waitForTimeout(220);
      await p.screenshot({ path: resolve(output, name + '.png') });
    }
  };
  const art = (container = '.quiet-scene') => modal.locator(container + ' canvas').evaluate(canvas => canvas.toDataURL());
  const boxArt = () => art('.quiet-box');
  const fitBox = async () => {
    const canvas = modal.locator('.quiet-box canvas');
    await canvas.waitFor({ state: 'visible' });
    const { x, y, width, height } = await canvas.boundingBox();
    const viewport = p.viewportSize();
    assert.ok(width > 0 && Math.abs(width - height) < 1, 'Box track should be square');
    assert.ok(x >= -1 && y >= -1 && x + width <= viewport.width + 1 && y + height <= viewport.height + 1,
      'Box track should fit the viewport');
  };
  const visible = async label => {
    await modal.getByText(label, { exact: true }).first().waitFor({ state:'visible' });
  };
  const fit = async () => {
    const hidden = await modal.evaluate(dialog => [...dialog.querySelectorAll('button')].filter(el => {
      const r = el.getBoundingClientRect();
      const center = document.elementFromPoint(r.x+r.width/2, r.y+r.height/2);
      return r.x < 0 || r.y < 0 || r.right > innerWidth+1 || r.bottom > innerHeight+1
        || r.height < 43 || r.width < 43 || !el.contains(center);
    }).map(el => el.outerHTML));
    assert.deepEqual(hidden, []);
    assert.equal(await modal.evaluate(el => el.scrollWidth > el.clientWidth), false);
  };
  return { p, modal, button, click, picture, fit, fitBox, art, boxArt, visible };
}

try {
  const { p, modal, button, click, picture, fit, fitBox, art, boxArt, visible } = await setup();
  const saved = () => p.evaluate(() => JSON.parse(localStorage.getItem('memory-snake-world-v1')).entries);
  assert.equal((await saved()).length, 0);
  for (const [width,height] of [[320,568],[360,800],[844,390],[390,844]]) {
    await p.setViewportSize({width,height});
    for (const label of [natural, box, relax]) assert.ok(await button(label).isVisible(), label);
    await fit();
    await picture('entry-' + width);
    await click(box);
    await fit();
    await fitBox();
    await picture('box-preview-' + width);
    await click(natural);
    assert.equal(await modal.locator('.quiet-box').count(), 0);
  }
  await click('场景、声音与动态');
  await fit();
  assert.equal(await modal.getByText('伴雨声').count(), 0);
  await picture('settings');
  assert.equal(await modal.getByText('炉边暖意').count(), 0);
  await click('荷叶小舟');
  await click('日光地毯');
  assert.equal(await modal.locator('.quiet-scene').getAttribute('data-scene'), 'afternoon');
  await click('收起选项');
  await picture('afternoon-entry');
  await click('更多时长');
  await picture('minutes');
  await modal.getByRole('button', {name:/5 分钟/}).click();
  await click('暂停');
  await visible(/已暂停 · (05:00|04:59)/);
  await click('重新选择');
  await picture('modes');
  await click(relax);
  await click('按轮数练习');
  await picture('rounds');
  await modal.getByRole('button', {name:/6 轮/}).click();
  await visible('鼻尖轻吸');
  await click('暂停');
  await visible(/已暂停 · 01:5[34]/);
  await click('重新选择');
  await click('场景、声音与动态');
  await click('荷叶小舟');
  await click('收起选项');
  await picture('moon-entry');
  assert.equal(await modal.locator('.quiet-scene').getAttribute('data-scene'), 'moon');
  await click('2 分钟');
  await p.waitForTimeout(4150);
  await visible('温柔屏息');
  await fit();
  assert.deepEqual(await modal.locator('.quiet-rhythm > div').evaluateAll(items =>
    items.map(item => Number(getComputedStyle(item).flexGrow))), [4, 7, 8]);
  await picture('hold');
  await click('改为自然呼吸');
  await visible('回到自然呼吸');
  await click('暂停');
  await fit();
  const paused = await art();
  const time = await modal.getByRole('status').textContent();
  await picture('pause');
  await p.waitForTimeout(1100);
  assert.equal(paused === await art(), true);
  assert.equal(time, await modal.getByRole('status').textContent());
  await click('继续');
  await p.waitForTimeout(800);
  assert.equal(await modal.locator('.quiet-guide').count(), 0);
  await click('暂停');
  await click('到这里就好');
  await visible('今天就到这里');
  await picture('early');
  await click('回去');
  assert.equal((await saved()).length, 0);
  await click('打开极简呼吸与正念练习');
  await click('3 分钟');
  await click('暂停');
  await visible(/已暂停 · (03:00|02:59)/);
  await click('继续');
  await p.keyboard.press('Escape');
  await modal.waitFor({ state: 'detached' });
  assert.equal((await saved()).length, 0);
  console.log('PASS mobile layouts, five minutes, six rounds, switch to unpaced, pause, resume, skip and Esc');

  await click('打开极简呼吸与正念练习');
  await click('场景、声音与动态');
  await modal.getByRole('button', {name:/减少动态/}).click();
  await click('收起选项');
  await click(box);
  await click('1 分钟');
  await visible('轻吸气');
  const still = await boxArt();
  await p.waitForTimeout(4210);
  await visible('轻屏息');
  assert.equal(still === await boxArt(), true);
  await picture('still');
  await click('关闭呼吸练习');
  assert.equal((await saved()).length, 0);
  await p.emulateMedia({ reducedMotion: 'reduce' });
  await click('打开极简呼吸与正念练习');
  await click('场景、声音与动态');
  assert(await modal.getByRole('button', {name:/减少动态/}).isDisabled());
  await click('收起选项');
  await click('1 分钟');
  await p.waitForTimeout(1200);
  await click('暂停');
  await click('到这里就好');
  assert.equal((await saved()).length, 0);
  await button('把这次练习存入日记').evaluate(el => { el.click(); el.click(); });
  await visible('已存入日记');
  await picture('saved');
  await click('回去');
  const entries = await saved();
  assert.equal(entries.length, 1);
  assert.equal(entries[0].fruitType, 'calm_dew');
  assert(!entries[0].rawText.includes('完成'));
  console.log('PASS user and OS reduced motion, direct exit, explicit optional save, duplicate suppression');
  await p.close();

  // Keep the clock independent from wall time and from the user's actual world.
  const b = await setup(true, true);
  const advance = ms => b.p.clock.fastForward(ms);
  const track = b.modal.locator('.quiet-box');
  const phase = async label => {
    await track.getByText(label, { exact: true }).waitFor({ state: 'visible' });
    assert.equal(await b.modal.getByRole('timer').count(), 1);
    assert.ok(await track.getByRole('timer').isVisible());
  };
  const noTrack = async () => {
    assert.equal(await track.count(), 0);
    assert.equal(await b.modal.getByRole('timer').count(), 0);
  };
  await b.p.waitForFunction(() => document.querySelector('.quiet-scene canvas').getContext('2d')
    .getImageData(0, 0, 456, 240).data.some(value => value > 0));
  const idle = await b.art();
  await b.click('轻触小蛇');
  assert.notEqual(await b.art(), idle);
  await advance(900);
  assert.equal(await b.art(), idle);
  await b.click('场景、声音与动态');
  assert.equal(await b.modal.getByText('炉边暖意').count(), 0);
  await b.click('荷叶小舟');
  await b.click('收起选项');
  await b.click(box);
  await b.visible('一圈 16 秒');
  assert.equal(await b.modal.locator('.quiet-board').evaluate(el => getComputedStyle(el).backgroundColor),
    'rgb(24, 39, 68)');
  await b.click('1 分钟');
  await advance(100);
  await phase('轻吸气');
  for (const [width, height] of [[320,568],[844,390],[390,844]]) {
    await b.p.setViewportSize({width, height});
    await b.fit();
    await b.fitBox();
    await b.picture('box-active-' + width);
  }
  const start = await b.boxArt();
  await advance(500);
  assert.ok(start !== await b.boxArt(), 'Box pixels must move during practice');
  await b.click('暂停');
  await b.visible('已暂停 · 01:00');
  const frozen = await b.boxArt();
  await advance(5100);
  assert.equal(frozen === await b.boxArt(), true, 'Box pixels must freeze while paused');
  await b.visible('已暂停 · 01:00');
  await b.click('继续');
  await phase('轻吸气');
  for (const label of ['轻屏息', '缓呼气', '静停顿', '轻吸气']) {
    await advance(4000);
    await phase(label);
  }
  await b.click('改为自然呼吸');
  await b.visible('回到自然呼吸');
  await noTrack();
  await b.click('暂停');
  await noTrack();
  await b.click('重新选择');
  await b.fitBox();
  await b.click('1 分钟');
  await advance(100);
  await phase('轻吸气');
  await advance(47500);
  await phase('静停顿');
  await advance(500);
  await b.visible('回到自然呼吸');
  await noTrack();
  await advance(12000);
  await b.visible('再坐一会儿也好');
  await noTrack();
  await b.p.close();

  const rounds = await setup(true, true);
  await rounds.click(box);
  await rounds.click('按轮数练习');
  for (const name of [/3 轮.*00:48/, /4 轮.*01:04/, /6 轮.*01:36/]) {
    assert.ok(await rounds.modal.getByRole('button', {name}).isVisible());
  }
  await rounds.modal.getByRole('button', { name: /3 轮/ }).click();
  await rounds.visible('轻吸气');
  await rounds.p.clock.fastForward(47500);
  await rounds.visible('静停顿');
  await rounds.p.clock.fastForward(600);
  await rounds.visible('再坐一会儿也好');
  assert.equal(await rounds.modal.locator('.quiet-box').count(), 0);
  await rounds.p.close();
  console.log('PASS box previews, animated loop, pause/resume, natural breathing, reselect, one minute and rounds');

  const f = await setup(true);
  const option = name => f.modal.getByRole('button', {name});
  const rain = () => f.p.evaluate(() => window.rainState());
  await f.click('场景、声音与动态');
  assert.equal(await option(/伴雨声/).count(), 0);
  await f.p.evaluate(() => window.setUnlocked(true));
  await option(/伴雨声/).click();
  assert.equal(await rain(), 'continuous');
  await option(/提示音/).click();
  await f.picture('rain');
  await f.click('收起选项');
  await f.click('1 分钟');
  await f.click('暂停');
  assert.equal(await rain(), 'off');
  await f.click('继续');
  assert.equal(await rain(), 'continuous');
  await f.p.evaluate(() => window.setSilent(true));
  await f.click('场景、声音与动态');
  assert.equal(await rain(), 'off');
  for (const key of [/提示音/, /伴雨声/, /减少动态/]) assert(await option(key).isDisabled());
  await f.picture('silent');
  await f.p.evaluate(() => window.setSilent(false));
  await option(/伴雨声/).click();
  await f.click('收起选项');
  await f.click('继续');
  assert.equal(await rain(), 'continuous');
  await f.p.evaluate(() => window.setUnlocked(false));
  await f.p.waitForFunction(() => window.rainState() === 'off');
  await f.click('关闭呼吸练习');
  assert.equal(await rain(), 'off');
  assert.deepEqual(errors, []);
  console.log('PASS rain entitlement, pause/resume, silent mode, loss of entitlement, teardown and API boundaries');
} finally {
  await browser.close();
}
