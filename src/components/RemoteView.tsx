import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  CheckCircle2,
  ChevronLeft,
  Eye,
  EyeOff,
  FastForward,
  FlipHorizontal2,
  Grid,
  Home,
  Mic,
  MicOff,
  Minus,
  Pause,
  Play,
  Plus,
  RotateCcw,
  SkipForward,
  Smartphone,
  Volume2,
  VolumeX,
  Wifi,
  WifiOff,
  XCircle,
} from 'lucide-react';
import type {
  EyeSide,
  ModeId,
  PeerMessage,
  ScriptId,
  SyncedStateSnapshot,
} from '../types';
import { FONT_PRESETS, LEGIBILITY_COLOR_PRESETS, MODES_CATALOG, SCRIPT_SAMPLES, SLOAN_LETTERS, getModeMeta } from '../lib/catalog';
import { ConnectionStatus, normalizeRoomCode } from '../lib/peer';
import { playSound, triggerHaptic } from '../lib/audio';

const VOICE_LETTER_MAP: Record<string, string> = {
  SEE: 'C',
  SEA: 'C',
  CEE: 'C',
  DEE: 'D',
  AITCH: 'H',
  KAY: 'K',
  EN: 'N',
  OH: 'O',
  ARE: 'R',
  ESS: 'S',
  VEE: 'V',
  ZEE: 'Z',
  ZED: 'Z',
};

function parseVoiceCommand(raw: string): string {
  const upper = raw.trim().toUpperCase();
  if (/\bUP\b/.test(upper)) return 'up';
  if (/\bDOWN\b/.test(upper)) return 'down';
  if (/\bLEFT\b/.test(upper)) return 'left';
  if (/\bRIGHT\b/.test(upper)) return 'right';
  if (/\bNOTHING\b|\bBLANK\b|\bNONE\b/.test(upper)) return 'nothing';
  if (VOICE_LETTER_MAP[upper]) return VOICE_LETTER_MAP[upper];
  return upper.replace(/\s+/g, '').slice(0, 24);
}

interface Props {
  initialCode: string;
  initialBrokerIndex?: number;
  initialSecretToken?: string;
  connectionStatus: ConnectionStatus;
  statusDetail: string;
  latencyMs: number | null;
  snapshot: SyncedStateSnapshot | null;
  soundEnabled: boolean;
  hapticsEnabled: boolean;
  onToggleSound: () => void;
  onToggleHaptics: () => void;
  onConnect: (code: string, brokerIdx?: number, secretToken?: string) => void;
  onDisconnect: () => void;
  onSend: (msg: PeerMessage) => void;
  onGoHome: () => void;
}

export const RemoteView: React.FC<Props> = ({
  initialCode,
  initialBrokerIndex,
  initialSecretToken,
  connectionStatus,
  statusDetail,
  latencyMs,
  snapshot,
  soundEnabled,
  hapticsEnabled,
  onToggleSound,
  onToggleHaptics,
  onConnect,
  onDisconnect,
  onSend,
  onGoHome,
}) => {
  const [codeInput, setCodeInput] = useState(initialCode);
  const [examinerMode, setExaminerMode] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [textInput, setTextInput] = useState('');
  const [listening, setListening] = useState(false);
  const [visibleFeedback, setVisibleFeedback] = useState<{ correct: boolean; text: string; ts: number } | null>(null);
  const touchStartRef = useRef<{ x: number; y: number } | null>(null);
  const recognitionRef = useRef<{ stop: () => void } | null>(null);

  useEffect(() => {
    if (initialCode && connectionStatus === 'idle') {
      setCodeInput(initialCode);
      onConnect(initialCode, initialBrokerIndex, initialSecretToken);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialCode]);

  // Close drawer on Escape
  useEffect(() => {
    if (!drawerOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setDrawerOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [drawerOpen]);

  // Auto-expire feedback toast smoothly on Remote
  useEffect(() => {
    const fb = snapshot?.prompt?.feedback ?? null;
    if (!fb) {
      setVisibleFeedback(null);
      return;
    }
    setVisibleFeedback(fb);
    const t = window.setTimeout(() => setVisibleFeedback(null), 1800);
    return () => window.clearTimeout(t);
  }, [snapshot?.prompt?.feedback]);

  const sendAnswer = (val: string, source: 'button' | 'swipe' | 'voice' | 'text' = 'button') => {
    triggerHaptic('tap', hapticsEnabled);
    playSound('click', soundEnabled);
    onSend({ type: 'ANSWER', value: val, source });
  };

  const sendControl = (action: Extract<PeerMessage, { type: 'CONTROL' }>['action']) => {
    triggerHaptic('tap', hapticsEnabled);
    playSound('click', soundEnabled);
    onSend({ type: 'CONTROL', action });
  };

  const updateSection = (section: keyof SyncedStateSnapshot, patch: Record<string, unknown>) => {
    onSend({ type: 'UPDATE_CONFIG', section, patch });
  };

  const handleTouchStart = (e: React.TouchEvent) => {
    const t = e.touches[0];
    touchStartRef.current = { x: t.clientX, y: t.clientY };
  };

  const handleTouchEnd = (e: React.TouchEvent) => {
    const start = touchStartRef.current;
    touchStartRef.current = null;
    if (!start) return;
    const t = e.changedTouches[0];
    const dx = t.clientX - start.x;
    const dy = t.clientY - start.y;
    const dist = Math.hypot(dx, dy);
    if (dist < 32) return;
    if (Math.abs(dx) > Math.abs(dy)) {
      sendAnswer(dx > 0 ? 'right' : 'left', 'swipe');
    } else {
      sendAnswer(dy > 0 ? 'down' : 'up', 'swipe');
    }
  };

  const toggleVoice = () => {
    if (listening && recognitionRef.current) {
      recognitionRef.current.stop();
      setListening(false);
      return;
    }
    const SpeechRec =
      (window as unknown as { SpeechRecognition?: new () => any; webkitSpeechRecognition?: new () => any }).SpeechRecognition ||
      (window as unknown as { webkitSpeechRecognition?: new () => any }).webkitSpeechRecognition;
    if (!SpeechRec) {
      alert('Voice recognition is not supported on this browser.');
      return;
    }
    const rec = new SpeechRec();
    rec.lang = 'en-US';
    rec.interimResults = false;
    rec.maxAlternatives = 1;
    rec.onresult = (ev: any) => {
      const spoken = String(ev.results[0][0].transcript || '');
      const parsed = parseVoiceCommand(spoken);
      if (parsed) sendAnswer(parsed, 'voice');
      setListening(false);
    };
    rec.onerror = () => setListening(false);
    rec.onend = () => setListening(false);
    recognitionRef.current = rec;
    setListening(true);
    rec.start();
  };

  // Not connected yet: Pair screen
  if (connectionStatus !== 'connected') {
    return (
      <div className="min-h-dvh bg-slate-950 text-white flex flex-col justify-between p-5">
        <div className="flex items-center justify-between">
          <button
            onClick={onGoHome}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-800 text-xs font-semibold text-slate-200"
          >
            <Home className="w-3.5 h-3.5" />
            Home
          </button>
          <span className="text-xs font-bold uppercase tracking-widest text-emerald-400">Remote Mode</span>
        </div>

        <div className="max-w-sm w-full mx-auto space-y-6 my-auto">
          <div className="text-center space-y-2">
            <div className="w-16 h-16 rounded-2xl bg-emerald-500/15 border border-emerald-500/30 text-emerald-400 flex items-center justify-center mx-auto">
              <Smartphone className="w-8 h-8" />
            </div>
            <h1 className="text-2xl font-extrabold">Pair with Display</h1>
            <p className="text-sm text-slate-400">
              Enter the 6-character code shown on your Display screen (or scan its QR code for 128-bit security).
            </p>
          </div>

          <div className="space-y-3">
            <input
              type="text"
              value={codeInput}
              onChange={(e) => setCodeInput(normalizeRoomCode(e.target.value))}
              onKeyDown={(e) => e.key === 'Enter' && onConnect(codeInput)}
              placeholder="EY7K4M"
              autoCapitalize="characters"
              autoCorrect="off"
              className="w-full text-center tracking-[0.3em] font-mono text-2xl font-extrabold uppercase py-4 rounded-2xl bg-slate-900 border border-slate-700 focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-500/40"
            />
            <button
              onClick={() => onConnect(codeInput)}
              disabled={codeInput.length < 4 || connectionStatus === 'connecting'}
              className="w-full py-3.5 rounded-2xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-40 font-bold text-base shadow-lg shadow-emerald-950/50 transition"
            >
              {connectionStatus === 'connecting' ? 'Connecting…' : 'Connect to Screen'}
            </button>
          </div>

          {statusDetail && (
            <div
              className={`text-xs text-center rounded-xl px-3.5 py-2.5 border ${
                connectionStatus === 'error'
                  ? 'bg-rose-950/60 border-rose-700/60 text-rose-200'
                  : 'bg-slate-900 border-slate-800 text-slate-300'
              }`}
            >
              {statusDetail}
            </div>
          )}
        </div>

        <div className="text-center text-[11px] text-slate-500">
          AES-256-GCM encrypted wireless relay · Works over Wi-Fi, 4G/5G &amp; firewalls
        </div>
      </div>
    );
  }

  const prompt = snapshot?.prompt;
  const activeMeta = getModeMeta(snapshot?.activeMode ?? null);

  return (
    <div className="min-h-dvh bg-slate-950 text-white flex flex-col select-none">
      {/* Top Remote Bar */}
      <header className="sticky top-0 z-20 flex items-center justify-between gap-2 px-3.5 py-2.5 bg-slate-900/95 border-b border-slate-800 backdrop-blur">
        <div className="flex items-center gap-2 min-w-0">
          <button
            onClick={() => setDrawerOpen(true)}
            className="p-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-emerald-400"
            title="Switch mode"
            aria-label="Switch mode"
          >
            <Grid className="w-4 h-4" />
          </button>
          <div className="min-w-0">
            <div className="text-xs font-bold truncate">
              {activeMeta?.shortTitle ?? 'Choose a Mode'}
            </div>
            <div className="flex items-center gap-1.5 text-[10px] text-slate-400">
              <Wifi className="w-3 h-3 text-emerald-400" />
              <span>{latencyMs ? `${latencyMs} ms` : 'Live'}</span>
              <span>·</span>
              <span>Eye: <strong className="text-white">{snapshot?.eye ?? 'OU'}</strong></span>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            onClick={() => setExaminerMode((v) => !v)}
            className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-[11px] font-bold border transition ${
              examinerMode
                ? 'bg-amber-500 text-slate-950 border-amber-400'
                : 'bg-slate-800 text-slate-300 border-slate-700'
            }`}
            title="Examiner mode reveals the answer key"
          >
            {examinerMode ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
            Exam
          </button>
          <button
            onClick={toggleVoice}
            className={`p-2 rounded-xl border ${
              listening ? 'bg-rose-600 border-rose-500 animate-pulse' : 'bg-slate-800 border-slate-700 text-slate-200'
            }`}
            title="Voice input"
            aria-label="Voice input"
          >
            {listening ? <Mic className="w-4 h-4" /> : <MicOff className="w-4 h-4" />}
          </button>
          <button
            onClick={onDisconnect}
            className="p-2 rounded-xl bg-slate-800 border border-slate-700 text-slate-400 hover:text-rose-400"
            title="Disconnect"
            aria-label="Disconnect"
          >
            <WifiOff className="w-4 h-4" />
          </button>
        </div>
      </header>

      {/* Eye Selector & Live Metric Strip */}
      {snapshot && (
        <div className="flex items-center justify-between gap-2 px-3.5 py-2 bg-slate-900/60 border-b border-slate-800/80 text-xs">
          <div className="flex items-center gap-1">
            {(['OD', 'OS', 'OU'] as EyeSide[]).map((eye) => (
              <button
                key={eye}
                onClick={() => onSend({ type: 'SET_EYE', eye })}
                className={`px-2.5 py-1 rounded-lg font-bold text-[11px] ${
                  snapshot.eye === eye ? 'bg-emerald-600 text-white' : 'bg-slate-800 text-slate-400'
                }`}
              >
                {eye}
              </button>
            ))}
          </div>
          <div className="flex items-center gap-2 font-mono text-[11px] text-slate-300">
            {prompt?.currentMetric && <span className="text-emerald-400 font-bold">{prompt.currentMetric}</span>}
            {prompt?.trialIndex !== undefined && prompt?.totalTrials !== undefined && (
              <span>{prompt.trialIndex}/{prompt.totalTrials}</span>
            )}
            {prompt?.streak !== undefined && prompt.streak > 1 && (
              <span className="text-amber-400">🔥{prompt.streak}</span>
            )}
          </div>
        </div>
      )}

      {/* Main Controller Body */}
      <main className="flex-1 flex flex-col justify-between p-4 gap-4 max-w-md w-full mx-auto">
        {visibleFeedback && (
          <div
            className={`text-center py-2 px-3 rounded-xl text-xs font-bold ${
              visibleFeedback.correct
                ? 'bg-emerald-600/25 text-emerald-300 border border-emerald-500/40'
                : 'bg-rose-600/25 text-rose-300 border border-rose-500/40'
            }`}
          >
            {visibleFeedback.text}
          </div>
        )}

        {/* Examiner Answer Key Banner */}
        {examinerMode && prompt?.answerKey && (
          <div className="rounded-2xl bg-amber-500/15 border border-amber-400/40 p-3.5 space-y-2.5">
            <div className="flex items-center justify-between text-xs">
              <span className="text-amber-300 font-bold uppercase tracking-wider">Answer Key</span>
              <span className="text-lg font-mono font-extrabold text-white">{prompt.answerKey}</span>
            </div>
            <div className="grid grid-cols-3 gap-2">
              <button
                onClick={() => onSend({ type: 'EXAMINER_MARK', result: 'correct' })}
                className="flex flex-col items-center gap-1 py-3 rounded-xl bg-emerald-600 hover:bg-emerald-500 font-bold text-xs"
              >
                <CheckCircle2 className="w-5 h-5" />
                Correct
              </button>
              <button
                onClick={() => onSend({ type: 'EXAMINER_MARK', result: 'wrong' })}
                className="flex flex-col items-center gap-1 py-3 rounded-xl bg-rose-600 hover:bg-rose-500 font-bold text-xs"
              >
                <XCircle className="w-5 h-5" />
                Wrong
              </button>
              <button
                onClick={() => onSend({ type: 'EXAMINER_MARK', result: 'skip' })}
                className="flex flex-col items-center gap-1 py-3 rounded-xl bg-slate-700 hover:bg-slate-600 font-bold text-xs"
              >
                <SkipForward className="w-5 h-5" />
                Skip
              </button>
            </div>
          </div>
        )}

        {/* If no mode selected, show quick launcher */}
        {!snapshot?.activeMode ? (
          <div className="space-y-4 my-auto">
            <div className="text-center space-y-1">
              <h2 className="text-lg font-bold">Select a Test or Training Mode</h2>
              <p className="text-xs text-slate-400">Your choice launches immediately on the Display screen.</p>
            </div>
            <div className="grid grid-cols-2 gap-2.5">
              {MODES_CATALOG.map((m) => (
                <button
                  key={m.id}
                  onClick={() => onSend({ type: 'SET_MODE', mode: m.id })}
                  className="p-3 rounded-2xl bg-slate-900 border border-slate-800 hover:border-emerald-500 text-left transition"
                >
                  <div className="text-[10px] font-bold uppercase tracking-wider text-emerald-400">{m.category}</div>
                  <div className="text-xs font-bold mt-0.5 leading-snug">{m.shortTitle}</div>
                </button>
              ))}
            </div>
          </div>
        ) : prompt?.kind === 'direction4' || prompt?.kind === 'direction8' ? (
          <div className="flex-1 flex flex-col justify-center gap-4">
            <div className="text-center">
              <div className="text-sm font-bold">{prompt.promptLabel}</div>
              {prompt.subLabel && <div className="text-xs text-slate-400">{prompt.subLabel}</div>}
            </div>

            <div
              onTouchStart={handleTouchStart}
              onTouchEnd={handleTouchEnd}
              className="rounded-3xl bg-slate-900 border-2 border-dashed border-slate-700 p-4 flex flex-col items-center justify-center gap-3 touch-pan-none"
            >
              <div className="text-[10px] uppercase tracking-widest text-slate-500">
                Swipe anywhere or tap direction
              </div>
              <div className="grid grid-cols-3 gap-3 w-full max-w-[260px]">
                {prompt.kind === 'direction8' ? (
                  <button
                    onClick={() => sendAnswer('up-left')}
                    className="h-20 rounded-2xl bg-slate-800 active:bg-emerald-600 border border-slate-700 text-2xl font-bold"
                    aria-label="Up-Left"
                  >
                    ↖
                  </button>
                ) : (
                  <div />
                )}
                <button
                  onClick={() => sendAnswer('up')}
                  className="h-20 rounded-2xl bg-slate-800 active:bg-emerald-600 border border-slate-700 flex items-center justify-center shadow-inner"
                  aria-label="Up"
                >
                  <ArrowUp className="w-8 h-8" />
                </button>
                {prompt.kind === 'direction8' ? (
                  <button
                    onClick={() => sendAnswer('up-right')}
                    className="h-20 rounded-2xl bg-slate-800 active:bg-emerald-600 border border-slate-700 text-2xl font-bold"
                    aria-label="Up-Right"
                  >
                    ↗
                  </button>
                ) : (
                  <div />
                )}
                <button
                  onClick={() => sendAnswer('left')}
                  className="h-20 rounded-2xl bg-slate-800 active:bg-emerald-600 border border-slate-700 flex items-center justify-center shadow-inner"
                  aria-label="Left"
                >
                  <ArrowLeft className="w-8 h-8" />
                </button>
                <button
                  onClick={() => sendAnswer('cant-see')}
                  className="h-20 rounded-2xl bg-slate-800/70 active:bg-rose-600 border border-slate-700 flex items-center justify-center text-[11px] font-bold text-slate-400"
                >
                  Can&apos;t<br />see
                </button>
                <button
                  onClick={() => sendAnswer('right')}
                  className="h-20 rounded-2xl bg-slate-800 active:bg-emerald-600 border border-slate-700 flex items-center justify-center shadow-inner"
                  aria-label="Right"
                >
                  <ArrowRight className="w-8 h-8" />
                </button>
                {prompt.kind === 'direction8' ? (
                  <button
                    onClick={() => sendAnswer('down-left')}
                    className="h-20 rounded-2xl bg-slate-800 active:bg-emerald-600 border border-slate-700 text-2xl font-bold"
                    aria-label="Down-Left"
                  >
                    ↙
                  </button>
                ) : (
                  <div />
                )}
                <button
                  onClick={() => sendAnswer('down')}
                  className="h-20 rounded-2xl bg-slate-800 active:bg-emerald-600 border border-slate-700 flex items-center justify-center shadow-inner"
                  aria-label="Down"
                >
                  <ArrowDown className="w-8 h-8" />
                </button>
                {prompt.kind === 'direction8' ? (
                  <button
                    onClick={() => sendAnswer('down-right')}
                    className="h-20 rounded-2xl bg-slate-800 active:bg-emerald-600 border border-slate-700 text-2xl font-bold"
                    aria-label="Down-Right"
                  >
                    ↘
                  </button>
                ) : (
                  <div />
                )}
              </div>
            </div>
          </div>
        ) : prompt?.kind === 'letters' ? (
          <div className="space-y-4 my-auto">
            <div className="text-center">
              <div className="text-sm font-bold">{prompt.promptLabel}</div>
              {prompt.subLabel && <div className="text-xs text-slate-400">{prompt.subLabel}</div>}
            </div>
            <div className="grid grid-cols-5 gap-2.5">
              {(prompt.choices || [...SLOAN_LETTERS]).map((ch) => (
                <button
                  key={ch}
                  onClick={() => sendAnswer(ch)}
                  className="h-14 rounded-2xl bg-slate-800 active:bg-emerald-600 border border-slate-700 text-xl font-extrabold"
                >
                  {ch}
                </button>
              ))}
            </div>
            <button
              onClick={() => sendAnswer('cant-see')}
              className="w-full py-3 rounded-2xl bg-slate-800/70 border border-slate-700 text-xs font-bold text-slate-400"
            >
              Can&apos;t Read / Blurry
            </button>
          </div>
        ) : prompt?.kind === 'numbers' || prompt?.kind === 'color-vision' ? (
          <div className="space-y-4 my-auto">
            <div className="text-center">
              <div className="text-sm font-bold">{prompt.promptLabel}</div>
              {prompt.subLabel && <div className="text-xs text-slate-400">{prompt.subLabel}</div>}
            </div>
            <div className="flex items-center gap-2">
              <input
                type="text"
                inputMode="numeric"
                value={textInput}
                onChange={(e) => setTextInput(e.target.value)}
                placeholder="Enter number…"
                className="flex-1 text-center text-2xl font-mono font-bold py-3 rounded-2xl bg-slate-900 border border-slate-700"
              />
              <button
                onClick={() => {
                  if (!textInput.trim()) return;
                  sendAnswer(textInput.trim(), 'text');
                  setTextInput('');
                }}
                className="px-5 py-3.5 rounded-2xl bg-emerald-600 font-bold"
              >
                OK
              </button>
            </div>
            <div className="grid grid-cols-3 gap-2">
              {['1', '2', '3', '4', '5', '6', '7', '8', '9', 'nothing', '0', 'del'].map((k) => (
                <button
                  key={k}
                  onClick={() => {
                    if (k === 'del') setTextInput((v) => v.slice(0, -1));
                    else if (k === 'nothing') {
                      sendAnswer('nothing');
                      setTextInput('');
                    } else setTextInput((v) => v + k);
                  }}
                  className="h-12 rounded-xl bg-slate-800 border border-slate-700 font-bold text-sm"
                >
                  {k === 'nothing' ? 'Nothing' : k === 'del' ? '⌫' : k}
                </button>
              ))}
            </div>
          </div>
        ) : prompt?.kind === 'gabor' ? (
          <div className="space-y-4 my-auto">
            <div className="text-center">
              <div className="text-sm font-bold">{prompt.promptLabel}</div>
              <div className="text-xs text-slate-400">Select the stripe orientation you see</div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              {[
                { label: 'Vertical (│)', val: '0' },
                { label: 'Horizontal (─)', val: '90' },
                { label: 'Tilt Right (╱)', val: '45' },
                { label: 'Tilt Left (╲)', val: '135' },
              ].map((opt) => (
                <button
                  key={opt.val}
                  onClick={() => sendAnswer(opt.val)}
                  className="h-24 rounded-2xl bg-slate-800 active:bg-emerald-600 border border-slate-700 text-base font-bold"
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>
        ) : prompt?.kind === 'clock' ? (
          <div className="space-y-4 my-auto">
            <div className="text-center">
              <div className="text-sm font-bold">Astigmatism Clock Dial</div>
              <div className="text-xs text-slate-400">Tap the sharpest/darkest hour, or Equal</div>
            </div>
            <div className="grid grid-cols-4 gap-2">
              {[12, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11].map((hr) => (
                <button
                  key={hr}
                  onClick={() => updateSection('astigmatism', { highlightedHour: hr })}
                  className={`h-14 rounded-xl border font-bold text-lg ${
                    snapshot.astigmatism.highlightedHour === hr
                      ? 'bg-emerald-600 border-emerald-400 text-white'
                      : 'bg-slate-800 border-slate-700'
                  }`}
                >
                  {hr}
                </button>
              ))}
            </div>
            <div className="grid grid-cols-2 gap-2">
              <button
                onClick={() => updateSection('astigmatism', { highlightedHour: null })}
                className="py-3 rounded-xl bg-slate-800 border border-slate-700 text-xs font-bold"
              >
                All Lines Equal
              </button>
              <button
                onClick={() => updateSection('astigmatism', { subMode: 'duochrome' })}
                className="py-3 rounded-xl bg-indigo-600 text-xs font-bold"
              >
                Switch to Duochrome
              </button>
            </div>
          </div>
        ) : prompt?.kind === 'duochrome' ? (
          <div className="space-y-4 my-auto">
            <div className="text-center text-sm font-bold">Which side is sharper &amp; darker?</div>
            <div className="grid grid-cols-3 gap-2.5">
              <button onClick={() => sendAnswer('red')} className="h-24 rounded-2xl bg-red-600 text-white font-bold">RED</button>
              <button onClick={() => sendAnswer('equal')} className="h-24 rounded-2xl bg-slate-700 text-white font-bold">EQUAL</button>
              <button onClick={() => sendAnswer('green')} className="h-24 rounded-2xl bg-emerald-700 text-white font-bold">GREEN</button>
            </div>
            <button
              onClick={() => updateSection('astigmatism', { subMode: 'clock' })}
              className="w-full py-3 rounded-xl bg-slate-800 border border-slate-700 text-xs font-bold"
            >
              Back to Clock Dial
            </button>
          </div>
        ) : prompt?.kind === 'accommodative' ? (
          <div className="space-y-4 my-auto">
            {prompt.phase === 'remote' ? (
              <div className="rounded-3xl bg-white text-slate-900 p-10 text-center space-y-2 shadow-xl">
                <div className="text-[11px] font-bold uppercase tracking-widest text-indigo-600">Look here (near)</div>
                <div className="text-7xl font-extrabold font-optotype">{prompt.targetText || 'E'}</div>
                <div className="text-xs text-slate-500">Tap Next once letter is crisp</div>
              </div>
            ) : (
              <div className="rounded-3xl bg-slate-900 border-2 border-dashed border-emerald-500/50 p-10 text-center space-y-2">
                <div className="text-xs font-bold uppercase tracking-widest text-emerald-400">Look up at Display (Far)</div>
                <div className="text-4xl">↑</div>
                <div className="text-xs text-slate-400">Tap Switch when clear!</div>
              </div>
            )}
            <button
              onClick={() => sendControl('next')}
              className="w-full py-4 rounded-2xl bg-emerald-600 hover:bg-emerald-500 font-extrabold text-base"
            >
              Clear! Switch Focus
            </button>
          </div>
        ) : prompt?.kind === 'legibility' ? (
          <div className="space-y-3 overflow-y-auto max-h-[68vh] pr-1">
            <div className="space-y-1">
              <label className="text-[10px] uppercase tracking-wider text-slate-400 font-bold">Custom Text</label>
              <input
                type="text"
                maxLength={500}
                value={snapshot.legibility.text}
                onChange={(e) => updateSection('legibility', { text: e.target.value })}
                className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-sm"
              />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <select
                value={snapshot.legibility.fontPreset}
                onChange={(e) => updateSection('legibility', { fontPreset: e.target.value })}
                className="px-2.5 py-2 rounded-xl bg-slate-900 border border-slate-700 text-xs"
              >
                {FONT_PRESETS.map((f) => (
                  <option key={f.id} value={f.id}>{f.label}</option>
                ))}
              </select>
              <select
                value={snapshot.legibility.script}
                onChange={(e) => {
                  const sc = e.target.value as ScriptId;
                  updateSection('legibility', {
                    script: sc,
                    fontPreset: SCRIPT_SAMPLES[sc].defaultFont,
                    text: SCRIPT_SAMPLES[sc].shortText,
                  });
                }}
                className="px-2.5 py-2 rounded-xl bg-slate-900 border border-slate-700 text-xs"
              >
                {Object.values(SCRIPT_SAMPLES).map((s) => (
                  <option key={s.id} value={s.id}>{s.label}</option>
                ))}
              </select>
            </div>

            <div className="space-y-1">
              <div className="flex justify-between text-[11px]">
                <span className="text-slate-400">Size</span>
                <span className="font-mono">{snapshot.legibility.fontSizePx} px</span>
              </div>
              <input
                type="range"
                min={12}
                max={160}
                value={snapshot.legibility.fontSizePx}
                onChange={(e) => updateSection('legibility', { fontSizePx: Number(e.target.value) })}
                className="opti-slider w-full"
              />
            </div>

            <div className="space-y-1">
              <div className="flex justify-between text-[11px]">
                <span className="text-slate-400">Letter Spacing</span>
                <span className="font-mono">{snapshot.legibility.letterSpacingEm.toFixed(2)} em</span>
              </div>
              <input
                type="range"
                min={-0.05}
                max={0.4}
                step={0.01}
                value={snapshot.legibility.letterSpacingEm}
                onChange={(e) => updateSection('legibility', { letterSpacingEm: Number(e.target.value) })}
                className="opti-slider w-full"
              />
            </div>

            <div className="space-y-1">
              <div className="flex justify-between text-[11px]">
                <span className="text-slate-400">Line Height</span>
                <span className="font-mono">{snapshot.legibility.lineHeight.toFixed(2)}</span>
              </div>
              <input
                type="range"
                min={1.0}
                max={2.2}
                step={0.05}
                value={snapshot.legibility.lineHeight}
                onChange={(e) => updateSection('legibility', { lineHeight: Number(e.target.value) })}
                className="opti-slider w-full"
              />
            </div>

            <div className="space-y-1">
              <div className="flex justify-between text-[11px]">
                <span className="text-slate-400">Blur Simulation</span>
                <span className="font-mono">{snapshot.legibility.blurPx.toFixed(1)} px</span>
              </div>
              <input
                type="range"
                min={0}
                max={8}
                step={0.2}
                value={snapshot.legibility.blurPx}
                onChange={(e) => updateSection('legibility', { blurPx: Number(e.target.value) })}
                className="opti-slider w-full"
              />
            </div>

            <div className="grid grid-cols-2 gap-2">
              <label className="flex items-center justify-between px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-xs">
                <span>Text Color</span>
                <input
                  type="color"
                  value={snapshot.legibility.fgColor}
                  onChange={(e) => updateSection('legibility', { fgColor: e.target.value })}
                  className="w-7 h-7 rounded bg-transparent border-0"
                />
              </label>
              <label className="flex items-center justify-between px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-xs">
                <span>Background</span>
                <input
                  type="color"
                  value={snapshot.legibility.bgColor}
                  onChange={(e) => updateSection('legibility', { bgColor: e.target.value })}
                  className="w-7 h-7 rounded bg-transparent border-0"
                />
              </label>
            </div>

            <div className="grid grid-cols-2 gap-1.5">
              {LEGIBILITY_COLOR_PRESETS.slice(0, 6).map((p) => (
                <button
                  key={p.label}
                  onClick={() => updateSection('legibility', { fgColor: p.fg, bgColor: p.bg, polarity: 'normal' })}
                  className="px-2 py-2 rounded-xl text-[10px] font-bold border border-slate-700"
                  style={{ backgroundColor: p.bg, color: p.fg }}
                >
                  {p.label}
                </button>
              ))}
            </div>
          </div>
        ) : prompt?.kind === 'stroop' ? (
          <div className="space-y-4 my-auto">
            <div className="text-center text-sm font-bold">Tap the INK COLOR (not the word)</div>
            <div className="grid grid-cols-2 gap-2.5">
              {(prompt.choices || ['RED', 'BLUE', 'GREEN', 'AMBER', 'PURPLE']).map((c) => (
                <button
                  key={c}
                  onClick={() => sendAnswer(c)}
                  className="h-14 rounded-2xl bg-slate-800 border border-slate-700 font-extrabold text-sm"
                >
                  {c}
                </button>
              ))}
            </div>
          </div>
        ) : prompt?.kind === 'flash-text' ? (
          <div className="space-y-3 my-auto">
            <div className="text-center text-sm font-bold">{prompt.promptLabel}</div>
            {prompt.subLabel && <div className="text-center text-xs text-slate-400">{prompt.subLabel}</div>}
            <input
              type="text"
              value={textInput}
              onChange={(e) => setTextInput(e.target.value.toUpperCase())}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && textInput.trim()) {
                  sendAnswer(textInput.trim(), 'text');
                  setTextInput('');
                }
              }}
              placeholder="Type letters/digits…"
              className="w-full text-center font-mono text-2xl font-bold uppercase py-3 rounded-2xl bg-slate-900 border border-slate-700"
            />
            <div className="grid grid-cols-2 gap-2">
              <button
                onClick={() => {
                  if (!textInput.trim()) return;
                  sendAnswer(textInput.trim(), 'text');
                  setTextInput('');
                }}
                className="py-3.5 rounded-2xl bg-emerald-600 font-bold"
              >
                Submit
              </button>
              <button
                onClick={() => sendControl('next')}
                className="py-3.5 rounded-2xl bg-slate-800 border border-slate-700 font-bold"
              >
                Next / Re-flash
              </button>
            </div>
          </div>
        ) : prompt?.kind === 'reading' ? (
          <div className="space-y-3 my-auto">
            <div className="text-center text-sm font-bold">Near Reading Acuity</div>
            <div className="grid grid-cols-2 gap-2">
              <button onClick={() => sendControl('step-down')} className="py-4 rounded-2xl bg-slate-800 border border-slate-700 font-bold">
                Smaller Print (−)
              </button>
              <button onClick={() => sendControl('step-up')} className="py-4 rounded-2xl bg-slate-800 border border-slate-700 font-bold">
                Larger Print (+)
              </button>
            </div>
            <div className="grid grid-cols-3 gap-2">
              {(['white', 'sepia', 'dark'] as const).map((th) => (
                <button
                  key={th}
                  onClick={() => updateSection('nearReading', { theme: th })}
                  className="py-2.5 rounded-xl bg-slate-800 border border-slate-700 text-xs font-bold capitalize"
                >
                  {th}
                </button>
              ))}
            </div>
            <button onClick={() => sendControl('finish')} className="w-full py-3.5 rounded-2xl bg-emerald-600 font-bold">
              Log Reading Threshold
            </button>
          </div>
        ) : prompt?.kind === 'amsler' ? (
          <div className="space-y-3 my-auto">
            <div className="text-center text-sm font-bold">Amsler Grid Controls</div>
            <p className="text-xs text-slate-400 text-center">
              Tap or drag distorted squares directly on the Display screen, or log your observation here.
            </p>
            <div className="grid grid-cols-2 gap-2">
              <button onClick={() => sendControl('flip-polarity')} className="py-3.5 rounded-2xl bg-slate-800 border border-slate-700 text-xs font-bold">
                Invert Black/White
              </button>
              <button onClick={() => sendControl('clear-amsler')} className="py-3.5 rounded-2xl bg-slate-800 border border-slate-700 text-xs font-bold">
                Clear Marks
              </button>
            </div>
            <button onClick={() => sendControl('finish')} className="w-full py-3.5 rounded-2xl bg-emerald-600 font-bold">
              Save Amsler Check
            </button>
          </div>
        ) : prompt?.kind === 'break-coach' ? (
          <div className="space-y-3 my-auto">
            <div className="text-center text-sm font-bold">Break &amp; Blink Coach</div>
            <div className="grid grid-cols-2 gap-2">
              {[
                { id: '20-20-20', label: '20-20-20 Rule' },
                { id: 'blink', label: 'Blink Cadence' },
                { id: 'palming', label: 'Palming Rest' },
                { id: 'figure8', label: 'Figure-8' },
              ].map((ex) => (
                <button
                  key={ex.id}
                  onClick={() => updateSection('breakCoach', { exercise: ex.id })}
                  className={`py-3.5 rounded-2xl border text-xs font-bold ${
                    snapshot.breakCoach.exercise === ex.id
                      ? 'bg-teal-600 border-teal-400 text-white'
                      : 'bg-slate-800 border-slate-700'
                  }`}
                >
                  {ex.label}
                </button>
              ))}
            </div>
          </div>
        ) : (
          <div className="text-center space-y-2 my-auto">
            <div className="text-sm font-bold">{prompt?.promptLabel || 'Ready'}</div>
            <p className="text-xs text-slate-400">Use the controls below to navigate or adjust size.</p>
          </div>
        )}

        {/* Persistent Bottom Action Bar */}
        {snapshot?.activeMode && (
          <div className="grid grid-cols-5 gap-2 pt-2 border-t border-slate-800">
            <button onClick={() => sendControl('step-down')} className="flex flex-col items-center justify-center py-2.5 rounded-xl bg-slate-900 border border-slate-800 text-[10px] font-semibold">
              <Minus className="w-4 h-4 mb-0.5" />
              Size
            </button>
            <button onClick={() => sendControl('step-up')} className="flex flex-col items-center justify-center py-2.5 rounded-xl bg-slate-900 border border-slate-800 text-[10px] font-semibold">
              <Plus className="w-4 h-4 mb-0.5" />
              Size
            </button>
            <button
              onClick={() => sendControl(prompt?.isPaused ? 'resume' : 'pause')}
              className="flex flex-col items-center justify-center py-2.5 rounded-xl bg-slate-900 border border-slate-800 text-[10px] font-semibold"
            >
              {prompt?.isPaused ? <Play className="w-4 h-4 mb-0.5 text-emerald-400" /> : <Pause className="w-4 h-4 mb-0.5 text-amber-400" />}
              {prompt?.isPaused ? 'Play' : 'Pause'}
            </button>
            <button onClick={() => sendControl('next')} className="flex flex-col items-center justify-center py-2.5 rounded-xl bg-slate-900 border border-slate-800 text-[10px] font-semibold">
              <FastForward className="w-4 h-4 mb-0.5" />
              Next
            </button>
            <button onClick={() => sendControl('flip-polarity')} className="flex flex-col items-center justify-center py-2.5 rounded-xl bg-slate-900 border border-slate-800 text-[10px] font-semibold">
              <FlipHorizontal2 className="w-4 h-4 mb-0.5" />
              Invert
            </button>
          </div>
        )}
      </main>

      {/* Utility strip */}
      <div className="flex flex-wrap items-center justify-center gap-3 pb-3 px-2 text-[11px] text-slate-400">
        <button onClick={onToggleSound} className="inline-flex items-center gap-1 hover:text-slate-200">
          {soundEnabled ? <Volume2 className="w-3.5 h-3.5 text-emerald-400" /> : <VolumeX className="w-3.5 h-3.5" />} Sound
        </button>
        <button onClick={onToggleHaptics} className="inline-flex items-center gap-1 hover:text-slate-200">
          <span className={hapticsEnabled ? 'text-emerald-400' : ''}>Vibrate</span>
        </button>
        {snapshot?.activeMode && (
          <>
            <button onClick={() => sendControl('speak')} className="inline-flex items-center gap-1 hover:text-slate-200">
              Voice Cue
            </button>
            <button onClick={() => sendControl('reset')} className="inline-flex items-center gap-1 hover:text-slate-200">
              <RotateCcw className="w-3.5 h-3.5" /> Restart
            </button>
            <button onClick={() => sendControl('finish')} className="inline-flex items-center gap-1 text-emerald-400 hover:text-emerald-300 font-semibold">
              <CheckCircle2 className="w-3.5 h-3.5" /> Save
            </button>
          </>
        )}
      </div>

      {/* Mode Switcher Drawer */}
      {drawerOpen && (
        <div className="fixed inset-0 z-40 bg-slate-950/80 backdrop-blur-xs flex" role="dialog" aria-modal="true" aria-label="Switch mode">
          <div className="w-full max-w-xs bg-slate-900 border-r border-slate-800 h-full overflow-y-auto p-4 space-y-4">
            <div className="flex items-center justify-between">
              <span className="font-bold text-sm">Switch Mode</span>
              <button onClick={() => setDrawerOpen(false)} className="p-1.5 rounded-lg bg-slate-800" aria-label="Close menu">
                <ChevronLeft className="w-4 h-4" />
              </button>
            </div>
            <div className="space-y-1.5">
              <div className="text-[10px] font-bold uppercase tracking-wider text-emerald-400 px-1">Vision Tests</div>
              {MODES_CATALOG.filter((m) => m.category === 'test').map((m) => (
                <button
                  key={m.id}
                  onClick={() => {
                    onSend({ type: 'SET_MODE', mode: m.id as ModeId });
                    setDrawerOpen(false);
                  }}
                  className={`w-full text-left px-3 py-2.5 rounded-xl text-xs font-semibold ${
                    snapshot?.activeMode === m.id ? 'bg-emerald-600 text-white' : 'bg-slate-800/70 text-slate-200'
                  }`}
                >
                  {m.shortTitle}
                </button>
              ))}
            </div>
            <div className="space-y-1.5">
              <div className="text-[10px] font-bold uppercase tracking-wider text-indigo-400 px-1">Eye Training</div>
              {MODES_CATALOG.filter((m) => m.category === 'train').map((m) => (
                <button
                  key={m.id}
                  onClick={() => {
                    onSend({ type: 'SET_MODE', mode: m.id as ModeId });
                    setDrawerOpen(false);
                  }}
                  className={`w-full text-left px-3 py-2.5 rounded-xl text-xs font-semibold ${
                    snapshot?.activeMode === m.id ? 'bg-indigo-600 text-white' : 'bg-slate-800/70 text-slate-200'
                  }`}
                >
                  {m.shortTitle}
                </button>
              ))}
            </div>
            <button
              onClick={() => {
                onSend({ type: 'SET_MODE', mode: null });
                setDrawerOpen(false);
              }}
              className="w-full py-2.5 rounded-xl border border-slate-700 text-xs font-bold text-slate-300"
            >
              Return Display to Lobby
            </button>
          </div>
          <div className="flex-1" onClick={() => setDrawerOpen(false)} />
        </div>
      )}
    </div>
  );
};
