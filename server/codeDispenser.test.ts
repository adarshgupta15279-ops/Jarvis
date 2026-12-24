import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { CodeDispenser } from './codeDispenser.ts';

function makeTempPaths() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'jarvis-vault-test-'));
  return {
    dir,
    vaultPath: path.join(dir, 'vault.json'),
    ledgerPath: path.join(dir, 'ledger.json'),
  };
}

test('CodeDispenser delivers strictly one unique code per payment and persists locks across restarts', () => {
  const { dir, vaultPath, ledgerPath } = makeTempPaths();
  try {
    fs.writeFileSync(
      vaultPath,
      JSON.stringify({
        m1: ['TEST-1111-AAAA-0001', 'TEST-2222-BBBB-0002'],
        m3: [],
        perm: ['PERM-9999-CCCC-0001'],
      })
    );

    const d1 = new CodeDispenser(vaultPath, ledgerPath);
    const first = d1.dispenseUniqueCode({
      plan: 'm1',
      paymentId: 'pay_001',
      gatewayOrderId: 'order_001',
      utrRef: '111111111111',
    });
    assert.equal(first.ok, true);
    if (first.ok) {
      assert.equal(first.code, 'TEST-1111-AAAA-0001');
      assert.equal(first.remainingForPlan, 1);
    }

    // Replaying same paymentId must be rejected
    const replay = d1.dispenseUniqueCode({
      plan: 'm1',
      paymentId: 'pay_001',
      gatewayOrderId: 'order_001',
      utrRef: '111111111111',
    });
    assert.equal(replay.ok, false);
    if (!replay.ok) assert.equal(replay.status, 409);

    // Simulate full server restart with a brand new CodeDispenser instance
    const d2 = new CodeDispenser(vaultPath, ledgerPath);
    assert.equal(d2.hasPayment('pay_001'), true);

    const second = d2.dispenseUniqueCode({
      plan: 'm1',
      paymentId: 'pay_002',
      gatewayOrderId: 'order_002',
      utrRef: '222222222222',
    });
    assert.equal(second.ok, true);
    if (second.ok) {
      assert.equal(second.code, 'TEST-2222-BBBB-0002');
      assert.equal(second.remainingForPlan, 0);
    }

    // Pool exhausted: third m1 payment fails cleanly instead of reusing a code
    const third = d2.dispenseUniqueCode({
      plan: 'm1',
      paymentId: 'pay_003',
      gatewayOrderId: 'order_003',
      utrRef: '333333333333',
    });
    assert.equal(third.ok, false);
    if (!third.ok) assert.equal(third.status, 503);

    // Out-of-stock plan returns 503 cleanly
    const m3 = d2.dispenseUniqueCode({
      plan: 'm3',
      paymentId: 'pay_004',
      gatewayOrderId: 'order_004',
      utrRef: '444444444444',
    });
    assert.equal(m3.ok, false);

    // Admin sync view hides all permanently dispatched codes and exposes their locked keys
    const adminView = d2.getUnusedCodesForAdmin();
    assert.deepEqual(adminView.codes, [
      { plan: 'perm', code: 'PERM-9999-CCCC-0001', usedBy: '' },
    ]);
    assert.deepEqual(adminView.usedKeys, [
      'TEST-1111-AAAA-0001',
      'TEST-2222-BBBB-0002',
    ]);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
