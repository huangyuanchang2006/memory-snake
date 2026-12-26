import { cleanOrdinaryReply, ordinaryResponse } from '../../../server/src/ai/ordinary';
import type { CrisisResource, DlcSceneId, HealthResponse, OrderRecord, RespondResponse } from '../types/domain';
import { isCompanionResponse } from './companionValidation';

const FREE_CRISIS_RESOURCES: CrisisResource[] = [
  { name: '全国统一心理援助热线', phone: '12356', hours: '24小时', note: '免费心理援助' },
  { name: '希望24热线', phone: '400-161-9995', hours: '24小时', note: '免费生命教育与危机干预热线' },
  { name: '北京心理危机研究与干预中心', phone: '010-82951332', hours: '24小时', note: '专业心理危机干预' },
  { name: '紧急医疗与报警求助', phone: '120 / 110', hours: '24小时', note: '如正处于即时人身危险，请立即拨打' },
];

const CHINESE_CRISIS_PATTERNS = [
  /自[杀殺殘残傷伤]|[轻輕]生|[寻尋]死|不想(?:再|[继繼][续續])?活|活不下去/,
  /[结結]束(?:我|自己|我的|自己的)?生命|跳[楼樓河]|割腕|去死吧|(?:想(?:要)?|我要)去死/,
  /(?:吃|吞)(?:了|下)?安眠[药藥]|吞(?:了|下)?[药藥]|告[别別]世界|[离離][开開][这這][个個]世界/,
];

const ENGLISH_CRISIS_PATTERNS = [
  /\b(?:kill|hurt|harm|cut)\s+myself\b/i,
  /\b(?:end|take)\s+my\s+(?:own\s+)?life\b/i,
  /\b(?:commit(?:ting)?\s+suicide|suicidal|want\s+to\s+die|wanna\s+die|self[\s\p{Pd}]*harm(?:ing)?)\b/iu,
  /\b(?:don['’]?t\s+want\s+to\s+live|can['’]?t\s+go\s+on\s+living)\b/i,
];

export function buildLocalCompanionResponse(text: string, silentMode?: boolean): RespondResponse {
  const cleanedText = text.trim();
  if (!cleanedText || cleanedText.length > 2000) {
    throw new Error('请先写下或说出一句话（2000字以内）。');
  }
  const normalized = cleanedText.normalize('NFKC').replace(/\p{Cf}/gu, '');
  const compact = normalized.replace(/[\s\p{P}]/gu, '');
  const isCrisis =
    CHINESE_CRISIS_PATTERNS.some((pattern) => pattern.test(compact)) ||
    ENGLISH_CRISIS_PATTERNS.some((pattern) => pattern.test(normalized));

  if (isCrisis) {
    return {
      isCrisis: true,
      cleanedText,
      fruitType: 'evening_wind',
      reply:
        '听起来你现在真的很难熬。你可以拨打下方的免费热线，找一位真人陪你度过此刻。如果你已经受伤或有即时危险，请立即拨打 120 或 110。',
      crisisResources: FREE_CRISIS_RESOURCES,
      mode: 'crisis_guard',
    };
  }

  return {
    isCrisis: false,
    cleanedText,
    ...ordinaryResponse(normalized, silentMode),
    mode: 'fallback',
  };
}

export async function fetchHealth(options?: { signal?: AbortSignal }): Promise<HealthResponse> {
  const res = await fetch('/api/health', {
    cache: 'no-store',
    signal: options?.signal,
  });
  if (!res.ok) {
    throw new Error(`Health check failed (${res.status})`);
  }
  return res.json() as Promise<HealthResponse>;
}

export async function requestCompanionResponse(payload: {
  text: string;
  source: 'voice' | 'text';
  silentMode?: boolean;
}): Promise<RespondResponse> {
  // The local guard can show help immediately, including when the API is unavailable.
  const local = buildLocalCompanionResponse(payload.text, payload.silentMode);
  if (local.isCrisis) return local;

  let res: Response;
  try {
    res = await fetch('/api/respond', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(19000),
    });
  } catch (err) {
    if (err instanceof Error && err.name === 'AbortError') throw err;
    return local;
  }
  // Static hosts may not serve POST routes. Other HTTP failures are not offline success.
  if (res.status === 404 || res.status === 405) return local;
  if (!res.ok) {
    const error = await res.json().catch(() => null);
    if (res.status === 400 && typeof error?.message === 'string' && error.message.trim()) {
      throw new Error(error.message);
    }
    throw new Error(`回应请求失败（HTTP ${res.status}），本次未记录，请稍后重试。`);
  }

  const contentType = res.headers.get('content-type')?.split(';')[0].trim().toLowerCase();
  const data: unknown = contentType === 'application/json' ? await res.json().catch(() => null) : null;
  if (!isCompanionResponse(data)) {
    throw new Error('收到的回应不完整，本次未记录，请重试。');
  }
  // An older server can still return a narrated action. Keep the record and fruit.
  if (data.isCrisis) return data;
  return { ...data, reply: payload.silentMode ? '' : cleanOrdinaryReply(data.reply) };
}

export type TranscribeResult =
  | { ok: true; rawText: string }
  | { ok: false; unconfigured: boolean; message: string };

function isObject(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function responseMessage(body: unknown, fallback: string): string {
  return isObject(body) && typeof body.message === 'string' && body.message.trim()
    ? body.message : fallback;
}

export async function requestAudioTranscription(
  audioBlob: Blob,
  filename = 'voice-note.webm',
  signal?: AbortSignal,
): Promise<TranscribeResult> {
  const form = new FormData();
  form.append('audio', audioBlob, filename);

  let res: Response;
  try {
    res = await fetch('/api/transcribe', {
      method: 'POST',
      body: form,
      signal,
    });
  } catch {
    signal?.throwIfAborted();
    return {
      ok: false,
      unconfigured: true,
      message: '暂时连不上云端转写，请重试或打字。',
    };
  }

  const body: unknown = await res.json().catch(() => null);
  signal?.throwIfAborted();
  if (!res.ok) {
    const unconfigured = [501, 404, 405].includes(res.status);
    return {
      ok: false,
      unconfigured,
      message: responseMessage(body, unconfigured
        ? '尚未配置云端语音转写，可改用浏览器语音或文字输入。'
        : '语音转写暂时不可用，请改用文字输入。'),
    };
  }

  if (!isObject(body) || typeof body.rawText !== 'string' || !body.rawText.trim()) {
    return { ok: false, unconfigured: false, message: '未识别出有效文字，可以重试或直接输入。' };
  }
  return { ok: true, rawText: body.rawText.trim() };
}

export interface CreateOrderResponse {
  outTradeNo: string;
  formHtml: string;
  totalAmount: string;
  subject: string;
}

export interface QueryOrderResponse {
  order: OrderRecord;
  tradeStatus: string;
  unlocked: boolean;
}

export async function createAlipayOrder(payload:
  | { sku: 'stage_keepsake_scroll'; stageId: string; stageIndex: number }
  | { sku: 'scene_dlc_greenhouse'; sceneId: DlcSceneId }
): Promise<CreateOrderResponse> {
  const res = await fetch('/api/pay/create', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  const body = (await res.json().catch(() => null)) as
    | (CreateOrderResponse & { message?: string })
    | null;
  if (!res.ok || !body?.formHtml) {
    throw new Error(body?.message || `创建支付宝订单失败（HTTP ${res.status}）`);
  }
  return body;
}

function isQueryOrder(value: unknown): value is OrderRecord {
  return isObject(value) && typeof value.outTradeNo === 'string' && !!value.outTradeNo.trim()
    && (value.sku === 'stage_keepsake_scroll' || value.sku === 'scene_dlc_greenhouse')
    && typeof value.totalAmount === 'string' && typeof value.subject === 'string'
    && (value.status === 'CREATED' || value.status === 'PAID' ||
      value.status === 'CLOSED' || value.status === 'REFUNDED')
    && (value.sceneId === undefined || value.sceneId === 'greenhouse')
    && [value.stageId, value.alipayTradeNo, value.createdAt, value.paidAt]
      .every((field) => field === undefined || typeof field === 'string');
}

export async function queryAlipayOrder(
  outTradeNo: string,
  options?: { signal?: AbortSignal },
): Promise<QueryOrderResponse> {
  const trimmed = outTradeNo.trim();
  if (!trimmed) {
    throw new Error('请输入有效的商户订单号。');
  }
  const res = await fetch(`/api/pay/query/${encodeURIComponent(trimmed)}`, {
    cache: 'no-store',
    signal: options?.signal,
  });
  const body: unknown = await res.json().catch(() => null);
  if (!res.ok) {
    throw new Error(responseMessage(body, `查询订单状态失败（HTTP ${res.status}）`));
  }
  // A recovered order can lack its display title, creation time and journal binding.
  const order = isObject(body) && isObject(body.order) ? { subject: '', ...body.order } : null;
  if (!isObject(body) || !isQueryOrder(order) || typeof body.unlocked !== 'boolean' ||
      typeof body.tradeStatus !== 'string' || !body.tradeStatus.trim()) {
    throw new Error('订单信息不完整，请保留订单号，稍后重新查询。');
  }
  return { order, unlocked: body.unlocked, tradeStatus: body.tradeStatus };
}
