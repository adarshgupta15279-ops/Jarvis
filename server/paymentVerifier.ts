import crypto from 'node:crypto';

export type PurchasablePlanKey = 'm1' | 'perm';
export type AnyPlanKey = 'm1' | 'm3' | 'perm';

export interface AuthoritativePlan {
  key: AnyPlanKey;
  label: string;
  amountInr: number;
  amountPaise: number;
  inStock: boolean;
}

export const AUTHORITATIVE_PLANS: Record<AnyPlanKey, AuthoritativePlan> = {
  m1: { key: 'm1', label: '1 Month', amountInr: 249, amountPaise: 24900, inStock: true },
  m3: { key: 'm3', label: '3 Months', amountInr: 349, amountPaise: 34900, inStock: false },
  perm: { key: 'perm', label: 'Permanent', amountInr: 749, amountPaise: 74900, inStock: true },
};

export interface RazorpayPaymentObject {
  id?: string;
  order_id?: string;
  amount?: number;
  currency?: string;
  status?: string;
  method?: string;
  acquirer_data?: {
    rrn?: string;
    upi_transaction_id?: string;
  };
}

export function resolvePurchasablePlan(
  planInput: unknown
): { ok: true; plan: AuthoritativePlan } | { ok: false; status: number; error: string } {
  const key = String(planInput || '').trim();
  if (key !== 'm1' && key !== 'm3' && key !== 'perm') {
    return { ok: false, status: 400, error: 'Invalid plan selected.' };
  }
  const plan = AUTHORITATIVE_PLANS[key];
  if (!plan.inStock) {
    return { ok: false, status: 409, error: `${plan.label} plan is currently out of stock.` };
  }
  return { ok: true, plan };
}

export function computeRazorpayPaymentSignature(
  orderId: string,
  paymentId: string,
  keySecret: string
): string {
  return crypto
    .createHmac('sha256', keySecret)
    .update(`${orderId}|${paymentId}`)
    .digest('hex');
}

export function verifyRazorpayPaymentSignature(
  orderId: string,
  paymentId: string,
  providedSignature: string,
  keySecret: string
): boolean {
  if (!orderId || !paymentId || !providedSignature || !keySecret) return false;
  const expected = computeRazorpayPaymentSignature(orderId, paymentId, keySecret);
  const a = Buffer.from(expected, 'utf8');
  const b = Buffer.from(providedSignature.trim(), 'utf8');
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

export function verifyRazorpayWebhookSignature(
  rawBody: Buffer | string,
  providedSignature: string,
  webhookSecret: string
): boolean {
  if (!rawBody || !providedSignature || !webhookSecret) return false;
  const expected = crypto
    .createHmac('sha256', webhookSecret)
    .update(rawBody)
    .digest('hex');
  const a = Buffer.from(expected, 'utf8');
  const b = Buffer.from(providedSignature.trim(), 'utf8');
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

export function validateCapturedPayment(
  payment: RazorpayPaymentObject,
  expectedOrderId: string,
  expectedPlan: AuthoritativePlan
): { ok: true } | { ok: false; error: string } {
  if (!payment || typeof payment !== 'object') {
    return { ok: false, error: 'Payment record missing.' };
  }
  if (payment.status !== 'captured') {
    return { ok: false, error: `Payment is not captured yet (status: ${String(payment.status || 'unknown')}).` };
  }
  if (payment.order_id !== expectedOrderId) {
    return { ok: false, error: 'Payment order ID mismatch.' };
  }
  if (payment.currency !== 'INR') {
    return { ok: false, error: 'Payment currency mismatch.' };
  }
  if (Number(payment.amount) !== expectedPlan.amountPaise) {
    return { ok: false, error: 'Paid amount does not match the selected plan price.' };
  }
  return { ok: true };
}

/**
 * Extracts the real 12-digit bank UPI RRN when available; otherwise derives a
 * stable 12-digit numeric reference from the verified Razorpay paymentId so
 * Firestore's atomic /utrs/{12-digits} lock prevents duplicate claims.
 */
export function deriveTwelveDigitRef(payment: RazorpayPaymentObject): string {
  const rawRrn = String(payment.acquirer_data?.rrn || '').replace(/\D/g, '');
  if (rawRrn.length === 12) return rawRrn;
  const idSeed = String(payment.id || payment.order_id || 'fallback');
  const hashHex = crypto.createHash('sha256').update(idSeed).digest('hex');
  const bigNum = BigInt('0x' + hashHex.slice(0, 15));
  return (bigNum % 1_000_000_000_000n).toString().padStart(12, '0');
}

export class PaymentReplayGuard {
  private readonly claimed = new Set<string>();

  has(paymentId: string): boolean {
    return this.claimed.has(paymentId);
  }

  claim(paymentId: string): boolean {
    if (!paymentId || this.claimed.has(paymentId)) return false;
    this.claimed.add(paymentId);
    return true;
  }
}
