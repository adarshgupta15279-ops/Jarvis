import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { User } from 'firebase/auth';
import {
  ArrowLeft,
  CheckCircle2,
  Download,
  ExternalLink,
  FileSpreadsheet,
  KeyRound,
  LogOut,
  Plus,
  RefreshCw,
  Save,
  Settings as SettingsIcon,
  ShieldAlert,
  Trash2,
  Upload,
  XCircle,
  ShoppingBag,
} from 'lucide-react';
import {
  ADMIN_OWNER_EMAIL,
  auth,
  clearAccessToken,
  getAccessToken,
  googleSignIn,
  initAuth,
  logout,
} from '../lib/firebase';
import {
  addCodesBatch,
  approveOrderWithCode,
  checkIsAdminUser,
  FALLBACK_ADMIN_SETTINGS,
  fetchAdminDashboardData,
  markOrdersSynced,
  rejectCustomerOrder,
  removeCode,
  saveAdminAndPublicSettings,
  subscribeAdminOrders,
  syncPublicStockFromState,
  type AdminStoreSettings,
} from '../lib/firestoreService';
import {
  buildUsedCodesSet,
  buildWhatsappUrl,
  computeStockCounts,
  extractSpreadsheetId,
  isValidUpiId,
  parseBulkCodesInput,
  pickNextUnusedCode,
  type CodeRecord,
  type OrderRecord,
  type PlanKey,
} from '../lib/jarvisLogic';
import {
  createJarvisSpreadsheet,
  getSpreadsheetMeta,
  pullCodesFromSheet,
  pullSettingsFromSheet,
  pushCodesToSheet,
  pushOrdersToSheet,
  pushSettingsToSheet,
  SheetsAuthError,
} from '../lib/sheetsService';
import { ConfirmModal } from './ConfirmModal';

interface AdminPanelProps {
  onBackStore: () => void;
}

type AdminTab = 'orders' | 'codes' | 'sheets' | 'settings';

interface PendingConfirm {
  title: string;
  description: string;
  confirmLabel: string;
  danger?: boolean;
  action: () => Promise<void>;
}

const PLAN_LABELS: Record<PlanKey, string> = {
  m1: '1 Month',
  m3: '3 Months',
  perm: 'Permanent',
};

export function AdminPanel({ onBackStore }: AdminPanelProps) {
  const [isCheckingAuth, setIsCheckingAuth] = useState(true);
  const [user, setUser] = useState<User | null>(null);
  const [hasSheetsToken, setHasSheetsToken] = useState(false);
  const [isAdmin, setIsAdmin] = useState(false);
  const [isSigningIn, setIsSigningIn] = useState(false);
  const [authNotice, setAuthNotice] = useState<string | null>(null);

  const [tab, setTab] = useState<AdminTab>('orders');
  const [loadingData, setLoadingData] = useState(false);
  const [busyAction, setBusyAction] = useState(false);
  const [toast, setToast] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const [orders, setOrders] = useState<OrderRecord[]>([]);
  const [codes, setCodes] = useState<CodeRecord[]>([]);
  const [usedCodeKeys, setUsedCodeKeys] = useState<string[]>([]);
  const [settings, setSettings] = useState<AdminStoreSettings>({ ...FALLBACK_ADMIN_SETTINGS });

  // Add codes form
  const [newCodePlan, setNewCodePlan] = useState<PlanKey>('m1');
  const [bulkCodesText, setBulkCodesText] = useState('');
  const [codeFilter, setCodeFilter] = useState<'all' | PlanKey>('all');

  // Sheets form
  const [sheetInput, setSheetInput] = useState('');
  const [sheetTabsInfo, setSheetTabsInfo] = useState<string[]>([]);

  // Confirm modal
  const [confirmState, setConfirmState] = useState<PendingConfirm | null>(null);

  const notify = useCallback((type: 'ok' | 'err', text: string) => {
    setToast({ type, text });
    setTimeout(() => {
      setToast((prev) => (prev?.text === text ? null : prev));
    }, 5000);
  }, []);

  const vaultSyncedRef = useRef(false);

  const loadData = useCallback(async () => {
    setLoadingData(true);
    try {
      const data = await fetchAdminDashboardData();
      setOrders(data.orders);
      setCodes(data.codes);
      setUsedCodeKeys(data.usedCodeKeys);
      setSettings(data.settings);
      setSheetInput(data.settings.sheetId);
      setLoadingData(false);

      // Run private server vault sync once in the background so Admin orders load instantaneously
      if (!vaultSyncedRef.current) {
        vaultSyncedRef.current = true;
        void (async () => {
          try {
            const idToken = await auth.currentUser?.getIdToken();
            if (!idToken) return;
            const vaultRes = await fetch('/api/admin/vault-codes', {
              headers: { Authorization: `Bearer ${idToken}` },
            });
            if (!vaultRes.ok) return;
            const payload = (await vaultRes.json()) as {
              codes?: Array<{ plan: PlanKey; code: string; usedBy: string }>;
              usedKeys?: string[];
            };
            const queued = Array.isArray(payload.codes) ? payload.codes : [];
            const serverUsedKeys = Array.isArray(payload.usedKeys) ? payload.usedKeys : [];
            const mergedUsed = Array.from(new Set([...data.usedCodeKeys, ...serverUsedKeys]));
            if (serverUsedKeys.length > 0) {
              setUsedCodeKeys(mergedUsed);
            }
            if (queued.length > 0) {
              const usedSet = buildUsedCodesSet(data.codes, data.orders, mergedUsed);
              const { added } = await addCodesBatch(queued, data.codes, usedSet);
              if (added > 0) {
                const refreshed = await fetchAdminDashboardData();
                setOrders(refreshed.orders);
                setCodes(refreshed.codes);
                setUsedCodeKeys(Array.from(new Set([...refreshed.usedCodeKeys, ...serverUsedKeys])));
                void syncPublicStockFromState(refreshed.codes, refreshed.orders, refreshed.settings);
                notify('ok', `Auto-loaded ${added} fresh activation code(s) into Firebase and updated live stock.`);
              }
            }
          } catch (vaultErr) {
            console.warn('Vault auto-sync skipped:', vaultErr);
          }
        })();
      }
    } catch (err) {
      notify('err', err instanceof Error ? err.message : 'Failed to load admin data.');
      setLoadingData(false);
    }
  }, [notify]);

  useEffect(() => {
    const unsub = initAuth(
      (signedInUser) => {
        setUser(signedInUser);
        setHasSheetsToken(Boolean(getAccessToken()));
        setIsCheckingAuth(false);
      },
      (signedInUser) => {
        setUser(signedInUser);
        setHasSheetsToken(false);
        setIsCheckingAuth(false);
      },
      () => {
        setUser(null);
        setHasSheetsToken(false);
        setIsAdmin(false);
        setIsCheckingAuth(false);
      }
    );
    return unsub;
  }, []);

  useEffect(() => {
    let active = true;
    if (!user) {
      setIsAdmin(false);
      return;
    }
    void checkIsAdminUser(user.uid, user.email, user.emailVerified).then((allowed) => {
      if (!active) return;
      setIsAdmin(allowed);
      if (allowed) {
        void loadData();
      }
    });
    return () => {
      active = false;
    };
  }, [user, loadData]);

  // Live listener so new customer payments appear instantly for 1-tap approval
  useEffect(() => {
    if (!isAdmin) return;
    return subscribeAdminOrders((liveOrders) => {
      setOrders(liveOrders);
    });
  }, [isAdmin]);

  const handleGoogleSignIn = async () => {
    setIsSigningIn(true);
    setAuthNotice(null);
    try {
      const { user: signedIn } = await googleSignIn();
      setUser(signedIn);
      setHasSheetsToken(true);
      const allowed = await checkIsAdminUser(signedIn.uid, signedIn.email, signedIn.emailVerified);
      setIsAdmin(allowed);
      if (allowed) {
        await loadData();
      }
    } catch {
      setAuthNotice('Sign-in was cancelled or blocked. Please allow pop-ups and try again.');
    } finally {
      setIsSigningIn(false);
    }
  };

  const handleSignOut = async () => {
    await logout();
    setUser(null);
    setHasSheetsToken(false);
    setIsAdmin(false);
    setOrders([]);
    setCodes([]);
    setUsedCodeKeys([]);
  };

  const handleSheetsError = (err: unknown) => {
    if (err instanceof SheetsAuthError) {
      clearAccessToken();
      setHasSheetsToken(false);
      notify('err', 'Google Sheets session expired. Please click "Reconnect Google Sheets".');
      return;
    }
    notify('err', err instanceof Error ? err.message : 'Google Sheets request failed.');
  };

  const requireSheetsToken = (): string | null => {
    const token = getAccessToken();
    if (!token) {
      setHasSheetsToken(false);
      notify('err', 'Please reconnect with Google to authorize Google Sheets access.');
      return null;
    }
    return token;
  };

  const usedCodesSet = useMemo(
    () => buildUsedCodesSet(codes, orders, usedCodeKeys),
    [codes, orders, usedCodeKeys]
  );
  const stockCounts = useMemo(() => computeStockCounts(codes, orders), [codes, orders]);
  const pendingOrders = useMemo(() => orders.filter((o) => o.status === 'pending'), [orders]);
  const recentOrders = useMemo(
    () => orders.filter((o) => o.status !== 'pending').slice(0, 50),
    [orders]
  );

  const filteredCodes = useMemo(
    () => (codeFilter === 'all' ? codes : codes.filter((c) => c.plan === codeFilter)),
    [codes, codeFilter]
  );

  // Order actions
  const handleApproveOrder = async (order: OrderRecord) => {
    const freeCode = pickNextUnusedCode(codes, order.plan, usedCodesSet);
    if (!freeCode) {
      notify('err', `No fresh unused activation codes left for ${PLAN_LABELS[order.plan]}. Add new codes first.`);
      return;
    }

    setBusyAction(true);
    try {
      const lockedKey = await approveOrderWithCode({
        order,
        availableCode: freeCode,
        apkUrl: '',
      });
      const updatedOrders = orders.map((o) =>
        o.id === order.id ? { ...o, status: 'approved' as const, code: freeCode.code, sheetSynced: false } : o
      );
      const updatedCodes = codes.map((c) =>
        c.id === freeCode.id ? { ...c, usedBy: order.id } : c
      );
      setOrders(updatedOrders);
      setCodes(updatedCodes);
      setUsedCodeKeys((prev) => (prev.includes(lockedKey) ? prev : [...prev, lockedKey]));
      void syncPublicStockFromState(updatedCodes, updatedOrders, settings);
      notify('ok', `Approved! Permanently locked and sent ${freeCode.code} live to the buyer. It can never be reused.`);
    } catch (err) {
      notify('err', err instanceof Error ? err.message : 'Approval failed.');
    } finally {
      setBusyAction(false);
    }
  };

  const requestRejectOrder = (order: OrderRecord) => {
    setConfirmState({
      title: 'Reject Order?',
      description: `Reject order for ${PLAN_LABELS[order.plan]} (₹${order.amount}, UTR ${order.utr})? The customer will immediately see that payment could not be verified.`,
      confirmLabel: 'Reject Order',
      danger: true,
      action: async () => {
        setBusyAction(true);
        try {
          await rejectCustomerOrder(order.id);
          const updatedOrders = orders.map((o) =>
            o.id === order.id ? { ...o, status: 'rejected' as const, sheetSynced: false } : o
          );
          setOrders(updatedOrders);
          await syncPublicStockFromState(codes, updatedOrders, settings);
          notify('ok', `Order ${order.utr} marked as rejected.`);
        } catch (err) {
          notify('err', err instanceof Error ? err.message : 'Rejection failed.');
        } finally {
          setBusyAction(false);
          setConfirmState(null);
        }
      },
    });
  };

  // Code management
  const handleAddCodes = async (e: React.FormEvent) => {
    e.preventDefault();
    const entries = parseBulkCodesInput(bulkCodesText, newCodePlan);
    if (entries.length === 0) {
      notify('err', 'Paste at least one activation code (3+ characters).');
      return;
    }

    setBusyAction(true);
    try {
      const { added, skippedDuplicates } = await addCodesBatch(entries, codes, usedCodesSet);
      setBulkCodesText('');
      const refreshed = await fetchAdminDashboardData();
      setCodes(refreshed.codes);
      setOrders(refreshed.orders);
      setUsedCodeKeys(refreshed.usedCodeKeys);
      await syncPublicStockFromState(refreshed.codes, refreshed.orders, refreshed.settings);
      if (added === 0 && skippedDuplicates > 0) {
        notify('err', `Blocked ${skippedDuplicates} duplicate or already-used code(s). Only brand-new unused codes can be added.`);
      } else {
        const skipNote = skippedDuplicates > 0 ? ` (blocked ${skippedDuplicates} duplicate/used)` : '';
        notify('ok', `Added ${added} fresh ${PLAN_LABELS[newCodePlan]} code(s)${skipNote} and updated live stock.`);
      }
    } catch (err) {
      notify('err', err instanceof Error ? err.message : 'Failed to add codes.');
    } finally {
      setBusyAction(false);
    }
  };

  const requestDeleteCode = (item: CodeRecord) => {
    setConfirmState({
      title: 'Delete Activation Code?',
      description: `Remove unused code "${item.code}" (${PLAN_LABELS[item.plan]}) from Firestore?`,
      confirmLabel: 'Delete Code',
      danger: true,
      action: async () => {
        setBusyAction(true);
        try {
          await removeCode(item.id);
          const updatedCodes = codes.filter((c) => c.id !== item.id);
          setCodes(updatedCodes);
          await syncPublicStockFromState(updatedCodes, orders, settings);
          notify('ok', 'Code deleted and live stock updated.');
        } catch (err) {
          notify('err', err instanceof Error ? err.message : 'Delete failed.');
        } finally {
          setBusyAction(false);
          setConfirmState(null);
        }
      },
    });
  };

  // Settings save
  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isValidUpiId(settings.upiId)) {
      notify('err', 'Please enter a valid UPI ID (example: 8574266803@fam).');
      return;
    }
    const waDigits = settings.whatsapp.replace(/\D/g, '');
    if (waDigits.length < 10 || waDigits.length > 15) {
      notify('err', 'Please enter a valid WhatsApp number with country code (digits only).');
      return;
    }

    setBusyAction(true);
    try {
      const nextSettings: AdminStoreSettings = {
        ...settings,
        whatsapp: waDigits,
      };
      await saveAdminAndPublicSettings(nextSettings, codes, orders);
      setSettings(nextSettings);
      notify('ok', 'Settings saved to Firebase and published to the live storefront.');
    } catch (err) {
      notify('err', err instanceof Error ? err.message : 'Failed to save settings.');
    } finally {
      setBusyAction(false);
    }
  };

  // Google Sheets actions
  const handleCreateSheet = async () => {
    const token = requireSheetsToken();
    if (!token) return;

    setBusyAction(true);
    try {
      const meta = await createJarvisSpreadsheet(token, {
        upiId: settings.upiId,
        apkUrl: settings.apkUrl,
        ownerEmail: settings.ownerEmail || user?.email || ADMIN_OWNER_EMAIL,
        whatsapp: settings.whatsapp,
        prices: settings.prices,
      });
      const updatedSettings: AdminStoreSettings = {
        ...settings,
        sheetId: meta.spreadsheetId,
        sheetName: meta.title,
      };
      await saveAdminAndPublicSettings(updatedSettings, codes, orders);
      setSettings(updatedSettings);
      setSheetInput(meta.spreadsheetId);
      setSheetTabsInfo(meta.sheetTitles);
      notify('ok', `Created Google Sheet "${meta.title}" with Settings, Codes, and Orders tabs!`);
    } catch (err) {
      handleSheetsError(err);
    } finally {
      setBusyAction(false);
    }
  };

  const handleConnectExistingSheet = async (e: React.FormEvent) => {
    e.preventDefault();
    const token = requireSheetsToken();
    if (!token) return;

    const extracted = extractSpreadsheetId(sheetInput);
    if (!extracted) {
      notify('err', 'Paste a valid Google Sheets URL or Spreadsheet ID.');
      return;
    }

    setBusyAction(true);
    try {
      const meta = await getSpreadsheetMeta(token, extracted);
      const updatedSettings: AdminStoreSettings = {
        ...settings,
        sheetId: meta.spreadsheetId,
        sheetName: meta.title,
      };
      await saveAdminAndPublicSettings(updatedSettings, codes, orders);
      setSettings(updatedSettings);
      setSheetInput(meta.spreadsheetId);
      setSheetTabsInfo(meta.sheetTitles);
      notify('ok', `Connected to "${meta.title}" (${meta.sheetTitles.join(', ')})`);
    } catch (err) {
      handleSheetsError(err);
    } finally {
      setBusyAction(false);
    }
  };

  const confirmPushOrders = () => {
    if (!settings.sheetId) {
      notify('err', 'Connect or create a Google Sheet first.');
      return;
    }
    setConfirmState({
      title: 'Push Orders to Google Sheet?',
      description: `This will replace the Orders tab in "${settings.sheetName || settings.sheetId}" with all ${orders.length} order(s) from Firebase (matching Code.gs columns A–I).`,
      confirmLabel: 'Push Orders',
      action: async () => {
        const token = requireSheetsToken();
        if (!token) {
          setConfirmState(null);
          return;
        }
        setBusyAction(true);
        try {
          const count = await pushOrdersToSheet(token, settings.sheetId, orders);
          await markOrdersSynced(orders.map((o) => o.id));
          setOrders((prev) => prev.map((o) => ({ ...o, sheetSynced: true })));
          notify('ok', `Synced ${count} order(s) to Google Sheets Orders tab.`);
        } catch (err) {
          handleSheetsError(err);
        } finally {
          setBusyAction(false);
          setConfirmState(null);
        }
      },
    });
  };

  const confirmPushCodes = () => {
    if (!settings.sheetId) {
      notify('err', 'Connect or create a Google Sheet first.');
      return;
    }
    setConfirmState({
      title: 'Push Activation Codes to Google Sheet?',
      description: `This will replace the Codes tab in "${settings.sheetName || settings.sheetId}" with all ${codes.length} code(s) from Firebase.`,
      confirmLabel: 'Push Codes',
      action: async () => {
        const token = requireSheetsToken();
        if (!token) {
          setConfirmState(null);
          return;
        }
        setBusyAction(true);
        try {
          const count = await pushCodesToSheet(token, settings.sheetId, codes);
          notify('ok', `Synced ${count} code(s) to Google Sheets Codes tab.`);
        } catch (err) {
          handleSheetsError(err);
        } finally {
          setBusyAction(false);
          setConfirmState(null);
        }
      },
    });
  };

  const confirmPullCodes = () => {
    if (!settings.sheetId) {
      notify('err', 'Connect or create a Google Sheet first.');
      return;
    }
    setConfirmState({
      title: 'Import Codes from Google Sheet?',
      description: `Reads the Codes tab from "${settings.sheetName || settings.sheetId}" and adds any new codes into Firebase (existing codes are kept).`,
      confirmLabel: 'Import Codes',
      action: async () => {
        const token = requireSheetsToken();
        if (!token) {
          setConfirmState(null);
          return;
        }
        setBusyAction(true);
        try {
          const sheetCodes = await pullCodesFromSheet(token, settings.sheetId);
          const { added, skippedDuplicates } = await addCodesBatch(sheetCodes, codes, usedCodesSet);
          const refreshed = await fetchAdminDashboardData();
          setCodes(refreshed.codes);
          setOrders(refreshed.orders);
          setUsedCodeKeys(refreshed.usedCodeKeys);
          await syncPublicStockFromState(refreshed.codes, refreshed.orders, refreshed.settings);
          const skipNote = skippedDuplicates > 0 ? `, blocked ${skippedDuplicates} duplicate/already-used` : '';
          notify('ok', `Imported ${added} fresh code(s) from Google Sheets (${sheetCodes.length} found${skipNote}).`);
        } catch (err) {
          handleSheetsError(err);
        } finally {
          setBusyAction(false);
          setConfirmState(null);
        }
      },
    });
  };

  const confirmPushSettings = () => {
    if (!settings.sheetId) {
      notify('err', 'Connect or create a Google Sheet first.');
      return;
    }
    setConfirmState({
      title: 'Push Settings to Google Sheet?',
      description: `Updates the Settings tab in "${settings.sheetName || settings.sheetId}" with your UPI ID, WhatsApp number, and plan prices from Firebase.`,
      confirmLabel: 'Push Settings',
      action: async () => {
        const token = requireSheetsToken();
        if (!token) {
          setConfirmState(null);
          return;
        }
        setBusyAction(true);
        try {
          await pushSettingsToSheet(token, settings.sheetId, {
            upiId: settings.upiId,
            apkUrl: settings.apkUrl,
            ownerEmail: settings.ownerEmail,
            whatsapp: settings.whatsapp,
            prices: settings.prices,
          });
          notify('ok', 'Settings pushed to Google Sheets Settings tab.');
        } catch (err) {
          handleSheetsError(err);
        } finally {
          setBusyAction(false);
          setConfirmState(null);
        }
      },
    });
  };

  const confirmPullSettings = () => {
    if (!settings.sheetId) {
      notify('err', 'Connect or create a Google Sheet first.');
      return;
    }
    setConfirmState({
      title: 'Pull Settings from Google Sheet?',
      description: `Loads UPI_ID, OWNER_EMAIL, WHATSAPP, and plan prices from "${settings.sheetName || settings.sheetId}" and updates Firebase.`,
      confirmLabel: 'Pull Settings',
      action: async () => {
        const token = requireSheetsToken();
        if (!token) {
          setConfirmState(null);
          return;
        }
        setBusyAction(true);
        try {
          const pulled = await pullSettingsFromSheet(token, settings.sheetId, {
            upiId: settings.upiId,
            apkUrl: settings.apkUrl,
            ownerEmail: settings.ownerEmail,
            whatsapp: settings.whatsapp,
            prices: settings.prices,
          });
          const merged: AdminStoreSettings = {
            ...settings,
            ...pulled,
          };
          await saveAdminAndPublicSettings(merged, codes, orders);
          setSettings(merged);
          notify('ok', 'Settings updated from Google Sheets and published to storefront.');
        } catch (err) {
          handleSheetsError(err);
        } finally {
          setBusyAction(false);
          setConfirmState(null);
        }
      },
    });
  };

  // Loading auth gate
  if (isCheckingAuth) {
    return (
      <div className="min-h-screen flex items-center justify-center p-6 text-[#93a9d6]">
        <RefreshCw className="w-6 h-6 animate-spin mr-2 text-[#22d3ee]" />
        <span>Checking authentication…</span>
      </div>
    );
  }

  // Signed-out connect screen (Workspace integration guideline)
  if (!user) {
    return (
      <div className="min-h-screen flex items-center justify-center p-5">
        <div className="w-full max-w-md rounded-3xl border border-[#1d3a7a] bg-[#0b1736] p-8 text-center shadow-2xl">
          <img
            src="/assets/jarvis-logo.png"
            alt="Jarvis"
            className="w-16 h-16 rounded-2xl mx-auto mb-4 shadow-[0_0_24px_rgba(59,130,246,0.55)]"
          />
          <h1 className="text-2xl font-extrabold text-white mb-2">Jarvis Admin &amp; Sheets</h1>
          <p className="text-sm text-[#93a9d6] mb-6 leading-relaxed">
            Sign in with your owner Google account to verify UPI payments in 1 tap, send strictly one unique activation code live to each buyer, and sync orders with <b className="text-white">Google Sheets</b>.
          </p>

          {authNotice && (
            <p role="alert" className="text-xs text-red-400 bg-red-500/10 border border-red-400/30 rounded-xl p-3 mb-4">
              {authNotice}
            </p>
          )}

          <button
            type="button"
            onClick={() => void handleGoogleSignIn()}
            disabled={isSigningIn}
            className="gsi-material-button w-full"
          >
            <svg width="20" height="20" viewBox="0 0 48 48" aria-hidden="true">
              <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z" />
              <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z" />
              <path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z" />
              <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z" />
            </svg>
            <span>{isSigningIn ? 'Signing in…' : 'Sign in with Google'}</span>
          </button>

          <button
            type="button"
            onClick={onBackStore}
            className="mt-5 inline-flex items-center gap-1.5 text-sm text-[#93a9d6] hover:text-white cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Back to Jarvis storefront</span>
          </button>
        </div>
      </div>
    );
  }

  // Signed in but unauthorized account
  if (!isAdmin) {
    return (
      <div className="min-h-screen flex items-center justify-center p-5">
        <div className="w-full max-w-md rounded-3xl border border-red-400/30 bg-[#0b1736] p-8 text-center">
          <ShieldAlert className="w-12 h-12 text-red-400 mx-auto mb-3" />
          <h1 className="text-xl font-bold text-white mb-2">Admin Access Required</h1>
          <p className="text-sm text-[#93a9d6] mb-5">
            Signed in as <b className="text-white">{user.email}</b>, which does not have admin permission. Sign in with the owner account (<b className="text-white">{ADMIN_OWNER_EMAIL}</b>).
          </p>
          <div className="flex flex-wrap justify-center gap-3">
            <button
              type="button"
              onClick={() => void handleSignOut()}
              className="rounded-full bg-white/10 border border-[#1d3a7a] px-5 py-2.5 text-sm font-semibold text-white hover:bg-white/15 cursor-pointer"
            >
              Sign out
            </button>
            <button
              type="button"
              onClick={onBackStore}
              className="rounded-full bg-gradient-to-r from-[#fbbf24] to-[#f59e0b] px-5 py-2.5 text-sm font-bold text-[#1a1200] cursor-pointer"
            >
              Back to Store
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen pb-16">
      <div className="max-w-6xl mx-auto px-4 py-5">
        {/* Top Admin Header */}
        <header className="flex flex-wrap items-center gap-3 pb-5 border-b border-[#1d3a7a]">
          <button
            type="button"
            onClick={onBackStore}
            className="inline-flex items-center gap-1.5 rounded-full border border-[#1d3a7a] bg-white/5 px-3.5 py-2 text-sm text-[#eaf2ff] hover:bg-white/10 cursor-pointer transition"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Storefront</span>
          </button>

          <img
            src="/assets/jarvis-logo.png"
            alt="Jarvis"
            className="w-9 h-9 rounded-xl"
          />
          <div>
            <h1 className="text-lg font-extrabold text-white leading-tight">Jarvis Admin Panel</h1>
            <p className="text-xs text-[#93a9d6]">{user.email}</p>
          </div>

          <div className="ml-auto flex flex-wrap items-center gap-2">
            {!hasSheetsToken && (
              <button
                type="button"
                onClick={() => void handleGoogleSignIn()}
                className="inline-flex items-center gap-1.5 rounded-full bg-[#22d3ee]/15 border border-[#22d3ee]/50 px-3.5 py-2 text-xs font-bold text-[#22d3ee] hover:bg-[#22d3ee]/25 cursor-pointer"
              >
                <FileSpreadsheet className="w-3.5 h-3.5" />
                <span>Reconnect Google Sheets</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => void loadData()}
              disabled={loadingData}
              className="inline-flex items-center gap-1.5 rounded-full border border-[#1d3a7a] bg-white/5 px-3.5 py-2 text-xs font-semibold text-white hover:bg-white/10 cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loadingData ? 'animate-spin' : ''}`} />
              <span>Refresh</span>
            </button>
            <button
              type="button"
              onClick={() => void handleSignOut()}
              className="inline-flex items-center gap-1.5 rounded-full border border-[#1d3a7a] bg-white/5 px-3.5 py-2 text-xs font-semibold text-[#93a9d6] hover:text-white cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>Sign out</span>
            </button>
          </div>
        </header>

        {/* Feedback Banner */}
        {toast && (
          <div
            role="status"
            className={`mt-4 rounded-xl border px-4 py-3 text-sm font-medium ${
              toast.type === 'ok'
                ? 'border-[#4ade80]/40 bg-[#4ade80]/10 text-[#4ade80]'
                : 'border-red-400/40 bg-red-500/10 text-red-300'
            }`}
          >
            {toast.text}
          </div>
        )}

        {/* KPI Cards */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 mt-5">
          <div className="rounded-2xl border border-[#1d3a7a] bg-[#0b1736] p-4">
            <div className="text-xs text-[#93a9d6] uppercase tracking-wider">Pending Orders</div>
            <div className="text-3xl font-extrabold text-[#fbbf24] mt-1">{pendingOrders.length}</div>
          </div>
          <div className="rounded-2xl border border-[#1d3a7a] bg-[#0b1736] p-4">
            <div className="text-xs text-[#93a9d6] uppercase tracking-wider">1M Free Codes</div>
            <div className="text-3xl font-extrabold text-[#22d3ee] mt-1">{stockCounts.free.m1}</div>
          </div>
          <div className="rounded-2xl border border-[#1d3a7a] bg-[#0b1736] p-4">
            <div className="text-xs text-[#93a9d6] uppercase tracking-wider">3M Free Codes</div>
            <div className={`text-3xl font-extrabold mt-1 ${stockCounts.free.m3 === 0 ? 'text-red-400' : 'text-[#22d3ee]'}`}>
              {stockCounts.free.m3}
            </div>
            {stockCounts.free.m3 === 0 && (
              <div className="text-[11px] font-bold text-red-400 mt-0.5">OUT OF STOCK</div>
            )}
          </div>
          <div className="rounded-2xl border border-[#1d3a7a] bg-[#0b1736] p-4">
            <div className="text-xs text-[#93a9d6] uppercase tracking-wider">Permanent Free Codes</div>
            <div className="text-3xl font-extrabold text-[#4ade80] mt-1">{stockCounts.free.perm}</div>
          </div>
        </div>

        {/* Navigation Tabs */}
        <div className="flex flex-wrap gap-2 mt-6 mb-5" role="tablist" aria-label="Admin sections">
          {(
            [
              { id: 'orders', label: `Orders (${pendingOrders.length})`, icon: ShoppingBag },
              { id: 'codes', label: `Codes (${codes.length})`, icon: KeyRound },
              { id: 'sheets', label: 'Google Sheets Sync', icon: FileSpreadsheet },
              { id: 'settings', label: 'Settings', icon: SettingsIcon },
            ] as const
          ).map((item) => {
            const Icon = item.icon;
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                role="tab"
                type="button"
                aria-selected={active}
                onClick={() => setTab(item.id)}
                className={`inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold cursor-pointer transition ${
                  active
                    ? 'bg-gradient-to-r from-[#22d3ee] to-[#3b82f6] text-[#031026]'
                    : 'border border-[#1d3a7a] bg-[#0b1736] text-[#93a9d6] hover:text-white'
                }`}
              >
                <Icon className="w-4 h-4" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </div>

        {/* Tab: Orders */}
        {tab === 'orders' && (
          <div className="space-y-6">
            <section className="rounded-2xl border border-[#1d3a7a] bg-[#0b1736] p-5">
              <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
                <h2 className="text-lg font-bold text-white">Pending Verification Queue</h2>
                <span className="inline-flex items-center gap-1.5 rounded-full border border-[#4ade80]/35 bg-[#4ade80]/10 px-3 py-1 text-[11px] font-semibold text-[#4ade80]">
                  <span className="h-1.5 w-1.5 rounded-full bg-[#4ade80] animate-pulse" />
                  Live · 1-Tap Approve
                </span>
              </div>
              {pendingOrders.length === 0 ? (
                <p className="text-sm text-[#93a9d6] py-6 text-center">
                  No pending payments right now. New UPI submissions will appear here live.
                </p>
              ) : (
                <div className="space-y-3">
                  {pendingOrders.map((order) => (
                    <div
                      key={order.id}
                      className="rounded-xl border border-[#1d3a7a] bg-[#050b1f] p-4 flex flex-col md:flex-row md:items-center gap-4"
                    >
                      <div className="flex-1 grid grid-cols-2 sm:grid-cols-4 gap-3 text-sm">
                        <div>
                          <div className="text-xs text-[#93a9d6]">Plan / Amount</div>
                          <div className="font-bold text-white">
                            {PLAN_LABELS[order.plan]} · ₹{order.amount}
                          </div>
                        </div>
                        <div>
                          <div className="text-xs text-[#93a9d6]">12-digit UTR</div>
                          <div className="font-mono font-bold text-[#fbbf24] select-all">
                            {order.utr}
                          </div>
                        </div>
                        <div>
                          <div className="text-xs text-[#93a9d6]">WhatsApp</div>
                          {order.phone ? (
                            <a
                              href={buildWhatsappUrl(
                                `91${order.phone}`,
                                `Jarvis Order Update: UTR ${order.utr}`
                              )}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="text-[#4ade80] hover:underline font-medium"
                            >
                              +91 {order.phone}
                            </a>
                          ) : (
                            <span className="text-[#93a9d6]">—</span>
                          )}
                        </div>
                        <div>
                          <div className="text-xs text-[#93a9d6]">Time (IST)</div>
                          <div className="text-[#eaf2ff]">{order.timeLabel}</div>
                        </div>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          disabled={busyAction}
                          onClick={() => void handleApproveOrder(order)}
                          className="inline-flex items-center gap-1.5 rounded-full bg-[#4ade80] px-4 py-2 text-xs font-bold text-[#04210f] hover:brightness-105 disabled:opacity-50 cursor-pointer"
                        >
                          <CheckCircle2 className="w-4 h-4" />
                          <span>Approve</span>
                        </button>
                        <button
                          type="button"
                          disabled={busyAction}
                          onClick={() => requestRejectOrder(order)}
                          className="inline-flex items-center gap-1.5 rounded-full border border-red-400/50 bg-red-500/10 px-4 py-2 text-xs font-bold text-red-300 hover:bg-red-500/20 disabled:opacity-50 cursor-pointer"
                        >
                          <XCircle className="w-4 h-4" />
                          <span>Reject</span>
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>

            <section className="rounded-2xl border border-[#1d3a7a] bg-[#0b1736] p-5 overflow-x-auto">
              <h2 className="text-lg font-bold text-white mb-4">Recent Processed Orders</h2>
              {recentOrders.length === 0 ? (
                <p className="text-sm text-[#93a9d6] py-6 text-center">No processed orders yet.</p>
              ) : (
                <table className="w-full text-sm text-left min-w-[680px]">
                  <thead className="text-xs uppercase text-[#93a9d6] border-b border-[#1d3a7a]">
                    <tr>
                      <th className="py-2 pr-3">Time</th>
                      <th className="py-2 pr-3">Plan</th>
                      <th className="py-2 pr-3">UTR</th>
                      <th className="py-2 pr-3">Status</th>
                      <th className="py-2 pr-3">Assigned Code</th>
                      <th className="py-2">Sheet</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#1d3a7a]/50">
                    {recentOrders.map((order) => (
                      <tr key={order.id}>
                        <td className="py-2.5 pr-3 text-[#93a9d6]">{order.timeLabel}</td>
                        <td className="py-2.5 pr-3 font-medium text-white">
                          {PLAN_LABELS[order.plan]} (₹{order.amount})
                        </td>
                        <td className="py-2.5 pr-3 font-mono text-[#eaf2ff]">{order.utr}</td>
                        <td className="py-2.5 pr-3">
                          <span
                            className={`rounded-full px-2.5 py-0.5 text-xs font-bold ${
                              order.status === 'approved'
                                ? 'bg-[#4ade80]/15 text-[#4ade80]'
                                : 'bg-red-500/15 text-red-400'
                            }`}
                          >
                            {order.status}
                          </span>
                        </td>
                        <td className="py-2.5 pr-3 font-mono text-[#22d3ee]">{order.code || '—'}</td>
                        <td className="py-2.5 text-xs text-[#93a9d6]">
                          {order.sheetSynced ? 'Synced' : 'Pending'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </section>
          </div>
        )}

        {/* Tab: Codes */}
        {tab === 'codes' && (
          <div className="space-y-6">
            <form
              onSubmit={handleAddCodes}
              className="rounded-2xl border border-[#1d3a7a] bg-[#0b1736] p-5 space-y-4"
            >
              <h2 className="text-lg font-bold text-white">Add Activation Codes</h2>
              <div className="grid grid-cols-1 md:grid-cols-[200px_1fr] gap-4">
                <div>
                  <label htmlFor="code-plan" className="block text-xs text-[#93a9d6] mb-1.5">
                    Plan
                  </label>
                  <select
                    id="code-plan"
                    value={newCodePlan}
                    onChange={(e) => setNewCodePlan(e.target.value as PlanKey)}
                    className="w-full rounded-xl border border-[#1d3a7a] bg-[#050b1f] px-3 py-2.5 text-sm text-white focus:outline-none focus:border-[#22d3ee]"
                  >
                    <option value="m1">1 Month (₹{settings.prices.m1})</option>
                    <option value="m3">
                      3 Months (₹{settings.prices.m3}){stockCounts.free.m3 === 0 ? ' — Out of Stock' : ''}
                    </option>
                    <option value="perm">Permanent (₹{settings.prices.perm})</option>
                  </select>
                </div>
                <div>
                  <label htmlFor="bulk-codes" className="block text-xs text-[#93a9d6] mb-1.5">
                    Codes (one per line or comma-separated — serial numbers like <span className="font-mono text-[#22d3ee]">0001 </span> are auto-removed)
                  </label>
                  <textarea
                    id="bulk-codes"
                    rows={5}
                    value={bulkCodesText}
                    onChange={(e) => setBulkCodesText(e.target.value)}
                    placeholder={'XXXX-XXXX-XXXX-XXXX\n0001 XXXX-XXXX-XXXX-XXXX'}
                    className="w-full rounded-xl border border-[#1d3a7a] bg-[#050b1f] px-3 py-2.5 text-sm font-mono text-white placeholder:text-[#93a9d6]/50 focus:outline-none focus:border-[#22d3ee]"
                  />
                </div>
              </div>
              <button
                type="submit"
                disabled={busyAction}
                className="inline-flex items-center gap-2 rounded-full bg-gradient-to-r from-[#fbbf24] to-[#f59e0b] px-6 py-2.5 text-sm font-bold text-[#1a1200] cursor-pointer disabled:opacity-50"
              >
                <Plus className="w-4 h-4" />
                <span>Add Codes &amp; Update Stock</span>
              </button>
            </form>

            <section className="rounded-2xl border border-[#1d3a7a] bg-[#0b1736] p-5 overflow-x-auto">
              <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
                <h2 className="text-lg font-bold text-white">Code Inventory</h2>
                <div className="flex gap-2">
                  {(['all', 'm1', 'm3', 'perm'] as const).map((f) => (
                    <button
                      key={f}
                      type="button"
                      onClick={() => setCodeFilter(f)}
                      className={`rounded-full px-3 py-1 text-xs font-semibold cursor-pointer ${
                        codeFilter === f
                          ? 'bg-[#22d3ee] text-[#031026]'
                          : 'bg-white/5 text-[#93a9d6] hover:text-white'
                      }`}
                    >
                      {f === 'all' ? 'All' : PLAN_LABELS[f]}
                    </button>
                  ))}
                </div>
              </div>

              {filteredCodes.length === 0 ? (
                <p className="text-sm text-[#93a9d6] py-6 text-center">
                  No codes found. Add codes above or import them from Google Sheets.
                </p>
              ) : (
                <table className="w-full text-sm text-left min-w-[520px]">
                  <thead className="text-xs uppercase text-[#93a9d6] border-b border-[#1d3a7a]">
                    <tr>
                      <th className="py-2 pr-3">Plan</th>
                      <th className="py-2 pr-3">Code</th>
                      <th className="py-2 pr-3">Status</th>
                      <th className="py-2 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#1d3a7a]/50">
                    {filteredCodes.map((item) => (
                      <tr key={item.id}>
                        <td className="py-2.5 pr-3 text-white font-medium">{PLAN_LABELS[item.plan]}</td>
                        <td className="py-2.5 pr-3 font-mono text-[#22d3ee]">{item.code}</td>
                        <td className="py-2.5 pr-3">
                          {item.usedBy ? (
                            <span className="text-xs font-semibold text-[#fbbf24]">
                              Used · Locked Forever ({item.usedBy.slice(0, 8)}…)
                            </span>
                          ) : (
                            <span className="text-xs font-bold text-[#4ade80]">Available</span>
                          )}
                        </td>
                        <td className="py-2.5 text-right">
                          {!item.usedBy && (
                            <button
                              type="button"
                              onClick={() => requestDeleteCode(item)}
                              aria-label={`Delete code ${item.code}`}
                              className="rounded-lg p-1.5 text-red-400 hover:bg-red-500/15 cursor-pointer"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </section>
          </div>
        )}

        {/* Tab: Google Sheets Sync */}
        {tab === 'sheets' && (
          <div className="space-y-6">
            <section className="rounded-2xl border border-[#1d3a7a] bg-[#0b1736] p-5 space-y-4">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <h2 className="text-lg font-bold text-white">Connect Google Sheet</h2>
                  <p className="text-sm text-[#93a9d6] mt-1">
                    Uses the exact 3-tab structure from your Apps Script: <b className="text-white">Settings</b>, <b className="text-white">Codes</b>, and <b className="text-white">Orders</b>.
                  </p>
                </div>
                {settings.sheetId && (
                  <a
                    href={`https://docs.google.com/spreadsheets/d/${settings.sheetId}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 rounded-full bg-[#4ade80]/15 border border-[#4ade80]/40 px-4 py-2 text-xs font-bold text-[#4ade80] hover:bg-[#4ade80]/25"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    <span>Open Connected Sheet</span>
                  </a>
                )}
              </div>

              {!hasSheetsToken && (
                <div className="rounded-xl border border-[#fbbf24]/40 bg-[#fbbf24]/10 p-4 flex flex-wrap items-center justify-between gap-3">
                  <p className="text-sm text-[#fbbf24]">
                    Your browser session needs Google Sheets authorization to read or write spreadsheets.
                  </p>
                  <button
                    type="button"
                    onClick={() => void handleGoogleSignIn()}
                    className="rounded-full bg-[#fbbf24] px-4 py-2 text-xs font-bold text-[#1a1200] cursor-pointer"
                  >
                    Authorize Google Sheets
                  </button>
                </div>
              )}

              <form onSubmit={handleConnectExistingSheet} className="flex flex-col sm:flex-row gap-2.5">
                <input
                  type="text"
                  value={sheetInput}
                  onChange={(e) => setSheetInput(e.target.value)}
                  placeholder="Paste Google Sheet URL or Spreadsheet ID…"
                  aria-label="Google Sheet URL or ID"
                  className="flex-1 rounded-xl border border-[#1d3a7a] bg-[#050b1f] px-4 py-2.5 text-sm text-white placeholder:text-[#93a9d6]/60 focus:outline-none focus:border-[#22d3ee]"
                />
                <button
                  type="submit"
                  disabled={busyAction || !hasSheetsToken}
                  className="rounded-full border border-[#1d3a7a] bg-white/10 px-5 py-2.5 text-sm font-semibold text-white hover:bg-white/15 disabled:opacity-50 cursor-pointer shrink-0"
                >
                  Connect Existing Sheet
                </button>
                <button
                  type="button"
                  disabled={busyAction || !hasSheetsToken}
                  onClick={() => void handleCreateSheet()}
                  className="rounded-full bg-gradient-to-r from-[#fbbf24] to-[#f59e0b] px-5 py-2.5 text-sm font-bold text-[#1a1200] disabled:opacity-50 cursor-pointer shrink-0"
                >
                  + Create New Jarvis Sheet
                </button>
              </form>

              {settings.sheetId && (
                <p className="text-xs text-[#93a9d6]">
                  Connected: <b className="text-white">{settings.sheetName || settings.sheetId}</b>
                  {sheetTabsInfo.length > 0 && ` · Tabs: ${sheetTabsInfo.join(', ')}`}
                </p>
              )}
            </section>

            <section className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              <div className="rounded-2xl border border-[#1d3a7a] bg-[#0b1736] p-5 flex flex-col justify-between gap-4">
                <div>
                  <h3 className="font-bold text-white mb-1">Orders Tab</h3>
                  <p className="text-xs text-[#93a9d6]">
                    Export all {orders.length} Firebase order(s) into columns A–I (`id | time | plan | amount | utr | phone | status | code | note`).
                  </p>
                </div>
                <button
                  type="button"
                  disabled={busyAction || !hasSheetsToken || !settings.sheetId}
                  onClick={confirmPushOrders}
                  className="inline-flex items-center justify-center gap-2 rounded-full bg-[#22d3ee] px-4 py-2.5 text-xs font-bold text-[#031026] disabled:opacity-45 cursor-pointer"
                >
                  <Upload className="w-4 h-4" />
                  <span>Push Orders to Sheet</span>
                </button>
              </div>

              <div className="rounded-2xl border border-[#1d3a7a] bg-[#0b1736] p-5 flex flex-col justify-between gap-4">
                <div>
                  <h3 className="font-bold text-white mb-1">Codes Tab</h3>
                  <p className="text-xs text-[#93a9d6]">
                    Sync activation codes between Firebase and your Google Sheet (`plan | code | usedBy`).
                  </p>
                </div>
                <div className="flex flex-col gap-2">
                  <button
                    type="button"
                    disabled={busyAction || !hasSheetsToken || !settings.sheetId}
                    onClick={confirmPullCodes}
                    className="inline-flex items-center justify-center gap-2 rounded-full bg-[#4ade80] px-4 py-2 text-xs font-bold text-[#04210f] disabled:opacity-45 cursor-pointer"
                  >
                    <Download className="w-4 h-4" />
                    <span>Import Codes from Sheet</span>
                  </button>
                  <button
                    type="button"
                    disabled={busyAction || !hasSheetsToken || !settings.sheetId}
                    onClick={confirmPushCodes}
                    className="inline-flex items-center justify-center gap-2 rounded-full border border-[#1d3a7a] bg-white/10 px-4 py-2 text-xs font-semibold text-white disabled:opacity-45 cursor-pointer"
                  >
                    <Upload className="w-4 h-4" />
                    <span>Push Codes to Sheet</span>
                  </button>
                </div>
              </div>

              <div className="rounded-2xl border border-[#1d3a7a] bg-[#0b1736] p-5 flex flex-col justify-between gap-4">
                <div>
                  <h3 className="font-bold text-white mb-1">Settings Tab</h3>
                  <p className="text-xs text-[#93a9d6]">
                    Keep UPI ID, WhatsApp number, and plan prices synced between Firebase and Sheets.
                  </p>
                </div>
                <div className="flex flex-col gap-2">
                  <button
                    type="button"
                    disabled={busyAction || !hasSheetsToken || !settings.sheetId}
                    onClick={confirmPullSettings}
                    className="inline-flex items-center justify-center gap-2 rounded-full bg-white/10 border border-[#1d3a7a] px-4 py-2 text-xs font-semibold text-white disabled:opacity-45 cursor-pointer"
                  >
                    <Download className="w-4 h-4" />
                    <span>Pull Settings from Sheet</span>
                  </button>
                  <button
                    type="button"
                    disabled={busyAction || !hasSheetsToken || !settings.sheetId}
                    onClick={confirmPushSettings}
                    className="inline-flex items-center justify-center gap-2 rounded-full border border-[#1d3a7a] bg-white/10 px-4 py-2 text-xs font-semibold text-white disabled:opacity-45 cursor-pointer"
                  >
                    <Upload className="w-4 h-4" />
                    <span>Push Settings to Sheet</span>
                  </button>
                </div>
              </div>
            </section>
          </div>
        )}

        {/* Tab: Settings */}
        {tab === 'settings' && (
          <form
            onSubmit={handleSaveSettings}
            className="rounded-2xl border border-[#1d3a7a] bg-[#0b1736] p-6 space-y-5 max-w-2xl"
          >
            <h2 className="text-lg font-bold text-white">Store &amp; Delivery Settings</h2>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label htmlFor="s-upi" className="block text-xs text-[#93a9d6] mb-1">
                  UPI ID
                </label>
                <input
                  id="s-upi"
                  type="text"
                  required
                  value={settings.upiId}
                  onChange={(e) => setSettings({ ...settings, upiId: e.target.value })}
                  className="w-full rounded-xl border border-[#1d3a7a] bg-[#050b1f] px-3.5 py-2.5 text-sm text-white focus:outline-none focus:border-[#22d3ee]"
                />
              </div>

              <div>
                <label htmlFor="s-wa" className="block text-xs text-[#93a9d6] mb-1">
                  WhatsApp Number (digits with country code)
                </label>
                <input
                  id="s-wa"
                  type="text"
                  required
                  value={settings.whatsapp}
                  onChange={(e) => setSettings({ ...settings, whatsapp: e.target.value.replace(/\D/g, '') })}
                  className="w-full rounded-xl border border-[#1d3a7a] bg-[#050b1f] px-3.5 py-2.5 text-sm text-white focus:outline-none focus:border-[#22d3ee]"
                />
              </div>
            </div>

            <div className="rounded-xl border border-[#22d3ee]/30 bg-[#22d3ee]/10 px-4 py-3 text-xs text-[#eaf2ff]">
              <b className="text-[#22d3ee]">Code-only delivery active:</b> Approving an order sends strictly <b className="text-white">one unused activation code</b> live to the buyer&apos;s screen (no APK link is sent).
            </div>

            <div>
              <label htmlFor="s-email" className="block text-xs text-[#93a9d6] mb-1">
                Owner Email
              </label>
              <input
                id="s-email"
                type="email"
                value={settings.ownerEmail}
                onChange={(e) => setSettings({ ...settings, ownerEmail: e.target.value })}
                className="w-full rounded-xl border border-[#1d3a7a] bg-[#050b1f] px-3.5 py-2.5 text-sm text-white focus:outline-none focus:border-[#22d3ee]"
              />
            </div>

            <div>
              <div className="text-xs text-[#93a9d6] mb-2">Plan Prices (INR)</div>
              <div className="grid grid-cols-3 gap-3">
                {(['m1', 'm3', 'perm'] as const).map((key) => (
                  <div key={key}>
                    <label htmlFor={`price-${key}`} className="block text-xs text-[#eaf2ff] mb-1">
                      {PLAN_LABELS[key]}
                    </label>
                    <input
                      id={`price-${key}`}
                      type="number"
                      min={1}
                      max={100000}
                      required
                      value={settings.prices[key]}
                      onChange={(e) =>
                        setSettings({
                          ...settings,
                          prices: { ...settings.prices, [key]: Number(e.target.value) || 1 },
                        })
                      }
                      className="w-full rounded-xl border border-[#1d3a7a] bg-[#050b1f] px-3 py-2 text-sm text-white focus:outline-none focus:border-[#22d3ee]"
                    />
                  </div>
                ))}
              </div>
            </div>

            <button
              type="submit"
              disabled={busyAction}
              className="inline-flex items-center gap-2 rounded-full bg-gradient-to-r from-[#fbbf24] to-[#f59e0b] px-6 py-3 text-sm font-bold text-[#1a1200] cursor-pointer disabled:opacity-50"
            >
              <Save className="w-4 h-4" />
              <span>Save Settings &amp; Update Store</span>
            </button>
          </form>
        )}
      </div>

      {confirmState && (
        <ConfirmModal
          title={confirmState.title}
          description={confirmState.description}
          confirmLabel={confirmState.confirmLabel}
          danger={confirmState.danger}
          busy={busyAction}
          onConfirm={() => void confirmState.action()}
          onCancel={() => setConfirmState(null)}
        />
      )}
    </div>
  );
}
