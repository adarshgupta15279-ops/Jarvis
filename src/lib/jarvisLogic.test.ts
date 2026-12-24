import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildUpiUri,
  buildUsedCodesSet,
  computeStockCounts,
  DEFAULT_STOCK,
  extractSpreadsheetId,
  filterNewUniqueCodes,
  formatOrderSheetRow,
  isValidPhoneOptional,
  isValidUpiId,
  isValidUtr,
  makeCodeDocId,
  normalizeCodeKey,
  normalizePhone,
  normalizeUtr,
  parseBulkCodesInput,
  parseCodesSheetRows,
  parseSettingsSheetRows,
  pickNextUnusedCode,
  DEFAULT_PRICES,
} from './jarvisLogic';

test('UTR validation accepts only 12 digits', () => {
  assert.equal(normalizeUtr('4123-4567-8901'), '412345678901');
  assert.equal(isValidUtr('412345678901'), true);
  assert.equal(isValidUtr('41234567890'), false);
  assert.equal(isValidUtr('abcd'), false);
});

test('Phone normalization accepts empty or last 10 digits', () => {
  assert.equal(normalizePhone('+91 8009267416'), '8009267416');
  assert.equal(isValidPhoneOptional('+91 8009267416'), true);
  assert.equal(isValidPhoneOptional(''), true);
  assert.equal(isValidPhoneOptional('12345'), false);
});

test('UPI ID validation checks format', () => {
  assert.equal(isValidUpiId('8574266803@fam'), true);
  assert.equal(isValidUpiId('invalid-upi'), false);
});

test('buildUpiUri builds exact payment link', () => {
  const uri = buildUpiUri('8574266803@fam', 'perm', 749);
  assert.ok(uri.startsWith('upi://pay?pa=8574266803%40fam&pn=Jarvis&am=749&cu=INR'));
});

test('computeStockCounts subtracts pending orders from free codes', () => {
  const counts = computeStockCounts(
    [
      { plan: 'm1', code: 'M1-AAA', usedBy: '' },
      { plan: 'm1', code: 'M1-BBB', usedBy: 'abcdef1234567890' },
      { plan: 'perm', code: 'PERM-111', usedBy: '' },
      { plan: 'perm', code: 'PERM-222', usedBy: '' },
    ],
    [
      { plan: 'm1', status: 'pending' },
      { plan: 'perm', status: 'pending' },
      { plan: 'perm', status: 'approved' },
    ]
  );
  assert.deepEqual(counts.free, { m1: 1, m3: 0, perm: 2 });
  assert.deepEqual(counts.pending, { m1: 1, m3: 0, perm: 1 });
  assert.deepEqual(counts.available, { m1: false, m3: false, perm: true });
});

test('DEFAULT_STOCK keeps 3-month plan out of stock', () => {
  assert.deepEqual(DEFAULT_STOCK, { m1: true, m3: false, perm: true });
});

test('extractSpreadsheetId supports both full Google Sheets URL and raw ID', () => {
  assert.equal(
    extractSpreadsheetId('https://docs.google.com/spreadsheets/d/1BxiMVs0XRA5nFMdKvBdBZjgmUUqptlbs74OgvE2upms/edit#gid=0'),
    '1BxiMVs0XRA5nFMdKvBdBZjgmUUqptlbs74OgvE2upms'
  );
  assert.equal(extractSpreadsheetId('1BxiMVs0XRA5nFMdKvBdBZjgmUUqptlbs74OgvE2upms'), '1BxiMVs0XRA5nFMdKvBdBZjgmUUqptlbs74OgvE2upms');
  assert.equal(extractSpreadsheetId('not valid!'), null);
});

test('Sheet row parsers match Code.gs format cleanly', () => {
  const codes = parseCodesSheetRows([
    ['plan', 'code', 'usedBy'],
    ['perm', 'JARV-PERM-001', ''],
    ['perm', 'JARV-PERM-001', ''],
    ['m1', 'JARV-M1-002', 'abcd1234ef567890'],
    ['invalid', 'BAD-001', ''],
  ]);
  assert.equal(codes.length, 2);
  assert.equal(codes[0].code, 'JARV-PERM-001');
  assert.equal(codes[1].usedBy, 'abcd1234ef567890');

  const settings = parseSettingsSheetRows(
    [
      ['Key', 'Value'],
      ['UPI_ID', 'shop@upi'],
      ['APK_URL', 'https://drive.google.com/file/d/123'],
      ['PLAN_M1', '199'],
    ],
    {
      upiId: '8574266803@fam',
      apkUrl: '',
      ownerEmail: 'owner@example.com',
      whatsapp: '918009267416',
      prices: { ...DEFAULT_PRICES },
    }
  );
  assert.equal(settings.upiId, 'shop@upi');
  assert.equal(settings.apkUrl, 'https://drive.google.com/file/d/123');
  assert.equal(settings.prices.m1, 199);
  assert.equal(settings.prices.perm, 749);

  const row = formatOrderSheetRow({
    id: '0123456789abcdef01234567',
    timeLabel: '21 Dec 2026 10:00',
    plan: 'perm',
    amount: 749,
    utr: '412345678901',
    phone: '8009267416',
    status: 'pending',
    code: '',
    note: '',
    sheetSynced: false,
  });
  assert.equal(row.length, 9);
  assert.equal(row[4], "'412345678901");
});

test('parseBulkCodesInput deduplicates, strips serial prefixes, and preserves code-initial digits', () => {
  const res = parseBulkCodesInput('JRV-111\nJRV-222, jrv-111\n  x ', 'm1');
  assert.equal(res.length, 2);
  assert.equal(makeCodeDocId('m1', 'jrv-111'), 'm1_JRV-111');

  const whatsappList = [
    '0001 XXXX-P9NP-TEST-E6GT',
    '0002 4D9T-AAAA-YMGT-0027',
    '0006 278U-BBBB-8WHB-11B9',
    '0012. 9RNQ-CCCC-VMAN-22AM',
    '0013) 6NHQ-DDDD-BWCU-33ZW',
    '0014 - CHA2-EEEE-U3E5-447V',
    '0015: FZY7-FFFF-NKCP-55VN',
    '0100 DEJU-GGGG-UPU3-668N',
    '1234-ABCD-EFGH-IJKL',
    '0063',
    '0001 xxxx-p9np-test-e6gt',
  ].join('\n');

  const parsed = parseBulkCodesInput(whatsappList, 'm1');
  assert.deepEqual(
    parsed.map((p) => p.code),
    [
      'XXXX-P9NP-TEST-E6GT',
      '4D9T-AAAA-YMGT-0027',
      '278U-BBBB-8WHB-11B9',
      '9RNQ-CCCC-VMAN-22AM',
      '6NHQ-DDDD-BWCU-33ZW',
      'CHA2-EEEE-U3E5-447V',
      'FZY7-FFFF-NKCP-55VN',
      'DEJU-GGGG-UPU3-668N',
      '1234-ABCD-EFGH-IJKL',
    ]
  );
  assert.ok(parsed.every((p) => p.plan === 'm1' && p.usedBy === ''));
});

test('Permanent single-use code helpers never reuse or re-add a consumed code', () => {
  const allCodes = [
    { id: 'm1_JRV-001', plan: 'm1' as const, code: 'JRV-001', usedBy: 'abcdef1234567890' },
    { id: 'm1_JRV-002', plan: 'm1' as const, code: 'jrv-002', usedBy: '' },
    { id: 'm1_JRV-003', plan: 'm1' as const, code: 'JRV-003', usedBy: '' },
    { id: 'perm_JRV-003', plan: 'perm' as const, code: 'JRV-003', usedBy: '' },
  ];
  const allOrders = [
    { status: 'approved' as const, code: 'JRV-002' },
  ];
  const usedSet = buildUsedCodesSet(allCodes, allOrders, ['JRV-004']);

  assert.equal(usedSet.has(normalizeCodeKey('jrv-001')), true);
  assert.equal(usedSet.has(normalizeCodeKey('JRV-002')), true);
  assert.equal(usedSet.has(normalizeCodeKey('jrv-004')), true);

  // JRV-001 is used in codes, jrv-002 is used in approved orders -> strictly picks JRV-003!
  const picked = pickNextUnusedCode(allCodes, 'm1', usedSet);
  assert.equal(picked?.code, 'JRV-003');

  // Trying to re-add JRV-001 (used), jrv-002 (lowercase approved), JRV-004 (permanent lock), or duplicate JRV-003 must all be blocked!
  const filtered = filterNewUniqueCodes(
    [
      { plan: 'm1', code: 'jrv-001', usedBy: '' },
      { plan: 'perm', code: 'JRV-002', usedBy: '' },
      { plan: 'm1', code: 'JRV-003', usedBy: '' },
      { plan: 'm1', code: 'JRV-004', usedBy: '' },
      { plan: 'm1', code: 'JRV-005', usedBy: '' },
      { plan: 'm1', code: 'jrv-005', usedBy: '' },
    ],
    allCodes,
    usedSet
  );
  assert.equal(filtered.toAdd.length, 1);
  assert.equal(filtered.toAdd[0].code, 'JRV-005');
  assert.equal(filtered.skippedCount, 5);
});
