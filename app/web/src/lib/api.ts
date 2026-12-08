import type { CrisisResource, EmotionFruitType, HealthResponse, RespondResponse } from '../types/domain';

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

const FRUIT_PROFILES: Record<EmotionFruitType, { keywords: RegExp; reply: string }> = {
  calm_dew: {
    keywords: /平静|放空|释然|惬意|安心|安静|放松|\b(?:calm|peaceful|relaxed|relieved|at ease)\b/giu,
    reply: '这片刻就这样轻轻地留在这里。',
  },
  evening_wind: {
    keywords: /累|疲惫|委屈|难过|伤心|失落|孤单|想哭|\b(?:tired|exhausted|sad|lonely|hurt|downhearted)\b/giu,
    reply: '听起来，这一刻有些沉重。',
  },
  amber_pinecone: {
    keywords: /焦虑|紧张|担心|不安|压力|烦躁|心烦|思绪很乱|脑子很乱|\b(?:anxious|worried|overwhelmed|stressed|stress|nervous|restless)\b/giu,
    reply: '这些纷乱的感受，我听见了。',
  },
  happy_apple: {
    keywords: /开心|高兴|快乐|轻快|小确幸|惊喜|幸福|\b(?:happy|joyful|excited|delighted|proud|thrilled)\b/giu,
    reply: '听见你话里那一点欢喜了。',
  },
};

const FRUIT_TYPES = Object.keys(FRUIT_PROFILES) as EmotionFruitType[];

// shortcut: mirrors app/server fallback & crisis guard for static GitHub Pages preview; unify when a live backend is deployed
export function buildLocalCompanionResponse(text: string, silentMode?: boolean): RespondResponse {
  const cleanedText = text.trim();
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

  let fruitType: EmotionFruitType = 'calm_dew';
  let highestScore = 0;
  for (const candidate of FRUIT_TYPES) {
    const score = new Set(normalized.toLowerCase().match(FRUIT_PROFILES[candidate].keywords)).size;
    if (score > highestScore) {
      fruitType = candidate;
      highestScore = score;
    }
  }

  return {
    isCrisis: false,
    cleanedText,
    fruitType,
    reply: silentMode ? '' : FRUIT_PROFILES[fruitType].reply,
    mode: 'fallback',
  };
}

export async function fetchHealth(): Promise<HealthResponse> {
  const res = await fetch('/api/health');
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
  try {
    const res = await fetch('/api/respond', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    if (res.ok) {
      const contentType = res.headers.get('content-type') || '';
      if (contentType.includes('application/json')) {
        return (await res.json()) as RespondResponse;
      }
    }
    if (res.status === 400) {
      const errBody = (await res.json().catch(() => null)) as { message?: string } | null;
      throw new Error(errBody?.message || '请先写下或说出一句话（2000字以内）。');
    }
  } catch (err) {
    if (err instanceof Error && err.message.includes('2000字以内')) {
      throw err;
    }
  }
  return buildLocalCompanionResponse(payload.text, payload.silentMode);
}

export type TranscribeResult =
  | { ok: true; rawText: string }
  | { ok: false; unconfigured: boolean; message: string };

export async function requestAudioTranscription(
  audioBlob: Blob,
  filename = 'voice-note.webm',
): Promise<TranscribeResult> {
  const form = new FormData();
  form.append('audio', audioBlob, filename);

  let res: Response;
  try {
    res = await fetch('/api/transcribe', {
      method: 'POST',
      body: form,
    });
  } catch {
    return {
      ok: false,
      unconfigured: true,
      message: '当前为纯静态演示版，未连接云端语音转写；可改用浏览器语音或文字输入。',
    };
  }

  if (res.status === 501 || res.status === 404 || res.status === 405) {
    const body = (await res.json().catch(() => null)) as { message?: string } | null;
    return {
      ok: false,
      unconfigured: true,
      message: body?.message || '尚未配置云端语音转写，可改用浏览器语音或文字输入。',
    };
  }

  if (!res.ok) {
    const body = (await res.json().catch(() => null)) as { message?: string } | null;
    return {
      ok: false,
      unconfigured: false,
      message: body?.message || '语音转写暂时不可用，请改用文字输入。',
    };
  }

  const data = (await res.json()) as { rawText?: string };
  return { ok: true, rawText: (data.rawText || '').trim() };
}

export interface CreateOrderResponse {
  outTradeNo: string;
  formHtml: string;
  totalAmount: string;
  subject: string;
}

export interface QueryOrderResponse {
  order: {
    outTradeNo: string;
    stageId: string;
    sku: 'stage_keepsake_scroll';
    totalAmount: string;
    subject: string;
    status: 'CREATED' | 'PAID' | 'CLOSED' | 'REFUNDED';
    alipayTradeNo?: string;
    createdAt: string;
    paidAt?: string;
  };
  tradeStatus: string;
  unlocked: boolean;
}

export async function createAlipayOrder(payload: {
  stageId: string;
  stageIndex: number;
  sku: 'stage_keepsake_scroll';
}): Promise<CreateOrderResponse> {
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

export async function queryAlipayOrder(outTradeNo: string): Promise<QueryOrderResponse> {
  const res = await fetch(`/api/pay/query/${encodeURIComponent(outTradeNo)}`);
  const body = (await res.json().catch(() => null)) as
    | (QueryOrderResponse & { message?: string })
    | null;
  if (!res.ok || !body?.order) {
    throw new Error(body?.message || `查询订单状态失败（HTTP ${res.status}）`);
  }
  return body;
}
