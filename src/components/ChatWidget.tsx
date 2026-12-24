import { useEffect, useRef, useState } from 'react';
import { MessageCircle, Mic, Send, X } from 'lucide-react';
import { buildWhatsappUrl, type LangCode } from '../lib/jarvisLogic';
import { translate } from '../lib/i18n';

interface ChatMessage {
  role: 'user' | 'assistant';
  content: string;
}

interface ChatWidgetProps {
  lang: LangCode;
  whatsapp: string;
  isOpen: boolean;
  onOpen: () => void;
  onClose: () => void;
}

const QUICK_CHIPS: Array<{ labelKey: string; topic: string }> = [
  { labelKey: 'प्लान और कीमत', topic: 'plan' },
  { labelKey: 'पेमेंट की दिक्कत', topic: 'pay' },
  { labelKey: 'कोड कब मिलेगा?', topic: 'code_when' },
  { labelKey: 'ID कैसे एक्टिवेट करें', topic: 'activate' },
  { labelKey: 'मेरे लिए कौन सा प्लान?', topic: 'adv' },
];

export function ChatWidget({ lang, whatsapp, isOpen, onOpen, onClose }: ChatWidgetProps) {
  const t = (s: string) => translate(lang, s);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState('');
  const [busy, setBusy] = useState(false);
  const [listening, setListening] = useState(false);
  const listRef = useRef<HTMLDivElement | null>(null);

  const speechSupported =
    typeof window !== 'undefined' &&
    Boolean((window as unknown as Record<string, unknown>).SpeechRecognition || (window as unknown as Record<string, unknown>).webkitSpeechRecognition);

  useEffect(() => {
    if (isOpen && messages.length === 0) {
      setMessages([
        {
          role: 'assistant',
          content: t('नमस्ते! मैं Jarvis Support हूँ 👋 प्लान, पेमेंट या एक्टिवेशन कोड, किसी भी बारे में पूछिए।'),
        },
      ]);
    }
  }, [isOpen, messages.length]);

  useEffect(() => {
    if (listRef.current) {
      listRef.current.scrollTop = listRef.current.scrollHeight;
    }
  }, [messages, busy]);

  const sendMessage = async (text: string) => {
    const trimmed = text.trim();
    if (!trimmed || busy) return;

    const nextMessages: ChatMessage[] = [...messages, { role: 'user', content: trimmed }];
    setMessages(nextMessages);
    setInput('');
    setBusy(true);

    try {
      const res = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ messages: nextMessages.slice(-8), lang, stream: true }),
      });

      const contentType = res.headers.get('content-type') || '';
      if (!res.ok || !contentType.includes('text/event-stream') || !res.body) {
        const data = (await res.json().catch(() => ({}))) as { reply?: string; error?: string };
        setMessages((prev) => [
          ...prev,
          {
            role: 'assistant',
            content: data.reply || data.error || t('कुछ गड़बड़ हुई, दोबारा कोशिश करें।'),
          },
        ]);
        return;
      }

      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';
      let assistantStarted = false;
      let streamedText = '';

      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const events = buffer.split('\n\n');
        buffer = events.pop() || '';

        for (const rawEvent of events) {
          const line = rawEvent
            .split('\n')
            .find((l) => l.startsWith('data:'));
          if (!line) continue;
          const jsonStr = line.slice(5).trim();
          if (!jsonStr) continue;
          let payload: { text?: string; error?: string; done?: boolean };
          try {
            payload = JSON.parse(jsonStr) as { text?: string; error?: string; done?: boolean };
          } catch {
            continue;
          }
          if (payload.error) {
            if (!assistantStarted) {
              setMessages((prev) => [...prev, { role: 'assistant', content: payload.error! }]);
              assistantStarted = true;
            }
            continue;
          }
          if (payload.text) {
            streamedText += payload.text;
            if (!assistantStarted) {
              assistantStarted = true;
              setBusy(false);
              setMessages((prev) => [...prev, { role: 'assistant', content: streamedText }]);
            } else {
              const snapshot = streamedText;
              setMessages((prev) => {
                const updated = [...prev];
                updated[updated.length - 1] = { role: 'assistant', content: snapshot };
                return updated;
              });
            }
          }
        }
      }

      if (!assistantStarted) {
        setMessages((prev) => [
          ...prev,
          { role: 'assistant', content: t('कुछ गड़बड़ हुई, दोबारा कोशिश करें।') },
        ]);
      }
    } catch {
      setMessages((prev) => [
        ...prev,
        {
          role: 'assistant',
          content: t('कुछ गड़बड़ हुई, दोबारा कोशिश करें।'),
        },
      ]);
    } finally {
      setBusy(false);
    }
  };

  const handleVoice = () => {
    const win = window as unknown as {
      SpeechRecognition?: new () => {
        lang: string;
        interimResults: boolean;
        onresult: (e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void;
        onend: () => void;
        onerror: () => void;
        start: () => void;
      };
      webkitSpeechRecognition?: new () => {
        lang: string;
        interimResults: boolean;
        onresult: (e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void;
        onend: () => void;
        onerror: () => void;
        start: () => void;
      };
    };
    const SR = win.SpeechRecognition || win.webkitSpeechRecognition;
    if (!SR) return;
    const rec = new SR();
    rec.lang = { hi: 'hi-IN', en: 'en-IN', kn: 'kn-IN', te: 'te-IN' }[lang];
    rec.interimResults = false;
    setListening(true);
    rec.onresult = (e) => {
      const transcript = e.results?.[0]?.[0]?.transcript || '';
      if (transcript) void sendMessage(transcript);
    };
    rec.onend = () => setListening(false);
    rec.onerror = () => setListening(false);
    try {
      rec.start();
    } catch {
      setListening(false);
    }
  };

  const waUrl = buildWhatsappUrl(whatsapp, 'Jarvis Help: I need help');

  return (
    <>
      {!isOpen && (
        <button
          type="button"
          onClick={onOpen}
          aria-label="Open Jarvis Support AI Chat"
          className="fixed right-4 bottom-4 z-30 inline-flex items-center gap-2 rounded-full bg-gradient-to-br from-[#22d3ee] to-[#3b82f6] px-5 py-3.5 text-sm font-bold text-[#031026] shadow-[0_8px_30px_rgba(59,130,246,0.65)] hover:-translate-y-0.5 cursor-pointer transition"
        >
          <MessageCircle className="w-4 h-4" />
          <span>Help</span>
        </button>
      )}

      {isOpen && (
        <aside
          aria-label="Jarvis Support Chat"
          className="fixed right-3 left-3 sm:left-auto bottom-3 z-40 ml-auto flex h-[min(540px,78vh)] w-auto sm:w-[400px] flex-col overflow-hidden rounded-2xl border border-[#1d3a7a] bg-[#08122c] shadow-[0_20px_60px_rgba(0,0,0,0.72)]"
        >
          <div className="flex items-center gap-2.5 bg-gradient-to-r from-[#102a66] to-[#0b1a40] px-3.5 py-3">
            <img
              src="/assets/jarvis-logo.png"
              alt="Jarvis"
              className="w-8 h-8 rounded-lg object-cover"
            />
            <b className="flex-1 text-sm font-bold text-white">Jarvis Support</b>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close chat"
              className="rounded-lg p-1 text-[#eaf2ff] hover:bg-white/10 cursor-pointer transition"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          <div ref={listRef} className="flex-1 overflow-y-auto p-3 flex flex-col gap-2">
            {messages.map((m, idx) => (
              <div
                key={idx}
                className={
                  m.role === 'user'
                    ? 'max-w-[85%] self-end rounded-2xl bg-gradient-to-br from-[#22d3ee] to-[#3b82f6] px-3.5 py-2.5 text-sm font-medium text-[#031026] whitespace-pre-wrap'
                    : 'max-w-[85%] self-start rounded-2xl bg-[#12285c] px-3.5 py-2.5 text-sm text-[#eaf2ff] whitespace-pre-wrap'
                }
              >
                {m.role === 'assistant' ? m.content.replace(/\*\*/g, '') : m.content}
              </div>
            ))}
            {busy && (
              <div
                aria-label={t('लिख रहा हूँ…')}
                className="max-w-[85%] self-start inline-flex items-center gap-1.5 rounded-2xl bg-[#12285c] px-4 py-3 text-sm text-[#93a9d6]"
              >
                <span className="h-2 w-2 rounded-full bg-[#22d3ee] animate-bounce [animation-delay:-0.2s]" />
                <span className="h-2 w-2 rounded-full bg-[#22d3ee] animate-bounce [animation-delay:-0.1s]" />
                <span className="h-2 w-2 rounded-full bg-[#22d3ee] animate-bounce" />
              </div>
            )}
          </div>

          <div className="flex flex-wrap gap-1.5 px-3 pb-2">
            {QUICK_CHIPS.map((chip) => (
              <button
                key={chip.topic}
                type="button"
                disabled={busy}
                onClick={() => void sendMessage(t(chip.labelKey))}
                className="rounded-full border border-[#1d3a7a] bg-white/5 px-3 py-1 text-xs font-medium text-[#eaf2ff] hover:bg-white/10 disabled:opacity-50 cursor-pointer transition"
              >
                {t(chip.labelKey)}
              </button>
            ))}
          </div>

          <form
            className="flex items-center gap-2 border-t border-[#1d3a7a] p-2.5"
            onSubmit={(e) => {
              e.preventDefault();
              void sendMessage(input);
            }}
          >
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder={listening ? t('सुन रहा हूँ…') : t('अपना सवाल लिखें…')}
              aria-label={t('अपना सवाल लिखें…')}
              className="min-w-0 flex-1 rounded-full border border-[#1d3a7a] bg-[#0b1736] px-3.5 py-2.5 text-sm text-[#eaf2ff] placeholder:text-[#93a9d6]/70 focus:outline-none focus:border-[#22d3ee]"
            />
            {speechSupported && (
              <button
                type="button"
                onClick={handleVoice}
                aria-label="Voice input"
                className="rounded-full bg-[#12285c] p-2.5 text-[#eaf2ff] hover:bg-[#1a377d] cursor-pointer transition"
              >
                <Mic className={`w-4 h-4 ${listening ? 'text-[#22d3ee]' : ''}`} />
              </button>
            )}
            <button
              type="submit"
              disabled={busy || !input.trim()}
              aria-label={t('भेजें')}
              className="rounded-full bg-gradient-to-r from-[#fbbf24] to-[#f59e0b] px-4 py-2.5 text-sm font-bold text-[#1a1200] hover:brightness-105 disabled:opacity-50 cursor-pointer transition inline-flex items-center gap-1"
            >
              <Send className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">{t('भेजें')}</span>
            </button>
          </form>

          <div className="px-2.5 pb-2.5 text-center">
            <a
              href={waUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="text-xs font-medium text-[#4ade80] hover:underline"
            >
              {t('बात नहीं बनी? WhatsApp पर आइए →')}
            </a>
          </div>
        </aside>
      )}
    </>
  );
}
