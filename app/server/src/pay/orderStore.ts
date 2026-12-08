import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = import.meta?.url ? fileURLToPath(import.meta.url) : '';
const __dirname = __filename ? path.dirname(__filename) : process.cwd();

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
  stageId: string;
  sku: 'stage_keepsake_scroll';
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

export function yuanToCents(amount: string): number | null {
  const trimmed = amount.trim();
  if (!/^\d+(?:\.\d{1,2})?$/.test(trimmed)) return null;
  const [whole, frac = ''] = trimmed.split('.');
  return Number(whole) * 100 + Number(frac.padEnd(2, '0'));
}

export function centsToYuan(cents: number): string {
  return (cents / 100).toFixed(2);
}

export class OrderStore {
  private readonly filePath: string;
  private orders: Map<string, OrderRecord>;

  constructor(filePath?: string) {
    // shortcut: Vercel serverless /tmp is ephemeral across cold starts; query endpoint falls back to live alipay.trade.query
    this.filePath =
      filePath ??
      (process.env.VERCEL
        ? '/tmp/snacksnake-orders.json'
        : path.resolve(__dirname, '../../.data/orders.json'));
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

  private persist(): void {
    const dir = path.dirname(this.filePath);
    fs.mkdirSync(dir, { recursive: true });
    const tmp = `${this.filePath}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify([...this.orders.values()], null, 2), 'utf8');
    fs.renameSync(tmp, this.filePath);
  }

  createOrder(input: {
    stageId: string;
    sku: 'stage_keepsake_scroll';
    totalAmount: string;
    subject: string;
  }): OrderRecord {
    const totalCents = yuanToCents(input.totalAmount);
    if (totalCents === null || totalCents <= 0) {
      throw new Error('INVALID_AMOUNT');
    }
    const suffix = Math.random().toString(36).slice(2, 8).toUpperCase();
    const outTradeNo = `SS${Date.now()}${suffix}`;
    const order: OrderRecord = {
      outTradeNo,
      stageId: input.stageId,
      sku: input.sku,
      totalAmount: centsToYuan(totalCents),
      totalCents,
      subject: input.subject,
      status: 'CREATED',
      createdAt: new Date().toISOString(),
      refundedCents: 0,
      refunds: [],
      processedNotifyIds: [],
    };
    this.orders.set(outTradeNo, order);
    this.persist();
    return order;
  }

  getOrder(outTradeNo: string): OrderRecord | undefined {
    return this.orders.get(outTradeNo);
  }

  markPaid(
    outTradeNo: string,
    info: { alipayTradeNo?: string; notifyId?: string },
  ): OrderRecord | undefined {
    const order = this.orders.get(outTradeNo);
    if (!order) return undefined;
    if (info.notifyId && !order.processedNotifyIds.includes(info.notifyId)) {
      order.processedNotifyIds.push(info.notifyId);
    }
    if (order.status === 'CREATED') {
      order.status = 'PAID';
      order.paidAt = order.paidAt ?? new Date().toISOString();
    }
    if (info.alipayTradeNo && !order.alipayTradeNo) {
      order.alipayTradeNo = info.alipayTradeNo;
    }
    this.persist();
    return order;
  }

  markClosed(outTradeNo: string): OrderRecord | undefined {
    const order = this.orders.get(outTradeNo);
    if (!order) return undefined;
    if (order.status === 'CREATED') {
      order.status = 'CLOSED';
      this.persist();
    }
    return order;
  }

  recordNotifySeen(outTradeNo: string, notifyId: string): void {
    const order = this.orders.get(outTradeNo);
    if (!order) return;
    if (!order.processedNotifyIds.includes(notifyId)) {
      order.processedNotifyIds.push(notifyId);
      this.persist();
    }
  }

  canRefund(outTradeNo: string, refundCents: number, outRequestNo: string): {
    ok: boolean;
    reason?: string;
    existing?: RefundRecord;
  } {
    const order = this.orders.get(outTradeNo);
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

  saveRefund(
    outTradeNo: string,
    refund: { outRequestNo: string; refundCents: number; status: 'PENDING' | 'REFUND_SUCCESS' },
  ): OrderRecord | undefined {
    const order = this.orders.get(outTradeNo);
    if (!order) return undefined;
    const existing = order.refunds.find((r) => r.outRequestNo === refund.outRequestNo);
    if (existing) {
      if (existing.status !== 'REFUND_SUCCESS' && refund.status === 'REFUND_SUCCESS') {
        existing.status = 'REFUND_SUCCESS';
        order.refundedCents += refund.refundCents;
      }
    } else {
      order.refunds.push({
        outRequestNo: refund.outRequestNo,
        refundCents: refund.refundCents,
        refundAmount: centsToYuan(refund.refundCents),
        status: refund.status,
        createdAt: new Date().toISOString(),
      });
      if (refund.status === 'REFUND_SUCCESS') {
        order.refundedCents += refund.refundCents;
      }
    }
    if (order.refundedCents >= order.totalCents) {
      order.status = 'REFUNDED';
    }
    this.persist();
    return order;
  }
}

export const defaultOrderStore = new OrderStore();
