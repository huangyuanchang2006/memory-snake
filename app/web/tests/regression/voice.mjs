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
const browser = await chromium.launch({ channel: 'chrome' });
const results = [];

function deferred() {
  let resolve;
  const promise = new Promise(done => { resolve = done; });
  return { resolve, promise };
}

async function scenario(name, options, run) {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, serviceWorkers: 'block' });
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
      const rawText = await gate.promise;
      // Genuine fetch abort may have discarded the underlying request, even with a response ready.
      return route.fulfill({ json: { rawText } }).catch(() => {});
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
    window.SpeechRecognition = window.webkitSpeechRecognition = FakeSpeechRecognition;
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
  const finish = () => page.getByRole('button', { name: '说完发送', exact: true }).click();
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
  const screenshot = async file => { if (output) await page.screenshot({ path: resolve(output, file) }); };
  try {
    await page.goto(base.href);
    const engine = page.getByRole('button', { name: /体验工具/ });
    await engine.click();
    await page.getByText(options.aiMode === 'siliconflow' ? /云端模型 · 不可用时回退/ : /规则回应 · 浏览器语音/).waitFor({ state: 'visible' });
    await engine.click();
    await run({ page, context, start, write, finish, cancel, text, find, count, state, waitUpload, release, assertEmpty, assertSaved, screenshot });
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
  await scenario('cancel-transcribing-to-write', { aiMode: 'siliconflow', ignoreTranscriptionAbort: true }, async ({ page, start, write, finish, text, find, state, waitUpload, release, assertEmpty, assertSaved, screenshot }) => {
    await start();
    await text('正在录音（云端转写）');
    await finish();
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
  await scenario('old-cloud-result-new-session', { aiMode: 'siliconflow', ignoreTranscriptionAbort: true }, async ({ start, finish, cancel, text, state, waitUpload, release, assertEmpty, assertSaved }) => {
    await start();
    await text('正在录音（云端转写）');
    await finish();
    await waitUpload(0);
    await cancel();
    await start();
    await text('正在录音（云端转写）');
    await finish();
    await waitUpload(1);
    await release(0, '旧请求迟到');
    await text('正在轻声转写…');
    assert.equal((await state()).transcriptions[0].aborted, true);
    await assertEmpty();
    await release(1, '当前的语音记录');
    await assertSaved('voice', '当前的语音记录');
    assert.deepEqual((await state()).streams, ['ended', 'ended']);
  });
  await scenario('permission-race', { aiMode: 'siliconflow', deferPermission: true }, async ({ page, start, finish, cancel, text, count, state, release, assertEmpty, assertSaved }) => {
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
    await finish();
    await release(0, '新权限对应的语音');
    await assertSaved('voice', '新权限对应的语音');
    assert.deepEqual((await state()).streams, ['ended', 'ended']);
  });
  await scenario('browser-auto-restart-retains-speech', { aiMode: 'fallback' }, async ({ page, start, finish, text, count, assertEmpty, assertSaved, screenshot }) => {
    await start();
    await text('正在聆听（实时字幕）');
    await count('recognizers', 1);
    await page.evaluate(() => { window.__voiceTest.recognizers[0].emit('语音甲'); window.__voiceTest.recognizers[0].end(); });
    await text('语音甲');
    await count('recognizers', 2);
    await page.evaluate(() => {
      window.__voiceTest.recognizers[0].dispatchRememberedResult('过期字幕');
      window.__voiceTest.recognizers[1].emit('语音乙', false);
    });
    await text('语音甲语音乙');
    await page.evaluate(() => window.__voiceTest.recognizers[1].emit('语音乙'));
    await text('语音甲语音乙');
    await assertEmpty();
    await screenshot('voice-browser-restart.png');
    await finish();
    await assertSaved('voice', '语音甲语音乙');
  });
  await scenario('cloud-happy-path', { aiMode: 'siliconflow' }, async ({ start, finish, text, state, release, assertSaved }) => {
    await start();
    await text('正在录音（云端转写）');
    await finish();
    await release(0, '  有效语音样例  ');
    await assertSaved('voice', '有效语音样例');
    assert.deepEqual((await state()).streams, ['ended']);
  });
  await scenario('cloud-abort-in-flight', { aiMode: 'siliconflow' }, async ({ start, finish, cancel, text, find, state, waitUpload, release, assertEmpty }) => {
    await start();
    await text('正在录音（云端转写）');
    await finish();
    await waitUpload(0);
    await cancel();
    await find('正在轻声转写…').waitFor({ state: 'hidden' });
    await release(0, '退出后迟到的语音');
    assert.equal((await state()).transcriptions[0].aborted, true);
    await assertEmpty();
  });
  await scenario('clear-records-in-another-tab', { aiMode: 'siliconflow', ignoreTranscriptionAbort: true, withEntry: true }, async ({ page, context, start, finish, text, find, waitUpload, release, assertEmpty }) => {
    const otherTab = await context.newPage();
    await otherTab.goto(base.href);
    await start();
    await text('正在录音（云端转写）');
    await finish();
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
