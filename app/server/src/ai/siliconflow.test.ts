import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import test from 'node:test';
import {
  buildFallbackResponse,
  generateCompanionResponse,
  parseModelJsonPayload,
  transcribeAudio,
} from './siliconflow.js';

const mockEnv = { AI_API_KEY: randomUUID() };
const voiceNote = { buffer: Buffer.from('mock audio'), originalname: 'note.webm', mimetype: 'audio/webm' };

test('fallback classifies Chinese and English notes and respects silent mode', () => {
  for (const [text, fruitType] of [
    ['今天很开心', 'happy_apple'], ['I am happy', 'happy_apple'],
    ['今天很平静', 'calm_dew'], ['I feel at ease', 'calm_dew'],
    ['我有点疲惫和委屈', 'evening_wind'], ['I am exhausted', 'evening_wind'],
    ['我很焦虑，思绪很乱', 'amber_pinecone'], ['I feel overwhelmed', 'amber_pinecone'],
    ['今天走到公交站', 'calm_dew'], ['The bus arrived', 'calm_dew'],
  ]) {
    const result = buildFallbackResponse(`  ${text}  `);
    assert.equal(result.fruitType, fruitType, text);
    assert.equal(result.mode, 'fallback');
    assert.equal(result.cleanedText, text);
    assert.ok(result.reply.length > 0 && Array.from(result.reply).length <= 40);
    assert.equal(buildFallbackResponse(text, true).reply, '');
  }
});

test('parser accepts fenced JSON, preserves original text if needed and limits reply length', () => {
  const raw = '```json\n' + JSON.stringify({ cleanedText: ' ', fruitType: 'calm_dew', reply: '好'.repeat(41) }) + '\n```';
  assert.deepEqual(parseModelJsonPayload(raw, ' 原文 '), {
    cleanedText: '原文',
    fruitType: 'calm_dew',
    reply: '好'.repeat(40),
  });
  assert.equal(parseModelJsonPayload(raw, '原文', true)?.reply, '');
  assert.equal(parseModelJsonPayload('{invalid', '原文'), null);
  assert.equal(parseModelJsonPayload('{"fruitType":"unknown"}', '原文'), null);
  assert.equal(parseModelJsonPayload('null', '原文'), null);
});

test('crisis guard runs before fetching even when a key is configured and silent mode is on', async (t) => {
  const fetchImpl = t.mock.fn<typeof fetch>(async () => { throw new Error('Unexpected cloud request'); });
  const result = await generateCompanionResponse({ text: ' 我想自杀 ', source: 'text', silentMode: true }, mockEnv, fetchImpl);
  assert.equal(fetchImpl.mock.callCount(), 0);
  assert.equal(result.mode, 'crisis_guard');
  assert.equal(result.isCrisis, true);
  assert.equal(result.cleanedText, '我想自杀');
  assert.equal(result.fruitType, 'evening_wind');
  assert.ok(result.reply && result.crisisResources?.length);
});

test('unconfigured chat falls back without a cloud request', async (t) => {
  const fetchImpl = t.mock.fn<typeof fetch>(async () => { throw new Error('Unexpected cloud request'); });
  const input = { text: 'I feel calm', source: 'text', silentMode: true } as const;
  assert.deepEqual(await generateCompanionResponse(input, {}, fetchImpl), buildFallbackResponse(input.text, true));
  assert.equal(fetchImpl.mock.callCount(), 0);
});

test('chat sends the JSON request and parses the mocked SiliconFlow response', async (t) => {
  const payload = { cleanedText: '今天很开心。', fruitType: 'happy_apple', reply: '这份开心被听见了。' };
  const fetchImpl = t.mock.fn<typeof fetch>(async () => Response.json({
    choices: [{ message: { content: JSON.stringify(payload) } }],
  }));
  const env = { ...mockEnv, AI_BASE_URL: 'https://example.invalid/v1/', AI_CHAT_MODEL: 'Qwen/Qwen3-32B' };
  const input = { text: '今天很开心', source: 'voice' } as const;
  assert.deepEqual(await generateCompanionResponse(input, env, fetchImpl), {
    ...payload,
    isCrisis: false,
    mode: 'siliconflow',
  });
  assert.equal(fetchImpl.mock.callCount(), 1);
  const [url, request] = fetchImpl.mock.calls[0].arguments;
  assert.equal(url, 'https://example.invalid/v1/chat/completions');
  assert.equal(request?.method, 'POST');
  assert.ok(new Headers(request?.headers).get('Authorization') === `Bearer ${mockEnv.AI_API_KEY}`);
  assert.ok(request?.signal instanceof AbortSignal);
  const requestBody = JSON.parse(String(request?.body));
  assert.deepEqual(requestBody.response_format, { type: 'json_object' });
  assert.equal(requestBody.model, env.AI_CHAT_MODEL);
  assert.equal(requestBody.enable_thinking, false);
  assert.equal(requestBody.temperature, 0.4);
  assert.equal(requestBody.max_tokens, 260);
  assert.deepEqual(JSON.parse(requestBody.messages[1].content), input);
});

test('chat falls back with a fixed warning after malformed JSON, HTTP errors, or timeout', async (t) => {
  const warn = t.mock.method(console, 'warn', () => {});
  const input = { text: '今天有些难过', source: 'text' } as const;
  const failures: Array<typeof fetch> = [
    async () => Response.json({ choices: [{ message: { content: '{malformed' } }] }),
    async () => new Response(null, { status: 503 }),
    async () => { throw new DOMException('Request expired', 'TimeoutError'); },
  ];
  for (const fetchImpl of failures) {
    assert.deepEqual(await generateCompanionResponse(input, mockEnv, fetchImpl), buildFallbackResponse(input.text));
  }
  assert.equal(warn.mock.callCount(), failures.length);
  for (const call of warn.mock.calls) {
    assert.deepEqual(call.arguments, ['[memory-snake/server] SiliconFlow chat unavailable or invalid; using fallback.']);
  }
});

test('transcription reports a typed error when unconfigured', async (t) => {
  const fetchImpl = t.mock.fn<typeof fetch>(async () => { throw new Error('Unexpected cloud request'); });
  await assert.rejects(transcribeAudio(voiceNote, {}, fetchImpl), { code: 'ASR_UNCONFIGURED' });
  assert.equal(fetchImpl.mock.callCount(), 0);
});

test('transcription uploads audio and trims the mocked text', async (t) => {
  const fetchImpl = t.mock.fn<typeof fetch>(async () => Response.json({ text: '  语音原文  ' }));
  assert.deepEqual(await transcribeAudio(voiceNote, mockEnv, fetchImpl), { rawText: '语音原文' });
  assert.equal(fetchImpl.mock.callCount(), 1);
  const [url, request] = fetchImpl.mock.calls[0].arguments;
  assert.equal(url, 'https://api.siliconflow.cn/v1/audio/transcriptions');
  assert.equal(request?.method, 'POST');
  assert.ok(new Headers(request?.headers).get('Authorization') === `Bearer ${mockEnv.AI_API_KEY}`);
  assert.ok(request?.signal instanceof AbortSignal);
  const form = request?.body;
  assert.ok(form instanceof FormData);
  assert.equal(form.get('model'), 'FunAudioLLM/SenseVoiceSmall');
  const file = form.get('file');
  assert.ok(file instanceof File);
  assert.equal(file.name, voiceNote.originalname);
  assert.equal(file.type, voiceNote.mimetype);
  assert.equal(await file.text(), voiceNote.buffer.toString());
});
