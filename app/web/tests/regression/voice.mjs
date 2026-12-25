// Synthetic browser regression against an already running localhost server.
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
const stage = { id: 'voice-synthetic-stage', index: 1, startedAt: '2026-01-01T00:00:00.000Z', dominantFruit: 'calm_dew', premiumScrollUnlocked: false };
const seed = { onboardingDone: true, snakeName: '测试', currentScene: 'attic', unlockedScenes: [], silentMode: false, entries: [], stages: [stage], activeStageId: stage.id };
const cloud = { aiMode: 'siliconflow', noBrowserSpeech: true };
const browser = await chromium.launch({ channel: 'chrome' });
const results = [];

function deferred() {
  let resolve;
  const promise = new Promise(done => { resolve = done; });
  return { resolve, promise };
}

async function scenario(name, options, run) {
  const context = await browser.newContext({ viewport: options.viewport ?? { width: 390, height: 844 }, isMobile: true, hasTouch: true, serviceWorkers: 'block' });
  context.setDefaultTimeout(8000);
  const errors = [];
  const responses = [];
  const transcriptionRequests = [];
  const transcriptionGates = [];
  context.on('page', tab => tab.on('pageerror', e => errors.push(e.message)));
  const page = await context.newPage();
  await context.route('**/*', async route => {
    const url = new URL(route.request().url());
    if (url.origin !== base.origin) return route.abort();
    if (!url.pathname.startsWith('/api/')) return route.continue();
    if (url.pathname === '/api/health') {
      return route.fulfill({ json: { ok: true, aiMode: options.aiMode, payMode: 'unconfigured' } });
    }
    if (url.pathname === '/api/transcribe') {
      const gate = deferred();
      transcriptionGates.push(gate);
      const request = route.request();
      transcriptionRequests.push({ method: request.method(), type: request.headers()['content-type'], size: request.postDataBuffer()?.length });
      const outcome = await gate.promise;
      // Genuine fetch abort may have discarded the underlying request, even with a response ready.
      if (typeof outcome === 'object' && outcome !== null) {
        return route.fulfill({ status: outcome.status, json: outcome.body }).catch(() => {});
      }
      return route.fulfill({ json: { rawText: outcome } }).catch(() => {});
    }
    if (url.pathname === '/api/respond') {
      const body = route.request().postDataJSON();
      responses.push(body);
      return route.fulfill({ json: { isCrisis: false, cleanedText: body.text + '。', fruitType: 'calm_dew', reply: '合成测试回应。', mode: options.aiMode } });
    }
    errors.push(`Unexpected API path ${url.pathname}`);
    return route.fulfill({ status: 500, json: { message: 'Unexpected synthetic API path' } });
  });

  await context.addInitScript(({ key, seed, options, origin }) => {
    if (window.location.origin !== origin) return;
    if (localStorage.getItem(key) === null) {
      if (options.firstVisit) { seed.onboardingDone = false; seed.snakeName = ''; }
      if (options.withEntry) seed.entries.push({
        id: 'voice-synthetic-entry', source: 'text', rawText: '合成旧记录', cleanedText: '合成旧记录',
        fruitType: 'calm_dew', reply: '合成测试回应。', stageId: seed.activeStageId, createdAt: '2026-01-01T00:00:00.000Z',
      });
      localStorage.setItem(key, JSON.stringify(seed));
    }
    const harness = window.__voiceTest = {
      permissions: [], streams: [], recorders: [], recognizers: [], transcriptions: [],
    };
    Object.defineProperty(navigator.mediaDevices, 'getUserMedia', {
      value: constraints => new Promise((resolve, reject) => {
        if (constraints.audio !== true || constraints.video) throw new Error('Expected audio only');
        const permission = { resolve: () => {
          // A synthetic silent audio track in a native stream; no physical microphone or output.
          const audioContext = new AudioContext();
          const stream = audioContext.createMediaStreamDestination().stream;
          const track = stream.getAudioTracks()[0];
          const stop = track.stop.bind(track);
          track.stop = () => { stop(); void audioContext.close().catch(() => {}); };
          harness.streams.push(stream);
          resolve(stream);
        }, reject };
        harness.permissions.push(permission);
        if (!options.deferPermission) permission.resolve();
      }),
    });
    class FakeRecorder {
      static isTypeSupported(type) { return type === 'audio/webm;codecs=opus'; }
      constructor(stream, options) {
        if (stream.getAudioTracks().length !== 1 || stream.getVideoTracks().length !== 0) throw new Error('Synthetic recorder requires one audio track');
        this.stream = stream;
        this.mimeType = options?.mimeType || 'audio/webm';
        this.state = 'inactive';
        harness.recorders.push(this);
      }
      start() { this.state = 'recording'; }
      stop() {
        this.state = 'inactive';
        const ondata = this.ondataavailable;
        const onstop = this.onstop;
        queueMicrotask(() => {
          ondata?.({ data: new Blob([new Uint8Array(512)], { type: this.mimeType }) });
          onstop?.();
        });
      }
    }
    window.MediaRecorder = FakeRecorder;
    class FakeSpeechRecognition {
      start() {
        this.started = true;
        // Model browser events which have already been queued before an old recognizer is detached.
        this.dispatchRememberedResult = text => this.initialResult({ resultIndex: 0, results: [{ isFinal: true, 0: { transcript: text } }] });
        this.initialResult = this.onresult;
        harness.recognizers.push(this);
      }
      stop() { this.stopped = true; }
      abort() { this.stopped = true; }
      emit(text, isFinal = true) { this.onresult?.({ resultIndex: 0, results: [{ isFinal, 0: { transcript: text } }] }); }
      end() { this.onend?.(); }
    }
    // Explicitly simulate a browser without either interface to exercise the cloud fallback.
    window.SpeechRecognition = window.webkitSpeechRecognition = options.noBrowserSpeech ? undefined : FakeSpeechRecognition;
    const originalFetch = window.fetch.bind(window);
    window.fetch = (resource, init) => {
      if (resource !== '/api/transcribe') return originalFetch(resource, init);
      const request = { aborted: false, settled: false };
      harness.transcriptions.push(request);
      init?.signal?.addEventListener('abort', () => { request.aborted = true; });
      // Selected tests model a response arriving even after abort, to exercise the stale-result guard.
      const promise = originalFetch(resource, options.ignoreTranscriptionAbort ? { ...init, signal: undefined } : init);
      return promise.finally(() => { request.settled = true; });
    };
  }, { key, seed, options, origin: base.origin });

  const saved = () => page.evaluate(k => JSON.parse(localStorage.getItem(k)).entries.map(e => ({ source: e.source, rawText: e.rawText, cleanedText: e.cleanedText })), key);
  const start = () => page.getByRole('button', { name: '点一下说一句', exact: true }).click();
  const write = () => page.getByRole('button', { name: '文字 写一句' }).click();
  const pause = () => page.getByRole('button', { name: '暂停语音', exact: true }).click();
  const resume = () => page.getByRole('button', { name: '继续说', exact: true }).click();
  const composer = page.locator('#thoughtComposer');
  const send = page.getByRole('button', { name: '送给小蛇', exact: true });
  const draft = async (expected, editable = false) => {
    await composer.waitFor({ state: 'visible' });
    await page.waitForFunction(({ expected, editable }) => {
      const area = document.querySelector('#thoughtComposer');
      return area?.value === expected && (!editable || (!area.readOnly && !area.disabled));
    }, { expected, editable });
    assert.equal(await composer.inputValue(), expected);
    if (editable) assert(await composer.isEditable());
  };
  const emit = (index, value, final = true) => page.evaluate(({ index, value, final }) =>
    window.__voiceTest.recognizers[index].emit(value, final), { index, value, final });
  const cancel = () => page.getByRole('button', { name: '取消', exact: true }).click();
  const text = value => page.getByText(value, { exact: true }).waitFor({ state: 'visible' });
  const find = value => page.getByText(value, { exact: true });
  const count = (expression, number) => page.waitForFunction(({ expression, number }) => window.__voiceTest[expression].length === number, { expression, number });
  const state = () => page.evaluate(() => ({
    transcriptions: window.__voiceTest.transcriptions,
    streams: window.__voiceTest.streams.map(s => s.getAudioTracks()[0].readyState),
    recorders: window.__voiceTest.recorders.map(r => r.state),
  }));
  const waitResponse = index => page.waitForFunction(i => window.__voiceTest.transcriptions[i]?.settled, index);
  const waitUpload = async index => {
    const deadline = Date.now() + 5000;
    while (!transcriptionGates[index] && Date.now() < deadline) await new Promise(done => setTimeout(done, 20));
    assert(transcriptionGates[index], `Missing outbound transcription ${index + 1}`);
    const request = transcriptionRequests[index];
    assert.equal(request.method, 'POST');
    assert.match(request.type, /^multipart\/form-data; boundary=/);
    assert(request.size > 512, 'Expected a multipart upload with synthetic audio bytes');
  };
  const release = async (index, rawText) => {
    await waitUpload(index);
    transcriptionGates[index].resolve(rawText);
    await waitResponse(index);
  };
  const checkpoints = [];
  const assertEmpty = async () => {
    const rows = await saved();
    assert.deepEqual(responses, []);
    assert.deepEqual(rows, []);
    checkpoints.push({ responseRequests: responses.length, entries: rows.length });
  };
  const assertSaved = async (source, rawText) => {
    await page.waitForFunction(k => JSON.parse(localStorage.getItem(k)).entries.length === 1, key);
    assert.deepEqual(await saved(), [{ source, rawText, cleanedText: rawText + '。' }]);
    assert.deepEqual(responses.map(({ source, text }) => ({ source, text })), [{ source, text: rawText }]);
  };
  const sendVoice = async value => {
    await draft(value, true);
    await assertEmpty();
    await send.click();
    await assertSaved('voice', value);
  };
  const screenshot = async file => { if (output) await page.screenshot({ path: resolve(output, file) }); };
  try {
    await page.goto(base.href);
    if (!options.firstVisit) {
      const engine = page.getByRole('button', { name: /体验工具/ });
      await engine.click();
      await page.getByText(options.aiMode === 'siliconflow' ? /云端模型 · 不可用时回退/ : /规则回应 · 浏览器语音/).waitFor({ state: 'visible' });
      await engine.click();
    }
    await run({ page, context, start, write, pause, resume, cancel, composer, send, draft, emit,
      text, find, count, state, waitUpload, release, assertEmpty, assertSaved, sendVoice, screenshot });
    assert.deepEqual(errors, []);
    results.push({ name, passed: true, checkpoints, finalSubmissions: responses.map(r => r.source) });
  } catch (e) {
    results.push({ name, passed: false, error: String(e) });
    if (output) await page.screenshot({ path: resolve(output, `${name}-failure.png`) }).catch(() => {});
  } finally {
    for (const gate of transcriptionGates) gate.resolve('测试结束');
    await context.close();
  }
}

try {
  await scenario('cancel-transcribing-to-write', { ...cloud, ignoreTranscriptionAbort: true }, async ({ page, start, write, pause, text, find, state, waitUpload, release, assertEmpty, assertSaved, screenshot }) => {
    await start();
    await text('正在录音（云端转写）');
    await pause();
    await text('正在轻声转写…');
    await waitUpload(0);
    await write();
    const composer = page.getByRole('textbox', { name: '对小蛇说一句' });
    await composer.fill('切换后的文字测试');
    await release(0, '已取消的语音');
    await find('正在轻声转写…').waitFor({ state: 'hidden' });
    assert.equal(await composer.inputValue(), '切换后的文字测试');
    assert.equal((await state()).transcriptions[0].aborted, true);
    await assertEmpty();
    await screenshot('voice-cancel-to-write.png');
    await page.getByRole('button', { name: '送给小蛇' }).click();
    await assertSaved('text', '切换后的文字测试');
  });
  await scenario('old-cloud-result-new-session', { ...cloud, ignoreTranscriptionAbort: true }, async ({ start, pause, cancel, text, state, waitUpload, release, assertEmpty, sendVoice }) => {
    await start();
    await text('正在录音（云端转写）');
    await pause();
    await waitUpload(0);
    await cancel();
    await start();
    await text('正在录音（云端转写）');
    await pause();
    await waitUpload(1);
    await release(0, '旧请求迟到');
    await text('正在轻声转写…');
    assert.equal((await state()).transcriptions[0].aborted, true);
    await assertEmpty();
    await release(1, '当前的语音记录');
    await sendVoice('当前的语音记录');
    assert.deepEqual((await state()).streams, ['ended', 'ended']);
  });
  await scenario('permission-race', { ...cloud, deferPermission: true }, async ({ page, start, pause, cancel, text, count, state, release, assertEmpty, sendVoice }) => {
    await start();
    await text('正在等待麦克风权限…');
    await count('permissions', 1);
    await cancel();
    await start();
    await count('permissions', 2);
    await page.evaluate(() => window.__voiceTest.permissions[1].resolve());
    await text('正在录音（云端转写）');
    await page.evaluate(() => window.__voiceTest.permissions[0].resolve());
    await page.waitForFunction(() => window.__voiceTest.streams[1]?.getTracks()[0].readyState === 'ended');
    assert.deepEqual((await state()).streams, ['live', 'ended']);
    assert.deepEqual((await state()).recorders, ['recording']);
    await assertEmpty();
    await pause();
    await release(0, '新权限对应的语音');
    await sendVoice('新权限对应的语音');
    assert.deepEqual((await state()).streams, ['ended', 'ended']);
  });
  await scenario('browser-auto-restart-retains-speech', { aiMode: 'fallback' }, async ({ page, start, pause, text, count, draft, assertEmpty, sendVoice, screenshot }) => {
    await start();
    await text('正在聆听（实时字幕）');
    await count('recognizers', 1);
    await page.evaluate(() => { window.__voiceTest.recognizers[0].emit('语音甲'); window.__voiceTest.recognizers[0].end(); });
    await draft('语音甲');
    await count('recognizers', 2);
    await page.evaluate(() => {
      window.__voiceTest.recognizers[0].dispatchRememberedResult('过期字幕');
      window.__voiceTest.recognizers[1].emit('语音乙', false);
    });
    await draft('语音甲语音乙');
    await page.evaluate(() => window.__voiceTest.recognizers[1].emit('语音乙'));
    await draft('语音甲语音乙');
    await assertEmpty();
    await screenshot('voice-browser-restart.png');
    await pause();
    await sendVoice('语音甲语音乙');
  });
  await scenario('live-edit-resume-once', { aiMode: 'fallback', viewport: { width: 360, height: 800 } }, async ({
    page, start, pause, resume, count, state, composer, send, draft, emit, assertEmpty, assertSaved, screenshot,
  }) => {
    await start();
    await count('recognizers', 1);
    assert.deepEqual((await state()).streams, []);
    assert(await page.evaluate(() => window.__voiceTest.recognizers[0].interimResults));
    await emit(0, '今天有', false);
    await draft('今天有');
    const originalArea = await composer.elementHandle();
    await emit(0, '今天有点类', false);
    await draft('今天有点类');
    await assertEmpty();
    await screenshot('voice-interim-360.png');
    // An interim-only result must survive pausing, with no recognizer still running.
    await pause();
    await draft('今天有点类', true);
    assert(await originalArea.evaluate(el => el === document.querySelector('#thoughtComposer')));
    assert(await page.evaluate(() => window.__voiceTest.recognizers[0].stopped));
    await composer.press('Enter');
    await assertEmpty();
    await composer.fill('今天有点累，');
    await page.evaluate(() => window.__voiceTest.recognizers[0].dispatchRememberedResult('旧识别'));
    await draft('今天有点累，', true);
    await screenshot('voice-paused-edit-360.png');
    await resume();
    await count('recognizers', 2);
    await emit(1, '想歇', false);
    await draft('今天有点累，想歇');
    await emit(1, '想歇一会儿');
    const final = '今天有点累，想歇一会儿';
    await draft(final);
    await pause();
    await draft(final, true);
    await assertEmpty();
    await screenshot('voice-ready-360.png');
    assert.deepEqual((await state()).transcriptions, []);
    await send.evaluate(el => { el.click(); el.click(); });
    await assertSaved('voice', final);
    await page.evaluate(() => window.__voiceTest.recognizers[1].dispatchRememberedResult('提交之后'));
    await page.getByRole('button', { name: '收起回应' }).waitFor();
    await assertSaved('voice', final);
  });
  await scenario('typed-prefix-cancel-resume', { aiMode: 'fallback' }, async ({
    page, start, write, pause, resume, cancel, composer, draft, emit, count, sendVoice, assertEmpty,
  }) => {
    await write();
    await composer.fill('下班了，');
    await start();
    await count('recognizers', 1);
    await emit(0, '想看星星');
    await draft('下班了，想看星星');
    await pause();
    await draft('下班了，想看星星', true);
    await composer.fill('下班了，想看月亮');
    await resume();
    await count('recognizers', 2);
    await emit(1, '这段不要', false);
    await draft('下班了，想看月亮这段不要');
    await cancel();
    await page.evaluate(() => window.__voiceTest.recognizers[1].dispatchRememberedResult('意外送达'));
    await draft('下班了，想看月亮', true);
    await assertEmpty();
    await sendVoice('下班了，想看月亮');
  });
  await scenario('browser-final-only-on-stop', { aiMode: 'fallback' }, async ({
    page, start, pause, count, text, emit, sendVoice, assertEmpty,
  }) => {
    await start();
    await count('recognizers', 1);
    await pause();
    await text('正在轻声转写…');
    assert(await page.evaluate(() => window.__voiceTest.recognizers[0].stopped));
    await assertEmpty();
    await emit(0, '停下来才有文字');
    await sendVoice('停下来才有文字');
  });
  await scenario('cloud-browser-fallback-switch', { aiMode: 'siliconflow' }, async ({
    page, start, pause, resume, count, text, emit, draft, composer, state, release, sendVoice, assertEmpty,
  }) => {
    await start();
    await text('正在录音（云端转写）');
    await count('recognizers', 0);
    await pause();
    await release(0, { status: 502, body: { error: 'ASR_FAILED', message: '语音转写暂时不可用，请改用文字输入。' } });
    await text('云端语音转写未能完成');
    await page.getByRole('button', { name: '改用浏览器语音识别', exact: true }).click();
    await text('正在聆听（实时字幕）');
    await count('recognizers', 1);
    await emit(0, '今天有点类', false);
    await page.evaluate(() => window.__voiceTest.recognizers[0].onerror({ error: 'network' }));
    await draft('今天有点类', true);
    await composer.fill('今天有点累，');
    await assertEmpty();
    await page.getByRole('button', { name: /改用云端录音/ }).click();
    await text('正在录音（云端转写）');
    await pause();
    await release(1, '想休息');
    await draft('今天有点累，想休息', true);
    await assertEmpty();
    await resume();
    await text('正在录音（云端转写）');
    await pause();
    await release(2, '一会儿');
    await sendVoice('今天有点累，想休息一会儿');
    await page.getByRole('button', { name: '收起回应' }).click();
    await start();
    await text('正在录音（云端转写）');
    await count('recognizers', 1);
    assert.equal((await state()).streams.length, 4);
  });
  await scenario('first-visit-text-to-voice', { aiMode: 'fallback', firstVisit: true }, async ({
    page, pause, composer, draft, count, emit, assertEmpty, sendVoice,
  }) => {
    await page.getByRole('textbox', { name: '给小蛇起名（可选）' }).fill('南瓜');
    await page.getByRole('button', { name: '叫这个名字' }).click();
    await page.getByRole('textbox', { name: '第一句话' }).fill('今天，');
    await page.getByRole('button', { name: '改用语音说一句' }).click();
    await count('recognizers', 1);
    await emit(0, '在阳台有风', false);
    await draft('今天，在阳台有风');
    await pause();
    await draft('今天，在阳台有风', true);
    await assertEmpty();
    await composer.fill('今天，阳台有风');
    await sendVoice('今天，阳台有风');
    assert.equal(await page.evaluate(k => JSON.parse(localStorage.getItem(k)).snakeName, key), '南瓜');
  });
  await scenario('cloud-edit-resume', cloud, async ({
    start, pause, resume, text, release, composer, draft, assertEmpty, sendVoice, state, screenshot,
  }) => {
    await start();
    await text('正在录音（云端转写）');
    await pause();
    await release(0, '昨天吃到了');
    await draft('昨天吃到了', true);
    await assertEmpty();
    await composer.fill('今天吃到了');
    await resume();
    await text('正在录音（云端转写）');
    await pause();
    await release(1, ' 一块蛋糕 ');
    await draft('今天吃到了一块蛋糕', true);
    await assertEmpty();
    assert.deepEqual((await state()).streams, ['ended', 'ended']);
    await screenshot('voice-cloud-review-390.png');
    await composer.fill('今天吃到了一块芝士蛋糕');
    await sendVoice('今天吃到了一块芝士蛋糕');
  });
  await scenario('cloud-happy-path', { aiMode: 'siliconflow' }, async ({ start, pause, count, text, state, release, sendVoice }) => {
    await start();
    await text('正在录音（云端转写）');
    await count('recognizers', 0);
    await pause();
    await release(0, '  有效语音样例  ');
    await sendVoice('有效语音样例');
    assert.deepEqual((await state()).streams, ['ended']);
  });
  await scenario('cloud-abort-in-flight', cloud, async ({ start, pause, cancel, text, find, state, waitUpload, release, assertEmpty }) => {
    await start();
    await text('正在录音（云端转写）');
    await pause();
    await waitUpload(0);
    await cancel();
    await find('正在轻声转写…').waitFor({ state: 'hidden' });
    await release(0, '退出后迟到的语音');
    assert.equal((await state()).transcriptions[0].aborted, true);
    await assertEmpty();
  });
  await scenario('clear-records-in-another-tab', { ...cloud, ignoreTranscriptionAbort: true, withEntry: true }, async ({ page, context, start, pause, text, find, waitUpload, release, assertEmpty }) => {
    const otherTab = await context.newPage();
    await otherTab.goto(base.href);
    await start();
    await text('正在录音（云端转写）');
    await pause();
    await waitUpload(0);
    await otherTab.getByRole('button', { name: /打开蜕皮纪念册/ }).click();
    await otherTab.getByRole('button', { name: '清空本机记录' }).click();
    await otherTab.getByRole('button', { name: '确认清空' }).click();
    await page.waitForFunction(({ key, id }) => JSON.parse(localStorage.getItem(key)).stages[0].id !== id, { key, id: stage.id });
    await release(0, '清空之前的语音');
    await find('正在轻声转写…').waitFor({ state: 'hidden' });
    await assertEmpty();
  });
} finally {
  await browser.close();
  if (output) await writeFile(resolve(output, 'voice-results.json'), JSON.stringify({ synthetic: true, results }, null, 2));
  console.log(JSON.stringify({ synthetic: true, results }, null, 2));
}
if (results.some(r => !r.passed)) process.exitCode = 1;
