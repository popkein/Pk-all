import { useState } from 'react';
import {
  ArrowLeft,
  MicrophoneSlash,
  MicrophoneStage,
  PaperPlaneTilt,
  Sparkle,
} from '@phosphor-icons/react';
import { apiFetch } from '../lib/api.ts';
import type { PageId, UserProfile } from '../types/pkall.ts';
import { PkAiLogo, PkBrandLogo } from '../components/PkAiLogo.tsx';

interface AiPageProps {
  user: UserProfile;
  onNavigate: (page: PageId) => void;
}

interface AiMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
}

const QUICK_PROMPTS = [
  'Recommend 3 sci-fi trailers and Agasobanuyekeinnow picks on PK All',
  'Give me a Drill & Afrobeats playlist order for tonight',
  'Write a 15-second vertical Reel script for a Kigali drift video',
];

export function AiPage({ user, onNavigate }: AiPageProps) {
  const [messages, setMessages] = useState<AiMessage[]>([
    {
      id: 'ai-welcome',
      role: 'assistant',
      text: `Hello ${user.username}! I am Kein AI on PK All. Ask me anything about movies, Agasobanuyekeinnow, music, gaming, sports, Reels scripts, or Kein Lite — type below or tap the Voice Mic.`,
    },
  ]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [listening, setListening] = useState(false);
  const [error, setError] = useState('');

  const sendPrompt = async (promptText: string) => {
    const clean = promptText.trim();
    if (!clean || loading) return;

    setError('');
    const userMsg: AiMessage = {
      id: `u-${Date.now()}`,
      role: 'user',
      text: clean,
    };
    const priorHistory = messages
      .filter((m) => m.id !== 'ai-welcome')
      .map((m) => ({ role: m.role, text: m.text }));
    const nextHistory = [...messages, userMsg];
    setMessages(nextHistory);
    setInput('');
    setLoading(true);

    try {
      const res = await apiFetch<{
        reply: string;
      }>('/api/ai/chat', {
        method: 'POST',
        body: JSON.stringify({
          prompt: clean,
          history: priorHistory,
        }),
      });
      setMessages((prev) => [
        ...prev,
        {
          id: `a-${Date.now()}`,
          role: 'assistant',
          text: res.reply,
        },
      ]);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to reach Kein AI.');
    } finally {
      setLoading(false);
    }
  };

  const handleVoiceInput = () => {
    const SpeechRec =
      (window as unknown as { SpeechRecognition?: new () => SpeechRecognitionInstance }).SpeechRecognition ||
      (window as unknown as { webkitSpeechRecognition?: new () => SpeechRecognitionInstance }).webkitSpeechRecognition;

    if (!SpeechRec) {
      setError('Voice microphone recognition is not supported in this browser; please type your prompt.');
      return;
    }

    const recognition = new SpeechRec();
    recognition.lang = 'en-US';
    recognition.interimResults = false;
    recognition.maxAlternatives = 1;

    setListening(true);
    setError('');

    recognition.onresult = (event) => {
      const transcript = event.results?.[0]?.[0]?.transcript || '';
      if (transcript) {
        setInput((prev) => (prev ? `${prev} ${transcript}` : transcript));
      }
      setListening(false);
    };
    recognition.onerror = () => {
      setListening(false);
    };
    recognition.onend = () => {
      setListening(false);
    };
    recognition.start();
  };

  return (
    <div className="flex min-h-screen flex-col bg-[#050806] pb-24">
      <header className="sticky top-0 z-30 border-b border-[#00FF66]/20 bg-[#050806]/92 backdrop-blur-md">
        <div className="mx-auto flex max-w-4xl items-center justify-between gap-3 px-4 py-2.5 sm:px-6">
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => onNavigate('home')}
              aria-label="Back to Home"
              className="flex h-10 w-10 items-center justify-center rounded-xl border border-white/15 bg-[#0B110D] text-neutral-300 hover:border-[#00FF66]/45 hover:text-[#00FF66]"
            >
              <ArrowLeft size={16} weight="bold" />
            </button>
            <PkBrandLogo
              className="animate-ring-beat h-9 w-9 rounded-xl border-2 border-[#00FF66] shadow-lg shadow-[#00FF66]/20"
              svgClassName="h-7 w-7"
            />
            <span className="font-display text-base font-extrabold tracking-tight text-white">
              <span className="text-[#00FF66]">P</span>K Al
              <span className="text-[#00FF66]">l</span>
            </span>
          </div>

          <div className="flex items-center gap-2">
            <div className="flex h-8 w-8 items-center justify-center rounded-xl border border-[#00FF66]/45 bg-[#00FF66]/10 text-[#00FF66]">
              <PkAiLogo size={18} />
            </div>
            <div className="text-right">
              <h1 className="font-display text-sm font-bold text-white">
                Kein <span className="text-[#00FF66]">AI</span>
              </h1>
              <p className="text-[11px] text-neutral-400">PK All Assistant</p>
            </div>
          </div>
        </div>
      </header>

      <main className="mx-auto flex w-full max-w-4xl flex-1 flex-col justify-between gap-4 px-4 pt-4 sm:px-6">
        <div className="space-y-4">
          <div className="flex flex-wrap gap-2">
            {QUICK_PROMPTS.map((q) => (
              <button
                key={q}
                type="button"
                onClick={() => void sendPrompt(q)}
                className="flex items-center gap-1.5 rounded-xl border border-[#00FF66]/25 bg-[#0B110D] px-3 py-2 text-left text-[11px] text-neutral-200 hover:border-[#00FF66]"
              >
                <Sparkle size={13} weight="duotone" className="shrink-0 text-[#00FF66]" />
                <span>{q}</span>
              </button>
            ))}
          </div>

          <div className="space-y-3">
            {messages.map((msg) => (
              <div
                key={msg.id}
                className={`flex flex-col ${
                  msg.role === 'user' ? 'items-end' : 'items-start'
                }`}
              >
                <div
                  className={`max-w-[85%] whitespace-pre-wrap rounded-2xl px-3.5 py-2.5 text-xs leading-relaxed sm:text-[13px] ${
                    msg.role === 'user'
                      ? 'bg-[#00FF66] font-medium text-[#050806]'
                      : 'border border-white/10 bg-[#0B110D] text-neutral-100'
                  }`}
                >
                  {msg.text}
                </div>
                {msg.role === 'assistant' ? (
                  <span className="mt-1 px-1 text-[10px] text-neutral-500">
                    Kein AI
                  </span>
                ) : null}
              </div>
            ))}
            {loading ? (
              <div className="flex justify-start">
                <div className="rounded-2xl border border-[#00FF66]/25 bg-[#0B110D] px-3.5 py-2.5 text-xs text-[#00FF66]">
                  Kein AI is thinking...
                </div>
              </div>
            ) : null}
          </div>
        </div>

        <div className="sticky bottom-20 space-y-2 rounded-2xl border border-[#00FF66]/30 bg-[#0B110D]/95 p-2.5 backdrop-blur-md">
          {error ? (
            <p className="rounded-xl border border-red-500/35 bg-red-500/10 px-3 py-1.5 text-xs text-red-300">
              {error}
            </p>
          ) : null}

          <form
            onSubmit={(e) => {
              e.preventDefault();
              void sendPrompt(input);
            }}
            className="flex items-center gap-2"
          >
            <button
              type="button"
              onClick={handleVoiceInput}
              aria-label={listening ? 'Listening...' : 'Speak with Voice Mic'}
              className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border transition-colors ${
                listening
                  ? 'border-red-400 bg-red-500/20 text-red-300'
                  : 'border-[#00FF66]/40 bg-[#00FF66]/10 text-[#00FF66] hover:bg-[#00FF66]/20'
              }`}
            >
              {listening ? <MicrophoneSlash size={18} weight="duotone" /> : <MicrophoneStage size={18} weight="duotone" />}
            </button>
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder={listening ? 'Listening to your voice...' : 'Ask Kein AI anything...'}
              className="min-w-0 flex-1 rounded-xl border border-white/15 bg-[#050806] px-3 py-2.5 text-xs text-white outline-none focus:border-[#00FF66]"
            />
            <button
              type="submit"
              disabled={loading || !input.trim()}
              className="flex h-11 items-center gap-1.5 rounded-xl bg-[#00FF66] px-4 text-xs font-bold text-[#050806] disabled:opacity-50"
            >
              <PaperPlaneTilt size={15} weight="fill" />
              Ask
            </button>
          </form>
        </div>
      </main>
    </div>
  );
}

interface SpeechRecognitionInstance {
  lang: string;
  interimResults: boolean;
  maxAlternatives: number;
  onresult: ((event: { results?: ArrayLike<ArrayLike<{ transcript?: string }>> }) => void) | null;
  onerror: (() => void) | null;
  onend: (() => void) | null;
  start: () => void;
}
