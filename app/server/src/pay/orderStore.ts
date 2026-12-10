import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = import.meta?.url ? fileURLToPath(import.meta.url) : '';
const __dirname = __filename ? path.dirname(__filename) : process.cwd();

export type DlcSceneId = 'greenhouse';
export type OrderSku = 'stage_keepsake_scroll' | 'scene_dlc_greenhouse';

export type OrderStatus = 'CREATED' | 'PAID' | 'CLOSED' | 'REFUNDED';

export interface RefundRecord {
  outRequestNo: string;
  refundCents: number;
  refundAmount: string;
  status: 'PENDING' | 'REFUND_SUCCESS';
  createdAt: string;
}

export interface OrderRecord {
  outTradeNo: string;
  sku: OrderSku;
  stageId?: string;
  sceneId?: DlcSceneId;
  totalAmount: string;
  totalCents: number;
  subject: string;
  status: OrderStatus;
  alipayTradeNo?: string;
  createdAt: string;
  paidAt?: string;
  refundedCents: number;
  refunds: RefundRecord[];
  processedNotifyIds: string[];
}

type CreateOrderInput = Pick<OrderRecord, 'stageId' | 'sceneId' | 'sku' | 'totalAmount' | 'subject'>;
type PaymentInfo = { alipayTradeNo?: string; notifyId?: string };
type RefundInput = Pick<RefundRecord, 'outRequestNo' | 'refundCents' | 'status'>;
type RefundGuard = { ok: boolean; reason?: string; existing?: RefundRecord };
type MaybePromise<T> = T | Promise<T>;

export interface OrderStoreLike {
  createOrder(input: CreateOrderInput): MaybePromise<OrderRecord>;
  getOrder(outTradeNo: string): MaybePromise<OrderRecord | undefined>;
  markPaid(outTradeNo: string, info: PaymentInfo): MaybePromise<OrderRecord | undefined>;
  markClosed(outTradeNo: string): MaybePromise<OrderRecord | undefined>;
  recordNotifySeen(outTradeNo: string, notifyId: string): MaybePromise<void>;
  canRefund(outTradeNo: string, refundCents: number, outRequestNo: string): MaybePromise<RefundGuard>;
  saveRefund(outTradeNo: string, refund: RefundInput): MaybePromise<OrderRecord | undefined>;
}

export function yuanToCents(amount: string): number | null {
  const trimmed = amount.trim();
  if (!/^\d+(?:\.\d{1,2})?$/.test(trimmed)) return null;
  const [whole, frac = ''] = trimmed.split('.');
  return Number(whole) * 100 + Number(frac.padEnd(2, '0'));
}

export function centsToYuan(cents: number): string {
  return (cents / 100).toFixed(2);
}

function buildOrder(input: CreateOrderInput, outTradeNo: string, createdAt: string): OrderRecord {
  const totalCents = yuanToCents(input.totalAmount);
  if (totalCents === null || totalCents <= 0) throw new Error('INVALID_AMOUNT');
  return {
    outTradeNo,
    ...input,
    totalAmount: centsToYuan(totalCents),
    totalCents,
    status: 'CREATED',
    createdAt,
    refundedCents: 0,
    refunds: [],
    processedNotifyIds: [],
  };
}

function newOrder(input: CreateOrderInput): OrderRecord {
  const now = new Date();
  const suffix = Math.random().toString(36).slice(2, 8).toUpperCase();
  const prefix = input.sku === 'scene_dlc_greenhouse' ? 'SSGH' : 'SS';
  return buildOrder(input, `${prefix}${now.getTime()}${suffix}`, now.toISOString());
}

function withNotifySeen(order: OrderRecord, notifyId: string): OrderRecord {
  if (order.processedNotifyIds.includes(notifyId)) return order;
  return { ...order, processedNotifyIds: [...order.processedNotifyIds, notifyId] };
}

function withPayment(order: OrderRecord, info: PaymentInfo, paidAt: string): OrderRecord {
  if (info.notifyId) order = withNotifySeen(order, info.notifyId);
  if (order.status === 'CREATED') {
    order = { ...order, status: 'PAID', paidAt: order.paidAt ?? paidAt };
  }
  if (info.alipayTradeNo && !order.alipayTradeNo) {
    order = { ...order, alipayTradeNo: info.alipayTradeNo };
  }
  return order;
}

function withClosedStatus(order: OrderRecord): OrderRecord {
  return order.status === 'CREATED' ? { ...order, status: 'CLOSED' } : order;
}

function checkRefund(
  order: OrderRecord | undefined, refundCents: number, outRequestNo: string,
): RefundGuard {
  if (!order) return { ok: false, reason: 'ORDER_NOT_FOUND' };
  if (order.status !== 'PAID' && order.status !== 'REFUNDED') {
    return { ok: false, reason: 'ORDER_NOT_PAID' };
  }
  const existing = order.refunds.find((r) => r.outRequestNo === outRequestNo);
  if (existing) {
    if (existing.refundCents !== refundCents) {
      return { ok: false, reason: 'OUT_REQUEST_NO_AMOUNT_MISMATCH' };
    }
    return { ok: true, existing };
  }
  if (refundCents <= 0 || order.refundedCents + refundCents > order.totalCents) {
    return { ok: false, reason: 'REFUND_EXCEEDS_PAID_AMOUNT' };
  }
  return { ok: true };
}

function withRefund(order: OrderRecord, refund: RefundInput, createdAt: string): OrderRecord {
  const existing = order.refunds.find((r) => r.outRequestNo === refund.outRequestNo);
  let refunds = order.refunds;
  let refundedCents = order.refundedCents;
  if (!existing) {
    refunds = [...order.refunds, {
      outRequestNo: refund.outRequestNo,
      refundCents: refund.refundCents,
      refundAmount: centsToYuan(refund.refundCents),
      status: refund.status,
      createdAt,
    }];
    if (refund.status === 'REFUND_SUCCESS') refundedCents += refund.refundCents;
  } else if (existing.status === 'PENDING' && refund.status === 'REFUND_SUCCESS') {
    refunds = order.refunds.map((r) => r === existing ? { ...r, status: 'REFUND_SUCCESS' } : r);
    refundedCents += refund.refundCents;
  }
  const status = refundedCents >= order.totalCents ? 'REFUNDED' : order.status;
  if (refunds === order.refunds && status === order.status) return order;
  return { ...order, refunds, refundedCents, status };
}

type OrderTransition = (order: OrderRecord) => OrderRecord;

const temporaryOrderPath = '/tmp/snacksnake-orders.json';
const localOrderPath = path.resolve(__dirname, '../../.data/orders.json');

export class OrderStore implements OrderStoreLike {
  private readonly filePath: string;
  private orders: Map<string, OrderRecord>;

  constructor(filePath?: string) {
    this.filePath = filePath ?? (process.env.VERCEL ? temporaryOrderPath : localOrderPath);
    this.orders = new Map();
    this.load();
  }

  private load(): void {
    try {
      if (!fs.existsSync(this.filePath)) return;
      const raw = fs.readFileSync(this.filePath, 'utf8');
      const parsed = JSON.parse(raw) as OrderRecord[];
      if (Array.isArray(parsed)) {
        for (const item of parsed) {
          if (item && typeof item.outTradeNo === 'string') {
            this.orders.set(item.outTradeNo, item);
          }
        }
      }
    } catch {
      // Start clean if ledger is unreadable
    }
  }

  private save(order: OrderRecord): OrderRecord {
    const orders = new Map(this.orders).set(order.outTradeNo, order);
    const dir = path.dirname(this.filePath);
    fs.mkdirSync(dir, { recursive: true });
    const tmp = `${this.filePath}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify([...orders.values()], null, 2), 'utf8');
    fs.renameSync(tmp, this.filePath);
    this.orders = orders;
    return order;
  }

  private update(outTradeNo: string, transition: OrderTransition): OrderRecord | undefined {
    const order = this.getOrder(outTradeNo);
    if (!order) return undefined;
    const updated = transition(order);
    return updated === order ? order : this.save(updated);
  }

  createOrder(input: CreateOrderInput): OrderRecord {
    return this.save(newOrder(input));
  }

  getOrder(outTradeNo: string): OrderRecord | undefined {
    return this.orders.get(outTradeNo);
  }

  markPaid(outTradeNo: string, info: PaymentInfo): OrderRecord | undefined {
    return this.update(outTradeNo, (order) => withPayment(order, info, new Date().toISOString()));
  }

  markClosed(outTradeNo: string): OrderRecord | undefined {
    return this.update(outTradeNo, withClosedStatus);
  }

  recordNotifySeen(outTradeNo: string, notifyId: string): void {
    this.update(outTradeNo, (order) => withNotifySeen(order, notifyId));
  }

  canRefund(outTradeNo: string, refundCents: number, outRequestNo: string): RefundGuard {
    return checkRefund(this.getOrder(outTradeNo), refundCents, outRequestNo);
  }

  saveRefund(outTradeNo: string, refund: RefundInput): OrderRecord | undefined {
    return this.update(outTradeNo, (order) => withRefund(order, refund, new Date().toISOString()));
  }
}

type KvConfig = { url: string; token: string };

export function resolveKvConfig(env = process.env): KvConfig | undefined {
  const kvUrl = env.KV_REST_API_URL?.trim();
  const kvToken = env.KV_REST_API_TOKEN?.trim();
  if (kvUrl && kvToken) return { url: kvUrl, token: kvToken };

  const upstashUrl = env.UPSTASH_REDIS_REST_URL?.trim();
  const upstashToken = env.UPSTASH_REDIS_REST_TOKEN?.trim();
  if (upstashUrl && upstashToken) return { url: upstashUrl, token: upstashToken };
  return undefined;
}

// Return the current value on a conflict so a retry does not need a replica read.
const compareAndSetOrder = `
local current = redis.call('GET', KEYS[1])
if current ~= ARGV[1] then return current end
redis.call('SET', KEYS[1], ARGV[2])
return 1
`;

function orderKey(outTradeNo: string): string {
  return `snacksnake:order:${outTradeNo}`;
}

function orderJson(value: unknown): string | null {
  if (value === null || typeof value === 'string') return value;
  throw new Error('Order KV returned an invalid order value');
}

export class KvOrderStore implements OrderStoreLike {
  private readonly fetchImpl: typeof fetch;

  constructor(private readonly config: KvConfig & { fetchImpl?: typeof fetch }) {
    this.fetchImpl = config.fetchImpl ?? fetch;
  }

  private async command(...args: string[]): Promise<unknown> {
    const res = await this.fetchImpl(this.config.url, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${this.config.token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(args),
    });
    if (!res.ok) throw new Error(`Order KV ${args[0]} failed with HTTP ${res.status}`);
    const body = await res.json() as { result?: unknown; error?: string } | null;
    if (!body || typeof body !== 'object') throw new Error(`Order KV ${args[0]} returned an invalid response`);
    if (body.error !== undefined) throw new Error(`Order KV ${args[0]} failed: ${body.error}`);
    if (!('result' in body)) throw new Error(`Order KV ${args[0]} response is missing a result`);
    return body.result;
  }

  private async update(outTradeNo: string, transition: OrderTransition): Promise<OrderRecord | undefined> {
    const key = orderKey(outTradeNo);
    let value = orderJson(await this.command('GET', key));
    for (let attempt = 0; attempt < 5; attempt++) {
      if (value === null) return undefined;
      const order = JSON.parse(value) as OrderRecord;
      const updated = transition(order);
      if (updated === order) return order;
      const result = await this.command('EVAL', compareAndSetOrder, '1', key, value, JSON.stringify(updated));
      if (result === 1) return updated;
      value = orderJson(result);
    }
    throw new Error('Order KV update failed after concurrent changes');
  }

  async createOrder(input: CreateOrderInput): Promise<OrderRecord> {
    for (let attempt = 0; attempt < 5; attempt++) {
      const order = newOrder(input);
      const result = await this.command('SET', orderKey(order.outTradeNo), JSON.stringify(order), 'NX');
      if (result === 'OK') return order;
      if (result !== null) throw new Error('Order KV SET returned an unexpected result');
    }
    throw new Error('Order KV could not allocate a unique order number');
  }

  async getOrder(outTradeNo: string): Promise<OrderRecord | undefined> {
    const value = orderJson(await this.command('GET', orderKey(outTradeNo)));
    return value === null ? undefined : JSON.parse(value) as OrderRecord;
  }

  markPaid(outTradeNo: string, info: PaymentInfo): Promise<OrderRecord | undefined> {
    return this.update(outTradeNo, (order) => withPayment(order, info, new Date().toISOString()));
  }

  markClosed(outTradeNo: string): Promise<OrderRecord | undefined> {
    return this.update(outTradeNo, withClosedStatus);
  }

  async recordNotifySeen(outTradeNo: string, notifyId: string): Promise<void> {
    await this.update(outTradeNo, (order) => withNotifySeen(order, notifyId));
  }

  async canRefund(outTradeNo: string, refundCents: number, outRequestNo: string): Promise<RefundGuard> {
    return checkRefund(await this.getOrder(outTradeNo), refundCents, outRequestNo);
  }

  saveRefund(outTradeNo: string, refund: RefundInput): Promise<OrderRecord | undefined> {
    return this.update(outTradeNo, (order) => withRefund(order, refund, new Date().toISOString()));
  }
}

export function getOrderStoreMode(env = process.env): 'kv' | 'file' | 'tmp' {
  if (resolveKvConfig(env)) return 'kv';
  return env.VERCEL ? 'tmp' : 'file';
}

export function createOrderStore(env = process.env): OrderStoreLike {
  const config = resolveKvConfig(env);
  if (config) return new KvOrderStore(config);
  return new OrderStore(env.VERCEL ? temporaryOrderPath : localOrderPath);
}

export const defaultOrderStore = createOrderStore();
