import { useEffect, useMemo, useRef, useState } from 'react';
import { ShieldCheck, Check, Copy, MessageCircle, ExternalLink, KeyRound, Camera } from 'lucide-react';
import {
  buildUpiUri,
  buildWhatsappUrl,
  isValidPhoneOptional,
  isValidUtr,
  normalizePhone,
  normalizeUtr,
  PLANS,
  type LangCode,
  type PlanKey,
} from '../lib/jarvisLogic';
import { getPolicies, translate } from '../lib/i18n';
import {
  FALLBACK_PUBLIC_CONFIG,
  submitCustomerOrder,
  subscribeOrderStatus,
  subscribePublicConfig,
  type PublicStoreConfig,
} from '../lib/firestoreService';
import { UpiQrCode } from './UpiQrCode';
import { ChatWidget } from './ChatWidget';
import { LegalDialog } from './LegalDialog';

interface StorefrontProps {
  onNavigateAdmin: () => void;
}

interface VerifiedOrderView {
  orderId: string;
  plan: PlanKey;
  amount: number;
  code: string;
}

const FEATURES = [
  { icon: '🎬', title: 'Video Editing Mode', descKey: 'बोलकर वीडियो एडिट करें' },
  { icon: '📷', title: 'Live Camera', descKey: 'कैमरे में जो दिखे, उसे समझे' },
  { icon: '📍', title: 'Live Location', descKey: 'लोकेशन के हिसाब से मदद' },
  { icon: '🎞️', title: 'Video Reading Mode', descKey: 'वीडियो देखकर जवाब दे' },
  { icon: '📱', title: 'Advanced Phone Control', descKey: 'फ़ोन का पूरा कंट्रोल' },
  { icon: '🛵', title: 'Rapido Booking', descKey: 'बोलकर राइड बुक करें' },
  { icon: '🎙️', title: 'Voice Assistant', descKey: 'हिंदी और English में बात करें' },
  { icon: '🚀', title: 'Fast & Smart', descKey: 'तेज़ और सटीक जवाब' },
];

const FAQS = [
  { q: 'पेमेंट के बाद कोड कब मिलेगा?', a: 'पेमेंट करके 12 अंकों का UTR डालें। वेरिफ़ाई होते ही तुरंत इसी स्क्रीन पर आपका 1 नया एक्टिवेशन कोड और कॉपी बटन दिख जाएगा।' },
  { q: 'कोड से ID कैसे एक्टिवेट करें?', a: 'कॉपी बटन से अपना कोड कॉपी करें, फिर ऐप में जाकर जैसा है वैसा ही पेस्ट करें (बड़े अक्षर, बिना स्पेस)। आपकी ID तुरंत एक्टिव हो जाएगी।' },
  { q: 'क्या मुझे सिर्फ़ एक कोड मिलेगा?', a: 'हाँ, सुरक्षा के लिए हर वेरिफ़ाइड पेमेंट पर सिर्फ़ 1 यूनीक और नया एक्टिवेशन कोड दिया जाता है। पूरा कोड कभी शेयर नहीं किया जाता।' },
  { q: 'कोड काम नहीं कर रहा या पैसे कट गए?', a: 'घबराएँ नहीं। स्क्रीनशॉट या UTR नंबर के साथ नीचे WhatsApp पर भेजें, हम तुरंत मदद करेंगे।' },
];

const STORAGE_LANG = 'jl';
const STORAGE_PENDING_ORDER = 'jo';
const STORAGE_LAST_UTR = 'ju';
const STORAGE_VERIFIED_ORDER = 'jv';

export function Storefront({ onNavigateAdmin }: StorefrontProps) {
  const [lang, setLang] = useState<LangCode>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_LANG);
      if (saved === 'hi' || saved === 'en' || saved === 'kn' || saved === 'te') return saved;
    } catch {
      // Ignore storage errors
    }
    return 'hi';
  });

  const [config, setConfig] = useState<PublicStoreConfig>(FALLBACK_PUBLIC_CONFIG);
  const [selectedPlanKey, setSelectedPlanKey] = useState<PlanKey>('perm');
  const [utr, setUtr] = useState('');
  const [phone, setPhone] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [pendingOrderId, setPendingOrderId] = useState<string | null>(() => {
    try {
      return localStorage.getItem(STORAGE_PENDING_ORDER);
    } catch {
      return null;
    }
  });
  const [pendingUtr, setPendingUtr] = useState<string>(() => {
    try {
      return localStorage.getItem(STORAGE_LAST_UTR) || '';
    } catch {
      return '';
    }
  });
  const [verified, setVerified] = useState<VerifiedOrderView | null>(() => {
    try {
      const raw = localStorage.getItem(STORAGE_VERIFIED_ORDER);
      return raw ? (JSON.parse(raw) as VerifiedOrderView) : null;
    } catch {
      return null;
    }
  });
  const [copied, setCopied] = useState(false);
  const [chatOpen, setChatOpen] = useState(false);
  const [legalKey, setLegalKey] = useState<'terms' | 'privacy' | 'refund' | 'contact' | null>(null);
  const [videoAvailable, setVideoAvailable] = useState(false);
  const [autoGateway, setAutoGateway] = useState(false);
  const [gatewayBusyLabel, setGatewayBusyLabel] = useState('');
  const [gatewayConfirmedId, setGatewayConfirmedId] = useState('');

  const payboxRef = useRef<HTMLDivElement | null>(null);
  const t = (s: string) => translate(lang, s);
  const utrDigitsCount = utr.length;
  const utrReady = utrDigitsCount === 12;

  const handlePasteUtr = async () => {
    try {
      const text = await navigator.clipboard.readText();
      const cleaned = normalizeUtr(text);
      if (cleaned) {
        setUtr(cleaned);
        setErrorMsg('');
      }
    } catch {
      // Clipboard blocked in some browsers; user can paste directly into the field
    }
  };

  useEffect(() => {
    document.documentElement.lang = lang;
    try {
      localStorage.setItem(STORAGE_LANG, lang);
    } catch {
      // Ignore storage errors
    }
  }, [lang]);

  useEffect(() => {
    return subscribePublicConfig(setConfig);
  }, []);

  // Only show demo video section when /jarvis.mp4 is an actual video asset
  useEffect(() => {
    let active = true;
    fetch('/jarvis.mp4', { method: 'HEAD' })
      .then((res) => {
        const ct = res.headers.get('content-type') || '';
        if (active && res.ok && ct.startsWith('video/')) {
          setVideoAvailable(true);
        }
      })
      .catch(() => {
        // Keep hidden when video is not present
      });
    return () => {
      active = false;
    };
  }, []);

  // Detect whether official zero-UTR automatic payment gateway is enabled on the server
  useEffect(() => {
    let active = true;
    fetch('/api/payments/mode')
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { autoGateway?: boolean } | null) => {
        if (active && data?.autoGateway === true) {
          setAutoGateway(true);
        }
      })
      .catch(() => {
        // Keep direct UPI mode quietly
      });
    return () => {
      active = false;
    };
  }, []);

  // Listen to real-time order verification status using secret unguessable orderId
  useEffect(() => {
    if (!pendingOrderId) return;
    const unsub = subscribeOrderStatus(
      pendingOrderId,
      (statusSnap) => {
        if (!statusSnap) return;
        if (statusSnap.status === 'approved') {
          const verifiedData: VerifiedOrderView = {
            orderId: statusSnap.orderId,
            plan: statusSnap.plan,
            amount: statusSnap.amount,
            code: statusSnap.code,
          };
          setVerified(verifiedData);
          setPendingOrderId(null);
          setErrorMsg('');
          try {
            localStorage.removeItem(STORAGE_PENDING_ORDER);
            localStorage.setItem(STORAGE_VERIFIED_ORDER, JSON.stringify(verifiedData));
          } catch {
            // Ignore
          }
        } else if (statusSnap.status === 'rejected') {
          setPendingOrderId(null);
          setErrorMsg(t('पेमेंट नहीं मिल पाया या UTR सही नहीं है। कृपया WhatsApp पर स्क्रीनशॉट भेजें।'));
          try {
            localStorage.removeItem(STORAGE_PENDING_ORDER);
          } catch {
            // Ignore
          }
        }
      },
      () => {
        // Keep waiting gently on transient errors
      }
    );
    return unsub;
  }, [pendingOrderId]);

  const selectedPlan = useMemo(
    () => PLANS.find((p) => p.key === selectedPlanKey) || PLANS[2],
    [selectedPlanKey]
  );
  const selectedPrice = config.prices[selectedPlan.key] || selectedPlan.defaultPrice;
  const selectedInStock = config.stock[selectedPlan.key];
  const upiUri = useMemo(
    () => buildUpiUri(config.upiId, selectedPlan.key, selectedPrice),
    [config.upiId, selectedPlan.key, selectedPrice]
  );

  const generalWaUrl = buildWhatsappUrl(config.whatsapp, 'Jarvis Help: I need help');
  const proofWaUrl = buildWhatsappUrl(
    config.whatsapp,
    `Jarvis payment done. Plan: ${selectedPlan.key}, Amount: Rs ${selectedPrice}${pendingUtr || utr ? `, UTR: ${pendingUtr || utr}` : ''}${pendingOrderId ? `, Order ID: ${pendingOrderId.slice(0, 8)}` : ''}. Please verify and send my activation code.`
  );
  const policies = useMemo(() => getPolicies(config.whatsapp), [config.whatsapp]);

  const handlePlanSelect = (key: PlanKey) => {
    setSelectedPlanKey(key);
    setErrorMsg('');
    if (payboxRef.current) {
      payboxRef.current.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  };

  const handleSubmitOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedInStock || submitting) return;

    const cleanUtr = normalizeUtr(utr);
    if (!isValidUtr(cleanUtr)) {
      setErrorMsg(t('कृपया सही 12 अंकों का UTR नंबर डालें।'));
      return;
    }

    const cleanPhone = normalizePhone(phone);
    if (!isValidPhoneOptional(cleanPhone)) {
      setErrorMsg(t('कृपया सही 10 अंकों का WhatsApp नंबर डालें या खाली छोड़ें।'));
      return;
    }

    setErrorMsg('');
    setSubmitting(true);
    try {
      const result = await submitCustomerOrder({
        plan: selectedPlan.key,
        amount: selectedPrice,
        utr: cleanUtr,
        phone: cleanPhone,
      });
      setPendingOrderId(result.orderId);
      setPendingUtr(result.utr);
      setVerified(null);
      setUtr('');
      try {
        localStorage.setItem(STORAGE_PENDING_ORDER, result.orderId);
        localStorage.setItem(STORAGE_LAST_UTR, result.utr);
        localStorage.removeItem(STORAGE_VERIFIED_ORDER);
      } catch {
        // Ignore
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      if (msg.toLowerCase().includes('permission')) {
        setErrorMsg(t('यह UTR पहले ही इस्तेमाल हो चुका है। सही UTR डालें या WhatsApp करें।'));
      } else {
        setErrorMsg(t('कुछ गड़बड़ हुई, दोबारा कोशिश करें।'));
      }
    } finally {
      setSubmitting(false);
    }
  };

  const loadRazorpayScript = (): Promise<boolean> => {
    return new Promise((resolve) => {
      if ((window as unknown as { Razorpay?: unknown }).Razorpay) {
        resolve(true);
        return;
      }
      const script = document.createElement('script');
      script.src = 'https://checkout.razorpay.com/v1/checkout.js';
      script.async = true;
      script.onload = () => resolve(true);
      script.onerror = () => resolve(false);
      document.body.appendChild(script);
    });
  };

  const handleGatewayCheckout = async () => {
    if (!selectedInStock || submitting) return;

    const cleanPhone = normalizePhone(phone);
    if (!isValidPhoneOptional(cleanPhone)) {
      setErrorMsg(t('कृपया सही 10 अंकों का WhatsApp नंबर डालें या खाली छोड़ें।'));
      return;
    }

    setErrorMsg('');
    setSubmitting(true);
    setGatewayBusyLabel(t('पेमेंट गेटवे खुल रहा है…'));
    try {
      const loaded = await loadRazorpayScript();
      if (!loaded) {
        throw new Error('Could not load secure payment checkout. Please try again.');
      }

      const orderRes = await fetch('/api/payments/create-order', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ plan: selectedPlan.key }),
      });
      const orderData = (await orderRes.json().catch(() => ({}))) as {
        orderId?: string;
        amount?: number;
        currency?: string;
        keyId?: string;
        label?: string;
        error?: string;
      };
      if (!orderRes.ok || !orderData.orderId || !orderData.keyId) {
        throw new Error(orderData.error || t('कुछ गड़बड़ हुई, दोबारा कोशिश करें।'));
      }

      const RazorpayCtor = (
        window as unknown as {
          Razorpay: new (opts: Record<string, unknown>) => { open: () => void };
        }
      ).Razorpay;

      const rzp = new RazorpayCtor({
        key: orderData.keyId,
        amount: orderData.amount,
        currency: orderData.currency || 'INR',
        name: 'Jarvis AI',
        description: `${orderData.label || selectedPlan.key} Activation Code`,
        order_id: orderData.orderId,
        prefill: cleanPhone ? { contact: cleanPhone } : undefined,
        theme: { color: '#22d3ee' },
        modal: {
          ondismiss: () => {
            setSubmitting(false);
            setGatewayBusyLabel('');
          },
        },
        handler: async (resp: {
          razorpay_order_id?: string;
          razorpay_payment_id?: string;
          razorpay_signature?: string;
        }) => {
          setGatewayBusyLabel(t('बैंक से वेरिफ़ाई हो रहा है…'));
          try {
            const verifyRes = await fetch('/api/payments/verify', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify(resp),
            });
            const verifyData = (await verifyRes.json().catch(() => ({}))) as {
              verified?: boolean;
              paymentId?: string;
              orderId?: string;
              utrRef?: string;
              plan?: PlanKey;
              amount?: number;
              code?: string;
              error?: string;
            };
            if (!verifyRes.ok || !verifyData.verified || !verifyData.utrRef) {
              throw new Error(verifyData.error || t('कुछ गड़बड़ हुई, दोबारा कोशिश करें।'));
            }

            if (verifyData.code) {
              const verifiedData: VerifiedOrderView = {
                orderId: verifyData.paymentId || verifyData.orderId || verifyData.utrRef,
                plan: verifyData.plan || selectedPlan.key,
                amount: verifyData.amount || selectedPrice,
                code: verifyData.code,
              };
              setGatewayConfirmedId(verifyData.paymentId || '');
              setPendingOrderId(null);
              setPendingUtr(verifyData.utrRef);
              setVerified(verifiedData);
              setErrorMsg('');
              try {
                localStorage.removeItem(STORAGE_PENDING_ORDER);
                localStorage.setItem(STORAGE_LAST_UTR, verifyData.utrRef);
                localStorage.setItem(STORAGE_VERIFIED_ORDER, JSON.stringify(verifiedData));
              } catch {
                // Ignore
              }
            } else {
              const result = await submitCustomerOrder({
                plan: verifyData.plan || selectedPlan.key,
                amount: verifyData.amount || selectedPrice,
                utr: verifyData.utrRef,
                phone: cleanPhone,
              });
              setGatewayConfirmedId(verifyData.paymentId || '');
              setPendingOrderId(result.orderId);
              setPendingUtr(result.utr);
              setVerified(null);
              try {
                localStorage.setItem(STORAGE_PENDING_ORDER, result.orderId);
                localStorage.setItem(STORAGE_LAST_UTR, result.utr);
                localStorage.removeItem(STORAGE_VERIFIED_ORDER);
              } catch {
                // Ignore
              }
            }
          } catch (err) {
            setErrorMsg(err instanceof Error ? err.message : t('कुछ गड़बड़ हुई, दोबारा कोशिश करें।'));
          } finally {
            setSubmitting(false);
            setGatewayBusyLabel('');
          }
        },
      });
      rzp.open();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : t('कुछ गड़बड़ हुई, दोबारा कोशिश करें।'));
      setSubmitting(false);
      setGatewayBusyLabel('');
    }
  };

  const handleCopyCode = async () => {
    if (!verified?.code) return;
    try {
      await navigator.clipboard.writeText(verified.code);
    } catch {
      const ta = document.createElement('textarea');
      ta.value = verified.code;
      document.body.appendChild(ta);
      ta.select();
      try {
        document.execCommand('copy');
      } catch {
        // Ignore
      }
      ta.remove();
    }
    setCopied(true);
    setTimeout(() => setCopied(false), 2500);
  };

  const handleStartNewOrder = () => {
    setVerified(null);
    setPendingOrderId(null);
    setErrorMsg('');
    try {
      localStorage.removeItem(STORAGE_VERIFIED_ORDER);
      localStorage.removeItem(STORAGE_PENDING_ORDER);
    } catch {
      // Ignore
    }
  };

  return (
    <div className="min-h-screen text-[#eaf2ff]">
      <div className="max-w-[980px] mx-auto px-4 py-4">
        {/* Top Navigation */}
        <header>
          <nav className="flex items-center gap-2.5 pb-4 pt-1">
            <img
              src="/assets/jarvis-logo.png"
              alt="Jarvis"
              className="w-10 h-10 rounded-[11px] shadow-[0_0_18px_rgba(59,130,246,0.6)] shrink-0 object-cover"
            />
            <span className="text-xl font-extrabold tracking-wide text-white">Jarvis</span>

            <select
              aria-label="Language"
              value={lang}
              onChange={(e) => setLang(e.target.value as LangCode)}
              className="ml-auto rounded-full border border-[#1d3a7a] bg-[#0b1736] px-3 py-2 text-sm text-[#eaf2ff] focus:outline-none focus:border-[#22d3ee] cursor-pointer"
            >
              <option value="hi">हिंदी</option>
              <option value="en">English</option>
              <option value="kn">ಕನ್ನಡ</option>
              <option value="te">తెలుగు</option>
            </select>

            <button
              type="button"
              onClick={onNavigateAdmin}
              aria-label="Admin Panel"
              title="Admin Panel"
              className="inline-flex items-center gap-1.5 rounded-full border border-[#1d3a7a] bg-white/5 px-3 py-2 text-xs sm:text-sm font-semibold text-[#93a9d6] hover:text-white hover:bg-white/10 cursor-pointer transition"
            >
              <ShieldCheck className="w-4 h-4 text-[#22d3ee]" />
              <span className="hidden sm:inline">Admin</span>
            </button>

            <a
              href="#buy"
              className="rounded-full bg-gradient-to-r from-[#fbbf24] to-[#f59e0b] px-4 py-2 text-sm font-bold text-[#1a1200] shadow-[0_6px_24px_rgba(245,158,11,0.28)] hover:-translate-y-0.5 transition shrink-0"
            >
              {t('खरीदें')}
            </a>
          </nav>
        </header>

        <main>
          {/* Hero */}
          <section className="grid grid-cols-1 md:grid-cols-[1.3fr_1fr] gap-6 items-center pt-4 pb-2">
            <div>
              <h1 className="text-[34px] sm:text-[42px] md:text-[50px] font-extrabold leading-[1.15] mb-3 bg-gradient-to-r from-white to-[#22d3ee] bg-clip-text text-transparent">
                {t('भारत का सबसे एडवांस्ड AI असिस्टेंट')}
              </h1>
              <p className="text-[#93a9d6] text-base sm:text-lg mb-5">
                {t('Smarter · Faster · More Powerful। बोलिए, और Jarvis आपका फ़ोन चलाए: वीडियो एडिटिंग, लाइव कैमरा, लोकेशन और बहुत कुछ।')}
              </p>
              <div className="flex flex-wrap gap-2.5">
                <a
                  href="#buy"
                  className="inline-block rounded-full bg-gradient-to-r from-[#fbbf24] to-[#f59e0b] px-6 py-3.5 text-base font-bold text-[#1a1200] shadow-[0_6px_24px_rgba(245,158,11,0.3)] hover:-translate-y-0.5 transition"
                >
                  {t('अभी Jarvis पाएँ →')}
                </a>
                {videoAvailable && (
                  <a
                    href="#demo"
                    className="inline-block rounded-full border border-[#1d3a7a] bg-white/10 px-6 py-3.5 text-base font-semibold text-[#eaf2ff] hover:bg-white/15 hover:-translate-y-0.5 transition"
                  >
                    {t('▶ डेमो देखें')}
                  </a>
                )}
              </div>
              <div className="flex flex-wrap gap-2 mt-4">
                <span className="text-[13px] rounded-full border border-[#1d3a7a] bg-white/5 px-3 py-1.5 text-[#93a9d6]">
                  {t('⚡ वेरिफ़ाई होते ही कोड')}
                </span>
                <span className="text-[13px] rounded-full border border-[#1d3a7a] bg-white/5 px-3 py-1.5 text-[#93a9d6]">
                  {t('🔒 UPI से सुरक्षित पेमेंट')}
                </span>
                <span className="text-[13px] rounded-full border border-[#1d3a7a] bg-white/5 px-3 py-1.5 text-[#93a9d6]">
                  {t('🔑 1 यूनीक ID कोड')}
                </span>
              </div>
            </div>

            <div className="flex justify-center">
              <img
                src="/assets/jarvis-robot.jpg"
                alt="Jarvis AI"
                className="w-[240px] max-w-[70%] md:w-[270px] md:max-w-full rounded-[26px] border border-[#1d3a7a] shadow-[0_0_60px_rgba(59,130,246,0.6)] object-cover"
              />
            </div>
          </section>

          {/* Features */}
          <section className="mt-12">
            <h2 className="text-[26px] font-bold text-center text-white mb-1">
              {t('Jarvis क्या-क्या कर सकता है')}
            </h2>
            <p className="text-center text-[#93a9d6] mb-5">{t('एक ऐप, बहुत सारे स्मार्ट मोड')}</p>
            <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
              {FEATURES.map((f) => (
                <div
                  key={f.title}
                  className="rounded-[18px] border border-[#1d3a7a] bg-gradient-to-br from-[#0f2150] to-[#0a1534] p-4"
                >
                  <div className="text-[28px] leading-none mb-2" aria-hidden="true">
                    {f.icon}
                  </div>
                  <b className="block text-sm sm:text-base font-bold text-white mb-0.5">{f.title}</b>
                  <small className="text-xs sm:text-[13px] text-[#93a9d6]">{t(f.descKey)}</small>
                </div>
              ))}
            </div>
          </section>

          {/* How It Works */}
          <section className="mt-12">
            <h2 className="text-[26px] font-bold text-center text-white mb-1">
              {t('कैसे मिलेगा?')}
            </h2>
            <p className="text-center text-[#93a9d6] mb-5">{t('सिर्फ़ 3 आसान स्टेप')}</p>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              {[
                { num: 1, title: 'प्लान चुनें', desc: 'अपने हिसाब का प्लान सेलेक्ट करें' },
                { num: 2, title: 'पेमेंट करें', desc: 'QR स्कैन करें या UPI ऐप से' },
                { num: 3, title: 'एक्टिवेशन कोड पाएँ', desc: 'वेरिफ़ाई होते ही 1 नया कोड इसी स्क्रीन पर' },
              ].map((step) => (
                <div
                  key={step.num}
                  className="rounded-[18px] border border-[#1d3a7a] bg-gradient-to-br from-[#0f2150] to-[#0a1534] p-4"
                >
                  <div className="w-[34px] h-[34px] rounded-full bg-gradient-to-br from-[#22d3ee] to-[#3b82f6] text-[#031026] font-extrabold grid place-items-center mb-2">
                    {step.num}
                  </div>
                  <b className="block font-bold text-white mb-0.5">{t(step.title)}</b>
                  <small className="text-sm text-[#93a9d6]">{t(step.desc)}</small>
                </div>
              ))}
            </div>
          </section>

          {/* Plans */}
          <section id="buy" className="mt-12 scroll-mt-6">
            <h2 className="text-[26px] font-bold text-center text-white mb-1">
              {t('अपना प्लान चुनें')}
            </h2>
            <p className="text-center text-[#93a9d6] mb-6">{t('कोई छुपा चार्ज नहीं')}</p>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
              {PLANS.map((plan) => {
                const isSelected = plan.key === selectedPlanKey;
                const inStock = config.stock[plan.key];
                const price = config.prices[plan.key] || plan.defaultPrice;
                return (
                  <button
                    key={plan.key}
                    type="button"
                    onClick={() => handlePlanSelect(plan.key)}
                    aria-pressed={isSelected}
                    className={`relative text-left rounded-[22px] border-2 bg-gradient-to-br from-[#0f2150] to-[#0a1534] p-5 w-full transition cursor-pointer hover:-translate-y-0.5 ${
                      isSelected
                        ? 'border-[#22d3ee] shadow-[0_0_30px_rgba(34,211,238,0.32)]'
                        : 'border-[#1d3a7a]'
                    } ${inStock ? '' : 'opacity-65'}`}
                  >
                    {plan.badge && inStock && (
                      <span className="absolute -top-3 right-4 rounded-full bg-[#fbbf24] px-3 py-0.5 text-[11px] font-extrabold text-[#1a1200] tracking-wide">
                        {plan.badge}
                      </span>
                    )}
                    {!inStock && (
                      <span className="absolute -top-3 right-4 rounded-full bg-red-500 px-3 py-0.5 text-[11px] font-extrabold text-white tracking-wide">
                        {t('स्टॉक ख़त्म')}
                      </span>
                    )}
                    <div className="flex items-baseline gap-2">
                      <b className="text-[19px] font-bold text-white">{t(plan.nameKey)}</b>
                      {plan.oldPrice && (
                        <s className="text-sm font-semibold text-red-400">₹{plan.oldPrice}</s>
                      )}
                    </div>
                    <div className="text-[38px] font-extrabold text-white leading-tight my-1">
                      ₹{price}{' '}
                      <small className="text-sm font-normal text-[#93a9d6]">{t(plan.unitKey)}</small>
                    </div>
                    <ul className="mt-2 pl-4 list-disc text-sm text-[#93a9d6] space-y-1">
                      {plan.featureKeys.map((fk) => (
                        <li key={fk}>{t(fk)}</li>
                      ))}
                    </ul>
                  </button>
                );
              })}
            </div>
          </section>

          {/* Payment Box */}
          <section className="mt-12">
            <h2 className="text-[26px] font-bold text-center text-white mb-4">{t('पेमेंट')}</h2>
            <div
              ref={payboxRef}
              className="rounded-[22px] border border-[#1d3a7a] bg-[#0b1736] p-5 sm:p-7 text-center"
            >
              {!verified && (
                <>
                  <div className="text-sm text-[#93a9d6]">{t('चुना गया प्लान')}</div>
                  <b className="block text-xl font-bold text-white mt-0.5">
                    {t(selectedPlan.nameKey)}
                  </b>
                  <div className="text-[40px] font-extrabold text-[#fbbf24] leading-tight my-1">
                    ₹{selectedPrice}
                  </div>
                </>
              )}

              {/* Step 1 + 2: Active Checkout Form */}
              {!pendingOrderId && !verified && (
                <div>
                  {!selectedInStock ? (
                    <div className="my-4 rounded-xl border border-red-400/30 bg-red-500/10 p-4 text-sm text-red-300">
                      {t('अभी {n} का प्लान उपलब्ध नहीं है, स्टॉक ख़त्म हो चुका है। जल्द ही दोबारा उपलब्ध होगा।').replace(
                        '{n}',
                        t(selectedPlan.nameKey)
                      )}
                    </div>
                  ) : autoGateway ? (
                    <div className="mt-4 flex flex-col items-center gap-3">
                      <div className="inline-flex items-center gap-1.5 rounded-full border border-[#4ade80]/40 bg-[#4ade80]/10 px-3.5 py-1 text-xs font-bold text-[#4ade80]">
                        <ShieldCheck className="w-4 h-4" />
                        <span>{t('ऑटो-वेरिफ़ाई पेमेंट (बिना UTR नंबर)')}</span>
                      </div>
                      <p className="text-sm text-[#93a9d6] max-w-md">
                        {t('GPay, PhonePe, Paytm या QR से पे करें — पेमेंट होते ही बैंक से अपने आप वेरिफ़ाई हो जाएगा।')}
                      </p>
                      <input
                        type="tel"
                        inputMode="tel"
                        maxLength={10}
                        autoComplete="off"
                        value={phone}
                        onChange={(e) => setPhone(e.target.value.replace(/\D/g, '').slice(0, 10))}
                        placeholder={t('WhatsApp नंबर (ऑप्शनल)')}
                        aria-label={t('WhatsApp नंबर (ऑप्शनल)')}
                        disabled={submitting}
                        className="w-full max-w-[340px] rounded-xl border border-[#1d3a7a] bg-[#050b1f] px-4 py-3 text-center text-base tracking-wide text-white placeholder:text-[#93a9d6]/70 focus:outline-none focus:border-[#22d3ee] disabled:opacity-50"
                      />
                      {errorMsg && (
                        <p role="alert" className="text-sm font-medium text-red-400 max-w-md my-1">
                          {errorMsg}
                        </p>
                      )}
                      <button
                        type="button"
                        onClick={() => void handleGatewayCheckout()}
                        disabled={submitting}
                        className="mt-1 rounded-full bg-gradient-to-r from-[#fbbf24] to-[#f59e0b] px-8 py-3.5 text-base font-bold text-[#1a1200] shadow-[0_6px_24px_rgba(245,158,11,0.3)] hover:-translate-y-0.5 disabled:opacity-45 disabled:cursor-not-allowed cursor-pointer transition"
                      >
                        {submitting ? gatewayBusyLabel || 'Processing…' : `${t('अभी पे करें (ऑटो-वेरिफ़ाई)')} · ₹${selectedPrice}`}
                      </button>
                      <p className="text-xs text-[#93a9d6]/80 max-w-md mt-1">
                        {t('सुरक्षित चेकआउट: हर पेमेंट पर सिर्फ़ 1 नया यूनीक कोड जारी होता है।')}
                      </p>
                    </div>
                  ) : (
                    <>
                      <div className="font-extrabold text-[#22d3ee] text-[17px] mt-4 mb-2">
                        {t('1. QR से पेमेंट करें')}
                      </div>
                      <UpiQrCode upiUri={upiUri} size={220} />
                      <p className="text-sm text-[#93a9d6] mt-1">
                        UPI ID: <b className="text-white select-all">{config.upiId}</b>
                      </p>
                      <div className="my-3">
                        <a
                          href={upiUri}
                          target="_top"
                          className="inline-flex items-center gap-2 rounded-full border border-[#1d3a7a] bg-white/10 px-5 py-2.5 text-sm font-semibold text-[#eaf2ff] hover:bg-white/15 transition"
                        >
                          <ExternalLink className="w-4 h-4" />
                          <span>{t('UPI ऐप खोलें')}</span>
                        </a>
                      </div>
                      <p className="text-sm text-[#93a9d6]">{t('ऊपर दिखी रकम ही भेजें।')}</p>

                      <form onSubmit={handleSubmitOrder} className="mt-5 flex flex-col items-center gap-2.5">
                        <div className="font-extrabold text-[#22d3ee] text-[17px]">
                          {t('2. पेमेंट कन्फ़र्म करके कोड पाएँ')}
                        </div>
                        <p className="text-sm text-[#93a9d6] max-w-md">
                          {t('अपने UPI ऐप की पेमेंट डिटेल से 12 अंकों का UTR / Ref No डालें — वेरिफ़ाई होते ही तुरंत 1 नया कोड इसी स्क्रीन पर दिखेगा।')}
                        </p>
                        <div className="w-full max-w-[340px]">
                          <div className="relative">
                            <input
                              type="text"
                              inputMode="numeric"
                              maxLength={12}
                              autoComplete="off"
                              value={utr}
                              onChange={(e) => {
                                setUtr(normalizeUtr(e.target.value));
                                if (errorMsg) setErrorMsg('');
                              }}
                              placeholder={t('12 अंकों का UTR नंबर')}
                              aria-label={t('12 अंकों का UTR नंबर')}
                              disabled={submitting}
                              className={`w-full rounded-xl border bg-[#050b1f] pl-4 pr-16 py-3 text-center text-base font-mono tracking-wider text-white placeholder:text-[#93a9d6]/70 placeholder:font-sans focus:outline-none disabled:opacity-50 transition ${
                                utrReady
                                  ? 'border-[#4ade80] shadow-[0_0_16px_rgba(74,222,128,0.2)]'
                                  : 'border-[#1d3a7a] focus:border-[#22d3ee]'
                              }`}
                            />
                            <button
                              type="button"
                              onClick={() => void handlePasteUtr()}
                              disabled={submitting}
                              aria-label="UTR पेस्ट करें"
                              className="absolute right-2 top-1/2 -translate-y-1/2 rounded-lg border border-[#1d3a7a] bg-white/10 px-2.5 py-1 text-[11px] font-bold text-[#22d3ee] hover:bg-white/15 cursor-pointer disabled:opacity-40"
                            >
                              {lang === 'en' ? 'Paste' : 'पेस्ट'}
                            </button>
                          </div>
                          <div className="mt-1.5 flex items-center justify-center gap-1.5 text-[11px]">
                            {utrReady ? (
                              <span className="font-bold text-[#4ade80]">
                                ✓ 12/12 {lang === 'en' ? 'UTR ready' : 'UTR तैयार — तुरंत सबमिट करें'}
                              </span>
                            ) : (
                              <span className="text-[#93a9d6]">
                                {utrDigitsCount}/12 {lang === 'en' ? 'digits' : 'अंक'}
                              </span>
                            )}
                          </div>
                        </div>
                        <input
                          type="tel"
                          inputMode="tel"
                          maxLength={10}
                          autoComplete="off"
                          value={phone}
                          onChange={(e) => setPhone(e.target.value.replace(/\D/g, '').slice(0, 10))}
                          placeholder={t('WhatsApp नंबर (ऑप्शनल)')}
                          aria-label={t('WhatsApp नंबर (ऑप्शनल)')}
                          disabled={submitting}
                          className="w-full max-w-[340px] rounded-xl border border-[#1d3a7a] bg-[#050b1f] px-4 py-3 text-center text-base tracking-wide text-white placeholder:text-[#93a9d6]/70 focus:outline-none focus:border-[#22d3ee] disabled:opacity-50"
                        />
                        {errorMsg && (
                          <p role="alert" className="text-sm font-medium text-red-400 max-w-md my-1">
                            {errorMsg}
                          </p>
                        )}
                        <button
                          type="submit"
                          disabled={submitting}
                          className={`mt-1 inline-flex items-center justify-center gap-2 rounded-full bg-gradient-to-r from-[#fbbf24] to-[#f59e0b] px-7 py-3.5 text-base font-bold text-[#1a1200] shadow-[0_6px_24px_rgba(245,158,11,0.3)] hover:-translate-y-0.5 disabled:opacity-55 disabled:cursor-not-allowed disabled:transform-none cursor-pointer transition ${
                            utrReady && !submitting ? 'ring-2 ring-[#4ade80]/60' : ''
                          }`}
                        >
                          {submitting ? (
                            <>
                              <span className="h-4 w-4 rounded-full border-2 border-[#1a1200]/30 border-t-[#1a1200] animate-spin" />
                              <span>{lang === 'en' ? 'Sending UTR fast…' : 'UTR तुरंत भेजा जा रहा है…'}</span>
                            </>
                          ) : (
                            t('पेमेंट सबमिट करें')
                          )}
                        </button>
                        <a
                          href={proofWaUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="mt-1 inline-flex items-center gap-1.5 text-xs font-medium text-[#4ade80] hover:underline"
                        >
                          <MessageCircle className="w-3.5 h-3.5" />
                          <span>{t('UTR नहीं मिल रहा? सीधा WhatsApp पर स्क्रीनशॉट भेजें')}</span>
                        </a>
                        <p className="text-xs text-[#93a9d6]/80 max-w-md mt-1">
                          {t('सुरक्षित चेकआउट: हर पेमेंट पर सिर्फ़ 1 नया यूनीक कोड जारी होता है।')}
                        </p>
                      </form>
                    </>
                  )}
                </div>
              )}

              {/* Waiting for Verification (Live Firestore onSnapshot) */}
              {pendingOrderId && !verified && (
                <div className="mt-5 pt-5 border-t border-dashed border-[#1d3a7a]">
                  <div className="inline-flex items-center gap-2 rounded-full border border-[#22d3ee]/40 bg-[#22d3ee]/10 px-4 py-1.5 text-xs font-semibold text-[#22d3ee] mb-3">
                    <span className="h-2 w-2 rounded-full bg-[#22d3ee] animate-pulse" />
                    <span>{t('ऑर्डर आईडी')}: {pendingOrderId.slice(0, 8).toUpperCase()}</span>
                  </div>
                  <h3 className={`text-xl font-bold mb-2 ${gatewayConfirmedId ? 'text-[#4ade80]' : 'text-[#22d3ee]'}`}>
                    {gatewayConfirmedId ? t('✅ पेमेंट बैंक से पक्का कन्फ़र्म हो गया!') : t('⏳ पेमेंट वेरिफ़ाई हो रहा है…')}
                  </h3>
                  <div className="max-w-sm mx-auto my-3 grid grid-cols-2 gap-2 text-left text-xs">
                    <div className="rounded-xl border border-[#22d3ee]/45 bg-[#22d3ee]/10 px-3 py-2">
                      <div className="font-bold text-[#22d3ee]">
                        {lang === 'en' ? '1. Checking UTR' : '1. UTR जाँच जारी'}
                      </div>
                      <div className="text-[#93a9d6] mt-0.5">
                        {lang === 'en' ? 'Live verification' : 'वेबसाइट पर तुरंत पहुँचा'}
                      </div>
                    </div>
                    <div className="rounded-xl border border-[#1d3a7a] bg-[#050b1f] px-3 py-2">
                      <div className="font-bold text-white">
                        {lang === 'en' ? '2. 1 Unique Code' : '2. सिर्फ़ 1 नया कोड'}
                      </div>
                      <div className="text-[#93a9d6] mt-0.5">
                        {lang === 'en' ? 'Shows right here' : 'जाँच के तुरंत बाद यहीं'}
                      </div>
                    </div>
                  </div>
                  <p className="text-sm text-[#93a9d6] max-w-md mx-auto mb-3">
                    {t('इस पेज को खुला रखें — पेमेंट कन्फ़र्म होते ही आपका 1 नया एक्टिवेशन कोड यहीं तुरंत दिख जाएगा।')}
                  </p>
                  {gatewayConfirmedId && (
                    <p className="text-xs text-[#4ade80] mb-1">
                      Payment ID: <span className="font-mono font-semibold">{gatewayConfirmedId}</span>
                    </p>
                  )}
                  {pendingUtr && (
                    <p className="text-xs text-[#93a9d6] mb-4">
                      Ref: <span className="font-mono text-white font-semibold">{pendingUtr}</span>
                    </p>
                  )}
                  <div className="flex flex-wrap justify-center gap-2.5">
                    <a
                      href={proofWaUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-2 rounded-full bg-[#25d366] px-6 py-3 text-sm font-bold text-[#04210f] shadow-[0_6px_24px_rgba(37,211,102,0.3)] hover:-translate-y-0.5 transition"
                    >
                      <MessageCircle className="w-4 h-4" />
                      <span>{t('स्क्रीनशॉट WhatsApp पर भेजें (जल्दी अप्रूवल)')}</span>
                    </a>
                  </div>
                </div>
              )}

              {/* Approved Order Result: Screenshot-Friendly Single Activation Code Screen */}
              {verified && (
                <div className="py-1">
                  <div className="mx-auto max-w-md rounded-2xl border-2 border-[#4ade80]/55 bg-gradient-to-br from-[#0d224f] to-[#071530] p-5 sm:p-6 shadow-[0_0_40px_rgba(74,222,128,0.18)]">
                    <div className="inline-flex items-center gap-1.5 rounded-full bg-[#4ade80]/15 border border-[#4ade80]/40 px-3 py-1 text-xs font-bold text-[#4ade80] mb-3">
                      <KeyRound className="w-3.5 h-3.5" />
                      <span>{t('सिंगल यूज़ कोड')}</span>
                    </div>

                    <h3 className="text-xl font-extrabold text-[#4ade80] mb-2">
                      {t('✅ पेमेंट वेरिफ़ाई हो गया! धन्यवाद')}
                    </h3>

                    <div className="flex items-center justify-center gap-3 text-xs text-[#93a9d6] mb-4">
                      <span>
                        {t('वेरिफ़ाइड प्लान')}:{' '}
                        <b className="text-white">
                          {t(PLANS.find((p) => p.key === verified.plan)?.nameKey || '1 महीना')}
                        </b>{' '}
                        (₹{verified.amount})
                      </span>
                      <span aria-hidden="true">•</span>
                      <span>
                        {t('ऑर्डर आईडी')}:{' '}
                        <b className="font-mono text-white">{verified.orderId.slice(0, 8).toUpperCase()}</b>
                      </span>
                    </div>

                    <p className="text-sm text-[#eaf2ff] font-medium mb-2">
                      {t('आपका पर्सनल एक्टिवेशन कोड (सिर्फ़ 1 नया कोड, किसी को शेयर न करें):')}
                    </p>

                    <div className="w-full rounded-xl border-2 border-[#22d3ee] bg-white px-4 py-4 font-mono text-2xl sm:text-3xl font-extrabold tracking-widest text-[#06142e] break-all shadow-[0_0_24px_rgba(34,211,238,0.28)] select-all">
                      {verified.code}
                    </div>

                    <div className="flex flex-wrap justify-center gap-2.5 mt-4">
                      <button
                        type="button"
                        onClick={() => void handleCopyCode()}
                        className="inline-flex items-center gap-2 rounded-full bg-gradient-to-r from-[#fbbf24] to-[#f59e0b] px-6 py-3 text-sm font-bold text-[#1a1200] shadow-[0_6px_24px_rgba(245,158,11,0.32)] hover:-translate-y-0.5 cursor-pointer transition"
                      >
                        {copied ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                        <span>{copied ? t('कॉपी हो गया ✓') : t('कोड कॉपी करें')}</span>
                      </button>
                      <button
                        type="button"
                        onClick={handleStartNewOrder}
                        className="rounded-full border border-[#1d3a7a] bg-white/5 px-5 py-3 text-sm font-semibold text-[#93a9d6] hover:text-white hover:bg-white/10 cursor-pointer transition"
                      >
                        {t('नया ऑर्डर करें')}
                      </button>
                    </div>

                    <div className="mt-4 rounded-xl border border-[#1d3a7a] bg-[#050b1f]/80 p-3.5 text-left space-y-1.5">
                      <div className="flex items-start gap-2 text-xs sm:text-sm font-semibold text-[#22d3ee]">
                        <Camera className="w-4 h-4 mt-0.5 shrink-0" />
                        <span>{t('इस कोड स्क्रीन का स्क्रीनशॉट ज़रूर सेव कर लें।')}</span>
                      </div>
                      <p className="text-xs text-[#93a9d6] leading-relaxed pl-6">
                        {t('इस कोड को डालते ही आपकी ID तुरंत एक्टिव हो जाएगी। यह कोड सिर्फ़ आपके लिए है और एक बार इस्तेमाल होता है।')}
                      </p>
                    </div>
                  </div>
                </div>
              )}
            </div>
          </section>

          {/* Demo Video */}
          {videoAvailable && (
            <section id="demo" className="mt-12 scroll-mt-6">
              <h2 className="text-[26px] font-bold text-center text-white mb-4">
                {t('डेमो वीडियो')}
              </h2>
              <video
                controls
                playsInline
                preload="metadata"
                onError={() => setVideoAvailable(false)}
                className="w-full rounded-[18px] border border-[#1d3a7a] bg-[#0b1736]"
              >
                <source src="/jarvis.mp4" type="video/mp4" onError={() => setVideoAvailable(false)} />
              </video>
            </section>
          )}

          {/* FAQ */}
          <section className="mt-12">
            <h2 className="text-[26px] font-bold text-center text-white mb-5">
              {t('अक्सर पूछे जाने वाले सवाल')}
            </h2>
            <div className="space-y-2.5">
              {FAQS.map((faq) => (
                <details
                  key={faq.q}
                  className="rounded-[14px] border border-[#1d3a7a] bg-[#0b1736] px-4 py-3.5"
                >
                  <summary className="cursor-pointer font-semibold text-white">{t(faq.q)}</summary>
                  <p className="mt-2 text-sm text-[#93a9d6]">{t(faq.a)}</p>
                </details>
              ))}
            </div>
          </section>

          {/* Help */}
          <section id="help" className="mt-12 text-center">
            <h2 className="text-[26px] font-bold text-white mb-1">{t('मदद चाहिए?')}</h2>
            <p className="text-[#93a9d6] mb-5">
              {t('हमारा AI असिस्टेंट 24x7 जवाब देता है, या सीधे WhatsApp करें')}
            </p>
            <div className="flex flex-wrap justify-center gap-3">
              <button
                type="button"
                onClick={() => setChatOpen(true)}
                className="rounded-full bg-gradient-to-r from-[#fbbf24] to-[#f59e0b] px-6 py-3.5 text-base font-bold text-[#1a1200] shadow-[0_6px_24px_rgba(245,158,11,0.28)] hover:-translate-y-0.5 cursor-pointer transition"
              >
                {t('💬 AI चैट खोलें')}
              </button>
              <a
                href={generalWaUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2 rounded-full bg-[#25d366] px-6 py-3.5 text-base font-bold text-[#04210f] shadow-[0_6px_24px_rgba(37,211,102,0.3)] hover:-translate-y-0.5 transition"
              >
                <MessageCircle className="w-5 h-5" />
                <span>{t('WhatsApp पर बात करें')}</span>
              </a>
            </div>
          </section>
        </main>

        <footer className="mt-12 mb-20 text-center text-[13px] text-[#93a9d6]">
          <div className="flex flex-wrap justify-center gap-x-4 gap-y-2 mb-2">
            {(['terms', 'privacy', 'refund', 'contact'] as const).map((k) => (
              <button
                key={k}
                type="button"
                onClick={() => setLegalKey(k)}
                className="underline hover:text-white cursor-pointer"
              >
                {k === 'terms'
                  ? 'Terms'
                  : k === 'privacy'
                    ? 'Privacy'
                    : k === 'refund'
                      ? 'Refund Policy'
                      : 'Contact'}
              </button>
            ))}
          </div>
          <div>© Jarvis – Your Personal AI Assistant</div>
        </footer>
      </div>

      <ChatWidget
        lang={lang}
        whatsapp={config.whatsapp}
        isOpen={chatOpen}
        onOpen={() => setChatOpen(true)}
        onClose={() => setChatOpen(false)}
      />

      {legalKey && (
        <LegalDialog
          title={policies[legalKey].title}
          body={policies[legalKey].body}
          onClose={() => setLegalKey(null)}
        />
      )}
    </div>
  );
}
