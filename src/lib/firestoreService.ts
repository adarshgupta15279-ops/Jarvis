import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  orderBy,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  updateDoc,
  writeBatch,
  type Unsubscribe,
} from 'firebase/firestore';
import {
  ADMIN_OWNER_EMAIL,
  db,
  handleFirestoreError,
  OperationType,
} from './firebase';
import {
  computeStockCounts,
  DEFAULT_PRICES,
  DEFAULT_STOCK,
  DEFAULT_UPI_ID,
  DEFAULT_WHATSAPP,
  filterNewUniqueCodes,
  formatIstTimestamp,
  generateOrderId,
  makeCodeDocId,
  normalizeCodeKey,
  normalizePhone,
  normalizeUtr,
  type CodeRecord,
  type OrderRecord,
  type OrderStatusValue,
  type PlanKey,
  type PriceMap,
  type StockMap,
} from './jarvisLogic';

export interface PublicStoreConfig {
  upiId: string;
  whatsapp: string;
  prices: PriceMap;
  stock: StockMap;
}

export interface AdminStoreSettings {
  apkUrl: string;
  ownerEmail: string;
  sheetId: string;
  sheetName: string;
  upiId: string;
  whatsapp: string;
  prices: PriceMap;
}

export interface OrderStatusSnapshot {
  orderId: string;
  plan: PlanKey;
  amount: number;
  status: OrderStatusValue;
  code: string;
  apkUrl: string;
}

export const FALLBACK_PUBLIC_CONFIG: PublicStoreConfig = {
  upiId: DEFAULT_UPI_ID,
  whatsapp: DEFAULT_WHATSAPP,
  prices: { ...DEFAULT_PRICES },
  stock: { ...DEFAULT_STOCK },
};

export const FALLBACK_ADMIN_SETTINGS: AdminStoreSettings = {
  apkUrl: '',
  ownerEmail: ADMIN_OWNER_EMAIL,
  sheetId: '',
  sheetName: '',
  upiId: DEFAULT_UPI_ID,
  whatsapp: DEFAULT_WHATSAPP,
  prices: { ...DEFAULT_PRICES },
};

export function subscribePublicConfig(
  onUpdate: (config: PublicStoreConfig) => void
): Unsubscribe {
  const path = 'config/public';
  return onSnapshot(
    doc(db, 'config', 'public'),
    (snap) => {
      if (!snap.exists()) {
        onUpdate({ ...FALLBACK_PUBLIC_CONFIG });
        return;
      }
      const d = snap.data();
      onUpdate({
        upiId: typeof d.upiId === 'string' && d.upiId ? d.upiId : DEFAULT_UPI_ID,
        whatsapp: typeof d.whatsapp === 'string' && d.whatsapp ? d.whatsapp : DEFAULT_WHATSAPP,
        prices: {
          m1: Number(d.prices?.m1) || DEFAULT_PRICES.m1,
          m3: Number(d.prices?.m3) || DEFAULT_PRICES.m3,
          perm: Number(d.prices?.perm) || DEFAULT_PRICES.perm,
        },
        stock: {
          m1: typeof d.stock?.m1 === 'boolean' ? d.stock.m1 : DEFAULT_STOCK.m1,
          m3: typeof d.stock?.m3 === 'boolean' ? d.stock.m3 : DEFAULT_STOCK.m3,
          perm: typeof d.stock?.perm === 'boolean' ? d.stock.perm : DEFAULT_STOCK.perm,
        },
      });
    },
    (error) => {
      console.error('Public config listener error:', error);
      onUpdate({ ...FALLBACK_PUBLIC_CONFIG });
    }
  );
}

export async function submitCustomerOrder(params: {
  plan: PlanKey;
  amount: number;
  utr: string;
  phone: string;
}): Promise<{ orderId: string; utr: string; timeLabel: string }> {
  const orderId = generateOrderId();
  const utr = normalizeUtr(params.utr);
  const phone = normalizePhone(params.phone);
  const timeLabel = formatIstTimestamp();

  const batch = writeBatch(db);
  batch.set(doc(db, 'orders', orderId), {
    id: orderId,
    plan: params.plan,
    amount: params.amount,
    utr,
    phone,
    status: 'pending',
    code: '',
    note: '',
    timeLabel,
    sheetSynced: false,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  batch.set(doc(db, 'orderStatus', orderId), {
    orderId,
    plan: params.plan,
    amount: params.amount,
    status: 'pending',
    code: '',
    apkUrl: '',
    updatedAt: serverTimestamp(),
  });

  batch.set(doc(db, 'utrs', utr), {
    orderId,
    createdAt: serverTimestamp(),
  });

  try {
    await batch.commit();
    return { orderId, utr, timeLabel };
  } catch (error) {
    // Re-throw friendly error for duplicate UTR / rules rejection while still logging rich context
    console.error('Order submit error:', error);
    throw error;
  }
}

export function subscribeOrderStatus(
  orderId: string,
  onUpdate: (status: OrderStatusSnapshot | null) => void,
  onError?: (err: unknown) => void
): Unsubscribe {
  const path = `orderStatus/${orderId}`;
  return onSnapshot(
    doc(db, 'orderStatus', orderId),
    (snap) => {
      if (!snap.exists()) {
        onUpdate(null);
        return;
      }
      const d = snap.data();
      onUpdate({
        orderId: String(d.orderId || orderId),
        plan: d.plan as PlanKey,
        amount: Number(d.amount) || 0,
        status: d.status as OrderStatusValue,
        code: String(d.code || ''),
        apkUrl: String(d.apkUrl || ''),
      });
    },
    (error) => {
      onError?.(error);
      handleFirestoreError(error, OperationType.GET, path);
    }
  );
}

export async function checkIsAdminUser(uid: string, email: string | null, emailVerified: boolean): Promise<boolean> {
  if (email === ADMIN_OWNER_EMAIL && emailVerified) return true;
  try {
    const snap = await getDoc(doc(db, 'admins', uid));
    return snap.exists();
  } catch {
    return false;
  }
}

export async function fetchAdminDashboardData(): Promise<{
  orders: OrderRecord[];
  codes: CodeRecord[];
  usedCodeKeys: string[];
  settings: AdminStoreSettings;
  publicConfig: PublicStoreConfig;
}> {
  const [ordersSnap, codesSnap, usedCodesSnap, settingsSnap, publicSnap] = await Promise.all([
    getDocs(queryOrders()).catch((err) => handleFirestoreError(err, OperationType.LIST, 'orders')),
    getDocs(queryCodes()).catch((err) => handleFirestoreError(err, OperationType.LIST, 'codes')),
    getDocs(query(collection(db, 'usedCodes'), limit(1000))).catch((err) =>
      handleFirestoreError(err, OperationType.LIST, 'usedCodes')
    ),
    getDoc(doc(db, 'config', 'settings')).catch((err) =>
      handleFirestoreError(err, OperationType.GET, 'config/settings')
    ),
    getDoc(doc(db, 'config', 'public')).catch((err) =>
      handleFirestoreError(err, OperationType.GET, 'config/public')
    ),
  ]);

  const usedCodeKeys = usedCodesSnap.docs.map((d) => d.id);

  const orders: OrderRecord[] = ordersSnap.docs.map((d) => {
    const data = d.data();
    return {
      id: String(data.id || d.id),
      plan: data.plan as PlanKey,
      amount: Number(data.amount) || 0,
      utr: String(data.utr || ''),
      phone: String(data.phone || ''),
      status: data.status as OrderStatusValue,
      code: String(data.code || ''),
      note: String(data.note || ''),
      timeLabel: String(data.timeLabel || ''),
      sheetSynced: Boolean(data.sheetSynced),
    };
  });

  const codes: CodeRecord[] = codesSnap.docs.map((d) => {
    const data = d.data();
    return {
      id: d.id,
      plan: data.plan as PlanKey,
      code: String(data.code || ''),
      usedBy: String(data.usedBy || ''),
    };
  });

  const settings: AdminStoreSettings = settingsSnap.exists()
    ? {
        apkUrl: String(settingsSnap.data().apkUrl || ''),
        ownerEmail: String(settingsSnap.data().ownerEmail || ADMIN_OWNER_EMAIL),
        sheetId: String(settingsSnap.data().sheetId || ''),
        sheetName: String(settingsSnap.data().sheetName || ''),
        upiId: String(settingsSnap.data().upiId || DEFAULT_UPI_ID),
        whatsapp: String(settingsSnap.data().whatsapp || DEFAULT_WHATSAPP),
        prices: {
          m1: Number(settingsSnap.data().prices?.m1) || DEFAULT_PRICES.m1,
          m3: Number(settingsSnap.data().prices?.m3) || DEFAULT_PRICES.m3,
          perm: Number(settingsSnap.data().prices?.perm) || DEFAULT_PRICES.perm,
        },
      }
    : { ...FALLBACK_ADMIN_SETTINGS };

  const publicConfig: PublicStoreConfig = publicSnap.exists()
    ? {
        upiId: String(publicSnap.data().upiId || DEFAULT_UPI_ID),
        whatsapp: String(publicSnap.data().whatsapp || DEFAULT_WHATSAPP),
        prices: {
          m1: Number(publicSnap.data().prices?.m1) || DEFAULT_PRICES.m1,
          m3: Number(publicSnap.data().prices?.m3) || DEFAULT_PRICES.m3,
          perm: Number(publicSnap.data().prices?.perm) || DEFAULT_PRICES.perm,
        },
        stock: {
          m1: Boolean(publicSnap.data().stock?.m1),
          m3: Boolean(publicSnap.data().stock?.m3),
          perm: Boolean(publicSnap.data().stock?.perm),
        },
      }
    : { ...FALLBACK_PUBLIC_CONFIG };

  return { orders, codes, usedCodeKeys, settings, publicConfig };
}

function queryOrders() {
  return query(collection(db, 'orders'), orderBy('createdAt', 'desc'), limit(200));
}

function queryCodes() {
  return query(collection(db, 'codes'), limit(500));
}

export function subscribeAdminOrders(
  onUpdate: (orders: OrderRecord[]) => void,
  onError?: (err: unknown) => void
): Unsubscribe {
  return onSnapshot(
    queryOrders(),
    (snap) => {
      const orders: OrderRecord[] = snap.docs.map((d) => {
        const data = d.data();
        return {
          id: String(data.id || d.id),
          plan: data.plan as PlanKey,
          amount: Number(data.amount) || 0,
          utr: String(data.utr || ''),
          phone: String(data.phone || ''),
          status: data.status as OrderStatusValue,
          code: String(data.code || ''),
          note: String(data.note || ''),
          timeLabel: String(data.timeLabel || ''),
          sheetSynced: Boolean(data.sheetSynced),
        };
      });
      onUpdate(orders);
    },
    (error) => {
      onError?.(error);
    }
  );
}

export async function syncPublicStockFromState(
  codes: CodeRecord[],
  orders: OrderRecord[],
  settings: AdminStoreSettings
): Promise<StockMap> {
  const counts = computeStockCounts(codes, orders);
  const stock: StockMap = counts.available;
  try {
    await setDoc(doc(db, 'config', 'public'), {
      upiId: settings.upiId,
      whatsapp: settings.whatsapp,
      prices: settings.prices,
      stock,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, 'config/public');
  }
  return stock;
}

export async function approveOrderWithCode(params: {
  order: OrderRecord;
  availableCode: CodeRecord;
  apkUrl: string;
}): Promise<string> {
  const { order, availableCode, apkUrl } = params;
  const codeKey = normalizeCodeKey(availableCode.code);
  if (!codeKey) {
    throw new Error('Invalid activation code format.');
  }
  try {
    await runTransaction(db, async (tx) => {
      const orderRef = doc(db, 'orders', order.id);
      const statusRef = doc(db, 'orderStatus', order.id);
      const codeRef = doc(db, 'codes', availableCode.id);
      const usedCodeRef = doc(db, 'usedCodes', codeKey);

      const [orderSnap, codeSnap, usedCodeSnap] = await Promise.all([
        tx.get(orderRef),
        tx.get(codeRef),
        tx.get(usedCodeRef),
      ]);
      if (!orderSnap.exists()) throw new Error('Order not found.');
      if (orderSnap.data().status !== 'pending') throw new Error('Order already processed.');
      if (!codeSnap.exists() || codeSnap.data().usedBy !== '') {
        throw new Error('Selected activation code is no longer available.');
      }
      if (usedCodeSnap.exists()) {
        throw new Error('This activation code was already permanently delivered to another order and cannot be reused.');
      }

      tx.set(usedCodeRef, {
        code: availableCode.code.trim(),
        plan: order.plan,
        orderId: order.id,
        usedAt: serverTimestamp(),
      });

      tx.update(codeRef, {
        usedBy: order.id,
        updatedAt: serverTimestamp(),
      });

      tx.update(orderRef, {
        status: 'approved',
        code: availableCode.code,
        sheetSynced: false,
        updatedAt: serverTimestamp(),
      });

      tx.update(statusRef, {
        status: 'approved',
        code: availableCode.code,
        apkUrl,
        updatedAt: serverTimestamp(),
      });
    });
    return codeKey;
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `orders/${order.id}`);
  }
}

export async function rejectCustomerOrder(orderId: string, note = ''): Promise<void> {
  const batch = writeBatch(db);
  batch.update(doc(db, 'orders', orderId), {
    status: 'rejected',
    note: note.slice(0, 300),
    sheetSynced: false,
    updatedAt: serverTimestamp(),
  });
  batch.update(doc(db, 'orderStatus', orderId), {
    status: 'rejected',
    updatedAt: serverTimestamp(),
  });
  try {
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `orders/${orderId}`);
  }
}

export async function addCodesBatch(
  entries: Array<{ plan: PlanKey; code: string; usedBy: string }>,
  existingCodes: CodeRecord[],
  usedKeys: Set<string>
): Promise<{ added: number; skippedDuplicates: number }> {
  const { toAdd, skippedCount } = filterNewUniqueCodes(entries, existingCodes, usedKeys);
  if (toAdd.length === 0) return { added: 0, skippedDuplicates: skippedCount };

  // Write in chunks of 400 to respect Firestore batch limit (500)
  for (let i = 0; i < toAdd.length; i += 400) {
    const chunk = toAdd.slice(i, i + 400);
    const batch = writeBatch(db);
    for (const entry of chunk) {
      const id = makeCodeDocId(entry.plan, entry.code);
      batch.set(doc(db, 'codes', id), {
        plan: entry.plan,
        code: entry.code.trim(),
        usedBy: entry.usedBy.trim(),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    try {
      await batch.commit();
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'codes');
    }
  }
  return { added: toAdd.length, skippedDuplicates: skippedCount };
}

export async function removeCode(codeId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'codes', codeId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `codes/${codeId}`);
  }
}

export async function saveAdminAndPublicSettings(
  settings: AdminStoreSettings,
  codes: CodeRecord[],
  orders: OrderRecord[]
): Promise<StockMap> {
  const counts = computeStockCounts(codes, orders);
  const batch = writeBatch(db);

  batch.set(doc(db, 'config', 'settings'), {
    apkUrl: settings.apkUrl.trim().slice(0, 500),
    ownerEmail: settings.ownerEmail.trim().slice(0, 160),
    sheetId: settings.sheetId.trim().slice(0, 128),
    sheetName: settings.sheetName.trim().slice(0, 120),
    upiId: settings.upiId.trim(),
    whatsapp: settings.whatsapp.replace(/\D/g, '').slice(0, 15),
    prices: settings.prices,
    updatedAt: serverTimestamp(),
  });

  batch.set(doc(db, 'config', 'public'), {
    upiId: settings.upiId.trim(),
    whatsapp: settings.whatsapp.replace(/\D/g, '').slice(0, 15),
    prices: settings.prices,
    stock: counts.available,
    updatedAt: serverTimestamp(),
  });

  try {
    await batch.commit();
    return counts.available;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, 'config/settings');
  }
}

export async function markOrdersSynced(orderIds: string[]): Promise<void> {
  if (orderIds.length === 0) return;
  for (let i = 0; i < orderIds.length; i += 400) {
    const batch = writeBatch(db);
    for (const id of orderIds.slice(i, i + 400)) {
      batch.update(doc(db, 'orders', id), {
        sheetSynced: true,
        updatedAt: serverTimestamp(),
      });
    }
    try {
      await batch.commit();
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, 'orders');
    }
  }
}

export async function updateSingleOrderNote(orderId: string, note: string): Promise<void> {
  try {
    await updateDoc(doc(db, 'orders', orderId), {
      note: note.slice(0, 300),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `orders/${orderId}`);
  }
}
