import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  ArrowLeft,
  ArrowLeftRight,
  BarChart3,
  BookOpen,
  Compass,
  Contrast,
  Copy,
  Crosshair,
  Eye,
  Grid3x3,
  Maximize,
  Maximize2,
  Minimize,
  Monitor,
  Moon,
  Palette,
  Radar,
  Ruler,
  ShieldAlert,
  SlidersHorizontal,
  Smartphone,
  Sun,
  Timer,
  Type,
  Volume2,
  VolumeX,
  Waves,
  Wifi,
  Zap,
} from 'lucide-react';
import type {
  AccommodativeConfig,
  AcuityConfig,
  AmslerConfig,
  AppRole,
  AppSettings,
  AstigmatismConfig,
  BreakCoachConfig,
  CalibrationData,
  ColorVisionConfig,
  ContrastConfig,
  CrowdingConfig,
  Direction,
  Direction8,
  EyeSide,
  FlashMemoryConfig,
  GaborConfig,
  LegibilityConfig,
  ModeId,
  NearReadingConfig,
  PeerMessage,
  PeripheralConfig,
  PromptDescriptor,
  SaccadesConfig,
  SessionRecord,
  SyncedStateSnapshot,
  UserProfile,
} from './types';
import {
  DEFAULT_ACCOMMODATIVE,
  DEFAULT_ACUITY,
  DEFAULT_AMSLER,
  DEFAULT_ASTIGMATISM,
  DEFAULT_BREAK_COACH,
  DEFAULT_COLOR_VISION,
  DEFAULT_CONTRAST,
  DEFAULT_CROWDING,
  DEFAULT_FLASH_MEMORY,
  DEFAULT_GABOR,
  DEFAULT_LEGIBILITY,
  DEFAULT_NEAR_READING,
  DEFAULT_PERIPHERAL,
  DEFAULT_SACCADES,
} from './lib/defaults';
import {
  FLASH_WORDS,
  ISHIHARA_PLATES,
  JAEGER_LEVELS,
  LOGCS_STEPS,
  LOGMAR_STEPS,
  MODES_CATALOG,
  NUMERIC_OPTOTYPES,
  SLOAN_LETTERS,
  STROOP_ITEMS,
  getModeMeta,
} from './lib/catalog';
import { clamp, computePhysicalScreenInches, formatDistance, logMARToSnellen20 } from './lib/calibration';
import {
  appendSession,
  computeStreakDays,
  deleteSessionsForProfile,
  loadCalibration,
  loadProfiles,
  loadSessions,
  loadSettings,
  saveCalibration,
  saveProfiles,
  saveSettings,
} from './lib/storage';
import { ConnectionStatus, PeerLink, buildRemoteJoinUrl, getInitialRoleFromUrl } from './lib/peer';
import { playSound, requestWakeLock, speakText, toggleFullscreen } from './lib/audio';
import { QrCodeBox } from './components/QrCodeBox';
import { CalibrationModal } from './components/CalibrationModal';
import { AnalyticsModal } from './components/AnalyticsModal';
import { RemoteView } from './components/RemoteView';
import { DisplayModeControls } from './components/DisplayModeControls';
import {
  AcuityDisplayView,
  AmslerDisplayView,
  AstigmatismDisplayView,
  ColorVisionDisplayView,
  ContrastDisplayView,
  LegibilityDisplayView,
  NearReadingDisplayView,
} from './components/modes/VisionTestViews';
import {
  AccommodativeDisplayView,
  BreakCoachDisplayView as TrainBreakCoachView,
  CrowdingDisplayView as TrainCrowdingView,
  FlashMemoryDisplayView,
  GaborDisplayView,
  PeripheralDisplayView,
  SaccadesDisplayView,
} from './components/modes/EyeTrainingViews';

const ICON_MAP: Record<string, React.FC<{ className?: string }>> = {
  Eye,
  Contrast,
  Type,
  Palette,
  Compass,
  BookOpen,
  Grid3x3,
  Crosshair,
  ArrowLeftRight,
  Radar,
  Waves,
  Maximize2,
  Timer,
  Zap,
};

const DIRS4: Direction[] = ['up', 'down', 'left', 'right'];
const DIRS8: Direction8[] = ['up', 'up-right', 'right', 'down-right', 'down', 'down-left', 'left', 'up-left'];
const GABOR_ORIENTS = [0, 45, 90, 135];

function pickRandom<T>(arr: readonly T[]): T {
  return arr[Math.floor(Math.random() * arr.length)];
}

function randomChars(pool: readonly string[], count: number): string[] {
  const out: string[] = [];
  for (let i = 0; i < count; i++) out.push(pickRandom(pool));
  return out;
}

function randomDigits(len: number): string {
  let s = '';
  for (let i = 0; i < len; i++) s += String(Math.floor(Math.random() * 10));
  return s;
}

export default function App() {
  const initialUrl = useMemo(() => getInitialRoleFromUrl(), []);
  const [role, setRole] = useState<AppRole>(initialUrl.role);
  const [settings, setSettings] = useState<AppSettings>(() => loadSettings());
  const [calibration, setCalibration] = useState<CalibrationData>(() => loadCalibration());
  const [profiles, setProfiles] = useState<UserProfile[]>(() => loadProfiles());
  const [sessions, setSessions] = useState<SessionRecord[]>(() => loadSessions());

  const [showCalibration, setShowCalibration] = useState(false);
  const [showAnalytics, setShowAnalytics] = useState(false);
  const [showQrModal, setShowQrModal] = useState(false);
  const [showControls, setShowControls] = useState(true);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [copiedCode, setCopiedCode] = useState(false);

  // Pairing state
  const peerRef = useRef<PeerLink | null>(null);
  const [connStatus, setConnStatus] = useState<ConnectionStatus>('idle');
  const [connDetail, setConnDetail] = useState('');
  const [roomCode, setRoomCode] = useState('');
  const [roomSecret, setRoomSecret] = useState('');
  const [relayBrokerIdx, setRelayBrokerIdx] = useState(0);
  const [relayEncrypted, setRelayEncrypted] = useState(true);
  const [latencyMs, setLatencyMs] = useState<number | null>(null);
  const [remoteSnapshot, setRemoteSnapshot] = useState<SyncedStateSnapshot | null>(null);

  // Active mode & configs
  const [activeMode, setActiveMode] = useState<ModeId | null>(null);
  const [acuity, setAcuity] = useState<AcuityConfig>(DEFAULT_ACUITY);
  const [contrast, setContrast] = useState<ContrastConfig>(DEFAULT_CONTRAST);
  const [legibility, setLegibility] = useState<LegibilityConfig>(DEFAULT_LEGIBILITY);
  const [colorVision, setColorVision] = useState<ColorVisionConfig>(DEFAULT_COLOR_VISION);
  const [astigmatism, setAstigmatism] = useState<AstigmatismConfig>(DEFAULT_ASTIGMATISM);
  const [nearReading, setNearReading] = useState<NearReadingConfig>(DEFAULT_NEAR_READING);
  const [amsler, setAmsler] = useState<AmslerConfig>(DEFAULT_AMSLER);
  const [saccades, setSaccades] = useState<SaccadesConfig>(DEFAULT_SACCADES);
  const [accommodative, setAccommodative] = useState<AccommodativeConfig>(DEFAULT_ACCOMMODATIVE);
  const [peripheral, setPeripheral] = useState<PeripheralConfig>(DEFAULT_PERIPHERAL);
  const [gabor, setGabor] = useState<GaborConfig>(DEFAULT_GABOR);
  const [crowding, setCrowding] = useState<CrowdingConfig>(DEFAULT_CROWDING);
  const [breakCoach, setBreakCoach] = useState<BreakCoachConfig>(DEFAULT_BREAK_COACH);
  const [flashMemory, setFlashMemory] = useState<FlashMemoryConfig>(DEFAULT_FLASH_MEMORY);

  // Runtime trial state
  const sessionStartRef = useRef<number>(Date.now());
  const [trialCount, setTrialCount] = useState(0);
  const [correctCount, setCorrectCount] = useState(0);
  const [streak, setStreak] = useState(0);
  const [bestLogMAR, setBestLogMAR] = useState<number | null>(null);
  const [bestLogCS, setBestLogCS] = useState<number | null>(null);
  const [bestGaborPct, setBestGaborPct] = useState<number | null>(null);
  const [duochromeChoice, setDuochromeChoice] = useState<string | null>(null);
  const [colorVisionDone, setColorVisionDone] = useState(false);
  const [colorBreakdown, setColorBreakdown] = useState<{ controlWrong: number; rgWrong: number; tritanWrong: number }>({
    controlWrong: 0,
    rgWrong: 0,
    tritanWrong: 0,
  });
  const [isPaused, setIsPaused] = useState(false);
  const [feedback, setFeedback] = useState<{ correct: boolean; text: string; ts: number } | null>(null);

  // Per-mode dynamic stimulus
  const [acuityItems, setAcuityItems] = useState<string[]>(['right']);
  const [contrastText, setContrastText] = useState('H');
  const [saccadeTarget, setSaccadeTarget] = useState<{ xPct: number; yPct: number; dir: Direction }>({ xPct: 50, yPct: 50, dir: 'right' });
  const [accommPhase, setAccommPhase] = useState<'display' | 'remote'>('display');
  const [accommFarChar, setAccommFarChar] = useState('E');
  const [accommNearChar, setAccommNearChar] = useState('H');
  const [accommRep, setAccommRep] = useState(1);
  const [accommTimes, setAccommTimes] = useState<number[]>([]);
  const accommSwitchTsRef = useRef<number>(Date.now());

  const [periphVisible, setPeriphVisible] = useState(false);
  const [periphPos, setPeriphPos] = useState({ xPct: 80, yPct: 50 });
  const [periphContent, setPeriphContent] = useState<string>('up');

  const [crowdVisible, setCrowdVisible] = useState(true);
  const [crowdText, setCrowdText] = useState('VHK');

  const [flashVisible, setFlashVisible] = useState(false);
  const [flashText, setFlashText] = useState('4829');
  const [flashAnswer, setFlashAnswer] = useState('4829');
  const [flashInkColor, setFlashInkColor] = useState('#0f172a');
  const [contrastVisible, setContrastVisible] = useState(true);
  const [gaborVisible, setGaborVisible] = useState(true);

  const [breakRemSec, setBreakRemSec] = useState(breakCoach.workMinutes * 60);
  const [breakIsRest, setBreakIsRest] = useState(false);
  const [blinkPulse, setBlinkPulse] = useState(false);

  const flashTimerRef = useRef<number | null>(null);
  const delayedFlashRef = useRef<number | null>(null);
  const wakeLockRef = useRef<WakeLockSentinel | null>(null);
  const syncThrottleRef = useRef<number | null>(null);
  const lastSyncPayloadKeyRef = useRef<string>('');

  const clearPendingFlashes = useCallback(() => {
    if (flashTimerRef.current !== null) {
      window.clearTimeout(flashTimerRef.current);
      flashTimerRef.current = null;
    }
    if (delayedFlashRef.current !== null) {
      window.clearTimeout(delayedFlashRef.current);
      delayedFlashRef.current = null;
    }
  }, []);

  // Auto-expire feedback chip cleanly
  useEffect(() => {
    if (!feedback) return;
    const t = window.setTimeout(() => {
      setFeedback((cur) => (cur && cur.ts === feedback.ts ? null : cur));
    }, 1500);
    return () => window.clearTimeout(t);
  }, [feedback]);

  // Cancel all timers on unmount
  useEffect(() => () => clearPendingFlashes(), [clearPendingFlashes]);

  // Close QR modal on Escape
  useEffect(() => {
    if (!showQrModal) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setShowQrModal(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [showQrModal]);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    setTimeout(() => setToast((cur) => (cur === msg ? null : cur)), 2800);
  }, []);

  // Theme class syncing (supports light / low-glare / dark)
  useEffect(() => {
    const root = document.documentElement;
    root.classList.toggle('dark', settings.theme === 'dark');
    document.body.style.filter = settings.theme === 'low-glare' ? 'sepia(0.18) brightness(0.94)' : '';
    saveSettings(settings);
  }, [settings]);

  // Wake lock handling + re-acquire when tab becomes visible again
  useEffect(() => {
    if (!settings.wakeLockEnabled || role === 'hub') {
      wakeLockRef.current?.release().catch(() => undefined);
      wakeLockRef.current = null;
      return;
    }
    let active = true;
    const acquire = () => {
      if (!active || document.visibilityState !== 'visible') return;
      requestWakeLock().then((sentinel) => {
        if (!active) {
          sentinel?.release().catch(() => undefined);
        } else {
          wakeLockRef.current = sentinel;
        }
      });
    };
    acquire();
    document.addEventListener('visibilitychange', acquire);
    return () => {
      active = false;
      document.removeEventListener('visibilitychange', acquire);
      wakeLockRef.current?.release().catch(() => undefined);
      wakeLockRef.current = null;
    };
  }, [settings.wakeLockEnabled, role]);

  useEffect(() => {
    const onFs = () => setIsFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener('fullscreenchange', onFs);
    return () => document.removeEventListener('fullscreenchange', onFs);
  }, []);

  // Filtered Ishihara plates
  const activePlates = useMemo(() => {
    if (colorVision.filterType === 'all') return ISHIHARA_PLATES;
    return ISHIHARA_PLATES.filter((p) => p.type === 'control' || p.type === colorVision.filterType);
  }, [colorVision.filterType]);

  // Stimulus generators
  const generateAcuityStimulus = useCallback((cfg: AcuityConfig = acuity) => {
    if (cfg.optotypeSet === 'tumbling-e' || cfg.optotypeSet === 'landolt-c') {
      setAcuityItems([pickRandom(cfg.directions8 ? DIRS8 : DIRS4)]);
    } else if (cfg.optotypeSet === 'numbers') {
      setAcuityItems(randomChars(NUMERIC_OPTOTYPES, Math.max(1, cfg.countPerRow)));
    } else {
      setAcuityItems(randomChars(SLOAN_LETTERS, Math.max(1, cfg.countPerRow)));
    }
  }, [acuity]);

  const generateContrastStimulus = useCallback((cfg: ContrastConfig = contrast) => {
    const n = cfg.mode === 'triplet' ? 3 : 1;
    setContrastText(randomChars(SLOAN_LETTERS, n).join(''));
    setContrastVisible(true);
    if (cfg.flashMs > 0) {
      if (flashTimerRef.current !== null) window.clearTimeout(flashTimerRef.current);
      flashTimerRef.current = window.setTimeout(() => setContrastVisible(false), cfg.flashMs);
    }
  }, [contrast]);

  const triggerGaborFlash = useCallback((cfg: GaborConfig = gabor) => {
    setGaborVisible(true);
    if (cfg.flashMs > 0) {
      if (flashTimerRef.current !== null) window.clearTimeout(flashTimerRef.current);
      flashTimerRef.current = window.setTimeout(() => setGaborVisible(false), cfg.flashMs);
    }
  }, [gabor]);

  const generateSaccadeStimulus = useCallback(() => {
    setSaccadeTarget({
      xPct: 16 + Math.random() * 68,
      yPct: 18 + Math.random() * 64,
      dir: pickRandom(DIRS4),
    });
  }, []);

  const triggerPeripheralFlash = useCallback((cfg: PeripheralConfig = peripheral) => {
    const angle = Math.random() * Math.PI * 2;
    const rad = cfg.eccentricityPct;
    const xPct = clamp(50 + Math.cos(angle) * rad, 10, 90);
    const yPct = clamp(50 + Math.sin(angle) * rad, 14, 86);
    const content =
      cfg.symbolType === 'direction'
        ? pickRandom(DIRS4)
        : cfg.symbolType === 'number'
          ? pickRandom(NUMERIC_OPTOTYPES)
          : pickRandom(SLOAN_LETTERS);
    if (delayedFlashRef.current !== null) window.clearTimeout(delayedFlashRef.current);
    setPeriphPos({ xPct, yPct });
    setPeriphContent(content);
    setPeriphVisible(true);
    if (flashTimerRef.current !== null) window.clearTimeout(flashTimerRef.current);
    flashTimerRef.current = window.setTimeout(() => setPeriphVisible(false), cfg.exposureMs);
  }, [peripheral]);

  const triggerCrowdingStimulus = useCallback((cfg: CrowdingConfig = crowding) => {
    if (cfg.mode === 'flanked') {
      const target = pickRandom(SLOAN_LETTERS);
      const left = pickRandom(SLOAN_LETTERS.filter((c) => c !== target));
      const right = pickRandom(SLOAN_LETTERS.filter((c) => c !== target));
      setCrowdText(`${left}${target}${right}`);
      setCrowdVisible(true);
    } else {
      setCrowdText(randomChars(SLOAN_LETTERS, cfg.spanLength).join(''));
      setCrowdVisible(true);
      if (flashTimerRef.current !== null) window.clearTimeout(flashTimerRef.current);
      flashTimerRef.current = window.setTimeout(() => setCrowdVisible(false), cfg.exposureMs);
    }
  }, [crowding]);

  const triggerFlashMemory = useCallback((cfg: FlashMemoryConfig = flashMemory) => {
    if (cfg.contentType === 'numbers') {
      const d = randomDigits(cfg.length);
      setFlashText(d);
      setFlashAnswer(d);
      setFlashInkColor('#0f172a');
    } else if (cfg.contentType === 'words') {
      const w = pickRandom(FLASH_WORDS);
      setFlashText(w);
      setFlashAnswer(w);
      setFlashInkColor('#0f172a');
    } else if (cfg.contentType === 'stroop') {
      const word = pickRandom(STROOP_ITEMS);
      const ink = pickRandom(STROOP_ITEMS.filter((i) => i.name !== word.name));
      setFlashText(word.name);
      setFlashAnswer(ink.name);
      setFlashInkColor(ink.hex);
    } else {
      const s = randomChars(SLOAN_LETTERS, cfg.length).join('');
      setFlashText(s);
      setFlashAnswer(s);
      setFlashInkColor('#0f172a');
    }
    setFlashVisible(true);
    if (flashTimerRef.current !== null) window.clearTimeout(flashTimerRef.current);
    flashTimerRef.current = window.setTimeout(() => setFlashVisible(false), cfg.exposureMs);
  }, [flashMemory]);

  const startMode = useCallback((mode: ModeId | null) => {
    clearPendingFlashes();
    setActiveMode(mode);
    setTrialCount(0);
    setCorrectCount(0);
    setStreak(0);
    setFeedback(null);
    setIsPaused(false);
    setBestLogMAR(null);
    setBestLogCS(null);
    setBestGaborPct(null);
    setDuochromeChoice(null);
    setColorVisionDone(false);
    setColorBreakdown({ controlWrong: 0, rgWrong: 0, tritanWrong: 0 });
    setPeriphVisible(false);
    setFlashVisible(false);
    setContrastVisible(true);
    setGaborVisible(true);
    sessionStartRef.current = Date.now();
    if (!mode) return;

    if (mode === 'acuity') {
      generateAcuityStimulus(acuity);
    } else if (mode === 'contrast') {
      generateContrastStimulus(contrast);
    } else if (mode === 'color-vision') {
      setColorVision((prev) => ({ ...prev, plateIndex: 0 }));
    } else if (mode === 'saccades') {
      generateSaccadeStimulus();
    } else if (mode === 'accommodative') {
      setAccommPhase('display');
      setAccommRep(1);
      setAccommTimes([]);
      setAccommFarChar(pickRandom(SLOAN_LETTERS));
      setAccommNearChar(pickRandom(SLOAN_LETTERS));
      accommSwitchTsRef.current = 0; // exclude initial idle before first switch
    } else if (mode === 'peripheral') {
      delayedFlashRef.current = window.setTimeout(() => triggerPeripheralFlash(peripheral), 300);
    } else if (mode === 'gabor') {
      const next = { ...gabor, orientationDeg: pickRandom(GABOR_ORIENTS) };
      setGabor(next);
      triggerGaborFlash(next);
    } else if (mode === 'crowding') {
      triggerCrowdingStimulus(crowding);
    } else if (mode === 'flash-memory') {
      delayedFlashRef.current = window.setTimeout(() => triggerFlashMemory(flashMemory), 250);
    } else if (mode === 'break-coach') {
      setBreakIsRest(false);
      setBreakRemSec(
        breakCoach.exercise === 'palming' ? 60 : breakCoach.workMinutes * 60
      );
    }
  }, [
    acuity,
    breakCoach.exercise,
    breakCoach.workMinutes,
    clearPendingFlashes,
    contrast,
    crowding,
    flashMemory,
    generateAcuityStimulus,
    generateContrastStimulus,
    generateSaccadeStimulus,
    peripheral,
    triggerCrowdingStimulus,
    triggerFlashMemory,
    triggerGaborFlash,
    triggerPeripheralFlash,
  ]);

  // Pure break coach countdown tick (zero side effects inside state updater)
  useEffect(() => {
    if (role !== 'display' || activeMode !== 'break-coach' || isPaused) return;
    if (breakCoach.exercise === 'blink') {
      const iv = window.setInterval(() => {
        setBlinkPulse(true);
        playSound('blink', settings.soundEnabled);
        delayedFlashRef.current = window.setTimeout(() => setBlinkPulse(false), 550);
      }, breakCoach.blinkIntervalSec * 1000);
      return () => window.clearInterval(iv);
    }
    if (breakCoach.exercise === 'figure8') return;
    const iv = window.setInterval(() => {
      setBreakRemSec((sec) => (sec > 0 ? sec - 1 : 0));
    }, 1000);
    return () => window.clearInterval(iv);
  }, [role, activeMode, isPaused, breakCoach.exercise, breakCoach.blinkIntervalSec, settings.soundEnabled]);

  // Handle break coach timer reaching zero cleanly outside updater
  useEffect(() => {
    if (role !== 'display' || activeMode !== 'break-coach' || isPaused) return;
    if (breakCoach.exercise === 'blink' || breakCoach.exercise === 'figure8') return;
    if (breakRemSec > 0) return;
    playSound('complete', settings.soundEnabled);
    if (breakCoach.exercise === '20-20-20') {
      const nextRest = !breakIsRest;
      setBreakIsRest(nextRest);
      speakText(
        nextRest ? 'Look twenty feet away and relax.' : 'Break finished. Welcome back.',
        settings.ttsEnabled
      );
      setBreakRemSec(nextRest ? breakCoach.breakSeconds : breakCoach.workMinutes * 60);
    } else if (breakCoach.exercise === 'palming') {
      setIsPaused(true);
      speakText('Palming rest complete. Slowly open your eyes.', settings.ttsEnabled);
      showToast('Palming rest complete!');
      setBreakRemSec(60);
    }
  }, [role, activeMode, isPaused, breakCoach, breakRemSec, breakIsRest, settings.soundEnabled, settings.ttsEnabled, showToast]);

  const finishAndSaveSession = useCallback(() => {
    if (!activeMode) return;
    const meta = getModeMeta(activeMode);
    if (!meta) return;
    const durationSec = Math.max(5, Math.round((Date.now() - sessionStartRef.current) / 1000));
    const acc = trialCount > 0 ? Math.round((correctCount / trialCount) * 100) : undefined;

    let label = 'Result';
    let value = acc ?? 0;
    let display = acc !== undefined ? `${acc}%` : 'Completed';
    let notes: string | undefined;

    // Prevent fake 0-trial saved records on scored tests/drills
    const requiresTrial =
      activeMode === 'acuity' ||
      activeMode === 'contrast' ||
      activeMode === 'gabor' ||
      activeMode === 'color-vision' ||
      activeMode === 'peripheral' ||
      activeMode === 'crowding' ||
      activeMode === 'flash-memory';

    if (requiresTrial && trialCount === 0) {
      showToast('Answer at least one trial before saving.');
      return;
    }

    if (activeMode === 'acuity') {
      if (bestLogMAR === null) {
        showToast('No correct answer recorded yet — keep stepping larger.');
        return;
      }
      label = 'LogMAR';
      value = Number(bestLogMAR.toFixed(2));
      display = `${logMARToSnellen20(bestLogMAR)} (${bestLogMAR.toFixed(1)})`;
    } else if (activeMode === 'contrast') {
      if (bestLogCS === null) {
        showToast('No correct answer recorded yet — lower logCS to retry.');
        return;
      }
      label = 'logCS';
      value = Number(bestLogCS.toFixed(2));
      display = `${bestLogCS.toFixed(2)} logCS`;
    } else if (activeMode === 'gabor') {
      if (bestGaborPct === null) {
        showToast('No correct tilt recorded yet — increase contrast to retry.');
        return;
      }
      label = 'Threshold %';
      value = Number(bestGaborPct.toFixed(1));
      display = `${bestGaborPct.toFixed(1)}% contrast`;
    } else if (activeMode === 'color-vision') {
      const parts: string[] = [];
      if (colorBreakdown.controlWrong > 0) parts.push(`Ctrl:${colorBreakdown.controlWrong} miss`);
      if (colorBreakdown.rgWrong > 0) parts.push(`R-G:${colorBreakdown.rgWrong} miss`);
      if (colorBreakdown.tritanWrong > 0) parts.push(`B-Y:${colorBreakdown.tritanWrong} miss`);
      notes = parts.length > 0 ? parts.join(', ') : 'All plates matched standard';
    } else if (activeMode === 'near-reading') {
      const lv = JAEGER_LEVELS[nearReading.jaegerIndex] ?? JAEGER_LEVELS[0];
      label = 'Jaeger';
      value = lv.logMAR;
      display = `${lv.j} (${lv.n})`;
    } else if (activeMode === 'accommodative') {
      const avg = accommTimes.length
        ? Math.round(accommTimes.reduce((a, b) => a + b, 0) / accommTimes.length)
        : 0;
      label = 'Avg Switch ms';
      value = avg;
      display = avg > 0 ? `${(avg / 1000).toFixed(2)}s / switch` : `${accommRep} reps`;
    } else if (activeMode === 'amsler') {
      label = 'Marked cells';
      value = amsler.markedCells.length;
      display = amsler.markedCells.length === 0 ? 'Normal (0)' : `${amsler.markedCells.length} marked`;
      if (amsler.notes.trim()) notes = amsler.notes.trim();
    } else if (activeMode === 'astigmatism') {
      if (astigmatism.subMode === 'duochrome') {
        label = 'Duochrome';
        value = duochromeChoice === 'red' ? -1 : duochromeChoice === 'green' ? 1 : 0;
        display = duochromeChoice ? `${duochromeChoice.toUpperCase()} clearer` : 'Not selected';
      } else {
        label = 'Axis';
        value = astigmatism.highlightedHour ?? 0;
        display = astigmatism.highlightedHour ? `${astigmatism.highlightedHour} o'clock` : 'All equal';
      }
    }

    const record: SessionRecord = {
      id: `s-${Date.now()}`,
      profileId: settings.activeProfileId,
      mode: activeMode,
      category: meta.category,
      eye: settings.activeEye,
      timestamp: Date.now(),
      durationSec,
      primaryMetricLabel: label,
      primaryMetricValue: value,
      primaryMetricDisplay: display,
      accuracyPct: acc,
      trials: trialCount > 0 ? trialCount : undefined,
      distanceMeters: calibration.distanceMeters,
      ...(notes ? { notes } : {}),
    };

    const next = appendSession(record);
    setSessions(next);
    playSound('complete', settings.soundEnabled);
    showToast(`Saved ${meta.shortTitle} (${settings.activeEye}): ${display}`);
  }, [
    activeMode,
    accommRep,
    accommTimes,
    amsler.markedCells.length,
    amsler.notes,
    astigmatism.highlightedHour,
    astigmatism.subMode,
    bestGaborPct,
    bestLogCS,
    bestLogMAR,
    calibration.distanceMeters,
    colorBreakdown,
    correctCount,
    duochromeChoice,
    nearReading.jaegerIndex,
    settings.activeEye,
    settings.activeProfileId,
    settings.soundEnabled,
    showToast,
    trialCount,
  ]);

  // Evaluate user answer (from Remote or Solo controls or Examiner)
  const handleAnswer = useCallback(
    (rawVal: string, forceResult?: 'correct' | 'wrong' | 'skip') => {
      if (!activeMode) return;
      const val = rawVal.trim().toLowerCase();

      if (activeMode === 'acuity') {
        const expected = acuityItems.join('').toLowerCase();
        const isCorrect =
          forceResult === 'correct'
            ? true
            : forceResult === 'wrong' || forceResult === 'skip'
              ? false
              : val === expected;

        setTrialCount((c) => c + 1);
        if (isCorrect) {
          setCorrectCount((c) => c + 1);
          setStreak((s) => s + 1);
          setBestLogMAR((b) => (b === null ? acuity.logMAR : Math.min(b, acuity.logMAR)));
          playSound('correct', settings.soundEnabled);
          setFeedback({ correct: true, text: `Correct! (${expected.toUpperCase()})`, ts: Date.now() });
          if (acuity.progression === 'adaptive') {
            const idx = LOGMAR_STEPS.indexOf(acuity.logMAR as (typeof LOGMAR_STEPS)[number]);
            const nextLogMAR =
              idx >= 0 && idx < LOGMAR_STEPS.length - 1
                ? LOGMAR_STEPS[idx + 1]
                : Math.max(-0.5, Number((acuity.logMAR - 0.1).toFixed(2)));
            setAcuity((prev) => ({ ...prev, logMAR: nextLogMAR }));
          }
        } else {
          setStreak(0);
          playSound('wrong', settings.soundEnabled);
          setFeedback({ correct: false, text: `Answer was ${expected.toUpperCase()}`, ts: Date.now() });
          if (acuity.progression === 'adaptive') {
            const idx = LOGMAR_STEPS.indexOf(acuity.logMAR as (typeof LOGMAR_STEPS)[number]);
            const nextLogMAR =
              idx > 0
                ? LOGMAR_STEPS[idx - 1]
                : Math.min(1.0, Number((acuity.logMAR + 0.1).toFixed(2)));
            setAcuity((prev) => ({ ...prev, logMAR: nextLogMAR }));
          }
        }
        generateAcuityStimulus();
      } else if (activeMode === 'contrast') {
        const expected = contrastText.toLowerCase();
        const isCorrect =
          forceResult === 'correct'
            ? true
            : forceResult === 'wrong' || forceResult === 'skip'
              ? false
              : val === expected;
        setTrialCount((c) => c + 1);
        if (isCorrect) {
          setCorrectCount((c) => c + 1);
          setStreak((s) => s + 1);
          setBestLogCS((b) => (b === null ? contrast.logCS : Math.max(b, contrast.logCS)));
          playSound('correct', settings.soundEnabled);
          setFeedback({ correct: true, text: `Correct! (${contrastText})`, ts: Date.now() });
          if (contrast.progression === 'adaptive') {
            const nextLogCS = clamp(Number((contrast.logCS + 0.15).toFixed(2)), 0, 3.0);
            // Once past logCS 2.25, also shrink letter size gradually for extra challenge
            const nextLetter =
              nextLogCS >= 2.4 && contrast.letterLogMAR > 0.2
                ? Number((contrast.letterLogMAR - 0.1).toFixed(1))
                : contrast.letterLogMAR;
            const nextCfg = { ...contrast, logCS: nextLogCS, letterLogMAR: nextLetter };
            setContrast(nextCfg);
            generateContrastStimulus(nextCfg);
          } else {
            generateContrastStimulus();
          }
        } else {
          setStreak(0);
          playSound('wrong', settings.soundEnabled);
          setFeedback({ correct: false, text: `Was ${contrastText}`, ts: Date.now() });
          if (contrast.progression === 'adaptive') {
            const nextLogCS = clamp(Number((contrast.logCS - 0.15).toFixed(2)), 0, 3.0);
            const nextCfg = { ...contrast, logCS: nextLogCS };
            setContrast(nextCfg);
            generateContrastStimulus(nextCfg);
          } else {
            generateContrastStimulus();
          }
        }
      } else if (activeMode === 'color-vision') {
        if (colorVisionDone) {
          showToast('All color plates finished — tap Save or Reset.');
          return;
        }
        const safeIdx = Math.max(0, Math.min(colorVision.plateIndex, activePlates.length - 1));
        const plate = activePlates[safeIdx];
        const isCorrect =
          forceResult === 'correct'
            ? true
            : forceResult === 'wrong' || forceResult === 'skip'
              ? false
              : val === plate.number.toLowerCase();
        setTrialCount((c) => c + 1);
        if (isCorrect) {
          setCorrectCount((c) => c + 1);
          playSound('correct', settings.soundEnabled);
          setFeedback({ correct: true, text: `Matches standard (${plate.number})`, ts: Date.now() });
        } else {
          playSound('wrong', settings.soundEnabled);
          setColorBreakdown((b) => ({
            controlWrong: b.controlWrong + (plate.type === 'control' ? 1 : 0),
            rgWrong: b.rgWrong + (plate.type === 'red-green' ? 1 : 0),
            tritanWrong: b.tritanWrong + (plate.type === 'tritan' ? 1 : 0),
          }));
          setFeedback({ correct: false, text: `Standard plate: ${plate.number}`, ts: Date.now() });
        }
        if (safeIdx < activePlates.length - 1) {
          setColorVision((prev) => ({ ...prev, plateIndex: safeIdx + 1 }));
        } else {
          setColorVisionDone(true);
          showToast('Completed all color plates! Tap Save to log.');
        }
      } else if (activeMode === 'astigmatism' && astigmatism.subMode === 'duochrome') {
        playSound('click', settings.soundEnabled);
        setDuochromeChoice(rawVal.toLowerCase());
        showToast(`Duochrome selected: ${rawVal.toUpperCase()} clearer — tap Save to record.`);
      } else if (activeMode === 'saccades' && saccades.subMode === 'saccade') {
        const ok = forceResult === 'correct' ? true : val === saccadeTarget.dir;
        setTrialCount((c) => c + 1);
        if (ok) {
          setCorrectCount((c) => c + 1);
          setStreak((s) => s + 1);
          playSound('correct', settings.soundEnabled);
          setFeedback({ correct: true, text: 'Nice catch!', ts: Date.now() });
        } else {
          setStreak(0);
          playSound('wrong', settings.soundEnabled);
          setFeedback({ correct: false, text: `Arrow pointed ${saccadeTarget.dir}`, ts: Date.now() });
        }
        generateSaccadeStimulus();
      } else if (activeMode === 'peripheral') {
        const ok = forceResult === 'correct' ? true : val === periphContent.toLowerCase();
        let nextPeriph = peripheral;
        setTrialCount((c) => c + 1);
        if (ok) {
          setCorrectCount((c) => c + 1);
          setStreak((s) => s + 1);
          playSound('correct', settings.soundEnabled);
          setFeedback({ correct: true, text: `Correct! (${periphContent.toUpperCase()})`, ts: Date.now() });
          nextPeriph = {
            ...peripheral,
            exposureMs: Math.max(50, peripheral.exposureMs - 25),
            eccentricityPct: Math.min(48, peripheral.eccentricityPct + (streak > 0 && streak % 2 === 0 ? 2 : 0)),
          };
          setPeripheral(nextPeriph);
        } else {
          setStreak(0);
          playSound('wrong', settings.soundEnabled);
          setFeedback({ correct: false, text: `Was ${periphContent.toUpperCase()}`, ts: Date.now() });
          nextPeriph = { ...peripheral, exposureMs: Math.min(1000, peripheral.exposureMs + 50) };
          setPeripheral(nextPeriph);
        }
        if (delayedFlashRef.current !== null) window.clearTimeout(delayedFlashRef.current);
        delayedFlashRef.current = window.setTimeout(() => triggerPeripheralFlash(nextPeriph), 380);
      } else if (activeMode === 'gabor') {
        const ok =
          forceResult === 'correct'
            ? true
            : Number(rawVal) === gabor.orientationDeg;
        setTrialCount((c) => c + 1);
        if (ok) {
          setCorrectCount((c) => c + 1);
          setStreak((s) => s + 1);
          setBestGaborPct((b) => (b === null ? gabor.contrastPct : Math.min(b, gabor.contrastPct)));
          playSound('correct', settings.soundEnabled);
          setFeedback({ correct: true, text: 'Correct tilt!', ts: Date.now() });
          const next = {
            ...gabor,
            contrastPct: Math.max(0.1, Number((gabor.contrastPct * 0.72).toFixed(2))),
            orientationDeg: pickRandom(GABOR_ORIENTS),
          };
          setGabor(next);
          triggerGaborFlash(next);
        } else {
          setStreak(0);
          playSound('wrong', settings.soundEnabled);
          setFeedback({ correct: false, text: `Was ${gabor.orientationDeg}°`, ts: Date.now() });
          const next = {
            ...gabor,
            contrastPct: Math.min(100, Number((gabor.contrastPct * 1.28).toFixed(2))),
            orientationDeg: pickRandom(GABOR_ORIENTS),
          };
          setGabor(next);
          triggerGaborFlash(next);
        }
      } else if (activeMode === 'crowding') {
        const expected = (crowding.mode === 'flanked' ? crowdText[1] : crowdText).toLowerCase();
        const ok = forceResult === 'correct' ? true : val === expected;
        let nextCrowd = crowding;
        setTrialCount((c) => c + 1);
        if (ok) {
          setCorrectCount((c) => c + 1);
          setStreak((s) => s + 1);
          playSound('correct', settings.soundEnabled);
          setFeedback({ correct: true, text: `Correct! (${expected.toUpperCase()})`, ts: Date.now() });
          nextCrowd =
            crowding.mode === 'flanked'
              ? { ...crowding, flankerSpacing: Math.max(0.85, Number((crowding.flankerSpacing - 0.1).toFixed(2))) }
              : {
                  ...crowding,
                  exposureMs: Math.max(50, crowding.exposureMs - 30),
                  spanLength: streak > 0 && streak % 2 === 0 ? Math.min(12, crowding.spanLength + 1) : crowding.spanLength,
                };
          setCrowding(nextCrowd);
        } else {
          setStreak(0);
          playSound('wrong', settings.soundEnabled);
          setFeedback({ correct: false, text: `Was ${expected.toUpperCase()}`, ts: Date.now() });
          nextCrowd =
            crowding.mode === 'flanked'
              ? { ...crowding, flankerSpacing: Math.min(3.0, Number((crowding.flankerSpacing + 0.1).toFixed(2))) }
              : { ...crowding, exposureMs: Math.min(1500, crowding.exposureMs + 50) };
          setCrowding(nextCrowd);
        }
        triggerCrowdingStimulus(nextCrowd);
      } else if (activeMode === 'flash-memory') {
        const ok = forceResult === 'correct' ? true : val === flashAnswer.toLowerCase();
        let nextFlash = flashMemory;
        setTrialCount((c) => c + 1);
        if (ok) {
          setCorrectCount((c) => c + 1);
          setStreak((s) => s + 1);
          playSound('correct', settings.soundEnabled);
          setFeedback({ correct: true, text: `Correct! (${flashAnswer})`, ts: Date.now() });
          nextFlash = {
            ...flashMemory,
            exposureMs: Math.max(20, flashMemory.exposureMs - 25),
            length:
              (flashMemory.contentType === 'numbers' || flashMemory.contentType === 'symbols') &&
              streak > 0 &&
              streak % 2 === 0
                ? Math.min(12, flashMemory.length + 1)
                : flashMemory.length,
          };
          setFlashMemory(nextFlash);
        } else {
          setStreak(0);
          playSound('wrong', settings.soundEnabled);
          setFeedback({ correct: false, text: `Was ${flashAnswer}`, ts: Date.now() });
          nextFlash = { ...flashMemory, exposureMs: Math.min(1500, flashMemory.exposureMs + 40) };
          setFlashMemory(nextFlash);
        }
        if (delayedFlashRef.current !== null) window.clearTimeout(delayedFlashRef.current);
        delayedFlashRef.current = window.setTimeout(() => triggerFlashMemory(nextFlash), 350);
      }
    },
    [
      activeMode,
      activePlates,
      acuity.logMAR,
      acuity.progression,
      acuityItems,
      astigmatism.subMode,
      colorVision.plateIndex,
      contrast.logCS,
      contrast.progression,
      contrastText,
      crowdText,
      crowding,
      flashAnswer,
      flashMemory,
      gabor.contrastPct,
      gabor.orientationDeg,
      generateAcuityStimulus,
      generateContrastStimulus,
      generateSaccadeStimulus,
      periphContent,
      peripheral,
      saccadeTarget.dir,
      settings.soundEnabled,
      showToast,
      triggerCrowdingStimulus,
      triggerFlashMemory,
      triggerGaborFlash,
      triggerPeripheralFlash,
    ]
  );

  // Build prompt descriptor for Remote & Solo Controls
  const prompt = useMemo<PromptDescriptor>(() => {
    const base = {
      trialIndex: trialCount,
      score: correctCount,
      streak,
      isPaused,
      isRunning: !isPaused,
      feedback,
    };

    switch (activeMode) {
      case 'acuity': {
        const multi = acuityItems.length > 1;
        return {
          ...base,
          kind:
            acuity.optotypeSet === 'tumbling-e' || acuity.optotypeSet === 'landolt-c'
              ? acuity.directions8
                ? 'direction8'
                : 'direction4'
              : multi
                ? 'flash-text'
                : acuity.optotypeSet === 'numbers'
                  ? 'numbers'
                  : 'letters',
          promptLabel:
            acuity.optotypeSet === 'tumbling-e'
              ? 'Which way does E point?'
              : acuity.optotypeSet === 'landolt-c'
                ? 'Where is the gap in C?'
                : multi
                  ? `Type all ${acuityItems.length} characters`
                  : 'Identify the optotype',
          subLabel: `${acuity.progression === 'adaptive' ? 'Adaptive staircase' : 'Manual explore'}${acuity.directions8 ? ' · 8-way' : ''}`,
          choices: acuity.optotypeSet === 'numbers' ? [...NUMERIC_OPTOTYPES] : [...SLOAN_LETTERS],
          answerKey: acuityItems.join(' ').toUpperCase(),
          currentMetric: `${logMARToSnellen20(acuity.logMAR)} (${acuity.logMAR.toFixed(2)})`,
        };
      }
      case 'contrast':
        return {
          ...base,
          kind: contrast.mode === 'triplet' ? 'flash-text' : 'letters',
          promptLabel: contrast.mode === 'triplet' ? 'Type the 3-letter triplet' : 'Read the fading letter',
          subLabel: contrast.mode === 'triplet' ? 'Enter all 3 letters in order' : 'Select matching Sloan letter',
          answerKey: contrastText,
          currentMetric: `${contrast.logCS.toFixed(2)} logCS`,
        };
      case 'legibility':
        return {
          ...base,
          kind: 'legibility',
          promptLabel: 'Font & Color Legibility Lab',
          currentMetric: `${legibility.fontSizePx}px`,
        };
      case 'color-vision': {
        const safeIdx = Math.max(0, Math.min(colorVision.plateIndex, activePlates.length - 1));
        const plate = activePlates[safeIdx];
        return {
          ...base,
          kind: 'color-vision',
          promptLabel: colorVisionDone ? 'All plates finished!' : 'What number do you see?',
          subLabel: `Plate ${safeIdx + 1} of ${activePlates.length}`,
          totalTrials: activePlates.length,
          answerKey: `${plate.number} (def: ${plate.altDeficient})`,
          currentMetric: `Plate ${safeIdx + 1}/${activePlates.length}`,
        };
      }
      case 'astigmatism':
        return {
          ...base,
          kind: astigmatism.subMode === 'clock' ? 'clock' : 'duochrome',
          promptLabel: astigmatism.subMode === 'clock' ? 'Astigmatism Clock Dial' : 'Duochrome Red/Green Check',
          currentMetric: astigmatism.highlightedHour ? `${astigmatism.highlightedHour} o'clock` : 'Equal',
        };
      case 'near-reading': {
        const lv = JAEGER_LEVELS[nearReading.jaegerIndex] ?? JAEGER_LEVELS[0];
        return {
          ...base,
          kind: 'reading',
          promptLabel: 'Near Reading Acuity',
          currentMetric: `${lv.j} (${lv.n})`,
        };
      }
      case 'amsler':
        return {
          ...base,
          kind: 'amsler',
          promptLabel: 'Amsler Grid Check',
          currentMetric: `${amsler.markedCells.length} marks`,
        };
      case 'saccades':
        return {
          ...base,
          kind: saccades.subMode === 'pursuit' ? 'pursuit' : 'direction4',
          promptLabel: saccades.subMode === 'pursuit' ? 'Follow the moving dot smoothly' : 'Arrow direction at jump target',
          answerKey: saccadeTarget.dir.toUpperCase(),
        };
      case 'accommodative':
        return {
          ...base,
          kind: 'accommodative',
          promptLabel: 'Near-Far Focus Switch',
          phase: accommPhase,
          targetText: accommNearChar,
          trialIndex: accommRep,
          totalTrials: accommodative.totalReps,
          currentMetric: `Rep ${accommRep}/${accommodative.totalReps}`,
        };
      case 'peripheral':
        return {
          ...base,
          kind: peripheral.symbolType === 'direction' ? 'direction4' : peripheral.symbolType === 'number' ? 'numbers' : 'letters',
          promptLabel: 'Keep eyes on center +',
          subLabel: 'Report peripheral flash direction/symbol',
          answerKey: periphContent.toUpperCase(),
          currentMetric: `${peripheral.exposureMs}ms`,
        };
      case 'gabor':
        return {
          ...base,
          kind: 'gabor',
          promptLabel: 'Gabor Stripe Orientation',
          answerKey: `${gabor.orientationDeg}°`,
          currentMetric: `${gabor.contrastPct.toFixed(1)}%`,
        };
      case 'crowding':
        return {
          ...base,
          kind: crowding.mode === 'flanked' ? 'letters' : 'flash-text',
          promptLabel: crowding.mode === 'flanked' ? 'Identify the CENTER letter' : 'Type the flashed sequence',
          answerKey: crowding.mode === 'flanked' ? crowdText[1] : crowdText,
        };
      case 'break-coach':
        return {
          ...base,
          kind: 'break-coach',
          promptLabel: `Break Coach · ${breakCoach.exercise}`,
          currentMetric: `${Math.floor(breakRemSec / 60)}:${String(breakRemSec % 60).padStart(2, '0')}`,
        };
      case 'flash-memory':
        return {
          ...base,
          kind: flashMemory.contentType === 'stroop' ? 'stroop' : 'flash-text',
          promptLabel: flashMemory.contentType === 'stroop' ? 'Tap the INK color' : 'Recall what flashed',
          choices: STROOP_ITEMS.map((s) => s.name),
          answerKey: flashAnswer,
          currentMetric: `${flashMemory.exposureMs}ms`,
        };
      default:
        return {
          ...base,
          kind: 'summary',
          promptLabel: 'Choose a mode to begin',
        };
    }
  }, [
    accommNearChar,
    accommPhase,
    accommRep,
    accommodative.totalReps,
    activeMode,
    activePlates,
    acuity.directions8,
    acuity.logMAR,
    acuity.optotypeSet,
    acuity.progression,
    acuityItems,
    amsler.markedCells.length,
    astigmatism.highlightedHour,
    astigmatism.subMode,
    breakCoach.exercise,
    breakRemSec,
    colorVision.plateIndex,
    contrast.logCS,
    contrast.mode,
    contrastText,
    correctCount,
    crowdText,
    crowding.mode,
    feedback,
    flashAnswer,
    flashMemory.contentType,
    flashMemory.exposureMs,
    gabor.contrastPct,
    gabor.orientationDeg,
    isPaused,
    legibility.fontSizePx,
    nearReading.jaegerIndex,
    periphContent,
    peripheral.exposureMs,
    peripheral.symbolType,
    saccadeTarget.dir,
    saccades.subMode,
    streak,
    trialCount,
  ]);

  // Unified config patcher
  const patchSection = useCallback((section: string, patch: Record<string, unknown>) => {
    switch (section) {
      case 'acuity':
        setAcuity((p) => {
          const next = { ...p, ...patch };
          if ('optotypeSet' in patch || 'countPerRow' in patch || 'directions8' in patch) generateAcuityStimulus(next);
          return next;
        });
        break;
      case 'contrast':
        setContrast((p) => {
          const next = { ...p, ...patch };
          if ('mode' in patch || 'flashMs' in patch) generateContrastStimulus(next);
          return next;
        });
        break;
      case 'legibility':
        setLegibility((p) => ({ ...p, ...patch }));
        break;
      case 'colorVision':
        setColorVision((p) => {
          const next = { ...p, ...patch };
          const list =
            next.filterType === 'all'
              ? ISHIHARA_PLATES
              : ISHIHARA_PLATES.filter((pl) => pl.type === 'control' || pl.type === next.filterType);
          next.plateIndex = clamp(next.plateIndex, 0, Math.max(0, list.length - 1));
          if ('filterType' in patch) setColorVisionDone(false);
          return next;
        });
        break;
      case 'astigmatism':
        setAstigmatism((p) => ({ ...p, ...patch }));
        break;
      case 'nearReading':
        setNearReading((p) => ({ ...p, ...patch }));
        break;
      case 'amsler':
        setAmsler((p) => ({ ...p, ...patch }));
        break;
      case 'saccades':
        setSaccades((p) => ({ ...p, ...patch }));
        break;
      case 'accommodative':
        setAccommodative((p) => ({ ...p, ...patch }));
        break;
      case 'peripheral':
        setPeripheral((p) => ({ ...p, ...patch }));
        break;
      case 'gabor':
        setGabor((p) => {
          const next = { ...p, ...patch };
          if ('flashMs' in patch) triggerGaborFlash(next);
          return next;
        });
        break;
      case 'crowding':
        setCrowding((p) => {
          const next = { ...p, ...patch };
          if ('mode' in patch || 'spanLength' in patch) triggerCrowdingStimulus(next);
          return next;
        });
        break;
      case 'breakCoach':
        setBreakCoach((p) => {
          const next = { ...p, ...patch };
          if ('exercise' in patch) {
            setBreakIsRest(false);
            setBreakRemSec(next.exercise === 'palming' ? 60 : next.workMinutes * 60);
          }
          return next;
        });
        break;
      case 'flashMemory':
        setFlashMemory((p) => ({ ...p, ...patch }));
        break;
    }
  }, [generateAcuityStimulus, generateContrastStimulus, triggerCrowdingStimulus]);

  const handleControl = useCallback((action: Extract<PeerMessage, { type: 'CONTROL' }>['action']) => {
    if (action === 'pause') setIsPaused(true);
    else if (action === 'resume') setIsPaused(false);
    else if (action === 'reset') startMode(activeMode);
    else if (action === 'finish') finishAndSaveSession();
    else if (action === 'clear-amsler') setAmsler((p) => ({ ...p, markedCells: [] }));
    else if (action === 'speak') speakText(prompt.promptLabel, true);
    else if (action === 'fullscreen') toggleFullscreen();
    else if (action === 'flip-polarity') {
      if (activeMode === 'contrast') setContrast((p) => ({ ...p, inverted: !p.inverted }));
      else if (activeMode === 'amsler') setAmsler((p) => ({ ...p, inverted: !p.inverted }));
      else if (activeMode === 'legibility')
        setLegibility((p) => ({ ...p, polarity: p.polarity === 'normal' ? 'inverted' : 'normal' }));
    } else if (action === 'step-up') {
      if (activeMode === 'acuity') setAcuity((p) => ({ ...p, logMAR: clamp(Number((p.logMAR + 0.1).toFixed(2)), -0.5, 1.0) }));
      else if (activeMode === 'contrast') setContrast((p) => ({ ...p, logCS: clamp(Number((p.logCS - 0.15).toFixed(2)), 0, 3.0) }));
      else if (activeMode === 'legibility') setLegibility((p) => ({ ...p, fontSizePx: clamp(p.fontSizePx + 6, 10, 180) }));
      else if (activeMode === 'near-reading') setNearReading((p) => ({ ...p, jaegerIndex: clamp(p.jaegerIndex + 1, 0, JAEGER_LEVELS.length - 1) }));
      else if (activeMode === 'gabor') setGabor((p) => ({ ...p, contrastPct: clamp(p.contrastPct + 5, 0.1, 100) }));
    } else if (action === 'step-down') {
      if (activeMode === 'acuity') setAcuity((p) => ({ ...p, logMAR: clamp(Number((p.logMAR - 0.1).toFixed(2)), -0.5, 1.0) }));
      else if (activeMode === 'contrast') setContrast((p) => ({ ...p, logCS: clamp(Number((p.logCS + 0.15).toFixed(2)), 0, 3.0) }));
      else if (activeMode === 'legibility') setLegibility((p) => ({ ...p, fontSizePx: clamp(p.fontSizePx - 6, 10, 180) }));
      else if (activeMode === 'near-reading') setNearReading((p) => ({ ...p, jaegerIndex: clamp(p.jaegerIndex - 1, 0, JAEGER_LEVELS.length - 1) }));
      else if (activeMode === 'gabor') setGabor((p) => ({ ...p, contrastPct: clamp(Number((p.contrastPct * 0.7).toFixed(2)), 0.1, 100) }));
    } else if (action === 'next') {
      if (activeMode === 'acuity') generateAcuityStimulus();
      else if (activeMode === 'contrast') generateContrastStimulus();
      else if (activeMode === 'gabor') triggerGaborFlash();
      else if (activeMode === 'color-vision') setColorVision((p) => ({ ...p, plateIndex: (p.plateIndex + 1) % activePlates.length }));
      else if (activeMode === 'saccades') generateSaccadeStimulus();
      else if (activeMode === 'peripheral') triggerPeripheralFlash();
      else if (activeMode === 'crowding') triggerCrowdingStimulus();
      else if (activeMode === 'flash-memory') triggerFlashMemory();
      else if (activeMode === 'accommodative') {
        const now = Date.now();
        if (accommSwitchTsRef.current > 0) {
          setAccommTimes((prev) => [...prev, now - accommSwitchTsRef.current]);
        }
        accommSwitchTsRef.current = now;
        playSound('switch', settings.soundEnabled);
        if (accommPhase === 'display') {
          setAccommPhase('remote');
          setAccommNearChar(pickRandom(SLOAN_LETTERS));
        } else if (accommRep >= accommodative.totalReps) {
          playSound('complete', settings.soundEnabled);
          showToast(`Completed all ${accommodative.totalReps} Near-Far reps! Tap Save to log.`);
          setAccommPhase('display');
        } else {
          setAccommPhase('display');
          setAccommFarChar(pickRandom(SLOAN_LETTERS));
          setAccommRep((r) => r + 1);
        }
      }
    }
  }, [
    accommPhase,
    accommodative.totalReps,
    activeMode,
    activePlates.length,
    finishAndSaveSession,
    generateAcuityStimulus,
    generateContrastStimulus,
    generateSaccadeStimulus,
    prompt.promptLabel,
    settings.soundEnabled,
    startMode,
    triggerCrowdingStimulus,
    triggerFlashMemory,
    triggerGaborFlash,
    triggerPeripheralFlash,
  ]);

  // Ref holds latest message handler so PeerLink always invokes fresh state callbacks
  const msgHandlerRef = useRef<(msg: PeerMessage) => void>(() => undefined);
  msgHandlerRef.current = (msg: PeerMessage) => {
    if (role === 'remote') {
      if (msg.type === 'STATE_SYNC') {
        setRemoteSnapshot((prev) =>
          prev && msg.snapshot.updatedAt < prev.updatedAt ? prev : msg.snapshot
        );
      }
      return;
    }
    // Display host handles incoming validated remote commands
    if (msg.type === 'SET_MODE') startMode(msg.mode);
    else if (msg.type === 'SET_EYE') setSettings((s) => ({ ...s, activeEye: msg.eye }));
    else if (msg.type === 'ANSWER') handleAnswer(msg.value);
    else if (msg.type === 'EXAMINER_MARK') handleAnswer('', msg.result);
    else if (msg.type === 'CONTROL') handleControl(msg.action);
    else if (msg.type === 'UPDATE_CONFIG') patchSection(msg.section, msg.patch);
    else if (msg.type === 'UPDATE_CALIBRATION') {
      setCalibration((c) => {
        const next = { ...c, ...msg.patch, updatedAt: Date.now() };
        saveCalibration(next);
        return next;
      });
    }
  };

  // Start Display Host or Remote Client PeerLink
  const startDisplayHost = useCallback(() => {
    peerRef.current?.cleanup();
    const link = new PeerLink('display', {
      onStatus: (st, detail) => {
        setConnStatus(st);
        setConnDetail(detail || '');
      },
      onMessage: (msg) => msgHandlerRef.current(msg),
      onLatency: (rtt) => setLatencyMs(rtt),
      onBrokerReady: (idx, encrypted) => {
        setRelayBrokerIdx(idx);
        setRelayEncrypted(encrypted);
      },
    });
    peerRef.current = link;
    link.startHost();
    setRoomCode(link.roomCode);
    setRoomSecret(link.secretToken);
    setRelayBrokerIdx(link.brokerIndex);
    setRole('display');
  }, []);

  const connectRemote = useCallback((code: string, brokerIdx?: number, secretToken?: string) => {
    peerRef.current?.cleanup();
    const link = new PeerLink('remote', {
      onStatus: (st, detail) => {
        setConnStatus(st);
        setConnDetail(detail || '');
      },
      onMessage: (msg) => msgHandlerRef.current(msg),
      onLatency: (rtt) => setLatencyMs(rtt),
    });
    peerRef.current = link;
    link.connectToHost(code, brokerIdx, secretToken);
    setRoomCode(code);
  }, []);

  // Auto-cleanup peer on unmount
  useEffect(() => () => peerRef.current?.cleanup(), []);

  // Push STATE_SYNC to remote (throttled & skips 1 Hz break timer countdown spam)
  const snapshot: SyncedStateSnapshot = useMemo(
    () => ({
      activeMode,
      eye: settings.activeEye,
      calibration,
      prompt,
      legibility,
      acuity,
      contrast,
      colorVision,
      astigmatism,
      nearReading,
      amsler,
      saccades,
      accommodative,
      peripheral,
      gabor,
      crowding,
      breakCoach,
      flashMemory,
      updatedAt: Date.now(),
    }),
    [
      accommodative,
      activeMode,
      acuity,
      amsler,
      astigmatism,
      breakCoach,
      calibration,
      colorVision,
      contrast,
      crowding,
      flashMemory,
      gabor,
      legibility,
      nearReading,
      peripheral,
      prompt,
      saccades,
      settings.activeEye,
    ]
  );

  useEffect(() => {
    if (role !== 'display' || !peerRef.current?.isConnected()) return;
    // Key excludes updatedAt and ticking breakCoach MM:SS countdown string to avoid 1 Hz MQTT floods
    const keyPayload = JSON.stringify({
      ...snapshot,
      updatedAt: 0,
      prompt: activeMode === 'break-coach' ? { ...snapshot.prompt, currentMetric: '' } : snapshot.prompt,
    });
    if (keyPayload === lastSyncPayloadKeyRef.current && connStatus === 'connected') return;
    lastSyncPayloadKeyRef.current = keyPayload;

    if (syncThrottleRef.current !== null) window.clearTimeout(syncThrottleRef.current);
    syncThrottleRef.current = window.setTimeout(() => {
      syncThrottleRef.current = null;
      if (peerRef.current?.isConnected()) {
        peerRef.current.send({ type: 'STATE_SYNC', snapshot: { ...snapshot, updatedAt: Date.now() } });
      }
    }, 60);
    return () => {
      if (syncThrottleRef.current !== null) window.clearTimeout(syncThrottleRef.current);
    };
  }, [role, snapshot, connStatus, activeMode]);

  // Keyboard shortcuts for Solo mode on Display
  useEffect(() => {
    if (role !== 'display' || !activeMode) return;
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT')) return;
      if (e.key === 'ArrowUp') {
        e.preventDefault();
        handleAnswer('up');
      } else if (e.key === 'ArrowDown') {
        e.preventDefault();
        handleAnswer('down');
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        handleAnswer('left');
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        handleAnswer('right');
      } else if (e.key === ' ') {
        e.preventDefault();
        handleControl('next');
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [activeMode, handleAnswer, handleControl, role]);

  const remoteUrl = useMemo(
    () => (roomCode ? buildRemoteJoinUrl(roomCode, relayBrokerIdx, roomSecret) : ''),
    [roomCode, relayBrokerIdx, roomSecret]
  );
  const phys = useMemo(() => computePhysicalScreenInches(calibration), [calibration]);
  const dailyStreak = useMemo(() => computeStreakDays(sessions, settings.activeProfileId), [sessions, settings.activeProfileId]);

  const goHome = () => {
    peerRef.current?.cleanup();
    setConnStatus('idle');
    setActiveMode(null);
    setRole('hub');
  };

  // ==================== REMOTE ROLE ====================
  if (role === 'remote') {
    return (
      <RemoteView
        initialCode={initialUrl.code}
        initialBrokerIndex={initialUrl.brokerIndex}
        initialSecretToken={initialUrl.secretToken}
        connectionStatus={connStatus}
        statusDetail={connDetail}
        latencyMs={latencyMs}
        snapshot={remoteSnapshot}
        soundEnabled={settings.soundEnabled}
        hapticsEnabled={settings.hapticsEnabled}
        onToggleSound={() => setSettings((s) => ({ ...s, soundEnabled: !s.soundEnabled }))}
        onToggleHaptics={() => setSettings((s) => ({ ...s, hapticsEnabled: !s.hapticsEnabled }))}
        onConnect={connectRemote}
        onDisconnect={goHome}
        onSend={(msg) => peerRef.current?.send(msg)}
        onGoHome={goHome}
      />
    );
  }

  // ==================== HUB / LANDING ====================
  if (role === 'hub') {
    return (
      <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100">
        {/* Top Navbar */}
        <header className="sticky top-0 z-30 bg-white/90 dark:bg-slate-900/90 backdrop-blur border-b border-slate-200 dark:border-slate-800">
          <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-xl bg-emerald-600 text-white flex items-center justify-center shadow-sm">
                <Eye className="w-5 h-5" />
              </div>
              <div>
                <div className="font-extrabold text-base leading-none tracking-tight">OptiPair</div>
                <div className="text-[10px] font-semibold uppercase tracking-widest text-emerald-600 dark:text-emerald-400">
                  Eye Test &amp; Training Studio
                </div>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <button
                onClick={() => setShowCalibration(true)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold hover:border-emerald-500 transition"
              >
                <Ruler className="w-3.5 h-3.5 text-emerald-600" />
                <span className="hidden sm:inline">{phys.diagInches.toFixed(1)}" · {calibration.distanceMeters.toFixed(1)}m</span>
              </button>
              <button
                onClick={() => setShowAnalytics(true)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold hover:border-indigo-500 transition"
              >
                <BarChart3 className="w-3.5 h-3.5 text-indigo-600" />
                <span className="hidden sm:inline">Progress</span>
                {dailyStreak > 0 && (
                  <span className="px-1.5 py-0.5 rounded-full bg-amber-100 text-amber-800 text-[10px] font-bold">
                    {dailyStreak}d
                  </span>
                )}
              </button>
              <button
                onClick={() =>
                  setSettings((s) => ({
                    ...s,
                    theme: s.theme === 'light' ? 'low-glare' : s.theme === 'low-glare' ? 'dark' : 'light',
                  }))
                }
                className="inline-flex items-center gap-1 px-2.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-[11px] font-semibold"
                title={`Theme: ${settings.theme} (click to cycle)`}
              >
                {settings.theme === 'dark' ? <Sun className="w-4 h-4 text-amber-400" /> : <Moon className="w-4 h-4 text-slate-600" />}
                <span className="hidden md:inline capitalize">{settings.theme === 'low-glare' ? 'Warm' : settings.theme}</span>
              </button>
            </div>
          </div>
        </header>

        <main className="max-w-6xl mx-auto px-4 sm:px-6 py-8 sm:py-12 space-y-10">
          {/* Disclaimer Banner */}
          {settings.showDisclaimerBanner && (
            <div className="flex items-start justify-between gap-3 rounded-2xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800/60 px-4 py-3 text-xs text-amber-900 dark:text-amber-200">
              <div className="flex items-start gap-2.5">
                <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5 text-amber-600" />
                <p>
                  <strong>Educational &amp; screening tool only:</strong> OptiPair is not a medical device and cannot replace a comprehensive exam by an optometrist or ophthalmologist. Monitor color, brightness, and distance affect results.
                </p>
              </div>
              <button
                onClick={() => setSettings((s) => ({ ...s, showDisclaimerBanner: false }))}
                className="text-amber-700 dark:text-amber-300 font-bold shrink-0"
              >
                Dismiss
              </button>
            </div>
          )}

          {/* Hero Dual-Device Setup */}
          <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
            <div className="lg:col-span-7 space-y-5">
              <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-emerald-100 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300 text-xs font-bold">
                <Activity className="w-3.5 h-3.5" />
                14 Calibrated Vision Tests &amp; Training Modes · 100% Local Privacy
              </div>
              <h1 className="text-3xl sm:text-5xl font-extrabold tracking-tight leading-[1.08]">
                Turn any two screens into a{' '}
                <span className="text-transparent bg-clip-text bg-gradient-to-r from-emerald-600 to-indigo-600">
                  wireless eye lab
                </span>
              </h1>
              <p className="text-slate-600 dark:text-slate-400 text-base max-w-xl leading-relaxed">
                Use your laptop, monitor, or tablet as the calibrated Display chart, and control tests eyes-free from your phone Remote via QR code. Works directly on GitHub Pages with zero backend.
              </p>

              <div className="flex flex-wrap gap-3 pt-1">
                <button
                  onClick={startDisplayHost}
                  className="inline-flex items-center gap-2.5 px-6 py-3.5 rounded-2xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold shadow-lg shadow-emerald-600/20 transition"
                >
                  <Monitor className="w-5 h-5" />
                  Start as Display Screen
                </button>
                <button
                  onClick={() => setRole('remote')}
                  className="inline-flex items-center gap-2.5 px-6 py-3.5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 hover:border-indigo-500 font-bold transition"
                >
                  <Smartphone className="w-5 h-5 text-indigo-600" />
                  Open as Remote Phone
                </button>
              </div>
            </div>

            <div className="lg:col-span-5">
              <div className="rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 shadow-sm space-y-4">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold uppercase tracking-wider text-slate-500">How it works</span>
                  <span className="text-[11px] font-mono text-emerald-600 font-bold">AES-GCM WSS</span>
                </div>
                <div className="space-y-3 text-sm">
                  {[
                    { n: '1', t: 'Calibrate Display', d: 'Auto-detect, enter screen inches, or match a bank card to true mm.' },
                    { n: '2', t: 'Scan QR on Phone', d: 'Pair wirelessly in 2 seconds using QR code or 6-char room code.' },
                    { n: '3', t: 'Test & Train Eyes', d: 'Swipe eyes-free, use Examiner Mode, voice input, or Solo keyboard.' },
                  ].map((step) => (
                    <div key={step.n} className="flex items-start gap-3">
                      <span className="w-7 h-7 rounded-xl bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 font-extrabold text-xs flex items-center justify-center shrink-0">
                        {step.n}
                      </span>
                      <div>
                        <div className="font-bold text-slate-900 dark:text-white">{step.t}</div>
                        <div className="text-xs text-slate-500 dark:text-slate-400">{step.d}</div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </section>

          {/* Vision Tests Grid */}
          <section className="space-y-4">
            <div className="flex items-end justify-between">
              <div>
                <h2 className="text-xl font-extrabold tracking-tight">Vision Testing Modes (7)</h2>
                <p className="text-xs text-slate-500">Click any card to launch straight onto the Display (with wireless pairing ready).</p>
              </div>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3.5">
              {MODES_CATALOG.filter((m) => m.category === 'test').map((m) => {
                const Icon = ICON_MAP[m.iconName] || Eye;
                return (
                  <button
                    key={m.id}
                    onClick={() => {
                      startDisplayHost();
                      startMode(m.id);
                    }}
                    className="group text-left rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-emerald-500 p-4 shadow-xs hover:shadow-md transition flex flex-col gap-2.5"
                  >
                    <div className="flex items-center justify-between w-full">
                      <div className="w-9 h-9 rounded-xl bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-400 flex items-center justify-center group-hover:scale-105 transition">
                        <Icon className="w-4.5 h-4.5" />
                      </div>
                      <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
                        {m.badge}
                      </span>
                    </div>
                    <div>
                      <div className="font-bold text-sm text-slate-900 dark:text-white">{m.shortTitle}</div>
                      <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 line-clamp-2">{m.description}</p>
                    </div>
                  </button>
                );
              })}
            </div>
          </section>

          {/* Eye Training Grid */}
          <section className="space-y-4">
            <div>
              <h2 className="text-xl font-extrabold tracking-tight">Eye Training Modes (7)</h2>
              <p className="text-xs text-slate-500">Interactive drills for tracking, lens flexibility, peripheral awareness &amp; strain relief.</p>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3.5">
              {MODES_CATALOG.filter((m) => m.category === 'train').map((m) => {
                const Icon = ICON_MAP[m.iconName] || Crosshair;
                return (
                  <button
                    key={m.id}
                    onClick={() => {
                      startDisplayHost();
                      startMode(m.id);
                    }}
                    className="group text-left rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-indigo-500 p-4 shadow-xs hover:shadow-md transition flex flex-col gap-2.5"
                  >
                    <div className="flex items-center justify-between w-full">
                      <div className="w-9 h-9 rounded-xl bg-indigo-50 dark:bg-indigo-950/50 text-indigo-700 dark:text-indigo-400 flex items-center justify-center group-hover:scale-105 transition">
                        <Icon className="w-4.5 h-4.5" />
                      </div>
                      <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300">
                        {m.badge}
                      </span>
                    </div>
                    <div>
                      <div className="font-bold text-sm text-slate-900 dark:text-white">{m.shortTitle}</div>
                      <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 line-clamp-2">{m.description}</p>
                    </div>
                  </button>
                );
              })}
            </div>
          </section>
        </main>

        {showCalibration && (
          <CalibrationModal
            calibration={calibration}
            onSave={(cal) => {
              setCalibration(cal);
              saveCalibration(cal);
              showToast('Screen calibration saved!');
            }}
            onClose={() => setShowCalibration(false)}
          />
        )}
        {showAnalytics && (
          <AnalyticsModal
            profiles={profiles}
            activeProfileId={settings.activeProfileId}
            sessions={sessions}
            onSelectProfile={(id) => setSettings((s) => ({ ...s, activeProfileId: id }))}
            onAddProfile={(p) => {
              const next = [...profiles, p];
              setProfiles(next);
              saveProfiles(next);
            }}
            onDeleteProfile={(id) => {
              const next = profiles.filter((p) => p.id !== id);
              setProfiles(next);
              saveProfiles(next);
              setSessions(deleteSessionsForProfile(id));
              if (settings.activeProfileId === id && next[0]) {
                setSettings((s) => ({ ...s, activeProfileId: next[0].id }));
              }
            }}
            onSessionsImported={(p, s) => {
              setProfiles(p);
              setSessions(s);
            }}
            onClearAll={() => {
              setProfiles(loadProfiles());
              setSessions([]);
              setCalibration(loadCalibration());
              setSettings(loadSettings());
            }}
            onClose={() => setShowAnalytics(false)}
          />
        )}
      </div>
    );
  }

  // ==================== DISPLAY MODE ====================
  const activeMeta = getModeMeta(activeMode);

  return (
    <div className="min-h-screen flex flex-col bg-slate-100 dark:bg-slate-950 text-slate-900 dark:text-slate-100">
      {/* Compact Display Top Bar */}
      <header className="no-print sticky top-0 z-30 h-14 px-3 sm:px-5 bg-white/95 dark:bg-slate-900/95 border-b border-slate-200 dark:border-slate-800 backdrop-blur flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <button
            onClick={() => (activeMode ? startMode(null) : goHome())}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">{activeMode ? 'Lobby' : 'Home'}</span>
          </button>
          <div className="min-w-0">
            <div className="text-xs sm:text-sm font-bold truncate">
              {activeMeta?.title ?? 'OptiPair Display Lobby'}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-1.5 sm:gap-2">
          {/* Eye Selector (accessible on mobile too) */}
          <div className="inline-flex rounded-xl bg-slate-100 dark:bg-slate-800 p-0.5 text-[10px] sm:text-[11px] font-bold">
            {(['OD', 'OS', 'OU'] as EyeSide[]).map((eye) => (
              <button
                key={eye}
                onClick={() => setSettings((s) => ({ ...s, activeEye: eye }))}
                className={`px-1.5 sm:px-2 py-1 rounded-lg ${
                  settings.activeEye === eye ? 'bg-emerald-600 text-white shadow-xs' : 'text-slate-500'
                }`}
              >
                {eye}
              </button>
            ))}
          </div>

          {/* Wireless Pair Pill */}
          <button
            onClick={() => setShowQrModal(true)}
            className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl text-xs font-bold border transition ${
              connStatus === 'connected'
                ? 'bg-emerald-50 dark:bg-emerald-950/50 border-emerald-300 dark:border-emerald-700 text-emerald-700 dark:text-emerald-300'
                : connStatus === 'error'
                  ? 'bg-rose-50 dark:bg-rose-950/50 border-rose-300 dark:border-rose-700 text-rose-700 dark:text-rose-200'
                  : 'bg-indigo-50 dark:bg-indigo-950/50 border-indigo-200 dark:border-indigo-700 text-indigo-700 dark:text-indigo-300'
            }`}
          >
            <Wifi className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">
              {connStatus === 'connected'
                ? `Paired${latencyMs ? ` · ${latencyMs}ms` : ''}`
                : connStatus === 'error'
                  ? 'Pair Error'
                  : `Pair: ${roomCode}`}
            </span>
          </button>

          <button
            onClick={() => setShowCalibration(true)}
            className="p-2 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800"
            title={`Calibration: ${formatDistance(calibration.distanceMeters)}`}
          >
            <Ruler className="w-4 h-4 text-emerald-600" />
          </button>
          <button
            onClick={() => setSettings((s) => ({ ...s, soundEnabled: !s.soundEnabled }))}
            className="p-2 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800"
            title={settings.soundEnabled ? 'Sound ON (click to mute)' : 'Sound OFF (click to enable)'}
          >
            {settings.soundEnabled ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4 text-slate-400" />}
          </button>
          <button
            onClick={() => setSettings((s) => ({ ...s, ttsEnabled: !s.ttsEnabled }))}
            className={`hidden md:inline-flex items-center px-2 py-1.5 rounded-xl border text-[10px] font-bold ${
              settings.ttsEnabled
                ? 'border-emerald-400 bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300'
                : 'border-slate-200 dark:border-slate-700 text-slate-500'
            }`}
            title="Toggle spoken voice prompts (TTS)"
          >
            TTS
          </button>
          <button
            onClick={() => setShowAnalytics(true)}
            className="p-2 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800"
            title="Progress & Profiles"
          >
            <BarChart3 className="w-4 h-4 text-indigo-600" />
          </button>
          {activeMode && (
            <button
              onClick={() => setShowControls((v) => !v)}
              className="p-2 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800"
              title="Toggle side controls"
            >
              <SlidersHorizontal className="w-4 h-4" />
            </button>
          )}
          <button
            onClick={() => toggleFullscreen()}
            className="p-2 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800"
            title="Toggle fullscreen"
          >
            {isFullscreen ? <Minimize className="w-4 h-4" /> : <Maximize className="w-4 h-4" />}
          </button>
        </div>
      </header>

      {/* Main Content */}
      {!activeMode ? (
        <main className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 py-6 grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Pairing Card */}
          <div className="lg:col-span-4 space-y-4">
            <div className="rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 shadow-sm flex flex-col items-center text-center gap-3">
              <div className="text-xs font-bold uppercase tracking-widest text-indigo-600 dark:text-indigo-400">
                Wireless Remote Pairing
              </div>
              {remoteUrl && <QrCodeBox value={remoteUrl} size={184} />}
              <div className="space-y-1">
                <div className="text-[11px] text-slate-500">Or open this site on phone &amp; enter code:</div>
                <div className="flex items-center justify-center gap-2">
                  <span className="font-mono text-2xl font-extrabold tracking-[0.22em] text-slate-900 dark:text-white">
                    {roomCode}
                  </span>
                  <button
                    onClick={() => {
                      navigator.clipboard?.writeText(roomCode).catch(() => undefined);
                      setCopiedCode(true);
                      setTimeout(() => setCopiedCode(false), 1500);
                    }}
                    className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-500"
                    title="Copy code"
                  >
                    <Copy className="w-4 h-4" />
                  </button>
                </div>
                {copiedCode && <div className="text-[10px] font-bold text-emerald-600">Copied!</div>}
              </div>
              <div
                className={`w-full rounded-xl px-3 py-2 text-xs font-semibold border ${
                  connStatus === 'connected'
                    ? 'bg-emerald-50 dark:bg-emerald-950/50 border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300'
                    : connStatus === 'error'
                      ? 'bg-rose-50 dark:bg-rose-950/50 border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-200'
                      : 'bg-slate-100 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                }`}
              >
                {connDetail || 'Waiting for remote phone…'}
              </div>
              {connStatus === 'error' && (
                <button
                  onClick={startDisplayHost}
                  className="w-full py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold transition"
                >
                  Retry with New Room Code
                </button>
              )}
              <p className="text-[11px] text-slate-400">
                No second phone handy? Click any mode on the right to run in <strong>Solo keyboard mode</strong>.
              </p>
            </div>
          </div>

          {/* Mode Selector */}
          <div className="lg:col-span-8 space-y-5">
            <div>
              <h2 className="text-sm font-extrabold uppercase tracking-wider text-emerald-700 dark:text-emerald-400 mb-2.5">
                Vision Testing (7)
              </h2>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                {MODES_CATALOG.filter((m) => m.category === 'test').map((m) => {
                  const Icon = ICON_MAP[m.iconName] || Eye;
                  return (
                    <button
                      key={m.id}
                      onClick={() => startMode(m.id)}
                      className="text-left rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-emerald-500 p-3.5 transition"
                    >
                      <Icon className="w-4 h-4 text-emerald-600 mb-2" />
                      <div className="text-xs font-bold">{m.shortTitle}</div>
                      <div className="text-[10px] text-slate-500 mt-0.5">{m.badge}</div>
                    </button>
                  );
                })}
              </div>
            </div>
            <div>
              <h2 className="text-sm font-extrabold uppercase tracking-wider text-indigo-700 dark:text-indigo-400 mb-2.5">
                Eye Training (7)
              </h2>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                {MODES_CATALOG.filter((m) => m.category === 'train').map((m) => {
                  const Icon = ICON_MAP[m.iconName] || Crosshair;
                  return (
                    <button
                      key={m.id}
                      onClick={() => startMode(m.id)}
                      className="text-left rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-indigo-500 p-3.5 transition"
                    >
                      <Icon className="w-4 h-4 text-indigo-600 mb-2" />
                      <div className="text-xs font-bold">{m.shortTitle}</div>
                      <div className="text-[10px] text-slate-500 mt-0.5">{m.badge}</div>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        </main>
      ) : (
        <main className="flex-1 flex flex-col lg:flex-row gap-3 p-3 min-h-[calc(100vh-56px)]">
          {/* Primary Test / Training Canvas */}
          <div className="flex-1 rounded-3xl overflow-hidden border border-slate-200 dark:border-slate-800 shadow-sm min-h-[60vh] relative bg-white">
            {activeMode === 'acuity' && (
              <AcuityDisplayView config={acuity} calibration={calibration} currentItems={acuityItems} />
            )}
            {activeMode === 'contrast' && (
              <ContrastDisplayView
                config={contrast}
                calibration={calibration}
                currentText={contrastText}
                visible={contrastVisible}
              />
            )}
            {activeMode === 'legibility' && (
              <LegibilityDisplayView config={legibility} calibration={calibration} />
            )}
            {activeMode === 'color-vision' && <ColorVisionDisplayView config={colorVision} />}
            {activeMode === 'astigmatism' && (
              <AstigmatismDisplayView
                config={astigmatism}
                calibration={calibration}
                onSelectHour={(hr) => setAstigmatism((p) => ({ ...p, highlightedHour: hr }))}
              />
            )}
            {activeMode === 'near-reading' && (
              <NearReadingDisplayView config={nearReading} calibration={calibration} />
            )}
            {activeMode === 'amsler' && (
              <AmslerDisplayView
                config={amsler}
                calibration={calibration}
                onToggleCell={(cell) =>
                  setAmsler((p) => {
                    const has = p.markedCells.includes(cell);
                    return {
                      ...p,
                      markedCells: has ? p.markedCells.filter((c) => c !== cell) : [...p.markedCells, cell],
                    };
                  })
                }
              />
            )}
            {activeMode === 'saccades' && (
              <SaccadesDisplayView
                config={saccades}
                targetPos={saccadeTarget}
                direction={saccadeTarget.dir}
                isRunning={!isPaused}
              />
            )}
            {activeMode === 'accommodative' && (
              <AccommodativeDisplayView
                config={accommodative}
                calibration={calibration}
                phase={accommPhase}
                currentChar={accommFarChar}
                rep={accommRep}
              />
            )}
            {activeMode === 'peripheral' && (
              <PeripheralDisplayView
                config={peripheral}
                flashVisible={periphVisible}
                flashPos={periphPos}
                flashContent={periphContent}
              />
            )}
            {activeMode === 'gabor' && (
              <GaborDisplayView config={gabor} calibration={calibration} visible={gaborVisible} />
            )}
            {activeMode === 'crowding' && (
              <TrainCrowdingView
                config={crowding}
                calibration={calibration}
                visible={crowdVisible}
                displayText={crowdText}
              />
            )}
            {activeMode === 'break-coach' && (
              <TrainBreakCoachView
                config={breakCoach}
                remainingSec={breakRemSec}
                totalSec={breakCoach.exercise === 'palming' ? 60 : breakIsRest ? breakCoach.breakSeconds : breakCoach.workMinutes * 60}
                isBreakPhase={breakIsRest}
                blinkPulse={blinkPulse}
                isRunning={!isPaused}
              />
            )}
            {activeMode === 'flash-memory' && (
              <FlashMemoryDisplayView
                config={flashMemory}
                visible={flashVisible}
                text={flashText}
                inkColor={flashInkColor}
              />
            )}

            {/* Floating feedback chip (auto-expires via useEffect) */}
            {feedback && (
              <div
                className={`absolute top-4 left-1/2 -translate-x-1/2 px-4 py-1.5 rounded-full text-xs font-bold shadow-md ${
                  feedback.correct ? 'bg-emerald-600 text-white' : 'bg-rose-600 text-white'
                }`}
              >
                {feedback.text}
              </div>
            )}
          </div>

          {showControls && (
            <DisplayModeControls
              mode={activeMode}
              prompt={prompt}
              acuity={acuity}
              contrast={contrast}
              legibility={legibility}
              colorVision={colorVision}
              astigmatism={astigmatism}
              nearReading={nearReading}
              amsler={amsler}
              saccades={saccades}
              accommodative={accommodative}
              peripheral={peripheral}
              gabor={gabor}
              crowding={crowding}
              breakCoach={breakCoach}
              flashMemory={flashMemory}
              onPatch={patchSection}
              onAnswer={(v) => handleAnswer(v)}
              onReset={() => startMode(activeMode)}
              onFinish={finishAndSaveSession}
              onNext={() => handleControl('next')}
            />
          )}
        </main>
      )}

      {/* Toast */}
      {toast && (
        <div className="fixed bottom-5 right-5 z-50 px-4 py-2.5 rounded-2xl bg-slate-900 text-white text-xs font-semibold shadow-xl border border-slate-700">
          {toast}
        </div>
      )}

      {/* QR Pairing Popup Modal */}
      {showQrModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-xs p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Wireless phone remote pairing"
          onClick={(e) => {
            if (e.target === e.currentTarget) setShowQrModal(false);
          }}
        >
          <div className="w-full max-w-sm rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 p-6 text-center space-y-4 shadow-2xl">
            <h3 className="font-bold text-lg">Wireless Phone Remote</h3>
            {remoteUrl && <QrCodeBox value={remoteUrl} size={210} className="mx-auto" />}
            <div className="font-mono text-2xl font-extrabold tracking-[0.25em]">{roomCode}</div>
            <div className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-400">
              {relayEncrypted ? 'QR uses 128-bit AES-256-GCM key · Manual uses PBKDF2' : 'Warning: HTTP context is unencrypted'}
            </div>
            <p className="text-xs text-slate-500">{connDetail || 'Scan with your phone camera to connect instantly.'}</p>
            <div className="flex gap-2">
              {connStatus === 'error' && (
                <button
                  onClick={startDisplayHost}
                  className="flex-1 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-bold text-sm"
                >
                  New Code
                </button>
              )}
              <button
                onClick={() => setShowQrModal(false)}
                className="flex-1 py-2.5 rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-900 font-bold text-sm"
              >
                Done
              </button>
            </div>
          </div>
        </div>
      )}

      {showCalibration && (
        <CalibrationModal
          calibration={calibration}
          onSave={(cal) => {
            setCalibration(cal);
            saveCalibration(cal);
            showToast('Screen calibration updated!');
          }}
          onClose={() => setShowCalibration(false)}
        />
      )}
      {showAnalytics && (
        <AnalyticsModal
          profiles={profiles}
          activeProfileId={settings.activeProfileId}
          sessions={sessions}
          onSelectProfile={(id) => setSettings((s) => ({ ...s, activeProfileId: id }))}
          onAddProfile={(p) => {
            const next = [...profiles, p];
            setProfiles(next);
            saveProfiles(next);
          }}
          onDeleteProfile={(id) => {
            const next = profiles.filter((p) => p.id !== id);
            setProfiles(next);
            saveProfiles(next);
            setSessions(deleteSessionsForProfile(id));
            if (settings.activeProfileId === id && next[0]) {
              setSettings((s) => ({ ...s, activeProfileId: next[0].id }));
            }
          }}
          onSessionsImported={(p, s) => {
            setProfiles(p);
            setSessions(s);
          }}
          onClearAll={() => {
            setProfiles(loadProfiles());
            setSessions([]);
            setCalibration(loadCalibration());
            setSettings(loadSettings());
          }}
          onClose={() => setShowAnalytics(false)}
        />
      )}
    </div>
  );
}
