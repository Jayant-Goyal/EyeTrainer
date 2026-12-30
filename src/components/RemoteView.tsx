import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  Camera,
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
  CvdMode,
  EyeSide,
  ModeId,
  PeerMessage,
  ScriptId,
  SyncedStateSnapshot,
} from '../types';
import { FONT_PRESETS, LEGIBILITY_COLOR_PRESETS, MODES_CATALOG, SCRIPT_SAMPLES, SLOAN_LETTERS, getModeMeta } from '../lib/catalog';
import { CVD_FILTERS } from '../lib/colorScience';
import { ConnectionStatus, normalizeRoomCode } from '../lib/peer';
import { playSound, triggerHaptic } from '../lib/audio';
import { PhoneDistanceModal } from './PhoneDistanceModal';
import { DISTANCE_TARGET_ASPECT } from './DistanceTargetOverlay';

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
  const [showDistanceModal, setShowDistanceModal] = useState(false);
  const [textInput, setTextInput] = useState('');
  const [listening, setListening] = useState(false);
  const [visibleFeedback, setVisibleFeedback] = useState<{ correct: boolean; text: string; ts: number } | null>(null);
  const [lastSession, setLastSession] = useState<{ code: string; brokerIdx?: number; secret?: string } | null>(() => {
    try {
      const raw = sessionStorage.getItem('optipair_last_remote');
      if (raw) {
        const p = JSON.parse(raw) as { code?: string; brokerIdx?: number; secret?: string };
        if (typeof p.code === 'string' && p.code.length >= 4) return { code: p.code, brokerIdx: p.brokerIdx, secret: p.secret };
      }
    } catch {
      // ignore
    }
    return null;
  });
  const touchStartRef = useRef<{ x: number; y: number } | null>(null);
  const recognitionRef = useRef<{ stop: () => void } | null>(null);
  const prevTargetActiveRef = useRef(false);

  // Persist active room details in sessionStorage so accidental phone refreshes can 1-tap resume
  useEffect(() => {
    if (connectionStatus === 'connected' && codeInput.length >= 4) {
      try {
        sessionStorage.setItem(
          'optipair_last_remote',
          JSON.stringify({ code: codeInput, brokerIdx: initialBrokerIndex, secret: initialSecretToken })
        );
      } catch {
        // ignore
      }
    }
  }, [connectionStatus, codeInput, initialBrokerIndex, initialSecretToken]);

  useEffect(() => {
    if (initialCode && connectionStatus === 'idle') {
      setCodeInput(initialCode);
      onConnect(initialCode, initialBrokerIndex, initialSecretToken);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialCode]);

  useEffect(() => {
    if (!drawerOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setDrawerOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [drawerOpen]);

  useEffect(() => {
    setTextInput('');
  }, [snapshot?.activeMode, snapshot?.eye, snapshot?.prompt?.kind]);

  useEffect(() => {
    if (connectionStatus !== 'connected') {
      setShowDistanceModal(false);
    }
  }, [connectionStatus]);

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

  // Auto-open phone camera rangefinder when Display activates the optical distance target
  useEffect(() => {
    const active = Boolean(snapshot?.distanceTarget?.active);
    if (active && !prevTargetActiveRef.current) {
      setShowDistanceModal(true);
    }
    prevTargetActiveRef.current = active;
  }, [snapshot?.distanceTarget?.active]);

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
    if (Math.hypot(dx, dy) < 32) return;
    if (Math.abs(dx) > Math.abs(dy)) sendAnswer(dx > 0 ? 'right' : 'left', 'swipe');
    else sendAnswer(dy > 0 ? 'down' : 'up', 'swipe');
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

  // ==================== PAIRING SCREEN ====================
  if (connectionStatus !== 'connected') {
    return (
      <div className="min-h-dvh bg-black text-white flex flex-col justify-between p-5 optical-grid-bg">
        <div className="flex items-center justify-between border-b border-neutral-800 pb-3">
          <button
            onClick={onGoHome}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 border border-neutral-700 text-[11px] font-mono uppercase tracking-wider hover:bg-white hover:text-black transition"
          >
            <Home className="w-3.5 h-3.5" />
            Home
          </button>
          <span className="text-[10px] font-mono font-bold uppercase tracking-[0.25em] text-neutral-400">
            CTRL // REMOTE
          </span>
        </div>

        <div className="max-w-sm w-full mx-auto space-y-6 my-auto bg-black border border-white corner-ticks p-7">
          <div className="text-center space-y-2">
            <div className="w-14 h-14 border border-white flex items-center justify-center mx-auto">
              <Smartphone className="w-6 h-6" />
            </div>
            <div className="text-[10px] font-mono uppercase tracking-[0.25em] text-neutral-500">UNIT 02</div>
            <h1 className="text-2xl font-black uppercase tracking-tight">Pair With Display</h1>
            <p className="text-xs font-mono text-neutral-400">
              Enter 6-character code or scan Display QR for 128-bit link.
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
              className="w-full text-center tracking-[0.35em] font-mono text-2xl font-black uppercase py-4 bg-neutral-950 border border-white focus:outline-none"
            />
            <button
              onClick={() => onConnect(codeInput)}
              disabled={codeInput.length < 4 || connectionStatus === 'connecting'}
              className="w-full py-3.5 bg-white text-black hover:bg-neutral-200 disabled:opacity-30 font-mono font-bold text-xs uppercase tracking-[0.25em] transition"
            >
              {connectionStatus === 'connecting' ? 'CONNECTING…' : 'CONNECT'}
            </button>
            {lastSession && !initialCode && (
              <button
                type="button"
                onClick={() => {
                  setCodeInput(lastSession.code);
                  onConnect(lastSession.code, lastSession.brokerIdx, lastSession.secret);
                }}
                className="w-full py-2.5 border border-neutral-600 text-[11px] font-mono font-bold uppercase tracking-widest hover:border-white"
              >
                Resume Last Room ({lastSession.code})
              </button>
            )}
          </div>

          {statusDetail && (
            <div
              className={`text-[11px] font-mono text-center px-3.5 py-2.5 border ${
                connectionStatus === 'error'
                  ? 'bg-white text-black border-white font-bold'
                  : 'border-neutral-700 text-neutral-300'
              }`}
            >
              {statusDetail}
            </div>
          )}
        </div>

        <div className="text-center text-[10px] font-mono uppercase tracking-[0.2em] text-neutral-500 border-t border-neutral-800 pt-3">
          AES-256-GCM // WSS RELAY
        </div>
      </div>
    );
  }

  const prompt = snapshot?.prompt;
  const activeMeta = getModeMeta(snapshot?.activeMode ?? null);

  // ==================== HARDWARE REMOTE CONTROLLER ====================
  return (
    <div className="min-h-dvh bg-black text-white flex flex-col select-none">
      {/* Top Instrument Bar */}
      <header className="sticky top-0 z-20 flex items-center justify-between gap-2 px-3.5 py-2.5 bg-black border-b border-neutral-800">
        <div className="flex items-center gap-2.5 min-w-0">
          <button
            onClick={() => setDrawerOpen(true)}
            className="p-2 border border-white hover:bg-white hover:text-black transition"
            title="Switch mode"
            aria-label="Switch mode"
          >
            <Grid className="w-4 h-4" />
          </button>
          <div className="min-w-0">
            <div className="text-xs font-black uppercase tracking-tight truncate">
              {activeMeta?.shortTitle ?? 'SELECT MODE'}
            </div>
            <div className="flex items-center gap-1.5 text-[10px] font-mono text-neutral-400">
              <Wifi className="w-3 h-3 text-white" />
              <span>{latencyMs ? `${latencyMs}MS` : 'LIVE'}</span>
              <span>/</span>
              <span>EYE:{snapshot?.eye ?? 'OU'}</span>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-1">
          <button
            onClick={() => {
              sendControl('show-distance-target');
              setShowDistanceModal(true);
            }}
            className="inline-flex items-center gap-1 px-2 py-2 text-[10px] font-mono font-bold uppercase border border-neutral-700 text-neutral-300 hover:border-white hover:text-white transition"
            title="Measure viewing distance using phone camera"
          >
            <Camera className="w-3.5 h-3.5" />
            DIST
          </button>
          <button
            onClick={() => setExaminerMode((v) => !v)}
            className={`inline-flex items-center gap-1 px-2.5 py-2 text-[10px] font-mono font-bold uppercase border transition ${
              examinerMode ? 'bg-white text-black border-white' : 'border-neutral-700 text-neutral-300'
            }`}
            title="Examiner mode reveals the answer key"
          >
            {examinerMode ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
            EXAM
          </button>
          <button
            onClick={toggleVoice}
            className={`p-2 border transition ${
              listening ? 'bg-white text-black border-white animate-pulse' : 'border-neutral-700 text-neutral-300'
            }`}
            title="Voice input"
            aria-label="Voice input"
          >
            {listening ? <Mic className="w-4 h-4" /> : <MicOff className="w-4 h-4" />}
          </button>
          <button
            onClick={() => {
              try {
                sessionStorage.removeItem('optipair_last_remote');
              } catch {
                // ignore
              }
              setLastSession(null);
              onDisconnect();
            }}
            className="p-2 border border-neutral-700 text-neutral-400 hover:text-white hover:border-white transition"
            title="Disconnect"
            aria-label="Disconnect"
          >
            <WifiOff className="w-4 h-4" />
          </button>
        </div>
      </header>

      {/* Eye Selector & Telemetry Strip */}
      {snapshot && (
        <div className="flex items-center justify-between gap-2 px-3.5 py-2 bg-neutral-950 border-b border-neutral-800 text-[11px] font-mono">
          <div className="inline-flex border border-neutral-700 divide-x divide-neutral-700">
            {(['OD', 'OS', 'OU'] as EyeSide[]).map((eye) => (
              <button
                key={eye}
                onClick={() => onSend({ type: 'SET_EYE', eye })}
                className={`px-2 py-1 font-bold ${
                  snapshot.eye === eye ? 'bg-white text-black' : 'text-neutral-400'
                }`}
              >
                {eye}
              </button>
            ))}
          </div>
          <div className="inline-flex border border-neutral-700 divide-x divide-neutral-700 text-[9px]">
            {([['uncorrected', 'RAW'], ['glasses', 'GLS'], ['contacts', 'CNT']] as const).map(([l, lbl]) => (
              <button
                key={l}
                onClick={() => onSend({ type: 'SET_CONDITION', lens: l })}
                className={`px-1.5 py-1 font-bold ${
                  (snapshot.lens ?? 'uncorrected') === l ? 'bg-white text-black' : 'text-neutral-400'
                }`}
              >
                {lbl}
              </button>
            ))}
          </div>
          <div className="flex items-center gap-2 text-neutral-300">
            {prompt?.staircase && (
              <span className="border border-white px-1.5 py-0.5 text-[9px] font-bold text-white">
                REV {prompt.staircase.reversals}/{prompt.staircase.targetReversals}
              </span>
            )}
            {prompt?.currentMetric && <span className="font-bold text-white">{prompt.currentMetric}</span>}
            {prompt?.trialIndex !== undefined && prompt?.totalTrials !== undefined && (
              <span>[{prompt.trialIndex}/{prompt.totalTrials}]</span>
            )}
            {prompt?.streak !== undefined && prompt.streak > 1 && (
              <span className="bg-white text-black px-1 font-bold">×{prompt.streak}</span>
            )}
          </div>
        </div>
      )}

      {/* Checkup Step Banner */}
      {prompt?.checkup?.active && (
        <div className="px-3.5 py-1.5 bg-white text-black font-mono text-[10px] font-bold uppercase tracking-wider flex items-center justify-between gap-2">
          <span className="truncate">
            STEP {prompt.checkup.stepIndex + 1}/{prompt.checkup.totalSteps} · {prompt.checkup.stepLabel}
          </span>
          <button
            type="button"
            onClick={() => sendControl('finish')}
            className="px-2 py-0.5 bg-black text-white shrink-0"
          >
            Save &amp; Next
          </button>
        </div>
      )}

      {/* Floating answer feedback toast — fixed overlay so input buttons never shift! */}
      {visibleFeedback && (
        <div
          role="status"
          aria-live="polite"
          className={`fixed top-[104px] left-1/2 -translate-x-1/2 z-30 pointer-events-none whitespace-nowrap max-w-[92vw] truncate text-center py-1.5 px-4 text-[11px] font-mono font-bold uppercase tracking-wider border ${
            visibleFeedback.correct
              ? 'bg-white text-black border-white'
              : 'bg-black text-white border-2 border-dashed border-white'
          }`}
        >
          {visibleFeedback.correct ? '✓ ' : '✕ '}
          {visibleFeedback.text}
        </div>
      )}

      {/* Main Controller Body */}
      <main className="flex-1 flex flex-col justify-between p-4 gap-4 max-w-md w-full mx-auto">

        {/* Examiner Answer Key */}
        {examinerMode && prompt?.answerKey && (
          <div className="border-2 border-white p-3.5 space-y-2.5 bg-neutral-950">
            <div className="flex items-center justify-between text-[10px] font-mono">
              <span className="uppercase tracking-[0.25em] text-neutral-400">KEY</span>
              <span className="text-lg font-black text-white">{prompt.answerKey}</span>
            </div>
            <div className="grid grid-cols-3 border border-white divide-x divide-white">
              <button
                onClick={() => onSend({ type: 'EXAMINER_MARK', result: 'correct' })}
                className="flex flex-col items-center gap-1 py-3 bg-white text-black font-mono font-bold text-[10px] uppercase"
              >
                <CheckCircle2 className="w-4 h-4" />
                Pass
              </button>
              <button
                onClick={() => onSend({ type: 'EXAMINER_MARK', result: 'wrong' })}
                className="flex flex-col items-center gap-1 py-3 bg-black text-white font-mono font-bold text-[10px] uppercase hover:bg-neutral-900"
              >
                <XCircle className="w-4 h-4" />
                Miss
              </button>
              <button
                onClick={() => onSend({ type: 'EXAMINER_MARK', result: 'skip' })}
                className="flex flex-col items-center gap-1 py-3 bg-neutral-900 text-neutral-300 font-mono font-bold text-[10px] uppercase"
              >
                <SkipForward className="w-4 h-4" />
                Skip
              </button>
            </div>
          </div>
        )}

        {/* Mode Launcher */}
        {!snapshot?.activeMode ? (
          <div className="space-y-4 my-auto">
            <div className="text-center space-y-1">
              <h2 className="text-sm font-mono font-bold uppercase tracking-[0.2em]">Select Specimen</h2>
              <p className="text-[11px] font-mono text-neutral-500">Launches immediately on Display.</p>
            </div>
            <div className="grid grid-cols-2 border-t border-l border-neutral-800">
              {MODES_CATALOG.map((m, idx) => (
                <button
                  key={m.id}
                  onClick={() => onSend({ type: 'SET_MODE', mode: m.id })}
                  className="p-3 border-r border-b border-neutral-800 hover:bg-white hover:text-black text-left transition"
                >
                  <div className="text-[9px] font-mono opacity-60">
                    {String(idx + 1).padStart(2, '0')} // {m.category.toUpperCase()}
                  </div>
                  <div className="text-xs font-bold mt-0.5 leading-snug">{m.shortTitle}</div>
                </button>
              ))}
            </div>
          </div>
        ) : prompt?.kind === 'direction4' || prompt?.kind === 'direction8' ? (
          <div className="flex-1 flex flex-col justify-center gap-4">
            <div className="text-center">
              <div className="text-xs font-mono font-bold uppercase tracking-wider">{prompt.promptLabel}</div>
              {prompt.subLabel && <div className="text-[11px] font-mono text-neutral-500">{prompt.subLabel}</div>}
            </div>

            <div
              onTouchStart={handleTouchStart}
              onTouchEnd={handleTouchEnd}
              className="border border-white corner-ticks p-4 flex flex-col items-center justify-center gap-3 touch-pan-none optical-grid-bg"
            >
              <div className="text-[9px] font-mono uppercase tracking-[0.25em] text-neutral-400">
                + SWIPE OR KEY +
              </div>
              <div className="grid grid-cols-3 gap-2 w-full max-w-[270px]">
                {prompt.kind === 'direction8' ? (
                  <button onClick={() => sendAnswer('up-left')} className="h-20 bg-neutral-950 border border-white active:bg-white active:text-black text-2xl font-bold" aria-label="Up-Left">↖</button>
                ) : (
                  <div />
                )}
                <button onClick={() => sendAnswer('up')} className="h-20 bg-neutral-950 border border-white active:bg-white active:text-black flex items-center justify-center" aria-label="Up">
                  <ArrowUp className="w-8 h-8" />
                </button>
                {prompt.kind === 'direction8' ? (
                  <button onClick={() => sendAnswer('up-right')} className="h-20 bg-neutral-950 border border-white active:bg-white active:text-black text-2xl font-bold" aria-label="Up-Right">↗</button>
                ) : (
                  <div />
                )}
                <button onClick={() => sendAnswer('left')} className="h-20 bg-neutral-950 border border-white active:bg-white active:text-black flex items-center justify-center" aria-label="Left">
                  <ArrowLeft className="w-8 h-8" />
                </button>
                <button onClick={() => sendAnswer('cant-see')} className="h-20 bg-black border border-dashed border-neutral-600 active:bg-white active:text-black flex items-center justify-center text-[10px] font-mono font-bold uppercase text-neutral-400">
                  NULL
                </button>
                <button onClick={() => sendAnswer('right')} className="h-20 bg-neutral-950 border border-white active:bg-white active:text-black flex items-center justify-center" aria-label="Right">
                  <ArrowRight className="w-8 h-8" />
                </button>
                {prompt.kind === 'direction8' ? (
                  <button onClick={() => sendAnswer('down-left')} className="h-20 bg-neutral-950 border border-white active:bg-white active:text-black text-2xl font-bold" aria-label="Down-Left">↙</button>
                ) : (
                  <div />
                )}
                <button onClick={() => sendAnswer('down')} className="h-20 bg-neutral-950 border border-white active:bg-white active:text-black flex items-center justify-center" aria-label="Down">
                  <ArrowDown className="w-8 h-8" />
                </button>
                {prompt.kind === 'direction8' ? (
                  <button onClick={() => sendAnswer('down-right')} className="h-20 bg-neutral-950 border border-white active:bg-white active:text-black text-2xl font-bold" aria-label="Down-Right">↘</button>
                ) : (
                  <div />
                )}
              </div>
            </div>
          </div>
        ) : prompt?.kind === 'letters' ? (
          <div className="space-y-4 my-auto">
            <div className="text-center">
              <div className="text-xs font-mono font-bold uppercase tracking-wider">{prompt.promptLabel}</div>
              {prompt.subLabel && <div className="text-[11px] font-mono text-neutral-500">{prompt.subLabel}</div>}
            </div>
            <div className="grid grid-cols-5 border-t border-l border-white">
              {(prompt.choices || [...SLOAN_LETTERS]).map((ch) => (
                <button
                  key={ch}
                  onClick={() => sendAnswer(ch)}
                  className="h-16 border-r border-b border-white bg-black active:bg-white active:text-black text-xl font-black font-optotype transition"
                >
                  {ch}
                </button>
              ))}
            </div>
            <button
              onClick={() => sendAnswer('cant-see')}
              className="w-full py-3 border border-dashed border-neutral-600 text-[11px] font-mono font-bold uppercase tracking-widest text-neutral-400 active:bg-white active:text-black"
            >
              Cannot Read / Blurry
            </button>
          </div>
        ) : prompt?.kind === 'numbers' ? (
          <div className="space-y-4 my-auto">
            <div className="text-center">
              <div className="text-xs font-mono font-bold uppercase tracking-wider">{prompt.promptLabel}</div>
              {prompt.subLabel && <div className="text-[11px] font-mono text-neutral-500">{prompt.subLabel}</div>}
            </div>
            <div className="grid grid-cols-4 border-t border-l border-white">
              {(prompt.choices || ['2', '3', '4', '5', '6', '7', '8', '9']).map((num) => (
                <button
                  key={num}
                  onClick={() => sendAnswer(num)}
                  className="h-20 border-r border-b border-white bg-black active:bg-white active:text-black text-2xl font-mono font-black"
                >
                  {num}
                </button>
              ))}
            </div>
            <button
              onClick={() => sendAnswer('cant-see')}
              className="w-full py-3 border border-dashed border-neutral-600 text-[11px] font-mono font-bold uppercase tracking-widest text-neutral-400 active:bg-white active:text-black"
            >
              Cannot Read / Skip
            </button>
          </div>
        ) : prompt?.kind === 'color-vision' ? (
          <div className="space-y-4 my-auto">
            <div className="text-center">
              <div className="text-xs font-mono font-bold uppercase tracking-wider">{prompt.promptLabel}</div>
              {prompt.subLabel && <div className="text-[11px] font-mono text-neutral-500">{prompt.subLabel}</div>}
            </div>
            <div className="flex items-stretch">
              <input
                type="text"
                inputMode="numeric"
                value={textInput}
                onChange={(e) => setTextInput(e.target.value)}
                placeholder="—"
                className="flex-1 text-center text-2xl font-mono font-black py-3 bg-neutral-950 border border-white border-r-0 focus:outline-none"
              />
              <button
                onClick={() => {
                  if (!textInput.trim()) return;
                  sendAnswer(textInput.trim(), 'text');
                  setTextInput('');
                }}
                className="px-6 bg-white text-black font-mono font-black uppercase text-xs tracking-widest"
              >
                OK
              </button>
            </div>
            <div className="grid grid-cols-3 border-t border-l border-neutral-700">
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
                  className="h-14 border-r border-b border-neutral-700 active:bg-white active:text-black font-mono font-bold text-sm uppercase"
                >
                  {k === 'nothing' ? 'NONE' : k === 'del' ? '⌫' : k}
                </button>
              ))}
            </div>
          </div>
        ) : prompt?.kind === 'vernier' ? (
          <div className="space-y-4 my-auto">
            <div className="text-center">
              <div className="text-xs font-mono font-bold uppercase tracking-wider">{prompt.promptLabel}</div>
              {prompt.subLabel && <div className="text-[11px] font-mono text-neutral-500">{prompt.subLabel}</div>}
            </div>
            <div className="grid grid-cols-2 border border-white divide-x divide-white">
              {(snapshot?.vernier?.barOrientation ?? 'vertical') === 'vertical' ? (
                <>
                  <button onClick={() => sendAnswer('left')} className="h-36 bg-black active:bg-white active:text-black font-mono font-black text-xl">
                    ← LEFT
                  </button>
                  <button onClick={() => sendAnswer('right')} className="h-36 bg-black active:bg-white active:text-black font-mono font-black text-xl">
                    RIGHT →
                  </button>
                </>
              ) : (
                <>
                  <button onClick={() => sendAnswer('up')} className="h-36 bg-black active:bg-white active:text-black font-mono font-black text-xl">
                    ↑ UP
                  </button>
                  <button onClick={() => sendAnswer('down')} className="h-36 bg-black active:bg-white active:text-black font-mono font-black text-xl">
                    ↓ DOWN
                  </button>
                </>
              )}
            </div>
            <button
              onClick={() => sendAnswer('cant-see')}
              className="w-full py-3 border border-dashed border-neutral-600 text-[11px] font-mono font-bold uppercase tracking-widest text-neutral-400"
            >
              Unsure / Aligned
            </button>
          </div>
        ) : prompt?.kind === 'gabor' ? (
          <div className="space-y-4 my-auto">
            <div className="text-center">
              <div className="text-xs font-mono font-bold uppercase tracking-wider">{prompt.promptLabel}</div>
              <div className="text-[11px] font-mono text-neutral-500">Select stripe angle</div>
            </div>
            <div className="grid grid-cols-2 border-t border-l border-white">
              {[
                { label: '│ 0° VERT', val: '0' },
                { label: '─ 90° HORIZ', val: '90' },
                { label: '╱ 45° RIGHT', val: '45' },
                { label: '╲ 135° LEFT', val: '135' },
              ].map((opt) => (
                <button
                  key={opt.val}
                  onClick={() => sendAnswer(opt.val)}
                  className="h-28 border-r border-b border-white bg-black active:bg-white active:text-black font-mono text-sm font-bold tracking-wider"
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>
        ) : prompt?.kind === 'clock' ? (
          <div className="space-y-4 my-auto">
            <div className="text-center">
              <div className="text-xs font-mono font-bold uppercase tracking-wider">Astigmatism Dial</div>
              <div className="text-[11px] font-mono text-neutral-500">Tap sharpest meridian hour</div>
            </div>
            <div className="grid grid-cols-4 border-t border-l border-neutral-700">
              {[12, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11].map((hr) => (
                <button
                  key={hr}
                  onClick={() => updateSection('astigmatism', { highlightedHour: hr })}
                  className={`h-14 border-r border-b border-neutral-700 font-mono font-bold text-lg ${
                    snapshot.astigmatism.highlightedHour === hr ? 'bg-white text-black' : ''
                  }`}
                >
                  {hr}
                </button>
              ))}
            </div>
            <div className="grid grid-cols-2 gap-2">
              <button onClick={() => updateSection('astigmatism', { highlightedHour: null })} className="py-3 border border-neutral-600 text-[11px] font-mono font-bold uppercase">
                All Equal
              </button>
              <button onClick={() => updateSection('astigmatism', { subMode: 'fan' })} className="py-3 bg-white text-black text-[11px] font-mono font-bold uppercase">
                5° Fan →
              </button>
            </div>
          </div>
        ) : prompt?.kind === 'fan' ? (
          <div className="space-y-4 my-auto">
            <div className="text-center">
              <div className="text-xs font-mono font-bold uppercase tracking-wider">5° Astigmatism Fan</div>
              <div className="text-3xl font-mono font-black mt-1">{snapshot.astigmatism.fanAxisDeg}°</div>
            </div>
            <input
              type="range"
              min={0}
              max={180}
              step={5}
              value={snapshot.astigmatism.fanAxisDeg}
              onChange={(e) => updateSection('astigmatism', { fanAxisDeg: Number(e.target.value) })}
              className="opti-slider w-full"
            />
            <div className="grid grid-cols-2 border border-white divide-x divide-white">
              <button onClick={() => updateSection('astigmatism', { fanAxisDeg: Math.max(0, snapshot.astigmatism.fanAxisDeg - 5) })} className="py-4 font-mono font-black text-base">−5°</button>
              <button onClick={() => updateSection('astigmatism', { fanAxisDeg: Math.min(180, snapshot.astigmatism.fanAxisDeg + 5) })} className="py-4 font-mono font-black text-base">+5°</button>
            </div>
            <button onClick={() => updateSection('astigmatism', { subMode: 'duochrome' })} className="w-full py-3 bg-white text-black text-[11px] font-mono font-bold uppercase">
              Duochrome →
            </button>
          </div>
        ) : prompt?.kind === 'perimetry' ? (
          <div className="space-y-4 my-auto">
            <div className="text-center">
              <div className="text-xs font-mono font-bold uppercase tracking-wider">Visual Field Perimetry</div>
              <div className="text-[11px] font-mono text-neutral-500">Eyes locked on center + · Tap immediately when a dot flashes</div>
            </div>
            <button
              onClick={() => sendAnswer('seen')}
              className="w-full h-44 bg-white text-black font-mono font-black text-2xl uppercase tracking-widest active:bg-neutral-300"
            >
              SEEN
            </button>
          </div>
        ) : prompt?.kind === 'duochrome' ? (
          <div className="space-y-4 my-auto">
            <div className="text-center text-xs font-mono font-bold uppercase tracking-wider">Sharper Background?</div>
            <div className="grid grid-cols-3 border border-white divide-x divide-white">
              <button onClick={() => sendAnswer('red')} className="h-24 bg-[#d62424] text-white font-mono font-bold uppercase text-xs">Red</button>
              <button onClick={() => sendAnswer('equal')} className="h-24 bg-neutral-800 text-white font-mono font-bold uppercase text-xs">Equal</button>
              <button onClick={() => sendAnswer('green')} className="h-24 bg-[#0b8036] text-white font-mono font-bold uppercase text-xs">Green</button>
            </div>
            <button onClick={() => updateSection('astigmatism', { subMode: 'clock' })} className="w-full py-3 border border-neutral-600 text-[11px] font-mono font-bold uppercase">
              ← Clock Dial
            </button>
          </div>
        ) : prompt?.kind === 'accommodative' ? (
          <div className="space-y-4 my-auto">
            {prompt.phase === 'remote' ? (
              <div className="bg-white text-black border-2 border-white corner-ticks p-10 text-center space-y-2">
                <div className="text-[10px] font-mono font-bold uppercase tracking-[0.25em] text-neutral-500">FOCUS NEAR</div>
                <div className="text-8xl font-black font-optotype">{prompt.targetText || 'E'}</div>
                <div className="text-[10px] font-mono text-neutral-500 uppercase">Tap switch when crisp</div>
              </div>
            ) : (
              <div className="border-2 border-dashed border-white p-10 text-center space-y-2">
                <div className="text-[10px] font-mono font-bold uppercase tracking-[0.25em] text-neutral-400">FOCUS FAR ↑</div>
                <div className="text-4xl font-black">DISPLAY</div>
                <div className="text-[10px] font-mono text-neutral-500 uppercase">Tap when resolved</div>
              </div>
            )}
            <button onClick={() => sendControl('next')} className="w-full py-4 bg-white text-black font-mono font-black text-xs uppercase tracking-[0.25em]">
              CRISP // SWITCH FOCUS
            </button>
          </div>
        ) : prompt?.kind === 'legibility' ? (
          <div className="space-y-3 overflow-y-auto max-h-[68vh] pr-1 font-mono">
            <div>
              <label className="text-[10px] uppercase tracking-widest text-neutral-500 font-bold">Text</label>
              <input
                type="text"
                maxLength={500}
                value={snapshot.legibility.text}
                onChange={(e) => updateSection('legibility', { text: e.target.value })}
                className="w-full mt-1 px-3 py-2 bg-neutral-950 border border-white text-xs"
              />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <select
                value={snapshot.legibility.fontPreset}
                onChange={(e) => updateSection('legibility', { fontPreset: e.target.value })}
                className="px-2 py-2 bg-neutral-950 border border-neutral-600 text-[11px]"
              >
                {FONT_PRESETS.map((f) => <option key={f.id} value={f.id}>{f.label}</option>)}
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
                className="px-2 py-2 bg-neutral-950 border border-neutral-600 text-[11px]"
              >
                {Object.values(SCRIPT_SAMPLES).map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}
              </select>
            </div>
            {[
              { label: 'SIZE', key: 'fontSizePx', min: 2, max: 160, step: 1, val: `${snapshot.legibility.fontSizePx}PX` },
              { label: 'TRACKING', key: 'letterSpacingEm', min: -0.05, max: 0.4, step: 0.01, val: `${snapshot.legibility.letterSpacingEm.toFixed(2)}EM` },
              { label: 'LEADING', key: 'lineHeight', min: 1.0, max: 2.2, step: 0.05, val: snapshot.legibility.lineHeight.toFixed(2) },
              { label: 'BLUR', key: 'blurPx', min: 0, max: 8, step: 0.2, val: `${snapshot.legibility.blurPx.toFixed(1)}PX` },
            ].map((sl) => (
              <div key={sl.key} className="space-y-1">
                <div className="flex justify-between text-[10px]">
                  <span className="text-neutral-500">{sl.label}</span>
                  <span>{sl.val}</span>
                </div>
                <input
                  type="range"
                  min={sl.min}
                  max={sl.max}
                  step={sl.step}
                  value={snapshot.legibility[sl.key as 'fontSizePx' | 'letterSpacingEm' | 'lineHeight' | 'blurPx']}
                  onChange={(e) => updateSection('legibility', { [sl.key]: Number(e.target.value) })}
                  className="opti-slider w-full"
                />
              </div>
            ))}
            <div className="grid grid-cols-2 gap-2">
              <label className="flex items-center justify-between px-3 py-2 border border-neutral-700 text-[10px]">
                <span>FG</span>
                <input type="color" value={snapshot.legibility.fgColor} onChange={(e) => updateSection('legibility', { fgColor: e.target.value })} className="w-7 h-6 bg-transparent" />
              </label>
              <label className="flex items-center justify-between px-3 py-2 border border-neutral-700 text-[10px]">
                <span>BG</span>
                <input type="color" value={snapshot.legibility.bgColor} onChange={(e) => updateSection('legibility', { bgColor: e.target.value })} className="w-7 h-6 bg-transparent" />
              </label>
            </div>
            <div className="grid grid-cols-2 gap-1.5">
              {LEGIBILITY_COLOR_PRESETS.slice(0, 6).map((p) => (
                <button
                  key={p.label}
                  onClick={() => updateSection('legibility', { fgColor: p.fg, bgColor: p.bg, polarity: 'normal' })}
                  className="px-2 py-2 text-[10px] font-bold border border-neutral-600"
                  style={{ backgroundColor: p.bg, color: p.fg }}
                >
                  {p.label}
                </button>
              ))}
            </div>
            <button
              onClick={() => updateSection('legibility', { polarity: snapshot.legibility.polarity === 'inverted' ? 'normal' : 'inverted' })}
              className={`w-full py-2.5 border text-[10px] font-bold uppercase ${
                snapshot.legibility.polarity === 'inverted' ? 'bg-white text-black border-white' : 'border-neutral-600'
              }`}
            >
              Invert Polarity
            </button>
            <div className="grid grid-cols-5 border border-neutral-600 divide-x divide-neutral-600 text-[9px] font-bold">
              {(['normal', 'protan', 'deutan', 'tritan', 'mono'] as CvdMode[]).map((cm) => (
                <button
                  key={cm}
                  onClick={() => updateSection('legibility', { cvdMode: cm })}
                  className={`py-2 ${snapshot.legibility.cvdMode === cm ? 'bg-white text-black' : ''}`}
                >
                  {CVD_FILTERS[cm].short}
                </button>
              ))}
            </div>
            <button
              onClick={() => updateSection('legibility', { matrixView: !snapshot.legibility.matrixView })}
              className={`w-full py-2 border text-[10px] font-bold uppercase ${snapshot.legibility.matrixView ? 'bg-white text-black border-white' : 'border-neutral-600'}`}
            >
              {snapshot.legibility.matrixView ? '6-Pair Matrix ON' : '6-Pair Matrix OFF'}
            </button>
            <button
              onClick={() => {
                const fg = snapshot.legibility.polarity === 'inverted' ? snapshot.legibility.bgColor : snapshot.legibility.fgColor;
                const bg = snapshot.legibility.polarity === 'inverted' ? snapshot.legibility.fgColor : snapshot.legibility.bgColor;
                onSend({ type: 'SET_MODE', mode: 'chromatic' });
                updateSection('chromatic', { fgColor: fg, bgColor: bg, presetId: 'custom' });
              }}
              className="w-full py-2.5 bg-white text-black text-[10px] font-bold uppercase tracking-widest"
            >
              Test Color Pair →
            </button>
          </div>
        ) : prompt?.kind === 'reading-speed' ? (
          <div className="space-y-4 my-auto font-mono">
            <div className="text-center">
              <div className="text-xs font-bold uppercase tracking-wider">{prompt.promptLabel}</div>
              {prompt.subLabel && <div className="text-[11px] text-neutral-500 mt-1">{prompt.subLabel}</div>}
            </div>
            {prompt.phase === 'wait' && prompt.choices ? (
              <div className="grid grid-cols-1 gap-2">
                {prompt.choices.map((opt, idx) => (
                  <button
                    key={opt}
                    onClick={() => sendAnswer(String(idx))}
                    className="py-3.5 px-4 border border-white text-xs font-bold uppercase text-left active:bg-white active:text-black"
                  >
                    {idx + 1}. {opt}
                  </button>
                ))}
              </div>
            ) : (
              <button
                onClick={() => sendControl('next')}
                className="w-full h-32 bg-white text-black font-black text-xl uppercase tracking-widest active:bg-neutral-300"
              >
                {prompt.phase === 'display' ? 'DONE READING' : 'START TIMER'}
              </button>
            )}
          </div>
        ) : prompt?.kind === 'stroop' ? (
          <div className="space-y-4 my-auto">
            <div className="text-center text-xs font-mono font-bold uppercase tracking-wider">Tap Ink Color</div>
            <div className="grid grid-cols-2 border-t border-l border-white">
              {(prompt.choices || ['RED', 'BLUE', 'GREEN', 'AMBER', 'PURPLE']).map((c) => (
                <button key={c} onClick={() => sendAnswer(c)} className="h-14 border-r border-b border-white bg-black active:bg-white active:text-black font-mono font-bold text-xs uppercase">
                  {c}
                </button>
              ))}
            </div>
          </div>
        ) : prompt?.kind === 'flash-text' ? (
          <div className="space-y-3 my-auto">
            <div className="text-center text-xs font-mono font-bold uppercase tracking-wider">{prompt.promptLabel}</div>
            {prompt.subLabel && <div className="text-center text-[11px] font-mono text-neutral-500">{prompt.subLabel}</div>}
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
              placeholder="TYPE…"
              className="w-full text-center font-mono text-2xl font-black uppercase py-3 bg-neutral-950 border border-white focus:outline-none"
            />
            <div className="grid grid-cols-2 gap-2">
              <button
                onClick={() => {
                  if (!textInput.trim()) return;
                  sendAnswer(textInput.trim(), 'text');
                  setTextInput('');
                }}
                className="py-3.5 bg-white text-black font-mono font-bold text-xs uppercase tracking-widest"
              >
                Submit
              </button>
              <button onClick={() => sendControl('next')} className="py-3.5 border border-white font-mono font-bold text-xs uppercase tracking-widest">
                Re-Flash
              </button>
            </div>
          </div>
        ) : prompt?.kind === 'reading' ? (
          <div className="space-y-3 my-auto">
            <div className="text-center text-xs font-mono font-bold uppercase tracking-wider">Near Reading</div>
            <div className="grid grid-cols-2 border border-white divide-x divide-white">
              <button onClick={() => sendControl('step-down')} className="py-4 font-mono font-bold text-xs uppercase">Smaller −</button>
              <button onClick={() => sendControl('step-up')} className="py-4 font-mono font-bold text-xs uppercase">Larger +</button>
            </div>
            <div className="grid grid-cols-3 border border-neutral-700 divide-x divide-neutral-700">
              {(['white', 'sepia', 'dark'] as const).map((th) => (
                <button key={th} onClick={() => updateSection('nearReading', { theme: th })} className="py-2.5 text-[11px] font-mono font-bold uppercase">
                  {th}
                </button>
              ))}
            </div>
            <button onClick={() => sendControl('finish')} className="w-full py-3.5 bg-white text-black font-mono font-bold text-xs uppercase tracking-widest">
              Log Threshold
            </button>
          </div>
        ) : prompt?.kind === 'amsler' ? (
          <div className="space-y-3 my-auto">
            <div className="text-center text-xs font-mono font-bold uppercase tracking-wider">Amsler Grid</div>
            <div className="grid grid-cols-2 gap-2">
              <button onClick={() => sendControl('flip-polarity')} className="py-3.5 border border-white text-[11px] font-mono font-bold uppercase">Invert</button>
              <button onClick={() => sendControl('clear-amsler')} className="py-3.5 border border-neutral-600 text-[11px] font-mono font-bold uppercase">Clear</button>
            </div>
            <button onClick={() => sendControl('finish')} className="w-full py-3.5 bg-white text-black font-mono font-bold text-xs uppercase tracking-widest">
              Save Check
            </button>
          </div>
        ) : prompt?.kind === 'break-coach' ? (
          <div className="space-y-3 my-auto">
            <div className="text-center text-xs font-mono font-bold uppercase tracking-wider">Break Coach</div>
            <div className="grid grid-cols-2 border-t border-l border-neutral-700">
              {[
                { id: '20-20-20', label: '20-20-20' },
                { id: 'blink', label: 'Blink' },
                { id: 'palming', label: 'Palming' },
                { id: 'figure8', label: 'Figure-8' },
              ].map((ex) => (
                <button
                  key={ex.id}
                  onClick={() => updateSection('breakCoach', { exercise: ex.id })}
                  className={`py-4 border-r border-b border-neutral-700 text-xs font-mono font-bold uppercase ${
                    snapshot.breakCoach.exercise === ex.id ? 'bg-white text-black' : ''
                  }`}
                >
                  {ex.label}
                </button>
              ))}
            </div>
          </div>
        ) : (
          <div className="text-center space-y-2 my-auto font-mono">
            <div className="text-xs font-bold uppercase tracking-wider">{prompt?.promptLabel || 'READY'}</div>
          </div>
        )}

        {/* Bottom Hardware Transport Strip */}
        {snapshot?.activeMode && (
          <div className="grid grid-cols-5 border border-neutral-700 divide-x divide-neutral-700 bg-neutral-950">
            <button
              disabled={prompt?.canStepSize === false}
              onClick={() => sendControl('step-down')}
              className="flex flex-col items-center justify-center py-2.5 text-[9px] font-mono uppercase active:bg-white active:text-black disabled:opacity-25 disabled:pointer-events-none"
            >
              <Minus className="w-4 h-4 mb-0.5" />Size
            </button>
            <button
              disabled={prompt?.canStepSize === false}
              onClick={() => sendControl('step-up')}
              className="flex flex-col items-center justify-center py-2.5 text-[9px] font-mono uppercase active:bg-white active:text-black disabled:opacity-25 disabled:pointer-events-none"
            >
              <Plus className="w-4 h-4 mb-0.5" />Size
            </button>
            <button
              disabled={prompt?.canPause === false}
              onClick={() => sendControl(prompt?.isPaused ? 'resume' : 'pause')}
              className="flex flex-col items-center justify-center py-2.5 text-[9px] font-mono uppercase active:bg-white active:text-black disabled:opacity-25 disabled:pointer-events-none"
            >
              {prompt?.isPaused ? <Play className="w-4 h-4 mb-0.5" /> : <Pause className="w-4 h-4 mb-0.5" />}
              {prompt?.isPaused ? 'Run' : 'Hold'}
            </button>
            <button
              disabled={prompt?.canNext === false}
              onClick={() => sendControl('next')}
              className="flex flex-col items-center justify-center py-2.5 text-[9px] font-mono uppercase active:bg-white active:text-black disabled:opacity-25 disabled:pointer-events-none"
            >
              <FastForward className="w-4 h-4 mb-0.5" />Next
            </button>
            <button
              disabled={prompt?.canFlipPolarity === false}
              onClick={() => sendControl('flip-polarity')}
              className="flex flex-col items-center justify-center py-2.5 text-[9px] font-mono uppercase active:bg-white active:text-black disabled:opacity-25 disabled:pointer-events-none"
            >
              <FlipHorizontal2 className="w-4 h-4 mb-0.5" />Inv
            </button>
          </div>
        )}
      </main>

      {/* Utility Strip */}
      <div className="flex flex-wrap items-center justify-center gap-4 pb-3 px-2 text-[10px] font-mono uppercase tracking-wider text-neutral-400">
        <button onClick={onToggleSound} className="inline-flex items-center gap-1 hover:text-white">
          {soundEnabled ? <Volume2 className="w-3.5 h-3.5 text-white" /> : <VolumeX className="w-3.5 h-3.5" />} Audio
        </button>
        <button onClick={onToggleHaptics} className={hapticsEnabled ? 'text-white' : ''}>
          Haptic:{hapticsEnabled ? 'ON' : 'OFF'}
        </button>
        {snapshot?.activeMode && (
          <>
            <button onClick={() => sendControl('speak')} className="hover:text-white">TTS</button>
            <button onClick={() => sendControl('reset')} className="inline-flex items-center gap-1 hover:text-white">
              <RotateCcw className="w-3 h-3" />Reset
            </button>
            <button onClick={() => sendControl('finish')} className="inline-flex items-center gap-1 text-white font-bold">
              <CheckCircle2 className="w-3 h-3" />Save
            </button>
          </>
        )}
      </div>

      {/* Phone Camera Distance Rangefinder Modal */}
      {showDistanceModal && (
        <PhoneDistanceModal
          targetWidthMm={snapshot?.distanceTarget?.widthMm ?? 210}
          targetAspect={snapshot?.distanceTarget?.aspect ?? DISTANCE_TARGET_ASPECT}
          currentDistanceM={snapshot?.calibration.distanceMeters ?? 2.0}
          onApplyDistance={(meters) => {
            onSend({ type: 'UPDATE_CALIBRATION', patch: { distanceMeters: meters } });
            sendControl('hide-distance-target');
            setShowDistanceModal(false);
            triggerHaptic('correct', hapticsEnabled);
            playSound('correct', soundEnabled);
          }}
          onClose={() => {
            sendControl('hide-distance-target');
            setShowDistanceModal(false);
          }}
        />
      )}

      {/* Mode Switcher Drawer */}
      {drawerOpen && (
        <div className="fixed inset-0 z-40 bg-black/85 flex" role="dialog" aria-modal="true" aria-label="Switch mode">
          <div className="w-full max-w-xs bg-black border-r border-white h-full overflow-y-auto p-4 space-y-4">
            <div className="flex items-center justify-between border-b border-neutral-800 pb-3">
              <span className="font-mono font-bold text-xs uppercase tracking-[0.2em]">Specimens</span>
              <button onClick={() => setDrawerOpen(false)} className="p-1.5 border border-neutral-700" aria-label="Close menu">
                <ChevronLeft className="w-4 h-4" />
              </button>
            </div>
            <div className="space-y-1">
              <div className="text-[9px] font-mono uppercase tracking-[0.25em] text-neutral-500 px-1 mb-1">01–12 // Testing</div>
              {MODES_CATALOG.filter((m) => m.category === 'test').map((m, i) => (
                <button
                  key={m.id}
                  onClick={() => { onSend({ type: 'SET_MODE', mode: m.id as ModeId }); setDrawerOpen(false); }}
                  className={`w-full text-left px-3 py-2.5 text-xs font-mono border ${
                    snapshot?.activeMode === m.id ? 'bg-white text-black border-white font-bold' : 'border-neutral-800 hover:border-white'
                  }`}
                >
                  {String(i + 1).padStart(2, '0')} · {m.shortTitle}
                </button>
              ))}
            </div>
            <div className="space-y-1">
              <div className="text-[9px] font-mono uppercase tracking-[0.25em] text-neutral-500 px-1 mb-1">13–20 // Training</div>
              {MODES_CATALOG.filter((m) => m.category === 'train').map((m, i) => (
                <button
                  key={m.id}
                  onClick={() => { onSend({ type: 'SET_MODE', mode: m.id as ModeId }); setDrawerOpen(false); }}
                  className={`w-full text-left px-3 py-2.5 text-xs font-mono border ${
                    snapshot?.activeMode === m.id ? 'bg-white text-black border-white font-bold' : 'border-neutral-800 hover:border-white'
                  }`}
                >
                  {String(i + 13).padStart(2, '0')} · {m.shortTitle}
                </button>
              ))}
            </div>
            <button onClick={() => { onSend({ type: 'SET_MODE', mode: null }); setDrawerOpen(false); }} className="w-full py-2.5 border border-neutral-600 text-[11px] font-mono font-bold uppercase">
              Return to Lobby
            </button>
          </div>
          <div className="flex-1" onClick={() => setDrawerOpen(false)} />
        </div>
      )}
    </div>
  );
};
