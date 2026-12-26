// Cross-engine WebKit (iOS Safari simulation) regression for SnackSnake.
// Verifies image rendering, real PNG export + QR decode + long-press preview fallback,
// mobile 360x800 / 390x844 layout & >=44px touch targets, and payment recovery flows.
// Usage: SNACK_URL=http://127.0.0.1:4291 node app/web/tests/regression/webkit-export.mjs [evidence-dir]
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

const require = createRequire(new URL('../breathwork/package.json', import.meta.url));
const { webkit } = require('playwright');

const base = new URL(process.env.SNACK_URL || 'http://127.0.0.1:4291');
assert(
  ['localhost', '127.0.0.1', '[::1]'].includes(base.hostname) &&
    ['http:', 'https:'].includes(base.protocol),
  'SNACK_URL must point to localhost',
);

const outputDir = process.argv[2] ? resolve(process.argv[2]) : null;
if (outputDir) await mkdir(outputDir, { recursive: true });

const WORLD_KEY = 'memory-snake-world-v1';
const PENDING_ORDER_KEY = 'snacksnake-pending-order-v1';
const EXPECTED_QR_URL = 'https://www.snack-snake.site/';
const IOS_SAFARI_UA =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1';

const PNG_MAGIC = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

function decodeQrCodesFromPng(pngPath) {
  const jxa = `
ObjC.import('Foundation');
ObjC.import('CoreImage');
function run(argv) {
  const url = $.NSURL.fileURLWithPath(argv[0]);
  const img = $.CIImage.imageWithContentsOfURL(url);
  if (!img) return JSON.stringify([]);
  const ctx = $.CIContext.context;
  const det = $.CIDetector.detectorOfTypeContextOptions(
    $.CIDetectorTypeQRCode,
    ctx,
    $.NSDictionary.dictionaryWithObjectForKey($.CIDetectorAccuracyHigh, $.CIDetectorAccuracy)
  );
  const feats = det.featuresInImage(img);
  const res = [];
  for (let i = 0; i < feats.count; i++) {
    res.push(ObjC.unwrap(feats.objectAtIndex(i).messageString));
  }
  return JSON.stringify(res);
}
`;
  const raw = execFileSync('osascript', ['-l', 'JavaScript', '-e', jxa, pngPath], {
    encoding: 'utf8',
    timeout: 15000,
  }).trim();
  return JSON.parse(raw);
}

function buildSeed({ unlockedScroll = false, unlockedGreenhouse = false } = {}) {
  const stage1Id = 'webkit-stage-1';
  const stage2Id = 'webkit-stage-2';
  const entries = [
    ['happy_apple', '午后阳光照在窗台上，很暖和。'],
    ['amber_pinecone', '明天还有几件事情要整理。'],
    ['evening_wind', '下班路上风有点凉，稍微有点累。'],
    ['calm_dew', '泡了一杯温茶，安静坐了一会儿。'],
    ['calm_dew', '窗外的晚风让人松了一口气。'],
  ].map(([fruitType, cleanedText], idx) => ({
    id: `webkit-entry-${idx}`,
    stageId: stage1Id,
    fruitType,
    createdAt: `2026-12-${20 + idx}T10:00:00.000Z`,
    rawText: `合成原文 ${idx}`,
    cleanedText,
    reply: '小小的暖意留在这里。',
    source: 'text',
    isSyntheticDemo: true,
  }));

  return {
    onboardingDone: true,
    currentScene: 'attic',
    snakeName: '小青',
    unlockedScenes: unlockedGreenhouse ? ['greenhouse'] : [],
    sceneOrderNos: unlockedGreenhouse ? { greenhouse: 'SSGH20260001' } : {},
    entries,
    activeStageId: stage2Id,
    stages: [
      {
        id: stage1Id,
        index: 1,
        startedAt: entries[0].createdAt,
        completedAt: entries[4].createdAt,
        dominantFruit: 'calm_dew',
        fruitCounts: {
          happy_apple: 1,
          amber_pinecone: 1,
          evening_wind: 1,
          calm_dew: 2,
        },
        premiumScrollUnlocked: unlockedScroll,
        ...(unlockedScroll ? { unlockedOrderNo: 'SS20260000' } : {}),
      },
      {
        id: stage2Id,
        index: 2,
        startedAt: '2026-12-25T09:00:00.000Z',
        dominantFruit: 'calm_dew',
        fruitCounts: {
          happy_apple: 0,
          amber_pinecone: 0,
          evening_wind: 0,
          calm_dew: 0,
        },
        premiumScrollUnlocked: false,
      },
    ],
  };
}

async function createMobileWebKitContext(browser, { width = 390, height = 844, seed, routeApi } = {}) {
  const context = await browser.newContext({
    viewport: { width, height },
    isMobile: true,
    hasTouch: true,
    deviceScaleFactor: 2,
    userAgent: IOS_SAFARI_UA,
    acceptDownloads: true,
  });
  context.setDefaultTimeout(12000);

  if (seed) {
    await context.addInitScript(
      ({ key, value }) => {
        if (window === top && !sessionStorage.getItem('webkit-seeded')) {
          localStorage.setItem(key, JSON.stringify(value));
          sessionStorage.setItem('webkit-seeded', 'yes');
        }
      },
      { key: WORLD_KEY, value: seed },
    );
  }

  await context.route('**/*', async (route) => {
    const url = new URL(route.request().url());
    if (url.origin !== base.origin) return route.abort();
    if (url.pathname.startsWith('/api/')) {
      if (routeApi) {
        const handled = await routeApi(route, url);
        if (handled !== false) return;
      }
      if (url.pathname === '/api/health') {
        return route.fulfill({
          json: { ok: true, aiMode: 'fallback', payMode: 'sandbox', orderStoreMode: 'file' },
        });
      }
      return route.fulfill({ status: 404, json: { error: 'unmocked api' } });
    }
    return route.continue();
  });

  const page = await context.newPage();
  const pageErrors = [];
  const consoleErrors = [];
  page.on('pageerror', (err) => pageErrors.push(err.message));
  page.on('console', (msg) => {
    if (msg.type() === 'error') consoleErrors.push(msg.text());
  });
  return { context, page, pageErrors, consoleErrors };
}

async function assertNoHorizontalOverflow(page, label) {
  const metrics = await page.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    innerWidth: window.innerWidth,
  }));
  assert(
    metrics.scrollWidth <= metrics.innerWidth + 1,
    `Horizontal overflow on ${label}: scrollWidth=${metrics.scrollWidth} > innerWidth=${metrics.innerWidth}`,
  );
  return metrics;
}

async function assertMinTouchTarget(locator, label, minPx = 44) {
  await locator.waitFor({ state: 'visible', timeout: 8000 });
  const box = await locator.boundingBox();
  assert(box, `Missing bounding box for ${label}`);
  assert(
    box.height >= minPx - 0.5 && box.width >= minPx - 0.5,
    `Touch target too small for ${label}: ${box.width.toFixed(1)}x${box.height.toFixed(1)} (min ${minPx}px)`,
  );
  return { label, width: Number(box.width.toFixed(1)), height: Number(box.height.toFixed(1)) };
}

async function assertSingleLineButtons(locator, label, { checkSameRow = false } = {}) {
  const count = await locator.count();
  assert(count > 0, `No buttons found for ${label}`);
  const items = await locator.evaluateAll((els) =>
    els.map((el) => {
      const rect = el.getBoundingClientRect();
      const style = getComputedStyle(el);
      const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
      const textRects = [];
      let node;
      while ((node = walker.nextNode())) {
        if (!node.textContent || !node.textContent.trim()) continue;
        const range = document.createRange();
        range.selectNodeContents(node);
        for (const r of range.getClientRects()) {
          if (r.width > 1 && r.height > 1) textRects.push(r);
        }
      }
      const distinctLines = new Set(textRects.map((r) => Math.round(r.top / 6))).size;
      return {
        text: (el.textContent || '').trim(),
        top: rect.top,
        width: rect.width,
        height: rect.height,
        scrollWidth: el.scrollWidth,
        clientWidth: el.clientWidth,
        whiteSpace: style.whiteSpace,
        distinctLines,
      };
    }),
  );

  for (const item of items) {
    assert(
      item.height >= 43.5,
      `${label} button "${item.text}" height ${item.height.toFixed(1)}px < 44px`,
    );
    assert(
      item.distinctLines <= 1 && item.height <= 60,
      `${label} button "${item.text}" wrapped onto ${item.distinctLines} lines (height=${item.height.toFixed(1)}px)`,
    );
    assert(
      item.scrollWidth <= item.clientWidth + 2,
      `${label} button "${item.text}" overflows horizontally (${item.scrollWidth} > ${item.clientWidth})`,
    );
  }
  if (checkSameRow && items.length > 1) {
    const tops = items.map((i) => i.top);
    const spread = Math.max(...tops) - Math.min(...tops);
    assert(
      spread <= 6,
      `${label} row wrapped vertically: top spread ${spread.toFixed(1)}px (${items.map((i) => `${i.text}@${Math.round(i.top)}`).join(', ')})`,
    );
  }
  return items;
}

async function assertAllImagesLoaded(container, label) {
  await container.locator('img').first().waitFor({ state: 'visible', timeout: 8000 });
  await container.evaluate(async (root) => {
    const deadline = Date.now() + 7000;
    while (Date.now() < deadline) {
      const imgs = [...root.querySelectorAll('img')];
      if (imgs.length > 0 && imgs.every((img) => img.complete && img.naturalWidth > 0)) {
        await Promise.all(imgs.map((img) => img.decode().catch(() => undefined)));
        return;
      }
      await new Promise((r) => setTimeout(r, 100));
    }
  });

  const audit = await container.evaluate((root) => {
    const imgs = [...root.querySelectorAll('img')].map((img) => ({
      src: img.getAttribute('src')?.slice(0, 80) || '',
      alt: img.getAttribute('alt') || '',
      complete: img.complete,
      naturalWidth: img.naturalWidth,
      naturalHeight: img.naturalHeight,
    }));
    const text = root.innerText || '';
    return { imgs, text };
  });

  assert(audit.imgs.length > 0, `Expected at least one <img> inside ${label}`);
  for (const img of audit.imgs) {
    assert(
      img.complete && img.naturalWidth > 0 && img.naturalHeight > 0,
      `Broken image in ${label}: src=${img.src} alt=${img.alt} complete=${img.complete} natural=${img.naturalWidth}x${img.naturalHeight}`,
    );
  }
  assert(!audit.text.includes('[?]'), `Broken image glyph [?] leaked in ${label}`);
  assert(
    !audit.text.includes('精装水彩回忆画卷卷首'),
    `Raw image alt text leaked into visible text in ${label}`,
  );
  return audit.imgs;
}

async function exportAndVerifyPng(page, dialog, suffix) {
  const previewPanel = dialog.locator('[data-testid="exported-png-preview"]');
  if (await previewPanel.count()) {
    await previewPanel.waitFor({ state: 'detached', timeout: 5000 });
  }

  const exportBtn = dialog.getByRole('button', { name: '导出高清 PNG' }).first();
  await exportBtn.waitFor({ state: 'visible', timeout: 8000 });
  await page.waitForFunction(
    (el) => !el.disabled,
    await exportBtn.elementHandle(),
    { timeout: 8000 },
  );

  // Listen for download if WebKit triggers it alongside the long-press preview fallback.
  const downloadPromise = page.waitForEvent('download', { timeout: 6000 }).catch(() => null);
  await exportBtn.tap();

  // Wait for the post-export high-res long-press preview <img> to appear.
  await previewPanel.waitFor({ state: 'visible', timeout: 15000 });
  const previewImg = previewPanel.locator('img').first();
  await previewPanel.getByText(/长按/).first().waitFor({ state: 'visible', timeout: 15000 });
  await previewImg.waitFor({ state: 'visible', timeout: 15000 });

  const previewInfo = await previewImg.evaluate(async (img) => {
    await img.decode().catch(() => undefined);
    const src = img.currentSrc || img.src;
    let base64 = '';
    if (src.startsWith('data:image/png;base64,')) {
      base64 = src.slice('data:image/png;base64,'.length);
    } else if (src.startsWith('blob:')) {
      const resp = await fetch(src);
      const buf = new Uint8Array(await resp.arrayBuffer());
      let bin = '';
      for (let i = 0; i < buf.length; i += 0x8000) {
        bin += String.fromCharCode(...buf.subarray(i, i + 0x8000));
      }
      base64 = btoa(bin);
    }
    return {
      complete: img.complete,
      naturalWidth: img.naturalWidth,
      naturalHeight: img.naturalHeight,
      base64,
    };
  });

  assert(
    previewInfo.complete && previewInfo.naturalWidth >= 500 && previewInfo.naturalHeight > 300,
    `Invalid long-press preview image for ${suffix}: ${previewInfo.naturalWidth}x${previewInfo.naturalHeight}`,
  );

  const download = await downloadPromise;
  let bytes;
  if (download && !(await download.failure())) {
    const dlPath = await download.path();
    if (dlPath) bytes = await readFile(dlPath);
  }
  if (!bytes || bytes.length === 0) {
    assert(previewInfo.base64.length > 0, `Could not extract PNG bytes for ${suffix}`);
    bytes = Buffer.from(previewInfo.base64, 'base64');
  }

  assert(bytes.length > 10000, `Exported PNG too small for ${suffix}: ${bytes.length} bytes`);
  assert(bytes.subarray(0, 8).equals(PNG_MAGIC), `Invalid PNG magic bytes for ${suffix}`);
  const width = bytes.readUInt32BE(16);
  const height = bytes.readUInt32BE(20);
  assert(width >= 500 && height > 300, `Unexpected PNG dimensions for ${suffix}: ${width}x${height}`);

  // Verify the exported PNG is visually non-blank by decoding the PNG bytes in a fresh Image.
  const colors = await page.evaluate(async (b64) => {
    const img = new Image();
    img.src = 'data:image/png;base64,' + b64;
    await img.decode();
    const canvas = document.createElement('canvas');
    canvas.width = 64;
    canvas.height = 64;
    const c = canvas.getContext('2d');
    c.drawImage(img, 0, 0, 64, 64);
    return new Set(new Uint32Array(c.getImageData(0, 0, 64, 64).data.buffer)).size;
  }, bytes.toString('base64'));
  assert(
    colors > 50,
    `Exported PNG looks blank/flat for ${suffix}: only ${colors} colors (${width}x${height}, ${bytes.length} bytes)`,
  );

  const pngPath = outputDir
    ? resolve(outputDir, `webkit-${suffix}.png`)
    : join(tmpdir(), `snacksnake-webkit-${suffix}-${Date.now()}.png`);
  await writeFile(pngPath, bytes);

  const decodedQrs = decodeQrCodesFromPng(pngPath);
  assert(
    decodedQrs.includes(EXPECTED_QR_URL),
    `QR decode mismatch for ${suffix}: expected ${EXPECTED_QR_URL}, got ${JSON.stringify(decodedQrs)}`,
  );

  // Dismiss preview sheet/panel and wait for exit animation to detach cleanly.
  const closePreviewBtn = previewPanel.getByRole('button', { name: /关闭预览|返回编辑|收起预览|继续调整/ }).first();
  if (await closePreviewBtn.isVisible().catch(() => false)) {
    await closePreviewBtn.tap();
    await previewPanel.waitFor({ state: 'detached', timeout: 5000 });
  }

  return {
    suffix,
    bytes: bytes.length,
    width,
    height,
    colors,
    decodedQrs,
    downloadTriggered: Boolean(download),
    previewImgValid: true,
  };
}

const browser = await webkit.launch();
const summary = { engine: 'webkit', scenarios: [] };

async function runScenario(name, fn) {
  try {
    const detail = await fn();
    summary.scenarios.push({ name, passed: true, detail });
    console.log('PASS', name);
  } catch (err) {
    summary.scenarios.push({ name, passed: false, error: String(err?.stack || err) });
    console.error('FAIL', name, err);
  }
}

try {
  // 1. WebKit 390x844: All 6 export surfaces image load + real PNG export + QR decode + long-press preview
  await runScenario('webkit-export-all-surfaces-390', async () => {
    const { context, page, pageErrors } = await createMobileWebKitContext(browser, {
      width: 390,
      height: 844,
      seed: buildSeed({ unlockedScroll: true, unlockedGreenhouse: true }),
    });
    try {
      await page.goto(base.href, { waitUntil: 'networkidle' });
      // Open Keepsake Album -> Free Share Card exporter
      await page.getByRole('button', { name: /精装画卷/ }).first().tap();
      const dialog = page.getByRole('dialog', { name: /分享卡与精装回忆画卷导出/ });
      await dialog.waitFor({ state: 'visible', timeout: 8000 });

      const exports = [];

      // (a) Free light card (3:4 classic + 9:16 Story poster)
      await dialog.getByRole('button', { name: /免费轻分享卡/ }).first().tap();
      const freeImgs = await assertAllImagesLoaded(dialog, 'free-card');
      exports.push({ ...(await exportAndVerifyPng(page, dialog, 'free-card')), imgCount: freeImgs.length });

      await dialog.getByRole('button', { name: /9:16 竖屏海报/ }).first().tap();
      const freeStoryImgs = await assertAllImagesLoaded(dialog, 'free-card-story');
      exports.push({
        ...(await exportAndVerifyPng(page, dialog, 'free-card-story')),
        imgCount: freeStoryImgs.length,
      });
      await dialog.getByRole('button', { name: /3:4 标本画幅/ }).first().tap();

      // (b) Keepsake scroll - deprivatized
      await dialog.getByRole('button', { name: /精装回忆画卷/ }).first().tap();
      await dialog.getByRole('button', { name: /去私密|留白分享/ }).first().tap();
      const scrollDeprivImgs = await assertAllImagesLoaded(dialog, 'scroll-deprivatized');
      exports.push({
        ...(await exportAndVerifyPng(page, dialog, 'scroll-deprivatized')),
        imgCount: scrollDeprivImgs.length,
      });

      // (c) Keepsake scroll - private
      await dialog.getByRole('button', { name: /含文字私藏版|私藏版/ }).first().tap();
      const scrollPrivImgs = await assertAllImagesLoaded(dialog, 'scroll-private');
      await page.waitForTimeout(300);
      if (outputDir) {
        await page.screenshot({ path: resolve(outputDir, 'webkit-390-scroll-private.png') });
      }
      exports.push({
        ...(await exportAndVerifyPng(page, dialog, 'scroll-private')),
        imgCount: scrollPrivImgs.length,
      });

      // (d) Postcards x 3 + Swatch 9:16 Story poster
      await dialog.getByRole('button', { name: /明信片/ }).first().tap();
      for (const [label, suffix] of [
        [/复古.*窗景/, 'postcard-attic'],
        [/手账拼贴/, 'postcard-journal'],
        [/极简色卡/, 'postcard-swatch'],
      ]) {
        await dialog.getByRole('button', { name: label }).first().tap();
        const imgs = await assertAllImagesLoaded(dialog, suffix);
        exports.push({ ...(await exportAndVerifyPng(page, dialog, suffix)), imgCount: imgs.length });
      }
      await dialog.getByRole('button', { name: /9:16 竖屏海报/ }).first().tap();
      const swatchStoryImgs = await assertAllImagesLoaded(dialog, 'postcard-swatch-story');
      exports.push({
        ...(await exportAndVerifyPng(page, dialog, 'postcard-swatch-story')),
        imgCount: swatchStoryImgs.length,
      });

      assert.equal(new Set(exports.map((e) => e.bytes)).size, exports.length, 'Expected distinct PNG outputs for all 8 surfaces');
      assert.deepEqual(pageErrors, [], `Unexpected page errors: ${pageErrors.join('; ')}`);
      return { exports };
    } finally {
      await context.close();
    }
  });

  // 2. WebKit 360x800 & 390x844: 0px overflow, ShareCardExporter non-wrapping controls, all 5 payment entries >=44px
  for (const [width, height] of [
    [360, 800],
    [390, 844],
  ]) {
    await runScenario(`webkit-mobile-layout-touch-${width}x${height}`, async () => {
      const { context, page, pageErrors } = await createMobileWebKitContext(browser, {
        width,
        height,
        seed: buildSeed({ unlockedScroll: false, unlockedGreenhouse: false }),
      });
      try {
        await page.goto(base.href, { waitUntil: 'networkidle' });
        const overflowChecks = {};
        const touchTargets = [];

        overflowChecks.attic = await assertNoHorizontalOverflow(page, `attic-${width}`);

        // Payment Entry 1: Top bar keepsake/rights button
        touchTargets.push(
          await assertMinTouchTarget(
            page.locator('header').getByRole('button', { name: /画卷|权益|¥9\.9/ }).first(),
            `entry1-topbar-${width}`,
          ),
        );

        // Payment Entry 2: Scene switcher Greenhouse tab
        const ghTab = page.getByRole('tab', { name: /温室/ });
        touchTargets.push(await assertMinTouchTarget(ghTab, `entry2-greenhouse-tab-${width}`));

        // Enter greenhouse preview -> check Payment Entry 3: preview dock CTAs
        await ghTab.tap();
        overflowChecks.greenhousePreview = await assertNoHorizontalOverflow(
          page,
          `greenhouse-preview-${width}`,
        );
        touchTargets.push(
          await assertMinTouchTarget(
            page.getByRole('button', { name: /解锁温室|¥9\.90/ }).first(),
            `entry3-gh-dock-primary-${width}`,
          ),
        );
        touchTargets.push(
          await assertMinTouchTarget(
            page.getByRole('button', { name: /返回继续记录/ }).first(),
            `entry3-gh-dock-secondary-${width}`,
          ),
        );
        if (outputDir && width === 390) {
          await page.screenshot({ path: resolve(outputDir, 'webkit-390-greenhouse-preview.png') });
        }

        // Open ScenePaywallModal from preview dock and check overflow
        await page.getByRole('button', { name: /解锁温室|¥9\.90/ }).first().tap();
        const scenePaywall = page.getByRole('dialog');
        await scenePaywall.waitFor({ state: 'visible' });
        overflowChecks.scenePaywall = await assertNoHorizontalOverflow(page, `scene-paywall-${width}`);
        await scenePaywall.getByRole('button', { name: /关闭/ }).first().tap();
        await page.getByRole('button', { name: /返回继续记录/ }).first().tap();

        // Payment Entry 4: KeepsakeAlbum unlock CTA + ShareCardExporter tab/switcher wrapping
        await page.getByRole('button', { name: /纪念册/ }).first().tap();
        const albumDialog = page.getByRole('dialog', { name: /蜕皮纪念册/ });
        await albumDialog.waitFor({ state: 'visible' });
        await page.waitForTimeout(320);
        overflowChecks.album = await assertNoHorizontalOverflow(page, `album-${width}`);
        touchTargets.push(
          await assertMinTouchTarget(
            albumDialog.getByRole('button', { name: /¥9\.9.*解锁|解锁/ }).first(),
            `entry4-album-unlock-${width}`,
          ),
        );

        // Open ShareCardExporter from Album -> verify non-wrapping top tabs & sub-switchers
        await albumDialog.getByRole('button', { name: /免费轻分享卡/ }).first().tap();
        const exporter = page.getByRole('dialog', { name: /分享卡与精装回忆画卷导出/ });
        await exporter.waitFor({ state: 'visible' });
        overflowChecks.exporter = await assertNoHorizontalOverflow(page, `exporter-${width}`);

        const topTabs = exporter.locator('button').filter({
          hasText: /免费轻分享卡|精装回忆画卷|明信片/,
        });
        const topTabMetrics = await assertSingleLineButtons(topTabs, `exporter-tabs-${width}`, {
          checkSameRow: true,
        });
        const ratioSwitchers = exporter.locator('button').filter({
          hasText: /3:4 标本画幅|9:16 竖屏海报/,
        });
        const ratioMetrics = await assertSingleLineButtons(
          ratioSwitchers,
          `exporter-ratio-switchers-${width}`,
          { checkSameRow: true },
        );

        await exporter.getByRole('button', { name: /精装回忆画卷/ }).first().tap();
        await exporter.locator('[data-locked-veil="scroll"]').waitFor({ state: 'visible' });
        const scrollSwitchers = exporter.locator('button').filter({
          hasText: /去私密|留白分享|私藏版/,
        });
        const scrollMetrics = await assertSingleLineButtons(
          scrollSwitchers,
          `exporter-scroll-switchers-${width}`,
        );

        await exporter.getByRole('button', { name: /明信片/ }).first().tap();
        await exporter.locator('[data-locked-veil="postcard"]').waitFor({ state: 'visible' });
        const postcardSwitchers = exporter.locator('button').filter({
          hasText: /复古|手账|色卡/,
        });
        const postcardMetrics = await assertSingleLineButtons(
          postcardSwitchers,
          `exporter-postcard-switchers-${width}`,
        );

        await exporter.getByRole('button', { name: /关闭/ }).first().tap();
        await albumDialog.getByRole('button', { name: /关闭/ }).first().tap();

        // Payment Entry 5: YardShopModal greenhouse exclusive shelf unlock button
        await page.getByRole('tab', { name: '小院' }).tap();
        await page.getByRole('button', { name: /打开山丘小铺/ }).tap();
        const shopDialog = page.getByRole('dialog', { name: /山丘小铺/ });
        await shopDialog.waitFor({ state: 'visible' });
        await page.waitForTimeout(320);
        overflowChecks.shop = await assertNoHorizontalOverflow(page, `shop-${width}`);
        touchTargets.push(
          await assertMinTouchTarget(
            shopDialog.getByRole('button', { name: /了解解锁|解锁温室|¥9\.90/ }).first(),
            `entry5-shop-gh-shelf-${width}`,
          ),
        );

        assert.deepEqual(pageErrors, [], `Unexpected page errors: ${pageErrors.join('; ')}`);
        return { overflowChecks, touchTargets, topTabMetrics, ratioMetrics, scrollMetrics, postcardMetrics };
      } finally {
        await context.close();
      }
    });
  }

  // 3. Payment recovery: offline health retry, pendingOrder save + demo isolation, /payment/result recovery, WAIT_BUYER_PAY short-poll
  await runScenario('webkit-payment-recovery-390', async () => {
    let healthOnline = false;
    let waitPollCalls = 0;
    const createdTradeNo = 'SS20260001';
    const manualTradeNo = 'SS20260002';
    const waitTradeNo = 'SS20260003';
    const seed = buildSeed({ unlockedScroll: false, unlockedGreenhouse: false });
    const targetStageId = seed.stages[0].id;

    const { context, page, pageErrors } = await createMobileWebKitContext(browser, {
      width: 390,
      height: 844,
      seed,
      routeApi: async (route, url) => {
        if (url.pathname === '/api/health') {
          if (!healthOnline) return route.fulfill({ status: 503, json: { error: 'offline' } });
          return route.fulfill({
            json: { ok: true, aiMode: 'fallback', payMode: 'sandbox', orderStoreMode: 'file' },
          });
        }
        if (url.pathname === '/api/pay/create') {
          return route.fulfill({
            json: {
              outTradeNo: createdTradeNo,
              formHtml:
                '<form id="mock-alipay-form" method="POST" action="/mock-alipay"><input type="hidden" name="out_trade_no" value="' +
                createdTradeNo +
                '"/></form>',
            },
          });
        }
        if (url.pathname === `/api/pay/query/${createdTradeNo}`) {
          return route.fulfill({
            json: {
              order: {
                outTradeNo: createdTradeNo,
                status: 'CREATED',
                totalAmount: '9.90',
                sku: 'stage_keepsake_scroll',
                stageId: targetStageId,
              },
              tradeStatus: 'WAIT_BUYER_PAY',
              unlocked: false,
            },
          });
        }
        if (url.pathname === `/api/pay/query/${manualTradeNo}`) {
          return route.fulfill({
            json: {
              order: {
                outTradeNo: manualTradeNo,
                status: 'PAID',
                totalAmount: '9.90',
                sku: 'stage_keepsake_scroll',
                stageId: targetStageId,
              },
              tradeStatus: 'TRADE_SUCCESS',
              unlocked: true,
            },
          });
        }
        if (url.pathname === `/api/pay/query/${waitTradeNo}`) {
          waitPollCalls += 1;
          const paid = waitPollCalls >= 2;
          return route.fulfill({
            json: {
              order: {
                outTradeNo: waitTradeNo,
                status: paid ? 'PAID' : 'CREATED',
                totalAmount: '9.90',
                sku: 'stage_keepsake_scroll',
                stageId: targetStageId,
              },
              tradeStatus: paid ? 'TRADE_SUCCESS' : 'WAIT_BUYER_PAY',
              unlocked: paid,
            },
          });
        }
        return false;
      },
    });

    // Intercept HTMLFormElement.prototype.submit so checkout does not navigate away from localhost.
    await context.addInitScript(() => {
      window.__submittedForms = 0;
      HTMLFormElement.prototype.submit = function () {
        window.__submittedForms += 1;
      };
    });

    try {
      await page.goto(base.href, { waitUntil: 'networkidle' });

      // (a) Offline /api/health recovery on manual retry inside PaywallModal
      await page.locator('header').getByRole('button', { name: /画卷|权益|¥9\.9/ }).first().tap();
      const paywall = page.getByRole('dialog', { name: /商品与支付宝收款页|精装回忆画卷/ });
      await paywall.waitFor({ state: 'visible' });

      const retryHealthBtn = paywall.getByRole('button', { name: /重新检测|重试|刷新状态/ }).first();
      await assertMinTouchTarget(retryHealthBtn, 'paywall-health-retry');

      healthOnline = true;
      await retryHealthBtn.tap();

      const payBtn = paywall.getByRole('button', { name: /支付宝支付/ }).first();
      await page.waitForFunction(
        (el) => !el.disabled,
        await payBtn.elementHandle(),
        { timeout: 8000 },
      );

      // (b) pendingOrder saved before form.submit()
      await payBtn.tap();
      await page.waitForFunction(() => window.__submittedForms >= 1, undefined, { timeout: 5000 });
      const storedPending = await page.evaluate(
        (k) => JSON.parse(localStorage.getItem(k) || 'null'),
        PENDING_ORDER_KEY,
      );
      assert(storedPending, 'Expected pendingOrder saved in localStorage before redirect');
      assert.equal(storedPending.outTradeNo, createdTradeNo);
      assert.equal(storedPending.sku, 'stage_keepsake_scroll');
      assert.equal(storedPending.stageId, targetStageId);

      // Simulate iOS Safari bfcache return -> submitting resets & pending banner visible
      await page.evaluate(() => {
        window.dispatchEvent(new PageTransitionEvent('pageshow', { persisted: true }));
      });
      await paywall.getByText(/待确认订单|核验/).first().waitFor({ state: 'visible', timeout: 8000 });

      // Close paywall and verify demo mode isolation does not mutate or delete personal pendingOrder
      await paywall.getByRole('button', { name: /关闭/ }).first().tap();
      await page.getByRole('button', { name: '体验工具' }).tap();
      await page.getByRole('menuitem', { name: /载入 7 天合成体验包/ }).tap();
      await page.getByText('【合成示例】').first().waitFor({ state: 'visible', timeout: 6000 });
      const pendingDuringDemo = await page.evaluate(
        (k) => JSON.parse(localStorage.getItem(k) || 'null'),
        PENDING_ORDER_KEY,
      );
      assert.equal(
        pendingDuringDemo?.outTradeNo,
        createdTradeNo,
        'Demo mode must never erase personal pendingOrder',
      );
      await page.getByRole('button', { name: '退出体验' }).tap();

      // (c) /payment/result without query params surfaces pendingOrder + manual order-no lookup form
      await page.goto(new URL('/payment/result', base).href, { waitUntil: 'networkidle' });
      await assertNoHorizontalOverflow(page, 'payment-result-no-params');
      await page.getByText(createdTradeNo).first().waitFor({ state: 'visible', timeout: 8000 });
      await page.getByRole('button', { name: /核验本机最近订单|核验/ }).first().waitFor({
        state: 'visible',
        timeout: 8000,
      });

      const orderInput = page.locator('input[type="text"], input:not([type])').first();
      await orderInput.waitFor({ state: 'visible', timeout: 8000 });
      await orderInput.fill(manualTradeNo);
      await page.getByRole('button', { name: /查询订单|核验订单|查询/ }).last().tap();
      await page.getByText('已核验付款成功').first().waitFor({ state: 'visible', timeout: 8000 });
      const worldAfterManual = await page.evaluate(
        (k) => JSON.parse(localStorage.getItem(k)),
        WORLD_KEY,
      );
      assert.equal(worldAfterManual.stages[0].premiumScrollUnlocked, true);
      assert.equal(worldAfterManual.stages[0].unlockedOrderNo, manualTradeNo);

      // (d) WAIT_BUYER_PAY automatic short-poll triggers and resolves to TRADE_SUCCESS without manual click
      // Reset stage lock so we verify unlock cleanly on waitTradeNo
      await page.evaluate(
        ({ key, stageId }) => {
          const w = JSON.parse(localStorage.getItem(key));
          const st = w.stages.find((s) => s.id === stageId);
          if (st) {
            st.premiumScrollUnlocked = false;
            delete st.unlockedOrderNo;
          }
          localStorage.setItem(key, JSON.stringify(w));
        },
        { key: WORLD_KEY, stageId: targetStageId },
      );

      await page.goto(new URL(`/payment/result?out_trade_no=${waitTradeNo}`, base).href, {
        waitUntil: 'networkidle',
      });
      await page.getByText('已核验付款成功').first().waitFor({ state: 'visible', timeout: 10000 });
      assert(
        waitPollCalls >= 2,
        `Expected WAIT_BUYER_PAY auto short-poll to fire >= 2 queries, got ${waitPollCalls}`,
      );
      const worldAfterPoll = await page.evaluate(
        (k) => JSON.parse(localStorage.getItem(k)),
        WORLD_KEY,
      );
      assert.equal(worldAfterPoll.stages[0].premiumScrollUnlocked, true);
      assert.equal(worldAfterPoll.stages[0].unlockedOrderNo, waitTradeNo);

      assert.deepEqual(pageErrors, [], `Unexpected page errors: ${pageErrors.join('; ')}`);
      return {
        healthRecovered: true,
        pendingOrderSaved: storedPending.outTradeNo,
        demoIsolated: true,
        manualLookupUnlocked: manualTradeNo,
        waitPollCalls,
      };
    } finally {
      await context.close();
    }
  });
} finally {
  await browser.close();
  if (outputDir) {
    await writeFile(
      resolve(outputDir, 'webkit-export-results.json'),
      JSON.stringify(summary, null, 2),
    );
  }
  console.log(JSON.stringify(summary, null, 2));
}

if (summary.scenarios.some((s) => !s.passed)) {
  process.exitCode = 1;
}
