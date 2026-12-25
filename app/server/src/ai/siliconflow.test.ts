import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import test from 'node:test';
import { cleanOrdinaryReply, ordinaryResponse } from './ordinary.js';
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
    assert.equal(result.reply, text.includes('疲惫') ? '一起歇会儿吧。' : '');
    assert.equal(buildFallbackResponse(text, true).reply, '');
  }
});

test('ordinary rules use a detail when available and leave ambiguous notes to the animation', () => {
  for (const [text, fruitType, word] of [
    ['今天有点累。', 'evening_wind', '歇'],
    ['终于交完了报告。', 'happy_apple', '忙完'],
    ['好好吃的蛋糕！', 'happy_apple', '甜'],
    ['今天很开心，晒了太阳。', 'happy_apple', '太阳'],
    ['微凉的晚风。', 'calm_dew', '晚风'],
    ['发呆。', 'calm_dew', '发会儿呆'],
  ]) {
    const result = buildFallbackResponse(text);
    assert.equal(result.fruitType, fruitType);
    assert.ok(result.reply.includes(word), text);
    assert.equal(cleanOrdinaryReply(result.reply), result.reply);
    assert.deepEqual(ordinaryResponse(text, true), { fruitType, reply: '' });
  }
  assert.deepEqual(ordinaryResponse('事情太多'), { fruitType: 'amber_pinecone', reply: '' });
  assert.deepEqual(ordinaryResponse('晒了太阳'), { fruitType: 'calm_dew', reply: '' });
  assert.equal(ordinaryResponse('没有吃到好吃的蛋糕。').reply, '');
  assert.equal(ordinaryResponse('难过的时候总想吃好吃的蛋糕。').reply, '');
});

test('ordinary replies drop stage directions and stock reassurance without changing the note or fruit', () => {
  const note = { cleanedText: '刚才我稳稳地接住了球。', fruitType: 'happy_apple' };
  for (const reply of [
    '小蛇静静地听着你。', '梅子轻轻地点了点头。', '（歪了歪脑袋）', '*尾巴轻摆*', '我靠近了你。',
    '我稳稳地接住了这句话。', '稳 稳 地 接 住 了 你。', '你的情绪被接住了。', '这份开心被听见了。',
    '不是你太脆弱，而是你撑得太久。', '不必解释，也不用证明什么。', '你已经做得很好了。',
    '「豆豆」安静地陪着你。', '我在这儿，陪你待一会儿。', '听起来，这一刻有些沉重。', '我在听。',
    '这片刻就这样轻轻地留在这里。', '这些纷乱的感受，我听见了。', '听见你话里那一点欢喜了。',
    '想说说为什么吗？', '接下来呢?', 'As an AI, I can listen.', '前一句。\n后一句。', '好'.repeat(41), '…', '',
  ]) {
    const result = parseModelJsonPayload(JSON.stringify({ ...note, reply }), note.cleanedText);
    assert.deepEqual(result, { ...note, reply: '' }, reply);
  }
  assert.equal(cleanOrdinaryReply('  好险，接住了最后一球！  '), '好险，接住了最后一球！');
});

test('parser accepts fenced JSON, preserves original text if needed and counts Unicode characters', () => {
  const raw = '```json\n' + JSON.stringify({ cleanedText: ' ', fruitType: 'calm_dew', reply: '好'.repeat(39) + '🍎' }) + '\n```';
  assert.deepEqual(parseModelJsonPayload(raw, ' 原文 '), {
    cleanedText: '原文',
    fruitType: 'calm_dew',
    reply: '好'.repeat(39) + '🍎',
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
  const payload = { cleanedText: '今天赶上了末班车。', fruitType: 'happy_apple', reply: '还好赶上了末班车！' };
  const fetchImpl = t.mock.fn<typeof fetch>(async () => Response.json({
    choices: [{ message: { content: JSON.stringify(payload) } }],
  }));
  const env = { ...mockEnv, AI_BASE_URL: 'https://example.invalid/v1/', AI_CHAT_MODEL: 'Qwen/Qwen3-32B' };
  const input = { text: '今天赶上了末班车', source: 'voice' } as const;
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
  assert.match(requestBody.messages[0].content, /没有合适的细节就返回空字符串/);
  assert.match(requestBody.messages[0].content, /禁止旁白/);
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
