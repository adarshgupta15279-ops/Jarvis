import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import type { AnyPlanKey } from './paymentVerifier.ts';

export interface DispatchedCodeEntry {
  key: string;
  code: string;
  plan: AnyPlanKey;
  paymentId: string;
  gatewayOrderId: string;
  utrRef: string;
  dispatchedAt: string;
}

export interface VaultData {
  m1?: string[];
  m3?: string[];
  perm?: string[];
}

export function normalizeServerCodeKey(code: string): string {
  return String(code || '')
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9_-]/g, '_')
    .slice(0, 90);
}

export type DispenseResult =
  | { ok: true; code: string; key: string; remainingForPlan: number }
  | { ok: false; status: 409 | 503; error: string };

export class CodeDispenser {
  private readonly vaultPath: string;
  private readonly ledgerPath: string;

  constructor(vaultPath: string, ledgerPath: string) {
    this.vaultPath = vaultPath;
    this.ledgerPath = ledgerPath;
  }

  readVault(): Record<AnyPlanKey, string[]> {
    const empty: Record<AnyPlanKey, string[]> = { m1: [], m3: [], perm: [] };
    try {
      if (!fs.existsSync(this.vaultPath)) return empty;
      const raw = fs.readFileSync(this.vaultPath, 'utf8');
      const parsed = JSON.parse(raw) as VaultData;
      for (const plan of ['m1', 'm3', 'perm'] as const) {
        const list = Array.isArray(parsed[plan]) ? parsed[plan] : [];
        empty[plan] = list
          .map((item) => String(item || '').trim().toUpperCase())
          .filter((item) => item.length >= 3 && item.length <= 100);
      }
      return empty;
    } catch {
      return empty;
    }
  }

  readLedger(): DispatchedCodeEntry[] {
    try {
      if (!fs.existsSync(this.ledgerPath)) return [];
      const raw = fs.readFileSync(this.ledgerPath, 'utf8');
      const parsed = JSON.parse(raw) as unknown;
      return Array.isArray(parsed) ? (parsed as DispatchedCodeEntry[]) : [];
    } catch {
      return [];
    }
  }

  private writeLedgerAtomic(entries: DispatchedCodeEntry[]): void {
    const dir = path.dirname(this.ledgerPath);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
    const tmpPath = `${this.ledgerPath}.${process.pid}.${crypto.randomBytes(4).toString('hex')}.tmp`;
    fs.writeFileSync(tmpPath, JSON.stringify(entries, null, 2), 'utf8');
    fs.renameSync(tmpPath, this.ledgerPath);
  }

  hasPayment(paymentId: string): boolean {
    const cleanPaymentId = String(paymentId || '').trim();
    if (!cleanPaymentId) return false;
    return this.readLedger().some((e) => e.paymentId === cleanPaymentId);
  }

  getUsedKeys(): string[] {
    return this.readLedger().map((e) => e.key);
  }

  getUnusedCodesForAdmin(): {
    codes: Array<{ plan: AnyPlanKey; code: string; usedBy: string }>;
    usedKeys: string[];
  } {
    const vault = this.readVault();
    const usedSet = new Set(this.getUsedKeys());
    const codes: Array<{ plan: AnyPlanKey; code: string; usedBy: string }> = [];
    for (const plan of ['m1', 'm3', 'perm'] as const) {
      for (const code of vault[plan]) {
        const key = normalizeServerCodeKey(code);
        if (!key || usedSet.has(key)) continue;
        codes.push({ plan, code, usedBy: '' });
      }
    }
    return { codes, usedKeys: Array.from(usedSet) };
  }

  dispenseUniqueCode(params: {
    plan: AnyPlanKey;
    paymentId: string;
    gatewayOrderId: string;
    utrRef: string;
  }): DispenseResult {
    const paymentId = String(params.paymentId || '').trim();
    if (!paymentId) {
      return { ok: false, status: 409, error: 'Missing payment ID for code dispensing.' };
    }

    const vault = this.readVault();
    const ledger = this.readLedger();

    if (ledger.some((e) => e.paymentId === paymentId)) {
      return {
        ok: false,
        status: 409,
        error: 'This payment has already received an activation code.',
      };
    }

    const usedKeys = new Set(ledger.map((e) => e.key));
    const pool = vault[params.plan] || [];
    const available: string[] = [];

    for (const rawCode of pool) {
      const clean = rawCode.trim().toUpperCase();
      const key = normalizeServerCodeKey(clean);
      if (!key || usedKeys.has(key)) continue;
      available.push(clean);
    }

    if (available.length === 0) {
      return {
        ok: false,
        status: 503,
        error: 'No unused activation codes are currently left for this plan.',
      };
    }

    const chosenCode = available[0];
    const chosenKey = normalizeServerCodeKey(chosenCode);

    const nextEntry: DispatchedCodeEntry = {
      key: chosenKey,
      code: chosenCode,
      plan: params.plan,
      paymentId,
      gatewayOrderId: String(params.gatewayOrderId || '').trim(),
      utrRef: String(params.utrRef || '').trim(),
      dispatchedAt: new Date().toISOString(),
    };

    ledger.push(nextEntry);
    this.writeLedgerAtomic(ledger);

    return {
      ok: true,
      code: chosenCode,
      key: chosenKey,
      remainingForPlan: available.length - 1,
    };
  }
}
