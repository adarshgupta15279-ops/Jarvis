import {
  formatCodeSheetRow,
  formatOrderSheetRow,
  formatSettingsSheetRows,
  parseCodesSheetRows,
  parseSettingsSheetRows,
  type CodeRecord,
  type OrderRecord,
  type PlanKey,
  type SheetSettings,
} from './jarvisLogic';

const SHEETS_API = 'https://sheets.googleapis.com/v4/spreadsheets';

export class SheetsAuthError extends Error {
  constructor(message = 'Google Sheets authorization expired. Please sign in again.') {
    super(message);
    this.name = 'SheetsAuthError';
  }
}

async function sheetsRequest<T>(
  accessToken: string,
  url: string,
  init: RequestInit = {}
): Promise<T> {
  const headers: Record<string, string> = {
    Authorization: `Bearer ${accessToken}`,
    ...(init.headers as Record<string, string> | undefined),
  };
  if (init.body && !headers['Content-Type']) {
    headers['Content-Type'] = 'application/json';
  }

  const res = await fetch(url, { ...init, headers });
  if (res.status === 401 || res.status === 403) {
    const errBody = await res.json().catch(() => ({}));
    const msg = errBody?.error?.message || 'Google Sheets permission required or session expired.';
    throw new SheetsAuthError(msg);
  }
  if (!res.ok) {
    const errBody = await res.json().catch(() => ({}));
    throw new Error(errBody?.error?.message || `Google Sheets API error (${res.status})`);
  }
  return res.json() as Promise<T>;
}

export interface SpreadsheetMeta {
  spreadsheetId: string;
  title: string;
  sheetTitles: string[];
  spreadsheetUrl: string;
}

export async function getSpreadsheetMeta(
  accessToken: string,
  spreadsheetId: string
): Promise<SpreadsheetMeta> {
  const data = await sheetsRequest<{
    spreadsheetId: string;
    spreadsheetUrl?: string;
    properties?: { title?: string };
    sheets?: Array<{ properties?: { title?: string } }>;
  }>(
    accessToken,
    `${SHEETS_API}/${encodeURIComponent(spreadsheetId)}?fields=spreadsheetId,spreadsheetUrl,properties.title,sheets.properties.title`
  );

  return {
    spreadsheetId: data.spreadsheetId,
    title: data.properties?.title || 'Jarvis Sheet',
    sheetTitles: (data.sheets || [])
      .map((s) => s.properties?.title || '')
      .filter(Boolean),
    spreadsheetUrl:
      data.spreadsheetUrl || `https://docs.google.com/spreadsheets/d/${data.spreadsheetId}`,
  };
}

export async function ensureJarvisTabs(
  accessToken: string,
  spreadsheetId: string,
  existingTitles: string[]
): Promise<string[]> {
  const required = ['Settings', 'Codes', 'Orders'];
  const missing = required.filter((name) => !existingTitles.includes(name));
  if (missing.length === 0) return existingTitles;

  await sheetsRequest(
    accessToken,
    `${SHEETS_API}/${encodeURIComponent(spreadsheetId)}:batchUpdate`,
    {
      method: 'POST',
      body: JSON.stringify({
        requests: missing.map((title) => ({
          addSheet: { properties: { title } },
        })),
      }),
    }
  );
  return [...existingTitles, ...missing];
}

export async function createJarvisSpreadsheet(
  accessToken: string,
  initialSettings: SheetSettings
): Promise<SpreadsheetMeta> {
  const created = await sheetsRequest<{
    spreadsheetId: string;
    spreadsheetUrl?: string;
    properties?: { title?: string };
  }>(accessToken, SHEETS_API, {
    method: 'POST',
    body: JSON.stringify({
      properties: { title: 'Jarvis Orders & Codes' },
      sheets: [
        { properties: { title: 'Settings', gridProperties: { rowCount: 30, columnCount: 4 } } },
        { properties: { title: 'Codes', gridProperties: { rowCount: 500, columnCount: 5 } } },
        { properties: { title: 'Orders', gridProperties: { rowCount: 1000, columnCount: 10 } } },
      ],
    }),
  });

  const spreadsheetId = created.spreadsheetId;

  await sheetsRequest(
    accessToken,
    `${SHEETS_API}/${encodeURIComponent(spreadsheetId)}/values:batchUpdate`,
    {
      method: 'POST',
      body: JSON.stringify({
        valueInputOption: 'USER_ENTERED',
        data: [
          {
            range: 'Settings!A1:B8',
            values: formatSettingsSheetRows(initialSettings),
          },
          {
            range: 'Codes!A1:C1',
            values: [['plan', 'code', 'usedBy']],
          },
          {
            range: 'Orders!A1:I1',
            values: [['id', 'time', 'plan', 'amount', 'utr', 'phone', 'status', 'code', 'note']],
          },
        ],
      }),
    }
  );

  return {
    spreadsheetId,
    title: created.properties?.title || 'Jarvis Orders & Codes',
    sheetTitles: ['Settings', 'Codes', 'Orders'],
    spreadsheetUrl:
      created.spreadsheetUrl || `https://docs.google.com/spreadsheets/d/${spreadsheetId}`,
  };
}

export async function pushOrdersToSheet(
  accessToken: string,
  spreadsheetId: string,
  orders: OrderRecord[]
): Promise<number> {
  const meta = await getSpreadsheetMeta(accessToken, spreadsheetId);
  await ensureJarvisTabs(accessToken, spreadsheetId, meta.sheetTitles);

  const values: string[][] = [
    ['id', 'time', 'plan', 'amount', 'utr', 'phone', 'status', 'code', 'note'],
    ...orders.map((order) => formatOrderSheetRow(order)),
  ];

  await sheetsRequest(
    accessToken,
    `${SHEETS_API}/${encodeURIComponent(spreadsheetId)}/values/Orders!A1:I1000:clear`,
    { method: 'POST' }
  );

  await sheetsRequest(
    accessToken,
    `${SHEETS_API}/${encodeURIComponent(spreadsheetId)}/values/Orders!A1:I${values.length}?valueInputOption=USER_ENTERED`,
    {
      method: 'PUT',
      body: JSON.stringify({ values }),
    }
  );

  return orders.length;
}

export async function pushCodesToSheet(
  accessToken: string,
  spreadsheetId: string,
  codes: CodeRecord[]
): Promise<number> {
  const meta = await getSpreadsheetMeta(accessToken, spreadsheetId);
  await ensureJarvisTabs(accessToken, spreadsheetId, meta.sheetTitles);

  const values: string[][] = [
    ['plan', 'code', 'usedBy'],
    ...codes.map((c) => formatCodeSheetRow(c)),
  ];

  await sheetsRequest(
    accessToken,
    `${SHEETS_API}/${encodeURIComponent(spreadsheetId)}/values/Codes!A1:C1000:clear`,
    { method: 'POST' }
  );

  await sheetsRequest(
    accessToken,
    `${SHEETS_API}/${encodeURIComponent(spreadsheetId)}/values/Codes!A1:C${values.length}?valueInputOption=USER_ENTERED`,
    {
      method: 'PUT',
      body: JSON.stringify({ values }),
    }
  );

  return codes.length;
}

export async function pullCodesFromSheet(
  accessToken: string,
  spreadsheetId: string
): Promise<Array<{ plan: PlanKey; code: string; usedBy: string }>> {
  const meta = await getSpreadsheetMeta(accessToken, spreadsheetId);
  const tabName = meta.sheetTitles.includes('Codes') ? 'Codes' : meta.sheetTitles[0];
  if (!tabName) return [];

  const data = await sheetsRequest<{ values?: string[][] }>(
    accessToken,
    `${SHEETS_API}/${encodeURIComponent(spreadsheetId)}/values/${encodeURIComponent(tabName)}!A2:C1000`
  );
  return parseCodesSheetRows(data.values || []);
}

export async function pullSettingsFromSheet(
  accessToken: string,
  spreadsheetId: string,
  fallback: SheetSettings
): Promise<SheetSettings> {
  const meta = await getSpreadsheetMeta(accessToken, spreadsheetId);
  const tabName = meta.sheetTitles.includes('Settings') ? 'Settings' : meta.sheetTitles[0];
  if (!tabName) return fallback;

  const data = await sheetsRequest<{ values?: string[][] }>(
    accessToken,
    `${SHEETS_API}/${encodeURIComponent(spreadsheetId)}/values/${encodeURIComponent(tabName)}!A1:B50`
  );
  return parseSettingsSheetRows(data.values || [], fallback);
}

export async function pushSettingsToSheet(
  accessToken: string,
  spreadsheetId: string,
  settings: SheetSettings
): Promise<void> {
  const meta = await getSpreadsheetMeta(accessToken, spreadsheetId);
  await ensureJarvisTabs(accessToken, spreadsheetId, meta.sheetTitles);

  const values = formatSettingsSheetRows(settings);
  await sheetsRequest(
    accessToken,
    `${SHEETS_API}/${encodeURIComponent(spreadsheetId)}/values/Settings!A1:B${values.length}?valueInputOption=USER_ENTERED`,
    {
      method: 'PUT',
      body: JSON.stringify({ values }),
    }
  );
}
