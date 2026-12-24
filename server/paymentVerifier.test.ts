import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import {
  computeRazorpayPaymentSignature,
  deriveTwelveDigitRef,
  PaymentReplayGuard,
  resolvePurchasablePlan,
  validateCapturedPayment,
  verifyRazorpayPaymentSignature,
  verifyRazorpayWebhookSignature,
} from './paymentVerifier';

test('resolvePurchasablePlan returns authoritative price and rejects out-of-stock 3-month plan', () => {
  const m1 = resolvePurchasablePlan('m1');
  assert.equal(m1.ok, true);
  if (m1.ok) assert.equal(m1.plan.amountPaise, 24900);

  const perm = resolvePurchasablePlan('perm');
  assert.equal(perm.ok, true);
  if (perm.ok) assert.equal(perm.plan.amountPaise, 74900);

  const m3 = resolvePurchasablePlan('m3');
  assert.equal(m3.ok, false);
  if (!m3.ok) assert.equal(m3.status, 409);

  const bad = resolvePurchasablePlan('free');
  assert.equal(bad.ok, false);
  if (!bad.ok) assert.equal(bad.status, 400);
});

test('verifyRazorpayPaymentSignature accepts authentic HMAC and rejects tampering', () => {
  const secret = 'test_secret_123';
  const orderId = 'order_ABC123';
  const paymentId = 'pay_XYZ789';
  const sig = computeRazorpayPaymentSignature(orderId, paymentId, secret);

  assert.equal(verifyRazorpayPaymentSignature(orderId, paymentId, sig, secret), true);
  assert.equal(verifyRazorpayPaymentSignature('order_TAMPER', paymentId, sig, secret), false);
  assert.equal(verifyRazorpayPaymentSignature(orderId, 'pay_FAKE', sig, secret), false);
  assert.equal(verifyRazorpayPaymentSignature(orderId, paymentId, '0000', secret), false);
  assert.equal(verifyRazorpayPaymentSignature(orderId, paymentId, sig, 'wrong_secret'), false);
});

test('verifyRazorpayWebhookSignature checks exact raw body bytes', () => {
  const webhookSecret = 'whsec_test_987';
  const raw = Buffer.from('{"event":"payment.captured","payload":{"payment":{"entity":{"id":"pay_1"}}}}', 'utf8');
  const sig = crypto.createHmac('sha256', webhookSecret).update(raw).digest('hex');

  assert.equal(verifyRazorpayWebhookSignature(raw, sig, webhookSecret), true);
  assert.equal(verifyRazorpayWebhookSignature(Buffer.from('tampered', 'utf8'), sig, webhookSecret), false);
  assert.equal(verifyRazorpayWebhookSignature(raw, sig, 'wrong_whsec'), false);
});

test('validateCapturedPayment strictly requires captured status, INR currency, exact orderId and exact paise amount', () => {
  const resolved = resolvePurchasablePlan('m1');
  assert.equal(resolved.ok, true);
  if (!resolved.ok) return;

  assert.equal(
    validateCapturedPayment(
      { id: 'pay_1', order_id: 'order_1', amount: 24900, currency: 'INR', status: 'captured' },
      'order_1',
      resolved.plan
    ).ok,
    true
  );

  assert.equal(
    validateCapturedPayment(
      { id: 'pay_1', order_id: 'order_1', amount: 24900, currency: 'INR', status: 'authorized' },
      'order_1',
      resolved.plan
    ).ok,
    false
  );

  assert.equal(
    validateCapturedPayment(
      { id: 'pay_1', order_id: 'order_1', amount: 100, currency: 'INR', status: 'captured' },
      'order_1',
      resolved.plan
    ).ok,
    false
  );

  assert.equal(
    validateCapturedPayment(
      { id: 'pay_1', order_id: 'order_other', amount: 24900, currency: 'INR', status: 'captured' },
      'order_1',
      resolved.plan
    ).ok,
    false
  );
});

test('deriveTwelveDigitRef prefers real 12-digit RRN and falls back to stable 12 digits', () => {
  assert.equal(
    deriveTwelveDigitRef({ id: 'pay_1', acquirer_data: { rrn: '612345678901' } }),
    '612345678901'
  );
  const derivedA = deriveTwelveDigitRef({ id: 'pay_abc123' });
  const derivedB = deriveTwelveDigitRef({ id: 'pay_abc123' });
  const derivedC = deriveTwelveDigitRef({ id: 'pay_xyz789' });
  assert.match(derivedA, /^\d{12}$/);
  assert.equal(derivedA, derivedB);
  assert.notEqual(derivedA, derivedC);
});

test('PaymentReplayGuard prevents double claims for the same paymentId', () => {
  const guard = new PaymentReplayGuard();
  assert.equal(guard.claim('pay_once'), true);
  assert.equal(guard.has('pay_once'), true);
  assert.equal(guard.claim('pay_once'), false);
});
