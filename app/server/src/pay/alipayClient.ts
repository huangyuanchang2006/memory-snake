import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { AlipaySdk } from 'alipay-sdk';
import { yuanToCents } from './orderStore.js';

const __filename = import.meta?.url ? fileURLToPath(import.meta.url) : '';
const __dirname = __filename ? path.dirname(__filename) : process.cwd();

const SANDBOX_GATEWAY = 'https://openapi-sandbox.dl.alipaydev.com/gateway.do';
const PROD_GATEWAY = 'https://openapi.alipay.com/gateway.do';

// Fixed path to project root app/.alipay-sandbox.json (self-contained inside app/)
const SANDBOX_CONFIG_PATH = path.resolve(__dirname, '../../../.alipay-sandbox.json');

export interface LoadedAlipayConfig {
  mode: 'sandbox' | 'production';
  appId: string;
  privateKey: string;
  keyType: 'PKCS1' | 'PKCS8';
  alipayPublicKey: string;
  gateway: string;
  sellerId?: string;
  returnUrl: string;
  notifyUrl?: string;
}

interface RawSandboxJson {
  appIds?: Array<{
    appId?: string;
    appPrivateKey?: string;
    appPrivatePkcsKey?: string;
    alipayPublicKey?: string;
  }>;
  sandboxAccounts?: {
    partner?: { userId?: string };
  };
}

function wrapPem(raw: string, label: string): string {
  const trimmed = raw.trim();
  if (trimmed.includes('-----BEGIN')) return trimmed;
  const cleaned = trimmed.replace(/\s+/g, '');
  const lines = cleaned.match(/.{1,64}/g) ?? [cleaned];
  return `-----BEGIN ${label}-----\n${lines.join('\n')}\n-----END ${label}-----`;
}

function resolveBaseUrls(env: NodeJS.ProcessEnv = process.env): {
  returnUrl: string;
  notifyUrl?: string;
} {
  const vercelHost = (
    env.VERCEL_PROJECT_PRODUCTION_URL?.trim() ||
    env.VERCEL_URL?.trim() ||
    ''
  ).replace(/^https?:\/\//i, '');
  const baseUrl = (
    env.PUBLIC_BASE_URL?.trim() ||
    (vercelHost ? `https://${vercelHost}` : 'http://localhost:5173')
  ).replace(/\/+$/, '');
  const returnUrl = `${baseUrl}/payment/result`;
  const rawNotify = env.ALIPAY_NOTIFY_URL?.trim();
  // Omit notify_url unless a real HTTP(S) URL is configured (never pass empty/placeholder)
  const notifyUrl =
    rawNotify && /^https?:\/\//i.test(rawNotify) && !rawNotify.includes('your-domain')
      ? rawNotify
      : undefined;
  return { returnUrl, notifyUrl };
}

export function loadAlipayConfig(
  env: NodeJS.ProcessEnv = process.env,
  sandboxConfigPath: string = SANDBOX_CONFIG_PATH,
): LoadedAlipayConfig | null {
  const { returnUrl, notifyUrl } = resolveBaseUrls(env);

  if (env.ALIPAY_ENV === 'production') {
    const appId = env.ALIPAY_APP_ID?.trim() || env.AIPAY_APP_ID?.trim();
    const privateKey = env.ALIPAY_PRIVATE_KEY?.trim() || env.AIPAY_PRIVATE_PKCS_KEY?.trim();
    const alipayPublicKey = env.ALIPAY_PUBLIC_KEY?.trim() || env.AIPAY_ALIPAY_PUBLIC_KEY?.trim();
    if (!appId || !privateKey || !alipayPublicKey) return null;
    const isPkcs1 =
      privateKey.includes('BEGIN RSA PRIVATE KEY') ||
      (!privateKey.includes('-----BEGIN') && /^MIIE[opqr]/i.test(privateKey.replace(/\s+/g, '')));
    const keyType: 'PKCS1' | 'PKCS8' = isPkcs1 ? 'PKCS1' : 'PKCS8';
    return {
      mode: 'production',
      appId,
      privateKey: wrapPem(
        privateKey,
        keyType === 'PKCS1' ? 'RSA PRIVATE KEY' : 'PRIVATE KEY',
      ),
      keyType,
      alipayPublicKey: wrapPem(alipayPublicKey, 'PUBLIC KEY'),
      gateway: env.ALIPAY_GATEWAY?.trim() || PROD_GATEWAY,
      sellerId: env.ALIPAY_SELLER_ID?.trim() || undefined,
      returnUrl,
      notifyUrl,
    };
  }

  // Sandbox mode: strictly read from app/.alipay-sandbox.json (never fall back to stale .env values)
  if (!fs.existsSync(sandboxConfigPath)) return null;
  try {
    const raw = JSON.parse(fs.readFileSync(sandboxConfigPath, 'utf8')) as RawSandboxJson;
    const appEntry = raw.appIds?.[0];
    const appId = appEntry?.appId?.trim();
    const pkcs1 = appEntry?.appPrivatePkcsKey?.trim();
    const alipayPublicKey = appEntry?.alipayPublicKey?.trim();
    if (!appId || !pkcs1 || !alipayPublicKey) return null;

    return {
      mode: 'sandbox',
      appId,
      privateKey: wrapPem(pkcs1, 'RSA PRIVATE KEY'),
      keyType: 'PKCS1',
      alipayPublicKey: wrapPem(alipayPublicKey, 'PUBLIC KEY'),
      gateway: SANDBOX_GATEWAY,
      sellerId: raw.sandboxAccounts?.partner?.userId?.trim() || undefined,
      returnUrl,
      notifyUrl,
    };
  } catch {
    return null;
  }
}

export function getPayMode(
  env: NodeJS.ProcessEnv = process.env,
  sandboxConfigPath?: string,
): 'sandbox' | 'production' | 'unconfigured' {
  const cfg = loadAlipayConfig(env, sandboxConfigPath);
  return cfg ? cfg.mode : 'unconfigured';
}

function createSdk(cfg: LoadedAlipayConfig): AlipaySdk {
  return new AlipaySdk({
    appId: cfg.appId,
    privateKey: cfg.privateKey,
    keyType: cfg.keyType,
    alipayPublicKey: cfg.alipayPublicKey,
    gateway: cfg.gateway,
    signType: 'RSA2',
  });
}

export interface ReturnUrlRequestContext {
  origin?: string;
  host?: string;
  forwardedHost?: string;
  forwardedProto?: string;
  protocol?: string;
}

function parseHttpOrigin(raw?: string): URL | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (!trimmed || trimmed === 'null') return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return null;
    if (!parsed.hostname || parsed.username || parsed.password) return null;
    if (parsed.hostname.toLowerCase().includes('your-domain')) return null;
    return parsed;
  } catch {
    return null;
  }
}

function isLoopbackHostname(hostname: string): boolean {
  const lower = hostname.toLowerCase();
  return lower === 'localhost' || lower === '127.0.0.1' || lower === '::1' || lower === '[::1]';
}

function stripWww(hostname: string): string {
  const lower = hostname.toLowerCase();
  return lower.startsWith('www.') ? lower.slice(4) : lower;
}

function isWwwSibling(candidate: URL, reference: URL): boolean {
  const refRoot = stripWww(reference.hostname);
  return (
    candidate.protocol === reference.protocol &&
    candidate.port === reference.port &&
    !isLoopbackHostname(reference.hostname) &&
    refRoot.includes('.') &&
    stripWww(candidate.hostname) === refRoot
  );
}

function firstHeaderToken(value?: string): string | undefined {
  if (!value) return undefined;
  const first = value.split(',')[0]?.trim();
  return first || undefined;
}

export function resolveRequestReturnUrl(
  defaultReturnUrl: string,
  requestContext?: ReturnUrlRequestContext,
  env: NodeJS.ProcessEnv = process.env,
): string {
  if (!requestContext) return defaultReturnUrl;
  const configuredUrl = parseHttpOrigin(env.PUBLIC_BASE_URL);
  const isVercel = Boolean(env.VERCEL);
  const vercelHostUrls = [
    env.VERCEL_PROJECT_PRODUCTION_URL,
    env.VERCEL_URL,
    env.VERCEL_BRANCH_URL,
  ]
    .map((raw) => {
      const cleaned = raw?.trim().replace(/^https?:\/\//i, '').replace(/\/.*$/, '');
      return cleaned ? parseHttpOrigin(`https://${cleaned}`) : null;
    })
    .filter((url): url is URL => url !== null);

  const allowLoopback = !isVercel && (!configuredUrl || isLoopbackHostname(configuredUrl.hostname));

  const isAllowed = (candidate: URL): boolean => {
    if (configuredUrl) {
      if (candidate.origin === configuredUrl.origin || isWwwSibling(candidate, configuredUrl)) {
        return true;
      }
    }
    for (const vercelUrl of vercelHostUrls) {
      if (candidate.origin === vercelUrl.origin || isWwwSibling(candidate, vercelUrl)) {
        return true;
      }
    }
    if (allowLoopback && isLoopbackHostname(candidate.hostname)) {
      return true;
    }
    return false;
  };

  const formatAllowed = (candidate: URL): string => {
    if (configuredUrl && candidate.origin === configuredUrl.origin) {
      return defaultReturnUrl;
    }
    return `${candidate.origin}/payment/result`;
  };

  const originUrl = parseHttpOrigin(requestContext.origin);
  if (originUrl && isAllowed(originUrl)) {
    return formatAllowed(originUrl);
  }

  // When PUBLIC_BASE_URL is unset, honor the trusted request host so Alipay returns to
  // the exact origin holding the user's localStorage journal and pendingOrder.
  if (!configuredUrl) {
    const rawHost =
      firstHeaderToken(requestContext.forwardedHost) ?? firstHeaderToken(requestContext.host);
    const rawProto =
      firstHeaderToken(requestContext.forwardedProto) ??
      requestContext.protocol?.replace(/:$/, '').trim() ??
      (isVercel ? 'https' : 'http');
    const proto = rawProto === 'https' ? 'https' : 'http';
    if (rawHost && !rawHost.includes('/') && !rawHost.includes('@')) {
      const hostUrl = parseHttpOrigin(`${proto}://${rawHost}`);
      if (hostUrl && isAllowed(hostUrl)) {
        return formatAllowed(hostUrl);
      }
    }
  }

  return defaultReturnUrl;
}

export function createPagePayFormHtml(params: {
  outTradeNo: string;
  totalAmount: string;
  subject: string;
  returnUrl?: string;
}): string {
  const cfg = loadAlipayConfig();
  if (!cfg) {
    throw new Error('ALIPAY_UNCONFIGURED');
  }
  const sdk = createSdk(cfg);
  const requestParams: Record<string, unknown> = {
    method: 'POST',
    return_url: params.returnUrl || cfg.returnUrl,
    bizContent: {
      out_trade_no: params.outTradeNo,
      product_code: 'FAST_INSTANT_TRADE_PAY',
      total_amount: params.totalAmount,
      subject: params.subject,
    },
  };
  if (cfg.notifyUrl) {
    requestParams.notify_url = cfg.notifyUrl;
  }
  return sdk.pageExec('alipay.trade.page.pay', requestParams);
}

export interface TradeQueryOutcome {
  mappedStatus: 'PAID' | 'PENDING' | 'CLOSED' | 'NOT_FOUND' | 'UNKNOWN';
  tradeStatus: string;
  alipayTradeNo?: string;
  totalAmount?: string;
}

export async function queryAlipayTrade(outTradeNo: string): Promise<TradeQueryOutcome> {
  const cfg = loadAlipayConfig();
  if (!cfg) {
    throw new Error('ALIPAY_UNCONFIGURED');
  }
  const sdk = createSdk(cfg);
  const res = (await sdk.exec('alipay.trade.query', {
    bizContent: { out_trade_no: outTradeNo },
  })) as Record<string, unknown>;

  if ((res.subCode ?? res.sub_code) === 'ACQ.TRADE_NOT_EXIST') {
    return { mappedStatus: 'NOT_FOUND', tradeStatus: 'UNKNOWN' };
  }
  const tradeStatus = res.tradeStatus ?? res.trade_status;
  if (res.code !== '10000' || typeof tradeStatus !== 'string' || !tradeStatus.trim()) {
    throw new Error('TRADE_QUERY_FAILED');
  }
  if ((res.outTradeNo ?? res.out_trade_no) !== outTradeNo) throw new Error('ORDER_MISMATCH');
  const alipayTradeNo =
    typeof res.tradeNo === 'string'
      ? res.tradeNo
      : typeof res.trade_no === 'string'
        ? res.trade_no
        : undefined;
  const totalAmount =
    typeof res.totalAmount === 'string'
      ? res.totalAmount
      : typeof res.total_amount === 'string'
        ? res.total_amount
        : undefined;

  if (tradeStatus === 'TRADE_SUCCESS' || tradeStatus === 'TRADE_FINISHED') {
    return { mappedStatus: 'PAID', tradeStatus, alipayTradeNo, totalAmount };
  }
  if (tradeStatus === 'WAIT_BUYER_PAY') {
    return { mappedStatus: 'PENDING', tradeStatus, alipayTradeNo, totalAmount };
  }
  if (tradeStatus === 'TRADE_CLOSED') {
    return { mappedStatus: 'CLOSED', tradeStatus, alipayTradeNo, totalAmount };
  }
  return { mappedStatus: 'UNKNOWN', tradeStatus, alipayTradeNo, totalAmount };
}

export async function refundAlipayTrade(params: {
  outTradeNo: string;
  refundAmount: string;
  outRequestNo: string;
  refundReason?: string;
}): Promise<{ accepted: boolean; fundChange: boolean; code: string; subMsg?: string }> {
  const cfg = loadAlipayConfig();
  if (!cfg) throw new Error('ALIPAY_UNCONFIGURED');
  const sdk = createSdk(cfg);
  const res = (await sdk.exec('alipay.trade.refund', {
    bizContent: {
      out_trade_no: params.outTradeNo,
      refund_amount: params.refundAmount,
      out_request_no: params.outRequestNo,
      refund_reason: params.refundReason || '用户申请退款',
    },
  })) as Record<string, unknown>;

  const code = String(res.code ?? '');
  const fundChange = String(res.fundChange ?? res.fund_change ?? '') === 'Y';
  const subMsg = typeof res.subMsg === 'string' ? res.subMsg : undefined;
  return { accepted: code === '10000', fundChange, code, subMsg };
}

export async function queryAlipayRefund(params: {
  outTradeNo: string;
  outRequestNo: string;
}): Promise<{ refundSuccess: boolean; refundStatus: string; refundCents?: number }> {
  const cfg = loadAlipayConfig();
  if (!cfg) throw new Error('ALIPAY_UNCONFIGURED');
  const sdk = createSdk(cfg);
  const res = (await sdk.exec('alipay.trade.fastpay.refund.query', {
    bizContent: {
      out_trade_no: params.outTradeNo,
      out_request_no: params.outRequestNo,
    },
  })) as Record<string, unknown>;

  const refundStatus = res.refundStatus ?? res.refund_status ?? 'UNKNOWN';
  if (res.code !== '10000' || typeof refundStatus !== 'string') throw new Error('REFUND_QUERY_FAILED');
  if (refundStatus !== 'REFUND_SUCCESS') return { refundSuccess: false, refundStatus };
  const amount = res.refundAmount ?? res.refund_amount;
  const refundCents = typeof amount === 'string' ? yuanToCents(amount) : null;
  if ((res.outTradeNo ?? res.out_trade_no) !== params.outTradeNo ||
      (res.outRequestNo ?? res.out_request_no) !== params.outRequestNo ||
      refundCents === null || refundCents <= 0) throw new Error('REFUND_MISMATCH');
  return {
    refundSuccess: true,
    refundStatus,
    refundCents,
  };
}

export async function closeAlipayTrade(outTradeNo: string): Promise<{ closed: boolean; code: string }> {
  const cfg = loadAlipayConfig();
  if (!cfg) throw new Error('ALIPAY_UNCONFIGURED');
  const sdk = createSdk(cfg);
  const res = (await sdk.exec('alipay.trade.close', {
    bizContent: { out_trade_no: outTradeNo },
  })) as Record<string, unknown>;
  const code = String(res.code ?? '');
  return { closed: code === '10000', code };
}

export interface NotifyEvaluation {
  validSignature: boolean;
  isPaymentSuccess: boolean;
  shouldAckSuccess: boolean;
  reason?: string;
}

export function evaluateNotifyBusinessRules(
  params: Record<string, string>,
  expected: { appId: string; totalCents: number; sellerId?: string },
): { isPaymentSuccess: boolean; shouldAckSuccess: boolean; reason?: string } {
  if (params.app_id !== expected.appId) {
    return { isPaymentSuccess: false, shouldAckSuccess: false, reason: 'APP_ID_MISMATCH' };
  }
  if (expected.sellerId && params.seller_id && params.seller_id !== expected.sellerId) {
    return { isPaymentSuccess: false, shouldAckSuccess: false, reason: 'SELLER_ID_MISMATCH' };
  }
  const notifyCents = yuanToCents(params.total_amount ?? '');
  if (notifyCents === null || notifyCents !== expected.totalCents) {
    return { isPaymentSuccess: false, shouldAckSuccess: false, reason: 'AMOUNT_MISMATCH' };
  }

  // Exclude refund / close / split events even if trade_status is TRADE_SUCCESS
  const isRefundOrNonPayEvent = Boolean(
    params.out_biz_no || params.gmt_refund || params.refund_fee,
  );
  if (isRefundOrNonPayEvent) {
    return { isPaymentSuccess: false, shouldAckSuccess: true, reason: 'NON_PAYMENT_EVENT' };
  }

  const status = params.trade_status;
  if (status === 'TRADE_SUCCESS' || status === 'TRADE_FINISHED') {
    return { isPaymentSuccess: true, shouldAckSuccess: true };
  }
  return { isPaymentSuccess: false, shouldAckSuccess: true, reason: `STATUS_${status || 'UNKNOWN'}` };
}

export function verifyAlipayNotifySignature(params: Record<string, string>): boolean {
  const cfg = loadAlipayConfig();
  if (!cfg) return false;
  if (params.app_id && params.app_id !== cfg.appId) return false;
  const sdk = createSdk(cfg);
  try {
    return Boolean(sdk.checkNotifySignV2(params));
  } catch {
    return false;
  }
}
