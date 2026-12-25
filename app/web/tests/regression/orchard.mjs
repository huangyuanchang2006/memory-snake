// Synthetic data, local build only. Exercise real image loading, hit testing and picking.
import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';

const { chromium } = createRequire(new URL('../breathwork/package.json', import.meta.url))('playwright');
const base = new URL(process.env.SNACK_URL ?? 'http://127.0.0.1:4288');
assert(['127.0.0.1', 'localhost'].includes(base.hostname));
const out = resolve(process.argv[2]);
await mkdir(out, { recursive: true });
const browser = await chromium.launch({ channel: 'chrome' });
const results = [];
const key = 'memory-snake-world-v1';

try {
  for (const [width, height] of [[320, 650], [360, 800], [390, 844], [1366, 900]]) {
    const p = await browser.newPage({ viewport: { width, height }, isMobile: width < 500, hasTouch: true });
    p.setDefaultTimeout(5500);
    const errors = [];
    p.on('pageerror', e => errors.push(e.message));
    await p.route('**/*', r => {
      const url = new URL(r.request().url());
      if (url.origin !== base.origin || r.request().method() !== 'GET') {
        errors.push(url.pathname);
        return r.abort();
      }
      return r.continue();
    });
    const state = () => p.evaluate(k => JSON.parse(localStorage.getItem(k)), key);
    const btn = name => p.getByRole('button', { name });
    const apples = btn(/^采收/);
    const shot = name => p.screenshot({ path: resolve(out, width + '-' + name + '.png') });
    const inspect = async (count, name) => {
      await p.waitForTimeout(450);
      const tree = p.getByRole('group', { name: /^苹果树，/ });
      await tree.locator('img').evaluateAll(images => Promise.all(images.map(i => i.decode())));
      await shot(name);
      assert.equal(await apples.count(), count);
      assert.equal(await tree.locator('img[src*="/orchard/"]').count(), 12);
      const targets = await apples.evaluateAll(nodes => nodes.map(node => {
        const rect = node.getBoundingClientRect();
        const x = rect.left + rect.width / 2;
        const y = rect.top + rect.height / 2;
        const hit = (dx, dy) => node.contains(document.elementFromPoint(x + dx, y + dy));
        const edgeHits = Array.from({ length: 8 }, (_, i) =>
          hit(13 * Math.cos(i * Math.PI / 4), 13 * Math.sin(i * Math.PI / 4)));
        return { x, y, width: rect.width, height: rect.height, hit: hit(0, 0) && edgeHits.every(Boolean) };
      }));
      for (const [i, t] of targets.entries()) {
        assert(t.hit && t.width === 44 && t.height === 44, JSON.stringify({ width, name, i, t }));
        for (const n of targets.slice(i + 1)) {
          assert(Math.hypot(t.x - n.x, t.y - n.y) >= 44, JSON.stringify({ width, name, i, t, n }));
        }
      }
      return targets;
    };

    await p.goto(base.href, { waitUntil: 'networkidle' });
    await btn('先逛逛').tap();
    await p.getByRole('tab', { name: '小院' }).tap();
    await inspect(5, 'initial');
    await p.evaluate(k => {
      const world = JSON.parse(localStorage.getItem(k));
      world.garden.appleTree.cycleStart -= 24 * 3600000;
      localStorage.setItem(k, JSON.stringify(world));
    }, key);
    await p.reload({ waitUntil: 'networkidle' });
    await inspect(12, 'full');
    await btn(/写一句/).tap();
    await inspect(12, 'editor');
    await btn(/^收起$/).tap();
    const before = await inspect(12, 'closed');
    const { x, y } = before[1];
    const panorama = p.locator('[aria-label*="可左右滑动"]');
    const initialPan = await panorama.evaluate(el => el.scrollLeft);
    // A small drag can finish on the very same apple. It must never harvest.
    await p.mouse.move(x, y);
    await p.mouse.down();
    await p.mouse.move(x + 11, y, { steps: 3 });
    await p.mouse.up();
    await p.waitForTimeout(160);
    assert.equal((await state()).garden.dewLeaves, 0);
    assert(await panorama.evaluate(el => el.scrollLeft) < initialPan);
    await panorama.evaluate((el, left) => { el.scrollLeft = left; }, initialPan);
    await btn('采收青苹果').first().tap();
    await p.waitForFunction(k => JSON.parse(localStorage.getItem(k)).garden.dewLeaves === 1, key);
    await p.waitForTimeout(230);
    await shot('picking');
    await p.waitForTimeout(1100);
    const after = await inspect(11, 'picked');
    for (const [i, previous] of before.filter((_, i) => i !== 1).entries()) {
      assert(Math.hypot(previous.x - after[i].x, previous.y - after[i].y) < 1.1);
    }
    assert.equal((await state()).entries.length, 0);
    assert.deepEqual(errors, []);
    results.push({ width, height, after, errors });
    console.log('PASS', width, '12 targets, editor, drag, green apple, stable positions');
    await p.context().close();
  }
} finally {
  await browser.close();
  await writeFile(resolve(out, 'orchard.json'), JSON.stringify(results, null, 2));
}
