// Run against the local Vite server with an output directory argument.
// Capture the actual composited viewport on the browser's clock, including motionless frames.
import { chromium } from 'playwright';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { resolve } from 'node:path';
import { mkdir, writeFile } from 'node:fs/promises';
import assert from 'node:assert/strict';

const [dir, ...names] = process.argv.slice(2);
const base = process.env.QUIET_URL ?? 'http://127.0.0.1:5196';
const size = { width: 390, height: 844 };
const browser = await chromium.launch({ channel: 'chrome' });
await mkdir(dir, { recursive: true });

async function capture(name) {
  const guided = name === 'guided';
  const box = name === 'box';
  const practice = name === 'practice' || guided || box;
  const prefix = guided || box ? name + '-' : '';
  const stills = prefix + 'minute';
  const page = await browser.newPage({ viewport: size, isMobile: true, hasTouch: true });
  // Insulate the take from edits in other modules triggering a Vite reload.
  await page.routeWebSocket('**/*', () => {});
  page.on('pageerror', e => console.error(e));
  await page.route('**/api/health', route => route.fulfill({ json: { ok: true, aiMode: 'fallback' } }));
  const click = label => page.getByRole('button', { name: label, exact: true }).click();
  if (practice) {
    await page.goto(base);
    await click('先逛逛');
    await click('打开极简呼吸与正念练习');
    await page.locator('dialog .quiet-scene').waitFor();
    if (guided) {
      await click('场景、声音与动态');
      await click('荷叶小舟');
      await click('收起选项');
      await click('放松呼吸 · 4-7-8');
    } else if (box) {
      await click('盒子呼吸 · 4-4-4-4');
      await page.locator('dialog .quiet-box canvas').waitFor();
    }
  } else {
    await page.goto(base + '/tests/breathwork/study.html?scene=' + name + '&at=0');
    await page.waitForFunction(() => window.draw);
  }
  await page.evaluate(() => Promise.all([...document.images].map(i => i.decode())));
  const link = await page.context().newCDPSession(page);
  const fps = 24;
  const movie = spawn('ffmpeg', ['-nostdin', '-v', 'error', '-f', 'image2pipe', '-framerate', String(fps),
    '-c:v', 'mjpeg', '-i', 'pipe:0', '-an', '-vf', 'scale=iw:ih:in_range=full:out_range=tv,format=yuv420p',
    '-c:v', 'libx264', '-threads', '2', '-preset', 'veryfast', '-crf', '15', '-movflags', '+faststart',
    '-y', resolve(dir, name + '.mp4')], { stdio: ['pipe', 'inherit', 'inherit'] });
  const finished = once(movie, 'exit');
  let frame, unique = 0, sent = 0;
  link.on('Page.screencastFrame', ({ data, sessionId }) => {
    void link.send('Page.screencastFrameAck', { sessionId }).catch(() => {});
    frame = Buffer.from(data, 'base64');
    unique++;
  });
  await link.send('Page.startScreencast', { format: 'jpeg', quality: 96, maxWidth: size.width, maxHeight: size.height });
  await page.waitForTimeout(380);
  assert(frame);
  if (practice) await mkdir(resolve(dir, stills), {recursive: true});
  const origin = performance.now();
  let checkpoint = 0;
  const tick = () => {
    const n = Math.round((performance.now() - origin) * fps / 1000);
    if (practice && n >= checkpoint * fps && checkpoint <= 63) {
      const file = 'at-' + checkpoint + '.jpg';
      void writeFile(resolve(dir, stills, file), frame);
      checkpoint += 1;
    }
    while (sent < n) {
      movie.stdin.write(frame);
      sent++;
    }
  };
  const timer = setInterval(tick, 1000 / fps);
  try {
    await page.waitForTimeout(1100);
    if (practice) {
      await click('1 分钟');
      const started = performance.now();
      await page.getByRole('button', { name: '把这次练习存入日记' }).waitFor({ timeout: 68000 });
      const duration = performance.now() - started;
      assert(duration > 59400 && duration < 62000);
      console.log('real practice ms', Math.round(duration));
      assert.equal(await page.evaluate(() => JSON.parse(localStorage.getItem('memory-snake-world-v1')).entries.length), 0);
      await page.screenshot({path:resolve(dir, prefix + 'end.png')});
    } else {
      await page.evaluate(() => {
        const start = performance.now();
        return new Promise(done => {
          function show(now) {
            const elapsed = Math.max(0, now - start);
            window.draw(Math.min(elapsed, 60000));
            if (elapsed >= 60000) done();
            else requestAnimationFrame(show);
          }
          requestAnimationFrame(show);
        });
      });
    }
    await page.waitForTimeout(2200);
  } finally {
    clearInterval(timer);
    tick();
    await link.send('Page.stopScreencast');
    movie.stdin.end();
    assert.equal((await finished)[0], 0);
    console.log(name, { frames: sent, seconds: sent / fps, received: unique });
    await page.close();
  }
}
try {
  await Promise.all(names.map(capture));
} finally {
  await browser.close();
}
