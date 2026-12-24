export type LangCode = 'hi' | 'en' | 'kn' | 'te';
export type PlanKey = 'm1' | 'm3' | 'perm';
export type OrderStatusValue = 'pending' | 'approved' | 'rejected';

export interface PlanDefinition {
  key: PlanKey;
  nameKey: string;
  defaultPrice: number;
  oldPrice?: number;
  unitKey: string;
  badge?: string;
  featureKeys: string[];
}

export interface PriceMap {
  m1: number;
  m3: number;
  perm: number;
}

export interface StockMap {
  m1: boolean;
  m3: boolean;
  perm: boolean;
}

export interface OrderRecord {
  id: string;
  plan: PlanKey;
  amount: number;
  utr: string;
  phone: string;
  status: OrderStatusValue;
  code: string;
  note: string;
  timeLabel: string;
  sheetSynced: boolean;
}

export interface CodeRecord {
  id: string;
  plan: PlanKey;
  code: string;
  usedBy: string;
}

export interface SheetSettings {
  upiId: string;
  apkUrl: string;
  ownerEmail: string;
  whatsapp: string;
  prices: PriceMap;
}

export const DEFAULT_PRICES: PriceMap = { m1: 249, m3: 349, perm: 749 };
export const DEFAULT_STOCK: StockMap = { m1: true, m3: false, perm: true };
export const DEFAULT_UPI_ID = '8574266803@fam';
export const DEFAULT_WHATSAPP = '918009267416';

export const PLANS: PlanDefinition[] = [
  {
    key: 'm1',
    nameKey: '1 महीना',
    defaultPrice: 249,
    oldPrice: 299,
    unitKey: '/महीना',
    featureKeys: ['सभी फ़ीचर्स', '1 महीने की वैलिडिटी'],
  },
  {
    key: 'm3',
    nameKey: '3 महीने',
    defaultPrice: 349,
    unitKey: '/तिमाही',
    featureKeys: ['सभी फ़ीचर्स', '3 महीने की वैलिडिटी'],
  },
  {
    key: 'perm',
    nameKey: 'परमानेंट',
    defaultPrice: 749,
    unitKey: '/एक बार',
    badge: 'BEST VALUE',
    featureKeys: ['सभी फ़ीचर्स', 'एक बार पेमेंट, हमेशा के लिए'],
  },
];

export function normalizeUtr(raw: string): string {
  return String(raw || '').replace(/\D/g, '').slice(0, 12);
}

export function isValidUtr(raw: string): boolean {
  return /^\d{12}$/.test(normalizeUtr(raw));
}

export function normalizePhone(raw: string): string {
  const digits = String(raw || '').replace(/\D/g, '');
  if (!digits) return '';
  return digits.slice(-10);
}

export function isValidPhoneOptional(raw: string): boolean {
  const cleaned = normalizePhone(raw);
  return cleaned === '' || /^\d{10}$/.test(cleaned);
}

export function isValidUpiId(raw: string): boolean {
  const trimmed = String(raw || '').trim();
  return trimmed.length >= 3 && trimmed.length <= 100 && /^[a-zA-Z0-9._-]+@[a-zA-Z0-9.-]+$/.test(trimmed);
}

export function isValidPlanKey(plan: string): plan is PlanKey {
  return plan === 'm1' || plan === 'm3' || plan === 'perm';
}

export function generateOrderId(): string {
  const bytes = new Uint8Array(12);
  if (typeof globalThis.crypto !== 'undefined' && globalThis.crypto.getRandomValues) {
    globalThis.crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < bytes.length; i++) {
      bytes[i] = Math.floor(Math.random() * 256);
    }
  }
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

export function formatIstTimestamp(date: Date = new Date()): string {
  try {
    return new Intl.DateTimeFormat('en-GB', {
      timeZone: 'Asia/Kolkata',
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    })
      .format(date)
      .replace(',', '');
  } catch {
    return date.toISOString().slice(0, 16).replace('T', ' ');
  }
}

export function buildUpiUri(upiId: string, plan: PlanKey, amount: number): string {
  const safeUpi = upiId.trim() || DEFAULT_UPI_ID;
  const safeAmount = Number.isFinite(amount) && amount > 0 ? Math.round(amount) : DEFAULT_PRICES[plan];
  return `upi://pay?pa=${encodeURIComponent(safeUpi)}&pn=Jarvis&am=${safeAmount}&cu=INR&tn=${encodeURIComponent('Jarvis ' + plan)}`;
}

export function buildWhatsappUrl(whatsapp: string, message: string): string {
  const digits = String(whatsapp || DEFAULT_WHATSAPP).replace(/\D/g, '') || DEFAULT_WHATSAPP;
  return `https://wa.me/${digits}?text=${encodeURIComponent(message)}`;
}

export function computeStockCounts(
  codes: Array<{ plan: PlanKey; code: string; usedBy: string }>,
  orders: Array<{ plan: PlanKey; status: OrderStatusValue }>
): { free: Record<PlanKey, number>; pending: Record<PlanKey, number>; available: StockMap } {
  const free: Record<PlanKey, number> = { m1: 0, m3: 0, perm: 0 };
  const pending: Record<PlanKey, number> = { m1: 0, m3: 0, perm: 0 };

  for (const item of codes) {
    if (isValidPlanKey(item.plan) && item.code.trim() !== '' && item.usedBy.trim() === '') {
      free[item.plan]++;
    }
  }
  for (const order of orders) {
    if (isValidPlanKey(order.plan) && order.status === 'pending') {
      pending[order.plan]++;
    }
  }

  return {
    free,
    pending,
    available: {
      m1: free.m1 - pending.m1 > 0,
      m3: free.m3 - pending.m3 > 0,
      perm: free.perm - pending.perm > 0,
    },
  };
}

export function extractSpreadsheetId(input: string): string | null {
  const trimmed = String(input || '').trim();
  if (!trimmed) return null;
  const urlMatch = trimmed.match(/\/spreadsheets\/d\/([a-zA-Z0-9_-]{10,128})/);
  if (urlMatch) return urlMatch[1];
  if (/^[a-zA-Z0-9_-]{10,128}$/.test(trimmed)) return trimmed;
  return null;
}

export function formatOrderSheetRow(order: OrderRecord): string[] {
  return [
    order.id,
    order.timeLabel,
    order.plan,
    String(order.amount),
    `'${order.utr}`,
    order.phone ? `'${order.phone}` : '',
    order.status,
    order.code,
    order.note,
  ];
}

export function formatCodeSheetRow(item: { plan: PlanKey; code: string; usedBy: string }): string[] {
  return [item.plan, item.code.trim(), item.usedBy.trim()];
}

export function parseCodesSheetRows(rows: string[][]): Array<{ plan: PlanKey; code: string; usedBy: string }> {
  const parsed: Array<{ plan: PlanKey; code: string; usedBy: string }> = [];
  const seen = new Set<string>();

  for (const row of rows) {
    const planRaw = String(row[0] ?? '').trim().toLowerCase();
    const code = String(row[1] ?? '').trim();
    const usedBy = String(row[2] ?? '').trim().replace(/[^a-f0-9]/g, '');
    if (!isValidPlanKey(planRaw) || code.length < 3 || code.length > 100) continue;
    const dedupeKey = `${planRaw}:${code}`;
    if (seen.has(dedupeKey)) continue;
    seen.add(dedupeKey);
    parsed.push({ plan: planRaw, code, usedBy });
  }
  return parsed;
}

export function parseSettingsSheetRows(rows: string[][], fallback: SheetSettings): SheetSettings {
  const map: Record<string, string> = {};
  for (const row of rows) {
    const key = String(row[0] ?? '').trim().toUpperCase();
    const value = String(row[1] ?? '').trim();
    if (key) map[key] = value;
  }

  const parsePrice = (val: string | undefined, def: number): number => {
    const n = Number(val);
    return Number.isFinite(n) && n > 0 && n <= 100000 ? Math.round(n) : def;
  };

  return {
    upiId: map.UPI_ID && isValidUpiId(map.UPI_ID) ? map.UPI_ID : fallback.upiId,
    apkUrl: map.APK_URL !== undefined ? map.APK_URL.slice(0, 500) : fallback.apkUrl,
    ownerEmail: map.OWNER_EMAIL !== undefined ? map.OWNER_EMAIL.slice(0, 160) : fallback.ownerEmail,
    whatsapp: map.WHATSAPP ? map.WHATSAPP.replace(/\D/g, '').slice(0, 15) || fallback.whatsapp : fallback.whatsapp,
    prices: {
      m1: parsePrice(map.PLAN_M1, fallback.prices.m1),
      m3: parsePrice(map.PLAN_M3, fallback.prices.m3),
      perm: parsePrice(map.PLAN_PERM, fallback.prices.perm),
    },
  };
}

export function formatSettingsSheetRows(settings: SheetSettings): string[][] {
  return [
    ['Key', 'Value'],
    ['UPI_ID', settings.upiId],
    ['APK_URL', settings.apkUrl],
    ['OWNER_EMAIL', settings.ownerEmail],
    ['WHATSAPP', settings.whatsapp],
    ['PLAN_M1', String(settings.prices.m1)],
    ['PLAN_M3', String(settings.prices.m3)],
    ['PLAN_PERM', String(settings.prices.perm)],
  ];
}

export function stripSerialPrefix(rawLine: string): string {
  return String(rawLine || '')
    .trim()
    .replace(/^\d{1,5}(?:\s*-\s+|\s*[.):]\s*|\s+)/, '')
    .trim();
}

export function parseBulkCodesInput(raw: string, plan: PlanKey): Array<{ plan: PlanKey; code: string; usedBy: string }> {
  const lines = String(raw || '')
    .split(/\r?\n|,/)
    .map((line) => stripSerialPrefix(line))
    .filter((line) => line.length >= 3 && line.length <= 100 && !/^\d{1,5}$/.test(line));

  const seenKeys = new Set<string>();
  const result: Array<{ plan: PlanKey; code: string; usedBy: string }> = [];
  for (const code of lines) {
    const key = normalizeCodeKey(code);
    if (!key || seenKeys.has(key)) continue;
    seenKeys.add(key);
    result.push({ plan, code, usedBy: '' });
  }
  return result;
}

export function normalizeCodeKey(code: string): string {
  return String(code || '')
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9_-]/g, '_')
    .slice(0, 90);
}

export function makeCodeDocId(plan: PlanKey, code: string): string {
  return `${plan}_${normalizeCodeKey(code)}`;
}

export function buildUsedCodesSet(
  codes: Array<{ code: string; usedBy: string }>,
  orders: Array<{ status: OrderStatusValue; code: string }>,
  permanentUsedKeys: string[] = []
): Set<string> {
  const used = new Set<string>();
  for (const key of permanentUsedKeys) {
    const clean = normalizeCodeKey(key);
    if (clean) used.add(clean);
  }
  for (const item of codes) {
    if (item.usedBy.trim() !== '') {
      const clean = normalizeCodeKey(item.code);
      if (clean) used.add(clean);
    }
  }
  for (const order of orders) {
    if (order.status === 'approved' && order.code.trim() !== '') {
      const clean = normalizeCodeKey(order.code);
      if (clean) used.add(clean);
    }
  }
  return used;
}

export function pickNextUnusedCode(
  codes: CodeRecord[],
  plan: PlanKey,
  usedKeys: Set<string>
): CodeRecord | null {
  for (const item of codes) {
    if (item.plan !== plan) continue;
    if (item.usedBy.trim() !== '') continue;
    const key = normalizeCodeKey(item.code);
    if (!key || usedKeys.has(key)) continue;
    return item;
  }
  return null;
}

export function filterNewUniqueCodes(
  entries: Array<{ plan: PlanKey; code: string; usedBy: string }>,
  existingCodes: Array<{ plan: PlanKey; code: string; usedBy: string }>,
  usedKeys: Set<string>
): { toAdd: Array<{ plan: PlanKey; code: string; usedBy: string }>; skippedCount: number } {
  const seenKeys = new Set<string>(usedKeys);
  for (const item of existingCodes) {
    const key = normalizeCodeKey(item.code);
    if (key) seenKeys.add(key);
  }

  const toAdd: Array<{ plan: PlanKey; code: string; usedBy: string }> = [];
  let skippedCount = 0;

  for (const entry of entries) {
    const trimmedCode = entry.code.trim();
    const key = normalizeCodeKey(trimmedCode);
    if (!key || trimmedCode.length < 3 || trimmedCode.length > 100 || seenKeys.has(key)) {
      skippedCount++;
      continue;
    }
    seenKeys.add(key);
    toAdd.push({
      plan: entry.plan,
      code: trimmedCode,
      usedBy: entry.usedBy.trim(),
    });
  }

  return { toAdd, skippedCount };
}
