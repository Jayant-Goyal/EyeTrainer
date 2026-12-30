import React, { Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  AlignCenterVertical,
  ArrowLeft,
  ArrowLeftRight,
  BarChart3,
  BookOpen,
  ClipboardCheck,
  Compass,
  Contrast,
  Copy,
  Crosshair,
  Dumbbell,
  Eye,
  Gauge,
  Grid3x3,
  Keyboard,
  Maximize,
  Maximize2,
  Minimize,
  Monitor,
  Moon,
  Move,
  Palette,
  Radar,
  Ruler,
  ShieldAlert,
  SlidersHorizontal,
  Smartphone,
  Sun,
  Target,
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
  ChromaticConfig,
  ColorVisionConfig,
  ConditionTag,
  ContrastConfig,
  CrowdingConfig,
  Direction,
  Direction8,
  EyeSide,
  FlashMemoryConfig,
  GaborConfig,
  GlareConfig,
  LegibilityConfig,
  LensCondition,
  ModeId,
  MotionRdkConfig,
  NearReadingConfig,
  PeerMessage,
  PerimetryConfig,
  PeripheralConfig,
  PromptDescriptor,
  ReadingSpeedConfig,
  SaccadesConfig,
  SessionRecord,
  SyncedStateSnapshot,
  UserProfile,
  VernierConfig,
} from './types';
import {
  DEFAULT_ACCOMMODATIVE,
  DEFAULT_ACUITY,
  DEFAULT_AMSLER,
  DEFAULT_ASTIGMATISM,
  DEFAULT_BREAK_COACH,
  DEFAULT_CHROMATIC,
  DEFAULT_COLOR_VISION,
  DEFAULT_CONTRAST,
  DEFAULT_CROWDING,
  DEFAULT_FLASH_MEMORY,
  DEFAULT_GABOR,
  DEFAULT_GLARE,
  DEFAULT_LEGIBILITY,
  DEFAULT_MOTION_RDK,
  DEFAULT_NEAR_READING,
  DEFAULT_PERIMETRY,
  DEFAULT_PERIPHERAL,
  DEFAULT_READING_SPEED,
  DEFAULT_SACCADES,
  DEFAULT_VERNIER,
} from './lib/defaults';
import {
  CSF_FREQUENCIES_CPD,
  FLASH_WORDS,
  ISHIHARA_PLATES,
  JAEGER_LEVELS,
  LOGCS_STEPS,
  LOGMAR_STEPS,
  MODES_CATALOG,
  NUMERIC_OPTOTYPES,
  SCRIPT_SAMPLES,
  SLOAN_LETTERS,
  SPEED_PASSAGES,
  STROOP_ITEMS,
  getModeMeta,
} from './lib/catalog';
import { clamp, computePhysicalScreenInches, formatDistance, logMARToSnellen20 } from './lib/calibration';
import { evaluateSession, tierBadgeClass, type SessionEvaluation } from './lib/scoreAnalysis';
import {
  advanceStaircase,
  createStaircaseState,
  getStaircaseThreshold,
  type StaircaseState,
} from './lib/staircase';
import { computeEtdrsLogMAR, generateEtdrsChart, type EtdrsRow } from './components/optotypes/EtdrsWallChart';
import { PerimetryDisplayView, generatePerimetryGrid, type PerimetryPoint } from './components/optotypes/PerimetryView';
import { MotionRdkCanvas } from './components/optotypes/MotionRdkCanvas';
import {
  ChromaticDisplayView,
  GlareDisplayView,
  ReadingSpeedDisplayView,
} from './components/modes/AdvancedTestViews';
import { loadDrillLevel, saveDrillLevel } from './lib/drillMemory';
import type { CheckupStep } from './components/CheckupModal';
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
import { enterFullscreen, exitFullscreen, getFullscreenElement, playSound, requestWakeLock, speakText, toggleFullscreen } from './lib/audio';
import { QrCodeBox } from './components/QrCodeBox';
import {
  DISTANCE_TARGET_ASPECT,
  DistanceTargetOverlay,
  computeDistanceTargetSize,
} from './components/DistanceTargetOverlay';
import { useWindowSize } from './lib/useWindowSize';
import { DisplayModeControls } from './components/DisplayModeControls';
import {
  AcuityDisplayView,
  AmslerDisplayView,
  AstigmatismDisplayView,
  ColorVisionDisplayView,
  ContrastDisplayView,
  LegibilityDisplayView,
  NearReadingDisplayView,
  VernierDisplayView,
} from './components/modes/VisionTestViews';

// Code-split heavy modals and remote controller to keep initial load snappy
const CalibrationModal = lazy(() =>
  import('./components/CalibrationModal').then((m) => ({ default: m.CalibrationModal }))
);
const AnalyticsModal = lazy(() =>
  import('./components/AnalyticsModal').then((m) => ({ default: m.AnalyticsModal }))
);
const RemoteView = lazy(() =>
  import('./components/RemoteView').then((m) => ({ default: m.RemoteView }))
);
const CheckupModal = lazy(() =>
  import('./components/CheckupModal').then((m) => ({ default: m.CheckupModal }))
);
const PrintableReport = lazy(() =>
  import('./components/PrintableReport').then((m) => ({ default: m.PrintableReport }))
);
const ShortcutsModal = lazy(() =>
  import('./components/ShortcutsModal').then((m) => ({ default: m.ShortcutsModal }))
);
const RoutineModal = lazy(() =>
  import('./components/RoutineModal').then((m) => ({ default: m.RoutineModal }))
);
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
  AlignCenterVertical,
  Target,
  Move,
  Gauge,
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
  const [showDistanceTarget, setShowDistanceTarget] = useState(false);
  const [showAnalytics, setShowAnalytics] = useState(false);
  const [showCheckup, setShowCheckup] = useState(false);
  const [showRoutines, setShowRoutines] = useState(false);
  const [showReport, setShowReport] = useState(false);
  const [showShortcuts, setShowShortcuts] = useState(false);
  const [checkupSteps, setCheckupSteps] = useState<CheckupStep[] | null>(null);
  const [checkupIdx, setCheckupIdx] = useState(0);
  const [checkupName, setCheckupName] = useState('');
  const winSize = useWindowSize();
  const [showQrModal, setShowQrModal] = useState(false);
  const [showControls, setShowControls] = useState(true);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [savedVerdict, setSavedVerdict] = useState<{ title: string; eye: EyeSide; display: string; eval: SessionEvaluation; ts: number } | null>(null);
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
  const [vernier, setVernier] = useState<VernierConfig>(DEFAULT_VERNIER);
  const [vernierSign, setVernierSign] = useState<-1 | 1>(1);
  const [perimetry, setPerimetry] = useState<PerimetryConfig>(DEFAULT_PERIMETRY);
  const [motionRdk, setMotionRdk] = useState<MotionRdkConfig>(DEFAULT_MOTION_RDK);
  const [rdkDir, setRdkDir] = useState<Direction>('right');
  const [rdkVisible, setRdkVisible] = useState(true);
  const [chromatic, setChromatic] = useState<ChromaticConfig>(DEFAULT_CHROMATIC);
  const [chromaticTarget, setChromaticTarget] = useState<string>('H');
  const [glare, setGlare] = useState<GlareConfig>(DEFAULT_GLARE);
  const [glareText, setGlareText] = useState<string>('R');
  const [readingSpeed, setReadingSpeed] = useState<ReadingSpeedConfig>(DEFAULT_READING_SPEED);
  const [readingPhase, setReadingPhase] = useState<'ready' | 'reading' | 'quiz' | 'done'>('ready');
  const [readingElapsedMs, setReadingElapsedMs] = useState<number>(0);
  const [readingWpm, setReadingWpm] = useState<number>(0);
  const [readingQuizCorrect, setReadingQuizCorrect] = useState<boolean | null>(null);
  const readingStartRef = useRef<number>(0);

  // Perimetry visual field runtime state
  const [perimPoints, setPerimPoints] = useState<PerimetryPoint[]>(() => generatePerimetryGrid(DEFAULT_PERIMETRY.gridSize));
  const [perimQueue, setPerimQueue] = useState<number[]>([]);
  const [perimCursor, setPerimCursor] = useState(0);
  const [perimFlash, setPerimFlash] = useState(false);
  const [perimComplete, setPerimComplete] = useState(false);
  const perimSeenRef = useRef(false);
  const perimOnsetTimerRef = useRef<number | null>(null);
  const perimOffTimerRef = useRef<number | null>(null);

  // ETDRS chart state
  const [etdrsRows, setEtdrsRows] = useState<EtdrsRow[]>(() => generateEtdrsChart(1));
  const [etdrsCorrect, setEtdrsCorrect] = useState<Set<string>>(() => new Set());
  const etdrsSeedRef = useRef(1);

  // Adaptive 2-down/1-up Levitt staircase + CSF curve sweep state
  const [staircase, setStaircase] = useState<StaircaseState>(() => createStaircaseState());
  const [csfIdx, setCsfIdx] = useState(0);
  const [csfResults, setCsfResults] = useState<{ freq: number; pct: number }[]>([]);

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
    if (perimOnsetTimerRef.current !== null) {
      window.clearTimeout(perimOnsetTimerRef.current);
      perimOnsetTimerRef.current = null;
    }
    if (perimOffTimerRef.current !== null) {
      window.clearTimeout(perimOffTimerRef.current);
      perimOffTimerRef.current = null;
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

  // Theme class syncing (pure grayscale: light PAPER / mist GRAY / dark INK)
  useEffect(() => {
    const root = document.documentElement;
    root.classList.toggle('dark', settings.theme === 'dark');
    if (settings.theme === 'low-glare') {
      document.body.style.backgroundColor = '#e5e5e5';
      document.body.style.filter = 'brightness(0.95)';
    } else {
      document.body.style.backgroundColor = '';
      document.body.style.filter = '';
    }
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
    const onFs = () => setIsFullscreen(Boolean(getFullscreenElement()));
    onFs();
    document.addEventListener('fullscreenchange', onFs);
    document.addEventListener('webkitfullscreenchange', onFs);
    return () => {
      document.removeEventListener('fullscreenchange', onFs);
      document.removeEventListener('webkitfullscreenchange', onFs);
    };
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

  const startMode = useCallback((mode: ModeId | null, isEyeSwitch = false) => {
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
    setStaircase(createStaircaseState());
    setCsfIdx(0);
    setCsfResults([]);
    setDuochromeChoice(null);
    setColorVisionDone(false);
    setColorBreakdown({ controlWrong: 0, rgWrong: 0, tritanWrong: 0 });
    setPeriphVisible(false);
    setFlashVisible(false);
    setContrastVisible(true);
    setGaborVisible(true);
    setShowDistanceTarget(false);
    if (!mode) setSavedVerdict(null);
    sessionStartRef.current = Date.now();
    if (!mode) return;

    if (mode === 'acuity') {
      const nextAcuity =
        acuity.progression === 'adaptive' ? { ...acuity, logMAR: DEFAULT_ACUITY.logMAR } : acuity;
      setAcuity(nextAcuity);
      if (nextAcuity.optotypeSet === 'etdrs') {
        etdrsSeedRef.current += 1;
        setEtdrsRows(generateEtdrsChart(etdrsSeedRef.current));
        setEtdrsCorrect(new Set());
      } else {
        generateAcuityStimulus(nextAcuity);
      }
    } else if (mode === 'vernier') {
      const nextVernier =
        vernier.progression === 'adaptive'
          ? { ...vernier, offsetArcmin: DEFAULT_VERNIER.offsetArcmin }
          : vernier;
      setVernier(nextVernier);
      setVernierSign(Math.random() < 0.5 ? -1 : 1);
    } else if (mode === 'perimetry') {
      const pts = generatePerimetryGrid(perimetry.gridSize);
      const shuffled = pts.map((p) => p.id).sort(() => Math.random() - 0.5);
      setPerimPoints(pts);
      setPerimQueue(shuffled);
      setPerimCursor(0);
      setPerimFlash(false);
      setPerimComplete(false);
      perimSeenRef.current = false;
    } else if (mode === 'motion-rdk') {
      const mem = settings.resumeLastLevel ? loadDrillLevel(settings.activeProfileId, settings.activeEye, 'motion-rdk') : null;
      const nextRdk =
        motionRdk.progression === 'adaptive'
          ? { ...motionRdk, coherencePct: mem?.coherencePct ?? DEFAULT_MOTION_RDK.coherencePct }
          : motionRdk;
      setMotionRdk(nextRdk);
      setRdkDir(pickRandom(DIRS4));
      setRdkVisible(true);
    } else if (mode === 'chromatic') {
      const nextChrom = chromatic.progression === 'adaptive' ? { ...chromatic, deltaE: DEFAULT_CHROMATIC.deltaE } : chromatic;
      setChromatic(nextChrom);
      setChromaticTarget(
        nextChrom.optotypeSet === 'tumbling-e'
          ? pickRandom(DIRS4)
          : nextChrom.optotypeSet === 'numbers'
            ? pickRandom(NUMERIC_OPTOTYPES)
            : pickRandom(SLOAN_LETTERS)
      );
    } else if (mode === 'glare') {
      const nextGlare = glare.progression === 'adaptive' ? { ...glare, logCS: DEFAULT_GLARE.logCS } : glare;
      setGlare(nextGlare);
      setGlareText(pickRandom(SLOAN_LETTERS));
    } else if (mode === 'reading-speed') {
      setReadingPhase('ready');
      setReadingElapsedMs(0);
      setReadingWpm(0);
      setReadingQuizCorrect(null);
      readingStartRef.current = 0;
    } else if (mode === 'contrast') {
      const nextContrast =
        contrast.progression === 'adaptive'
          ? { ...contrast, logCS: DEFAULT_CONTRAST.logCS, letterLogMAR: DEFAULT_CONTRAST.letterLogMAR }
          : contrast;
      setContrast(nextContrast);
      generateContrastStimulus(nextContrast);
    } else if (mode === 'color-vision') {
      setColorVision((prev) => ({
        ...prev,
        plateIndex: 0,
        seedOffset: isEyeSwitch ? prev.seedOffset + 1 : prev.seedOffset,
      }));
    } else if (mode === 'astigmatism') {
      setAstigmatism((prev) => ({ ...prev, highlightedHour: null, fanAxisDeg: 90 }));
    } else if (mode === 'amsler') {
      setAmsler((prev) => ({ ...prev, markedCells: [], notes: '' }));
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
      const mem = settings.resumeLastLevel ? loadDrillLevel(settings.activeProfileId, settings.activeEye, 'peripheral') : null;
      const nextPeriph = {
        ...peripheral,
        eccentricityPct: mem?.eccentricityPct ?? DEFAULT_PERIPHERAL.eccentricityPct,
        exposureMs: mem?.exposureMs ?? DEFAULT_PERIPHERAL.exposureMs,
      };
      setPeripheral(nextPeriph);
      delayedFlashRef.current = window.setTimeout(() => triggerPeripheralFlash(nextPeriph), 300);
    } else if (mode === 'gabor') {
      const mem = settings.resumeLastLevel ? loadDrillLevel(settings.activeProfileId, settings.activeEye, 'gabor') : null;
      const next =
        gabor.subMode === 'csf'
          ? { ...gabor, spatialFreqCpd: CSF_FREQUENCIES_CPD[0], contrastPct: 35, orientationDeg: pickRandom(GABOR_ORIENTS) }
          : gabor.progression === 'adaptive'
            ? { ...gabor, contrastPct: mem?.contrastPct ?? DEFAULT_GABOR.contrastPct, orientationDeg: pickRandom(GABOR_ORIENTS) }
            : { ...gabor, orientationDeg: pickRandom(GABOR_ORIENTS) };
      setGabor(next);
      triggerGaborFlash(next);
    } else if (mode === 'crowding') {
      const mem = settings.resumeLastLevel ? loadDrillLevel(settings.activeProfileId, settings.activeEye, 'crowding') : null;
      const nextCrowd = {
        ...crowding,
        flankerSpacing: mem?.flankerSpacing ?? DEFAULT_CROWDING.flankerSpacing,
        spanLength: mem?.spanLength ?? DEFAULT_CROWDING.spanLength,
        exposureMs: mem?.exposureMs ?? DEFAULT_CROWDING.exposureMs,
      };
      setCrowding(nextCrowd);
      triggerCrowdingStimulus(nextCrowd);
    } else if (mode === 'flash-memory') {
      const mem = settings.resumeLastLevel ? loadDrillLevel(settings.activeProfileId, settings.activeEye, 'flash-memory') : null;
      const nextFlash = {
        ...flashMemory,
        exposureMs: mem?.exposureMs ?? DEFAULT_FLASH_MEMORY.exposureMs,
        length: mem?.length ?? DEFAULT_FLASH_MEMORY.length,
      };
      setFlashMemory(nextFlash);
      delayedFlashRef.current = window.setTimeout(() => triggerFlashMemory(nextFlash), 250);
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
    chromatic,
    clearPendingFlashes,
    contrast,
    crowding,
    flashMemory,
    gabor,
    generateAcuityStimulus,
    generateContrastStimulus,
    generateSaccadeStimulus,
    glare,
    motionRdk,
    perimetry.gridSize,
    peripheral,
    settings.activeEye,
    settings.activeProfileId,
    settings.resumeLastLevel,
    triggerCrowdingStimulus,
    triggerFlashMemory,
    triggerGaborFlash,
    triggerPeripheralFlash,
    vernier,
  ]);

  // Perimetry visual-field flash sequencer
  useEffect(() => {
    if (role !== 'display' || activeMode !== 'perimetry' || isPaused || perimComplete) return;
    if (perimQueue.length === 0 || perimCursor >= perimQueue.length) return;
    const activeId = perimQueue[perimCursor];
    perimSeenRef.current = false;
    setPerimFlash(false);

    perimOnsetTimerRef.current = window.setTimeout(() => {
      setPerimFlash(true);
      perimOffTimerRef.current = window.setTimeout(() => {
        setPerimFlash(false);
      }, perimetry.exposureMs);
      delayedFlashRef.current = window.setTimeout(() => {
        const seen = perimSeenRef.current;
        setPerimPoints((pts) => pts.map((p) => (p.id === activeId ? { ...p, seen } : p)));
        if (perimCursor + 1 >= perimQueue.length) {
          setPerimComplete(true);
          playSound('complete', settings.soundEnabled);
          showToast('Visual field map complete! Tap Save to log.');
        } else {
          setPerimCursor((c) => c + 1);
        }
      }, perimetry.exposureMs + 850);
    }, 550);

    return () => {
      if (perimOnsetTimerRef.current !== null) window.clearTimeout(perimOnsetTimerRef.current);
      if (perimOffTimerRef.current !== null) window.clearTimeout(perimOffTimerRef.current);
      if (delayedFlashRef.current !== null) window.clearTimeout(delayedFlashRef.current);
    };
  }, [role, activeMode, isPaused, perimComplete, perimQueue, perimCursor, perimetry.exposureMs, settings.soundEnabled, showToast]);

  const switchEye = useCallback(
    (eye: EyeSide) => {
      if (eye === settings.activeEye) return;
      setSettings((s) => ({ ...s, activeEye: eye }));
      if (activeMode && activeMode !== 'legibility' && activeMode !== 'break-coach') {
        startMode(activeMode, true);
        const eyeLabel = eye === 'OD' ? 'OD (Right)' : eye === 'OS' ? 'OS (Left)' : 'OU (Both)';
        showToast(`Switched to ${eyeLabel} — test reset`);
      }
    },
    [activeMode, settings.activeEye, showToast, startMode]
  );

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
    const isEtdrs = activeMode === 'acuity' && acuity.optotypeSet === 'etdrs';
    const perimTested = perimPoints.filter((p) => p.seen !== null).length;
    const perimSeen = perimPoints.filter((p) => p.seen === true).length;
    if (activeMode === 'perimetry' && perimTested === 0) {
      showToast('Wait for at least one flash before saving.');
      return;
    }

    const requiresTrial =
      (activeMode === 'acuity' && !isEtdrs) ||
      activeMode === 'contrast' ||
      activeMode === 'gabor' ||
      activeMode === 'vernier' ||
      activeMode === 'motion-rdk' ||
      activeMode === 'chromatic' ||
      activeMode === 'glare' ||
      activeMode === 'color-vision' ||
      activeMode === 'peripheral' ||
      activeMode === 'crowding' ||
      activeMode === 'flash-memory';

    if (requiresTrial && trialCount === 0 && csfResults.length === 0) {
      showToast('Answer at least one trial before saving.');
      return;
    }

    const stRes = getStaircaseThreshold(staircase, 4);

    if (activeMode === 'acuity') {
      if (isEtdrs) {
        const etScore = computeEtdrsLogMAR(etdrsCorrect.size);
        label = 'ETDRS LogMAR';
        value = etScore;
        display = `${logMARToSnellen20(etScore)} (${etScore.toFixed(2)} · ${etdrsCorrect.size}/70)`;
      } else if (acuity.progression === 'adaptive' && stRes) {
        label = 'LogMAR';
        value = Number(stRes.threshold.toFixed(2));
        display = `${logMARToSnellen20(value)} (${value.toFixed(2)} ±${stRes.spread.toFixed(2)})`;
      } else if (bestLogMAR !== null) {
        label = 'LogMAR';
        value = Number(bestLogMAR.toFixed(2));
        display = `${logMARToSnellen20(bestLogMAR)} (${bestLogMAR.toFixed(2)})`;
      } else {
        showToast('No correct answer recorded yet — keep stepping larger.');
        return;
      }
    } else if (activeMode === 'contrast') {
      if (contrast.progression === 'adaptive' && stRes) {
        label = 'logCS';
        value = Number(stRes.threshold.toFixed(2));
        display = `${value.toFixed(2)} logCS (±${stRes.spread.toFixed(2)})`;
      } else if (bestLogCS !== null) {
        label = 'logCS';
        value = Number(bestLogCS.toFixed(2));
        display = `${bestLogCS.toFixed(2)} logCS`;
      } else {
        showToast('No correct answer recorded yet — lower logCS to retry.');
        return;
      }
    } else if (activeMode === 'gabor') {
      if (gabor.subMode === 'csf' && csfResults.length > 0) {
        const bestEntry = csfResults.reduce((a, b) => (b.pct < a.pct ? b : a));
        label = 'CSF Peak %';
        value = Number(bestEntry.pct.toFixed(2));
        display = `Peak ${bestEntry.pct.toFixed(2)}% @ ${bestEntry.freq} cpd (${csfResults.length}/5)`;
      } else if (gabor.progression === 'adaptive' && stRes) {
        label = 'Threshold %';
        value = Number(stRes.threshold.toFixed(2));
        display = `${value.toFixed(2)}% (±${stRes.spread.toFixed(2)})`;
      } else if (bestGaborPct !== null) {
        label = 'Threshold %';
        value = Number(bestGaborPct.toFixed(2));
        display = `${bestGaborPct.toFixed(2)}% contrast`;
      } else {
        showToast('No correct tilt recorded yet — increase contrast to retry.');
        return;
      }
    } else if (activeMode === 'vernier') {
      if (vernier.progression === 'adaptive' && stRes) {
        label = 'Offset arcmin';
        value = Number(stRes.threshold.toFixed(2));
        display = `${value.toFixed(2)}′ (${Math.round(value * 60)}″)`;
      } else {
        label = 'Offset arcmin';
        value = Number(vernier.offsetArcmin.toFixed(2));
        display = `${vernier.offsetArcmin.toFixed(2)}′`;
      }
    } else if (activeMode === 'perimetry') {
      label = 'Field Seen %';
      value = Math.round((perimSeen / perimTested) * 100);
      display = `${perimSeen}/${perimTested} (${value}%)`;
      notes = `Grid ${perimetry.gridSize} pts @ ${perimetry.spotContrastPct}%`;
    } else if (activeMode === 'motion-rdk') {
      if (motionRdk.progression === 'adaptive' && stRes) {
        label = 'Coherence %';
        value = Number(stRes.threshold.toFixed(1));
        display = `${value.toFixed(1)}% (±${stRes.spread.toFixed(1)}%)`;
      } else {
        label = 'Coherence %';
        value = Number(motionRdk.coherencePct.toFixed(1));
        display = `${motionRdk.coherencePct.toFixed(1)}%`;
      }
    } else if (activeMode === 'chromatic') {
      if (chromatic.progression === 'adaptive' && stRes) {
        label = 'OKLab ΔE';
        value = Number(stRes.threshold.toFixed(3));
        display = `ΔE ${value.toFixed(3)} (±${stRes.spread.toFixed(3)})`;
      } else {
        label = 'OKLab ΔE';
        value = Number(chromatic.deltaE.toFixed(3));
        display = `ΔE ${chromatic.deltaE.toFixed(3)}`;
      }
    } else if (activeMode === 'glare') {
      if (glare.progression === 'adaptive' && stRes) {
        label = 'Glare logCS';
        value = Number(stRes.threshold.toFixed(2));
        display = `${value.toFixed(2)} logCS @ ${glare.glareIntensityPct}%`;
      } else {
        label = 'Glare logCS';
        value = Number(glare.logCS.toFixed(2));
        display = `${glare.logCS.toFixed(2)} logCS @ ${glare.glareIntensityPct}%`;
      }
    } else if (activeMode === 'reading-speed') {
      if (readingWpm <= 0) {
        showToast('Finish reading a passage before saving.');
        return;
      }
      label = 'WPM';
      value = readingWpm;
      display = `${readingWpm} WPM`;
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
      } else if (astigmatism.subMode === 'fan') {
        label = 'Fan Axis';
        value = astigmatism.fanAxisDeg;
        display = `${astigmatism.fanAxisDeg}° meridian`;
      } else {
        label = 'Axis';
        value = astigmatism.highlightedHour ?? 0;
        display = astigmatism.highlightedHour ? `${astigmatism.highlightedHour} o'clock` : 'All equal';
      }
    }

    const details: Record<string, string | number | boolean> = {};
    let variantParts: string[] = [];
    if (activeMode === 'acuity') {
      const setNames: Record<string, string> = {
        'tumbling-e': 'Tumbling E',
        'landolt-c': 'Landolt C',
        sloan: 'Sloan',
        'crowded-sloan': 'Crowded Sloan',
        numbers: 'Numbers',
        etdrs: 'ETDRS Chart',
      };
      variantParts = [setNames[acuity.optotypeSet] || acuity.optotypeSet];
      if ((acuity.optotypeSet === 'tumbling-e' || acuity.optotypeSet === 'landolt-c') && acuity.directions8) {
        variantParts.push('8-Way');
      } else if (acuity.optotypeSet !== 'tumbling-e' && acuity.optotypeSet !== 'landolt-c' && acuity.optotypeSet !== 'etdrs' && acuity.countPerRow > 1) {
        variantParts.push(`${acuity.countPerRow}/row`);
      }
      if (acuity.optotypeSet !== 'etdrs' && acuity.showCrowdingBars) variantParts.push('Crowded');
      const dvaSpeed = acuity.motionSpeedDegSec ?? 0;
      if (dvaSpeed > 0) variantParts.push(`DVA ${dvaSpeed}°/s`);
      details.variant = variantParts.join(' · ');
      details.optotypeSet = acuity.optotypeSet;
      details.directions = acuity.directions8 ? 8 : 4;
      details.countPerRow = acuity.countPerRow;
      details.crowded = acuity.showCrowdingBars || acuity.optotypeSet === 'crowded-sloan';
      if (dvaSpeed > 0) details.motionSpeedDegSec = dvaSpeed;
      if (acuity.optotypeSet === 'etdrs') details.lettersCorrect = etdrsCorrect.size;
      if (staircase.reversals.length > 0) details.reversals = staircase.reversals.length;
    } else if (activeMode === 'contrast') {
      variantParts = [contrast.mode === 'triplet' ? 'Triplet' : 'Single', contrast.inverted ? 'Dark BG' : 'Light BG'];
      details.variant = variantParts.join(' · ');
      details.letterLogMAR = contrast.letterLogMAR;
      details.highPrecision = contrast.highPrecision;
      if (staircase.reversals.length > 0) details.reversals = staircase.reversals.length;
    } else if (activeMode === 'gabor') {
      if (gabor.subMode === 'csf' && csfResults.length > 0) {
        details.variant = `CSF Curve (${csfResults.length}/5)`;
        details.csfCurve = csfResults.map((r) => `${r.freq}:${r.pct.toFixed(2)}`).join(',');
      } else {
        details.variant = `${gabor.spatialFreqCpd.toFixed(1)} cpd · ${gabor.sizeDeg.toFixed(1)}°`;
        details.spatialFreqCpd = gabor.spatialFreqCpd;
      }
    } else if (activeMode === 'vernier') {
      details.variant = `${vernier.barOrientation} · gap ${vernier.gapArcmin.toFixed(1)}′`;
    } else if (activeMode === 'color-vision') {
      details.variant = colorVision.filterType === 'all' ? 'All Plates' : colorVision.filterType.toUpperCase();
    } else if (activeMode === 'astigmatism') {
      details.variant =
        astigmatism.subMode === 'clock'
          ? 'Clock Dial'
          : astigmatism.subMode === 'fan'
            ? '5° Fan Dial'
            : 'Duochrome';
    } else if (activeMode === 'perimetry') {
      details.variant = `${perimetry.gridSize} pts · ${perimetry.spotContrastPct}%`;
      details.gridSize = perimetry.gridSize;
      details.spotContrastPct = perimetry.spotContrastPct;
      details.blindCount = perimTested - perimSeen;
    } else if (activeMode === 'motion-rdk') {
      details.variant = `${motionRdk.speedDegSec} deg/s · ${motionRdk.dotCount} dots`;
      details.speedDegSec = motionRdk.speedDegSec;
      details.dotCount = motionRdk.dotCount;
      if (staircase.reversals.length > 0) details.reversals = staircase.reversals.length;
    } else if (activeMode === 'chromatic') {
      details.variant = `${chromatic.subMode} · ${chromatic.fgColor.toUpperCase()} on ${chromatic.bgColor.toUpperCase()}`;
      details.fgColor = chromatic.fgColor;
      details.bgColor = chromatic.bgColor;
      if (chromatic.luminanceNoise) details.luminanceNoise = true;
    } else if (activeMode === 'glare') {
      details.variant = `${glare.glarePattern} · ${glare.glareIntensityPct}%`;
      details.glarePattern = glare.glarePattern;
      details.glareIntensityPct = glare.glareIntensityPct;
    } else if (activeMode === 'reading-speed') {
      const fLabel = readingSpeed.fontPreset.toUpperCase();
      details.variant = `${fLabel} · ${readingSpeed.fgColor.toUpperCase()}/${readingSpeed.bgColor.toUpperCase()}`;
      details.fontPreset = readingSpeed.fontPreset;
    } else if (activeMode === 'saccades') {
      details.variant = saccades.subMode === 'pursuit' ? `Pursuit · ${saccades.pattern}` : 'Saccade Jump';
    } else if (activeMode === 'peripheral') {
      details.variant = `${peripheral.symbolType} · ${peripheral.eccentricityPct}%`;
    } else if (activeMode === 'crowding') {
      details.variant = crowding.mode === 'flanked' ? `Flanked ${crowding.flankerSpacing.toFixed(2)}×` : `Span ${crowding.spanLength}`;
    } else if (activeMode === 'flash-memory') {
      details.variant = `${flashMemory.contentType} · ${flashMemory.exposureMs}ms`;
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
      accuracyPct:
        activeMode === 'reading-speed' && readingQuizCorrect !== null
          ? readingQuizCorrect ? 100 : 0
          : acc,
      trials: trialCount > 0 ? trialCount : undefined,
      distanceMeters: calibration.distanceMeters,
      lens: settings.activeLens,
      panelType: calibration.panelType ?? 'auto',
      ...(settings.activeTags.length > 0 ? { conditionTags: settings.activeTags } : {}),
      ...(Object.keys(details).length > 0 ? { details } : {}),
      ...(notes ? { notes } : {}),
    };

    const next = appendSession(record);
    setSessions(next);

    // Persist last drill level per profile & eye for optional resume
    if (activeMode === 'gabor' && gabor.subMode === 'single') {
      saveDrillLevel(settings.activeProfileId, settings.activeEye, 'gabor', { contrastPct: value });
    } else if (activeMode === 'motion-rdk') {
      saveDrillLevel(settings.activeProfileId, settings.activeEye, 'motion-rdk', { coherencePct: value });
    } else if (activeMode === 'peripheral') {
      saveDrillLevel(settings.activeProfileId, settings.activeEye, 'peripheral', {
        eccentricityPct: peripheral.eccentricityPct,
        exposureMs: peripheral.exposureMs,
      });
    } else if (activeMode === 'crowding') {
      saveDrillLevel(settings.activeProfileId, settings.activeEye, 'crowding', {
        flankerSpacing: crowding.flankerSpacing,
        spanLength: crowding.spanLength,
        exposureMs: crowding.exposureMs,
      });
    } else if (activeMode === 'flash-memory') {
      saveDrillLevel(settings.activeProfileId, settings.activeEye, 'flash-memory', {
        exposureMs: flashMemory.exposureMs,
        length: flashMemory.length,
      });
    }
    const ev = evaluateSession(record);
    setSavedVerdict({
      title: meta.shortTitle,
      eye: settings.activeEye,
      display,
      eval: ev,
      ts: Date.now(),
    });
    playSound('complete', settings.soundEnabled);
    showToast(`Saved ${meta.shortTitle} (${settings.activeEye}): ${display} — ${ev.badge}`);

    // If inside Guided Checkup wizard, advance smoothly to next step or open A4 Report Card!
    if (checkupSteps) {
      const nextIdx = checkupIdx + 1;
      if (nextIdx >= checkupSteps.length) {
        setCheckupSteps(null);
        setShowDistanceTarget(false);
        setShowReport(true);
        showToast(`${checkupName} complete — Report Card ready!`);
      } else {
        const nxt = checkupSteps[nextIdx];
        setCheckupIdx(nextIdx);
        setSettings((s) => ({ ...s, activeEye: nxt.eye }));
        if (nxt.mode === 'distance-target') {
          setShowDistanceTarget(true);
        } else {
          setShowDistanceTarget(false);
          startMode(nxt.mode, true);
        }
      }
    }
  }, [
    activeMode,
    checkupIdx,
    checkupName,
    checkupSteps,
    csfResults,
    etdrsCorrect.size,
    gabor.subMode,
    staircase,
    startMode,
    vernier.barOrientation,
    vernier.gapArcmin,
    vernier.offsetArcmin,
    accommRep,
    accommTimes,
    acuity.countPerRow,
    acuity.directions8,
    acuity.motionSpeedDegSec,
    acuity.optotypeSet,
    acuity.progression,
    acuity.showCrowdingBars,
    amsler.markedCells.length,
    amsler.notes,
    astigmatism.fanAxisDeg,
    astigmatism.highlightedHour,
    astigmatism.subMode,
    bestGaborPct,
    bestLogCS,
    bestLogMAR,
    calibration.distanceMeters,
    calibration.panelType,
    chromatic.bgColor,
    chromatic.deltaE,
    chromatic.fgColor,
    chromatic.luminanceNoise,
    chromatic.progression,
    chromatic.subMode,
    colorBreakdown,
    colorVision.filterType,
    contrast.highPrecision,
    contrast.inverted,
    contrast.letterLogMAR,
    contrast.mode,
    contrast.progression,
    correctCount,
    crowding.exposureMs,
    crowding.flankerSpacing,
    crowding.mode,
    crowding.spanLength,
    duochromeChoice,
    flashMemory.contentType,
    flashMemory.exposureMs,
    flashMemory.length,
    gabor.progression,
    gabor.sizeDeg,
    gabor.spatialFreqCpd,
    glare.glareIntensityPct,
    glare.glarePattern,
    glare.logCS,
    glare.progression,
    motionRdk.coherencePct,
    motionRdk.dotCount,
    motionRdk.progression,
    motionRdk.speedDegSec,
    nearReading.jaegerIndex,
    perimPoints,
    perimetry.gridSize,
    perimetry.spotContrastPct,
    peripheral.eccentricityPct,
    peripheral.exposureMs,
    peripheral.symbolType,
    readingQuizCorrect,
    readingSpeed.bgColor,
    readingSpeed.fgColor,
    readingSpeed.fontPreset,
    readingWpm,
    saccades.pattern,
    saccades.subMode,
    vernier.progression,
    settings.activeEye,
    settings.activeLens,
    settings.activeProfileId,
    settings.activeTags,
    settings.soundEnabled,
    showToast,
    trialCount,
  ]);

  // Reading speed live timer tick
  useEffect(() => {
    if (role !== 'display' || activeMode !== 'reading-speed' || readingPhase !== 'reading') return;
    const iv = window.setInterval(() => {
      if (readingStartRef.current > 0) setReadingElapsedMs(Date.now() - readingStartRef.current);
    }, 100);
    return () => window.clearInterval(iv);
  }, [role, activeMode, readingPhase]);

  const startReadingTimer = useCallback(() => {
    readingStartRef.current = Date.now();
    setReadingElapsedMs(0);
    setReadingWpm(0);
    setReadingQuizCorrect(null);
    setReadingPhase('reading');
  }, []);

  const finishReadingTimer = useCallback(() => {
    const passage = SPEED_PASSAGES[Math.max(0, Math.min(SPEED_PASSAGES.length - 1, readingSpeed.passageIndex))];
    const usingCustom = readingSpeed.customText.trim().length > 0;
    const text = usingCustom
      ? readingSpeed.customText.trim()
      : readingSpeed.script === 'latin'
        ? passage.text
        : SCRIPT_SAMPLES[readingSpeed.script].readingPassage;
    const words = Math.max(1, text.split(/\s+/).filter(Boolean).length);
    const ms = Math.max(500, Date.now() - (readingStartRef.current || Date.now()));
    const wpm = Math.round(words / (ms / 60000));
    setReadingElapsedMs(ms);
    setReadingWpm(wpm);
    if (!usingCustom && readingSpeed.script === 'latin') {
      setReadingPhase('quiz');
    } else {
      setReadingPhase('done');
      playSound('complete', settings.soundEnabled);
    }
  }, [readingSpeed.customText, readingSpeed.passageIndex, readingSpeed.script, settings.soundEnabled]);

  const answerReadingQuiz = useCallback(
    (idx: number) => {
      const passage = SPEED_PASSAGES[Math.max(0, Math.min(SPEED_PASSAGES.length - 1, readingSpeed.passageIndex))];
      const ok = idx === passage.correctIndex;
      setReadingQuizCorrect(ok);
      setReadingPhase('done');
      playSound(ok ? 'correct' : 'wrong', settings.soundEnabled);
      showToast(ok ? `Comprehension ✓ · ${readingWpm} WPM` : `Comprehension ✕ · ${readingWpm} WPM`);
    },
    [readingSpeed.passageIndex, readingWpm, settings.soundEnabled, showToast]
  );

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
              : val.replace(/\s+/g, '') === expected;

        setTrialCount((c) => c + 1);
        if (isCorrect) {
          setCorrectCount((c) => c + 1);
          setStreak((s) => s + 1);
          setBestLogMAR((b) => (b === null ? acuity.logMAR : Math.min(b, acuity.logMAR)));
          playSound('correct', settings.soundEnabled);
          setFeedback({ correct: true, text: `Correct! (${expected.toUpperCase()})`, ts: Date.now() });
          if (acuity.progression === 'adaptive' && acuity.optotypeSet !== 'etdrs') {
            const step = advanceStaircase(
              staircase,
              acuity.logMAR,
              true,
              (lv) => {
                const idx = LOGMAR_STEPS.indexOf(lv as (typeof LOGMAR_STEPS)[number]);
                return idx >= 0 && idx < LOGMAR_STEPS.length - 1
                  ? LOGMAR_STEPS[idx + 1]
                  : Math.max(-0.5, Number((lv - 0.1).toFixed(2)));
              },
              (lv) => Math.min(1.0, Number((lv + 0.1).toFixed(2))),
              { downCount: 2, targetReversals: 6 }
            );
            setStaircase(step.state);
            setAcuity((prev) => ({ ...prev, logMAR: step.nextLevel }));
            if (step.state.complete && !staircase.complete) {
              const th = getStaircaseThreshold(step.state, 4);
              showToast(`Staircase complete (6 rev)! Avg: ${th ? logMARToSnellen20(th.threshold) : ''} — tap Save.`);
            }
          }
        } else {
          setStreak(0);
          playSound('wrong', settings.soundEnabled);
          setFeedback({ correct: false, text: `Answer was ${expected.toUpperCase()}`, ts: Date.now() });
          if (acuity.progression === 'adaptive' && acuity.optotypeSet !== 'etdrs') {
            const step = advanceStaircase(
              staircase,
              acuity.logMAR,
              false,
              (lv) => Math.max(-0.5, Number((lv - 0.1).toFixed(2))),
              (lv) => {
                const idx = LOGMAR_STEPS.indexOf(lv as (typeof LOGMAR_STEPS)[number]);
                return idx > 0
                  ? LOGMAR_STEPS[idx - 1]
                  : Math.min(1.0, Number((lv + 0.1).toFixed(2)));
              },
              { downCount: 2, targetReversals: 6 }
            );
            setStaircase(step.state);
            setAcuity((prev) => ({ ...prev, logMAR: step.nextLevel }));
            if (step.state.complete && !staircase.complete) {
              const th = getStaircaseThreshold(step.state, 4);
              showToast(`Staircase complete (6 rev)! Avg: ${th ? logMARToSnellen20(th.threshold) : ''} — tap Save.`);
            }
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
              : val.replace(/\s+/g, '') === expected;
        setTrialCount((c) => c + 1);
        if (isCorrect) {
          setCorrectCount((c) => c + 1);
          setStreak((s) => s + 1);
          setBestLogCS((b) => (b === null ? contrast.logCS : Math.max(b, contrast.logCS)));
          playSound('correct', settings.soundEnabled);
          setFeedback({ correct: true, text: `Correct! (${contrastText})`, ts: Date.now() });
          if (contrast.progression === 'adaptive') {
            const step = advanceStaircase(
              staircase,
              contrast.logCS,
              true,
              (lv) => clamp(Number((lv + 0.15).toFixed(2)), 0, 3.0),
              (lv) => clamp(Number((lv - 0.15).toFixed(2)), 0, 3.0),
              { downCount: 2, targetReversals: 6 }
            );
            setStaircase(step.state);
            const nextLetter =
              step.nextLevel >= 2.4 && contrast.letterLogMAR > 0.2
                ? Number((contrast.letterLogMAR - 0.1).toFixed(1))
                : contrast.letterLogMAR;
            const nextCfg = { ...contrast, logCS: step.nextLevel, letterLogMAR: nextLetter };
            setContrast(nextCfg);
            generateContrastStimulus(nextCfg);
            if (step.state.complete && !staircase.complete) {
              const th = getStaircaseThreshold(step.state, 4);
              showToast(`Contrast complete (6 rev)! Avg: ${th ? th.threshold.toFixed(2) : ''} logCS — tap Save.`);
            }
          } else {
            generateContrastStimulus();
          }
        } else {
          setStreak(0);
          playSound('wrong', settings.soundEnabled);
          setFeedback({ correct: false, text: `Was ${contrastText}`, ts: Date.now() });
          if (contrast.progression === 'adaptive') {
            const step = advanceStaircase(
              staircase,
              contrast.logCS,
              false,
              (lv) => clamp(Number((lv + 0.15).toFixed(2)), 0, 3.0),
              (lv) => clamp(Number((lv - 0.15).toFixed(2)), 0, 3.0),
              { downCount: 2, targetReversals: 6 }
            );
            setStaircase(step.state);
            const nextCfg = { ...contrast, logCS: step.nextLevel };
            setContrast(nextCfg);
            generateContrastStimulus(nextCfg);
            if (step.state.complete && !staircase.complete) {
              const th = getStaircaseThreshold(step.state, 4);
              showToast(`Contrast complete (6 rev)! Avg: ${th ? th.threshold.toFixed(2) : ''} logCS — tap Save.`);
            }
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
        if (!['red', 'green', 'equal'].includes(val)) return;
        playSound('click', settings.soundEnabled);
        setDuochromeChoice(val);
        showToast(`Duochrome selected: ${val.toUpperCase()} clearer — tap Save to record.`);
      } else if (activeMode === 'saccades' && saccades.subMode === 'saccade') {
        const ok =
          forceResult === 'correct'
            ? true
            : forceResult === 'wrong' || forceResult === 'skip'
              ? false
              : val === saccadeTarget.dir;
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
        const ok =
          forceResult === 'correct'
            ? true
            : forceResult === 'wrong' || forceResult === 'skip'
              ? false
              : val === periphContent.toLowerCase();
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
        const parsedDeg = Number(val);
        const ok =
          forceResult === 'correct'
            ? true
            : forceResult === 'wrong' || forceResult === 'skip'
              ? false
              : val.length > 0 && Number.isFinite(parsedDeg) && parsedDeg === gabor.orientationDeg;
        setTrialCount((c) => c + 1);
        const targetRev = gabor.subMode === 'csf' ? 4 : 6;
        const step = advanceStaircase(
          staircase,
          gabor.contrastPct,
          ok,
          (lv) => Math.max(0.1, Number((lv * 0.72).toFixed(2))),
          (lv) => Math.min(100, Number((lv * 1.32).toFixed(2))),
          { downCount: 2, targetReversals: targetRev }
        );
        if (ok) {
          setCorrectCount((c) => c + 1);
          setStreak((s) => s + 1);
          setBestGaborPct((b) => (b === null ? gabor.contrastPct : Math.min(b, gabor.contrastPct)));
          playSound('correct', settings.soundEnabled);
          setFeedback({ correct: true, text: 'Correct tilt!', ts: Date.now() });
        } else {
          setStreak(0);
          playSound('wrong', settings.soundEnabled);
          setFeedback({ correct: false, text: `Was ${gabor.orientationDeg}°`, ts: Date.now() });
        }
        if (gabor.subMode === 'csf' && step.state.complete) {
          const th = getStaircaseThreshold(step.state, 3);
          const pct = Number((th?.threshold ?? gabor.contrastPct).toFixed(2));
          const freq = CSF_FREQUENCIES_CPD[csfIdx] ?? gabor.spatialFreqCpd;
          const nextRes = [...csfResults, { freq, pct }];
          setCsfResults(nextRes);
          setStaircase(createStaircaseState());
          if (csfIdx + 1 < CSF_FREQUENCIES_CPD.length) {
            const nextIdx = csfIdx + 1;
            const nextFreq = CSF_FREQUENCIES_CPD[nextIdx];
            setCsfIdx(nextIdx);
            const nextCfg = { ...gabor, spatialFreqCpd: nextFreq, contrastPct: 35, orientationDeg: pickRandom(GABOR_ORIENTS) };
            setGabor(nextCfg);
            triggerGaborFlash(nextCfg);
            showToast(`${freq} cpd done (${pct}%) → Now ${nextFreq} cpd!`);
          } else {
            showToast('All 5 CSF frequencies done! Tap Save to plot curve.');
            setGabor({ ...gabor, orientationDeg: pickRandom(GABOR_ORIENTS) });
          }
        } else {
          setStaircase(step.state);
          const next = {
            ...gabor,
            contrastPct: step.nextLevel,
            orientationDeg: pickRandom(GABOR_ORIENTS),
          };
          setGabor(next);
          triggerGaborFlash(next);
          if (step.state.complete && !staircase.complete) {
            const th = getStaircaseThreshold(step.state, 4);
            showToast(`Gabor complete (6 rev)! Avg: ${th ? th.threshold.toFixed(2) : ''}% — tap Save.`);
          }
        }
      } else if (activeMode === 'vernier') {
        const expected =
          vernier.barOrientation === 'vertical'
            ? vernierSign < 0 ? 'left' : 'right'
            : vernierSign < 0 ? 'up' : 'down';
        const ok =
          forceResult === 'correct'
            ? true
            : forceResult === 'wrong' || forceResult === 'skip'
              ? false
              : val === expected;
        setTrialCount((c) => c + 1);
        if (ok) {
          setCorrectCount((c) => c + 1);
          setStreak((s) => s + 1);
          playSound('correct', settings.soundEnabled);
          setFeedback({ correct: true, text: `Correct! (${expected.toUpperCase()})`, ts: Date.now() });
        } else {
          setStreak(0);
          playSound('wrong', settings.soundEnabled);
          setFeedback({ correct: false, text: `Shifted ${expected.toUpperCase()}`, ts: Date.now() });
        }
        if (vernier.progression === 'adaptive') {
          const step = advanceStaircase(
            staircase,
            vernier.offsetArcmin,
            ok,
            (lv) => Math.max(0.05, Number((lv * 0.72).toFixed(2))),
            (lv) => Math.min(15, Number((lv * 1.32).toFixed(2))),
            { downCount: 2, targetReversals: 6 }
          );
          setStaircase(step.state);
          setVernier((prev) => ({ ...prev, offsetArcmin: step.nextLevel }));
          if (step.state.complete && !staircase.complete) {
            const th = getStaircaseThreshold(step.state, 4);
            showToast(`Vernier complete (6 rev)! Avg: ${th ? th.threshold.toFixed(2) : ''}′ — tap Save.`);
          }
        }
        setVernierSign(Math.random() < 0.5 ? -1 : 1);
      } else if (activeMode === 'perimetry') {
        if (!perimComplete) {
          perimSeenRef.current = true;
          playSound('correct', settings.soundEnabled);
          setFeedback({ correct: true, text: 'Flash logged!', ts: Date.now() });
        }
      } else if (activeMode === 'motion-rdk') {
        const ok =
          forceResult === 'correct'
            ? true
            : forceResult === 'wrong' || forceResult === 'skip'
              ? false
              : val === rdkDir;
        setTrialCount((c) => c + 1);
        if (ok) {
          setCorrectCount((c) => c + 1);
          setStreak((s) => s + 1);
          playSound('correct', settings.soundEnabled);
          setFeedback({ correct: true, text: `Correct! (${rdkDir.toUpperCase()})`, ts: Date.now() });
        } else {
          setStreak(0);
          playSound('wrong', settings.soundEnabled);
          setFeedback({ correct: false, text: `Flow was ${rdkDir.toUpperCase()}`, ts: Date.now() });
        }
        if (motionRdk.progression === 'adaptive') {
          const step = advanceStaircase(
            staircase,
            motionRdk.coherencePct,
            ok,
            (lv) => Math.max(2, Number((lv * 0.72).toFixed(1))),
            (lv) => Math.min(100, Number((lv * 1.32).toFixed(1))),
            { downCount: 2, targetReversals: 6 }
          );
          setStaircase(step.state);
          setMotionRdk((prev) => ({ ...prev, coherencePct: step.nextLevel }));
          if (step.state.complete && !staircase.complete) {
            const th = getStaircaseThreshold(step.state, 4);
            showToast(`RDK complete (6 rev)! Avg: ${th ? th.threshold.toFixed(1) : ''}% — tap Save.`);
          }
        }
        setRdkDir(pickRandom(DIRS4));
      } else if (activeMode === 'chromatic') {
        const expected = chromaticTarget.toLowerCase();
        const ok =
          forceResult === 'correct'
            ? true
            : forceResult === 'wrong' || forceResult === 'skip'
              ? false
              : val.replace(/\s+/g, '') === expected;
        setTrialCount((c) => c + 1);
        if (ok) {
          setCorrectCount((c) => c + 1);
          setStreak((s) => s + 1);
          playSound('correct', settings.soundEnabled);
          setFeedback({ correct: true, text: `Correct! (${chromaticTarget.toUpperCase()})`, ts: Date.now() });
        } else {
          setStreak(0);
          playSound('wrong', settings.soundEnabled);
          setFeedback({ correct: false, text: `Was ${chromaticTarget.toUpperCase()}`, ts: Date.now() });
        }
        if (chromatic.progression === 'adaptive') {
          const step = advanceStaircase(
            staircase,
            chromatic.deltaE,
            ok,
            (lv) => Math.max(0.01, Number((lv * 0.78).toFixed(3))),
            (lv) => Math.min(0.5, Number((lv * 1.28).toFixed(3))),
            { downCount: 2, targetReversals: 6 }
          );
          setStaircase(step.state);
          setChromatic((prev) => ({ ...prev, deltaE: step.nextLevel }));
          if (step.state.complete && !staircase.complete) {
            const th = getStaircaseThreshold(step.state, 4);
            showToast(`Chromatic complete (6 rev)! Avg ΔE ${th ? th.threshold.toFixed(3) : ''} — tap Save.`);
          }
        }
        setChromaticTarget(
          chromatic.optotypeSet === 'tumbling-e'
            ? pickRandom(DIRS4)
            : chromatic.optotypeSet === 'numbers'
              ? pickRandom(NUMERIC_OPTOTYPES)
              : pickRandom(SLOAN_LETTERS)
        );
      } else if (activeMode === 'glare') {
        const expected = glareText.toLowerCase();
        const ok =
          forceResult === 'correct'
            ? true
            : forceResult === 'wrong' || forceResult === 'skip'
              ? false
              : val.replace(/\s+/g, '') === expected;
        setTrialCount((c) => c + 1);
        if (ok) {
          setCorrectCount((c) => c + 1);
          setStreak((s) => s + 1);
          playSound('correct', settings.soundEnabled);
          setFeedback({ correct: true, text: `Correct! (${glareText})`, ts: Date.now() });
        } else {
          setStreak(0);
          playSound('wrong', settings.soundEnabled);
          setFeedback({ correct: false, text: `Was ${glareText}`, ts: Date.now() });
        }
        if (glare.progression === 'adaptive') {
          const step = advanceStaircase(
            staircase,
            glare.logCS,
            ok,
            (lv) => clamp(Number((lv + 0.15).toFixed(2)), 0, 3.0),
            (lv) => clamp(Number((lv - 0.15).toFixed(2)), 0, 3.0),
            { downCount: 2, targetReversals: 6 }
          );
          setStaircase(step.state);
          setGlare((prev) => ({ ...prev, logCS: step.nextLevel }));
          if (step.state.complete && !staircase.complete) {
            const th = getStaircaseThreshold(step.state, 4);
            showToast(`Glare complete (6 rev)! Avg ${th ? th.threshold.toFixed(2) : ''} logCS — tap Save.`);
          }
        }
        setGlareText(pickRandom(SLOAN_LETTERS));
      } else if (activeMode === 'reading-speed') {
        if (readingPhase === 'quiz') {
          const idx = Number(val);
          if (Number.isInteger(idx) && idx >= 0 && idx < 4) answerReadingQuiz(idx);
        }
      } else if (activeMode === 'crowding') {
        const expected = (crowding.mode === 'flanked' ? crowdText[1] : crowdText).toLowerCase();
        const ok =
          forceResult === 'correct'
            ? true
            : forceResult === 'wrong' || forceResult === 'skip'
              ? false
              : val.replace(/\s+/g, '') === expected;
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
        const ok =
          forceResult === 'correct'
            ? true
            : forceResult === 'wrong' || forceResult === 'skip'
              ? false
              : val.replace(/\s+/g, '') === flashAnswer.toLowerCase();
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
      answerReadingQuiz,
      astigmatism.subMode,
      chromatic,
      chromaticTarget,
      colorVision.plateIndex,
      colorVisionDone,
      contrast.logCS,
      contrast.progression,
      contrastText,
      crowdText,
      crowding,
      csfIdx,
      csfResults,
      flashAnswer,
      flashMemory,
      gabor.contrastPct,
      gabor.orientationDeg,
      gabor.spatialFreqCpd,
      gabor.subMode,
      generateAcuityStimulus,
      generateContrastStimulus,
      generateSaccadeStimulus,
      glare,
      glareText,
      motionRdk,
      perimComplete,
      periphContent,
      peripheral,
      rdkDir,
      readingPhase,
      saccadeTarget.dir,
      settings.soundEnabled,
      showToast,
      staircase,
      streak,
      triggerCrowdingStimulus,
      triggerFlashMemory,
      triggerGaborFlash,
      triggerPeripheralFlash,
      vernier.barOrientation,
      vernier.offsetArcmin,
      vernier.progression,
      vernierSign,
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
      canStepSize:
        (activeMode === 'acuity' && acuity.optotypeSet !== 'etdrs') ||
        activeMode === 'contrast' ||
        activeMode === 'legibility' ||
        activeMode === 'near-reading' ||
        activeMode === 'gabor' ||
        activeMode === 'vernier' ||
        activeMode === 'motion-rdk' ||
        activeMode === 'chromatic' ||
        activeMode === 'glare' ||
        activeMode === 'accommodative' ||
        activeMode === 'crowding' ||
        (activeMode === 'astigmatism' && (astigmatism.subMode === 'duochrome' || astigmatism.subMode === 'fan')),
      canFlipPolarity:
        activeMode === 'contrast' ||
        activeMode === 'amsler' ||
        activeMode === 'legibility' ||
        activeMode === 'near-reading',
      canPause:
        activeMode === 'break-coach' ||
        activeMode === 'perimetry' ||
        activeMode === 'motion-rdk' ||
        (activeMode === 'saccades' && saccades.subMode === 'pursuit'),
      canNext:
        (activeMode === 'acuity' && acuity.optotypeSet !== 'etdrs') ||
        activeMode === 'contrast' ||
        activeMode === 'gabor' ||
        activeMode === 'vernier' ||
        activeMode === 'motion-rdk' ||
        activeMode === 'chromatic' ||
        activeMode === 'glare' ||
        activeMode === 'reading-speed' ||
        activeMode === 'color-vision' ||
        activeMode === 'saccades' ||
        activeMode === 'peripheral' ||
        activeMode === 'crowding' ||
        activeMode === 'flash-memory' ||
        activeMode === 'accommodative',
      staircase:
        (activeMode === 'acuity' && acuity.progression === 'adaptive' && acuity.optotypeSet !== 'etdrs') ||
        (activeMode === 'contrast' && contrast.progression === 'adaptive') ||
        activeMode === 'gabor' ||
        (activeMode === 'vernier' && vernier.progression === 'adaptive') ||
        (activeMode === 'motion-rdk' && motionRdk.progression === 'adaptive') ||
        (activeMode === 'chromatic' && chromatic.progression === 'adaptive') ||
        (activeMode === 'glare' && glare.progression === 'adaptive')
          ? {
              reversals: staircase.reversals.length,
              targetReversals: activeMode === 'gabor' && gabor.subMode === 'csf' ? 4 : 6,
              downStreak: staircase.downStreak,
              complete: staircase.complete,
            }
          : undefined,
      checkup:
        checkupSteps && checkupSteps[checkupIdx]
          ? {
              active: true,
              stepIndex: checkupIdx,
              totalSteps: checkupSteps.length,
              stepLabel: checkupSteps[checkupIdx].label,
            }
          : undefined,
    };

    switch (activeMode) {
      case 'acuity': {
        if (acuity.optotypeSet === 'etdrs') {
          const score = computeEtdrsLogMAR(etdrsCorrect.size);
          return {
            ...base,
            kind: 'reading',
            promptLabel: 'ETDRS Wall Chart',
            subLabel: 'Tap letters read on Display screen (0.02 LogMAR each)',
            currentMetric: `${logMARToSnellen20(score)} (${etdrsCorrect.size}/70)`,
          };
        }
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
        if (astigmatism.subMode === 'fan') {
          return {
            ...base,
            kind: 'fan',
            promptLabel: '5° Fine Axis Fan Dial',
            subLabel: 'Tap meridian where lines look blackest',
            currentMetric: `${astigmatism.fanAxisDeg}°`,
          };
        }
        return {
          ...base,
          kind: astigmatism.subMode === 'clock' ? 'clock' : 'duochrome',
          promptLabel: astigmatism.subMode === 'clock' ? 'Astigmatism Clock Dial' : 'Duochrome Red/Green Check',
          currentMetric: astigmatism.highlightedHour ? `${astigmatism.highlightedHour} o'clock` : 'Equal',
        };
      case 'perimetry': {
        const tested = perimPoints.filter((p) => p.seen !== null).length;
        const seen = perimPoints.filter((p) => p.seen === true).length;
        return {
          ...base,
          kind: 'perimetry',
          promptLabel: perimComplete ? 'Visual Field Map Complete' : 'Fixate center + · Tap SEEN on flash',
          subLabel: `${seen}/${tested} seen · ${perimetry.gridSize} pts`,
          currentMetric: `${seen}/${perimetry.gridSize}`,
        };
      }
      case 'motion-rdk':
        return {
          ...base,
          kind: 'direction4',
          promptLabel: 'Which way do the dots flow?',
          subLabel: `${motionRdk.progression === 'adaptive' ? '2-down/1-up staircase' : 'Manual explore'} · ${motionRdk.speedDegSec}°/s`,
          answerKey: rdkDir.toUpperCase(),
          currentMetric: `${motionRdk.coherencePct.toFixed(1)}%`,
        };
      case 'chromatic':
        return {
          ...base,
          kind:
            chromatic.optotypeSet === 'tumbling-e'
              ? 'direction4'
              : chromatic.optotypeSet === 'numbers'
                ? 'numbers'
                : 'letters',
          promptLabel:
            chromatic.optotypeSet === 'tumbling-e'
              ? 'Which way does colored E point?'
              : 'Identify the colored optotype',
          subLabel: `${chromatic.subMode === 'isoluminant' ? 'Isoluminant' : 'OKLab ΔE'}${chromatic.luminanceNoise ? ' · Lum Noise' : ''}`,
          choices: chromatic.optotypeSet === 'numbers' ? [...NUMERIC_OPTOTYPES] : [...SLOAN_LETTERS],
          answerKey: chromaticTarget.toUpperCase(),
          currentMetric: `ΔE ${chromatic.deltaE.toFixed(3)}`,
        };
      case 'glare':
        return {
          ...base,
          kind: 'letters',
          promptLabel: 'Read letter through glare',
          subLabel: `${glare.glarePattern.toUpperCase()} glare @ ${glare.glareIntensityPct}%`,
          answerKey: glareText,
          currentMetric: `${glare.logCS.toFixed(2)} logCS`,
        };
      case 'reading-speed': {
        const psg = SPEED_PASSAGES[Math.max(0, Math.min(SPEED_PASSAGES.length - 1, readingSpeed.passageIndex))];
        return {
          ...base,
          kind: 'reading-speed',
          phase: readingPhase === 'reading' ? 'display' : readingPhase === 'quiz' ? 'wait' : 'remote',
          promptLabel:
            readingPhase === 'reading'
              ? 'Tap DONE when finished reading'
              : readingPhase === 'quiz'
                ? psg.question
                : readingPhase === 'done'
                  ? `${readingWpm} WPM recorded`
                  : 'Tap START to reveal passage',
          choices: readingPhase === 'quiz' ? psg.options : undefined,
          currentMetric: readingWpm > 0 ? `${readingWpm} WPM` : readingPhase.toUpperCase(),
        };
      }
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
          promptLabel: gabor.subMode === 'csf' ? `CSF Sweep (${csfIdx + 1}/5 · ${gabor.spatialFreqCpd} cpd)` : 'Gabor Stripe Orientation',
          answerKey: `${gabor.orientationDeg}°`,
          currentMetric: `${gabor.contrastPct.toFixed(1)}%`,
        };
      case 'vernier':
        return {
          ...base,
          kind: 'vernier',
          promptLabel: vernier.barOrientation === 'vertical' ? 'Which way is TOP bar shifted?' : 'Which way is LEFT bar shifted?',
          subLabel: `${vernier.progression === 'adaptive' ? '2-down/1-up staircase' : 'Manual explore'}`,
          answerKey:
            vernier.barOrientation === 'vertical'
              ? vernierSign < 0 ? 'LEFT' : 'RIGHT'
              : vernierSign < 0 ? 'UP' : 'DOWN',
          currentMetric: `${vernier.offsetArcmin.toFixed(2)}′`,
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
    astigmatism.fanAxisDeg,
    astigmatism.highlightedHour,
    astigmatism.subMode,
    breakCoach.exercise,
    breakRemSec,
    checkupIdx,
    checkupSteps,
    chromatic.deltaE,
    chromatic.luminanceNoise,
    chromatic.optotypeSet,
    chromatic.progression,
    chromatic.subMode,
    chromaticTarget,
    colorVision.plateIndex,
    colorVisionDone,
    contrast.logCS,
    contrast.mode,
    contrast.progression,
    contrastText,
    correctCount,
    crowdText,
    crowding.mode,
    csfIdx,
    etdrsCorrect.size,
    feedback,
    flashAnswer,
    flashMemory.contentType,
    flashMemory.exposureMs,
    gabor.contrastPct,
    gabor.orientationDeg,
    gabor.spatialFreqCpd,
    gabor.subMode,
    glare.glareIntensityPct,
    glare.glarePattern,
    glare.logCS,
    glare.progression,
    glareText,
    isPaused,
    legibility.fontSizePx,
    motionRdk.coherencePct,
    motionRdk.progression,
    motionRdk.speedDegSec,
    nearReading.jaegerIndex,
    perimComplete,
    perimPoints,
    perimetry.gridSize,
    periphContent,
    peripheral.exposureMs,
    peripheral.symbolType,
    rdkDir,
    readingPhase,
    readingSpeed.passageIndex,
    readingWpm,
    saccadeTarget.dir,
    saccades.subMode,
    staircase.complete,
    staircase.downStreak,
    staircase.reversals.length,
    streak,
    trialCount,
    vernier.barOrientation,
    vernier.offsetArcmin,
    vernier.progression,
    vernierSign,
  ]);

  // Unified config patcher (resets trial counters whenever a score-changing variant changes)
  const resetRunCounters = useCallback((notice?: string) => {
    setTrialCount(0);
    setCorrectCount(0);
    setStreak(0);
    setBestLogMAR(null);
    setBestLogCS(null);
    setBestGaborPct(null);
    setStaircase(createStaircaseState());
    setCsfIdx(0);
    setCsfResults([]);
    setFeedback(null);
    sessionStartRef.current = Date.now();
    if (notice) showToast(notice);
  }, [showToast]);

  // Pure config patcher — all side effects happen outside functional state updaters
  const patchSection = useCallback((section: string, patch: Record<string, unknown>) => {
    switch (section) {
      case 'acuity': {
        const next = { ...acuity, ...patch };
        const variantChanged =
          ('optotypeSet' in patch && patch.optotypeSet !== acuity.optotypeSet) ||
          ('countPerRow' in patch && patch.countPerRow !== acuity.countPerRow) ||
          ('directions8' in patch && patch.directions8 !== acuity.directions8) ||
          ('progression' in patch && patch.progression !== acuity.progression);
        setAcuity(next);
        if (variantChanged) {
          resetRunCounters('Acuity settings changed — score reset');
          if (next.optotypeSet === 'etdrs') {
            etdrsSeedRef.current += 1;
            setEtdrsRows(generateEtdrsChart(etdrsSeedRef.current));
            setEtdrsCorrect(new Set());
          } else {
            generateAcuityStimulus(next);
          }
        } else if ('logMAR' in patch) {
          setStaircase(createStaircaseState());
        }
        break;
      }
      case 'contrast': {
        const next = { ...contrast, ...patch };
        const variantChanged =
          ('mode' in patch && patch.mode !== contrast.mode) ||
          ('inverted' in patch && patch.inverted !== contrast.inverted) ||
          ('progression' in patch && patch.progression !== contrast.progression);
        setContrast(next);
        if (variantChanged) {
          resetRunCounters('Contrast mode changed — score reset');
        } else if ('logCS' in patch || 'letterLogMAR' in patch) {
          setStaircase(createStaircaseState());
        }
        if ('mode' in patch || 'flashMs' in patch || 'inverted' in patch) {
          generateContrastStimulus(next);
        }
        break;
      }
      case 'legibility':
        setLegibility((p) => ({ ...p, ...patch }));
        break;
      case 'colorVision': {
        const next = { ...colorVision, ...patch };
        const list =
          next.filterType === 'all'
            ? ISHIHARA_PLATES
            : ISHIHARA_PLATES.filter((pl) => pl.type === 'control' || pl.type === next.filterType);
        next.plateIndex = clamp(next.plateIndex, 0, Math.max(0, list.length - 1));
        setColorVision(next);
        if ('filterType' in patch && patch.filterType !== colorVision.filterType) {
          setColorVisionDone(false);
          setColorBreakdown({ controlWrong: 0, rgWrong: 0, tritanWrong: 0 });
          resetRunCounters('Plate filter changed — score reset');
        }
        break;
      }
      case 'astigmatism': {
        const next = { ...astigmatism, ...patch };
        if ('subMode' in patch && patch.subMode !== astigmatism.subMode) {
          next.highlightedHour = null;
          next.fanAxisDeg = 90;
          setDuochromeChoice(null);
          setFeedback(null);
        }
        setAstigmatism(next);
        break;
      }
      case 'perimetry': {
        const next = { ...perimetry, ...patch };
        setPerimetry(next);
        if ('gridSize' in patch && patch.gridSize !== perimetry.gridSize) {
          const pts = generatePerimetryGrid(next.gridSize);
          setPerimPoints(pts);
          setPerimQueue(pts.map((p) => p.id).sort(() => Math.random() - 0.5));
          setPerimCursor(0);
          setPerimFlash(false);
          setPerimComplete(false);
          perimSeenRef.current = false;
          resetRunCounters('Perimetry grid updated — restarted');
        }
        break;
      }
      case 'motionRdk': {
        const next = { ...motionRdk, ...patch };
        setMotionRdk(next);
        if ('progression' in patch && patch.progression !== motionRdk.progression) {
          resetRunCounters('RDK progression changed — score reset');
        } else if ('coherencePct' in patch) {
          setStaircase(createStaircaseState());
        }
        break;
      }
      case 'chromatic': {
        const next = { ...chromatic, ...patch };
        const variantChanged =
          ('subMode' in patch && patch.subMode !== chromatic.subMode) ||
          ('optotypeSet' in patch && patch.optotypeSet !== chromatic.optotypeSet) ||
          ('progression' in patch && patch.progression !== chromatic.progression) ||
          ('fgColor' in patch && patch.fgColor !== chromatic.fgColor) ||
          ('bgColor' in patch && patch.bgColor !== chromatic.bgColor);
        setChromatic(next);
        if (variantChanged) {
          resetRunCounters('Chromatic pair/mode changed — score reset');
          setChromaticTarget(
            next.optotypeSet === 'tumbling-e'
              ? pickRandom(DIRS4)
              : next.optotypeSet === 'numbers'
                ? pickRandom(NUMERIC_OPTOTYPES)
                : pickRandom(SLOAN_LETTERS)
          );
        } else if ('deltaE' in patch) {
          setStaircase(createStaircaseState());
        }
        break;
      }
      case 'glare': {
        const next = { ...glare, ...patch };
        setGlare(next);
        if (
          ('progression' in patch && patch.progression !== glare.progression) ||
          ('glarePattern' in patch && patch.glarePattern !== glare.glarePattern)
        ) {
          resetRunCounters('Glare mode changed — score reset');
        } else if ('logCS' in patch) {
          setStaircase(createStaircaseState());
        }
        break;
      }
      case 'readingSpeed': {
        const next = { ...readingSpeed, ...patch };
        setReadingSpeed(next);
        if ('passageIndex' in patch || 'script' in patch || 'customText' in patch) {
          setReadingPhase('ready');
          setReadingElapsedMs(0);
          setReadingWpm(0);
          setReadingQuizCorrect(null);
        }
        break;
      }
      case 'nearReading':
        setNearReading((p) => ({ ...p, ...patch }));
        break;
      case 'amsler':
        setAmsler((p) => ({ ...p, ...patch }));
        break;
      case 'saccades': {
        const next = { ...saccades, ...patch };
        setSaccades(next);
        if ('subMode' in patch && patch.subMode !== saccades.subMode) {
          resetRunCounters('Tracking mode changed — score reset');
        }
        break;
      }
      case 'accommodative':
        setAccommodative((p) => ({ ...p, ...patch }));
        break;
      case 'peripheral': {
        const next = { ...peripheral, ...patch };
        setPeripheral(next);
        if ('symbolType' in patch && patch.symbolType !== peripheral.symbolType) {
          resetRunCounters('Peripheral symbol changed — score reset');
          triggerPeripheralFlash(next);
        }
        break;
      }
      case 'gabor': {
        const next = { ...gabor, ...patch };
        const subChanged = 'subMode' in patch && patch.subMode !== gabor.subMode;
        const singleParamChanged =
          next.subMode === 'single' &&
          (('spatialFreqCpd' in patch && patch.spatialFreqCpd !== gabor.spatialFreqCpd) ||
            ('sizeDeg' in patch && patch.sizeDeg !== gabor.sizeDeg) ||
            ('progression' in patch && patch.progression !== gabor.progression));
        if (subChanged) {
          if (next.subMode === 'csf') {
            next.spatialFreqCpd = CSF_FREQUENCIES_CPD[0];
            next.contrastPct = 35;
          }
          setGabor(next);
          resetRunCounters(next.subMode === 'csf' ? 'CSF 5-freq sweep started' : 'Single Gabor mode');
          triggerGaborFlash(next);
        } else {
          setGabor(next);
          if (singleParamChanged) {
            resetRunCounters('Gabor parameters changed — score reset');
          } else if ('contrastPct' in patch) {
            setStaircase(createStaircaseState());
          }
          if ('flashMs' in patch) triggerGaborFlash(next);
        }
        break;
      }
      case 'vernier': {
        const next = { ...vernier, ...patch };
        const variantChanged =
          ('barOrientation' in patch && patch.barOrientation !== vernier.barOrientation) ||
          ('progression' in patch && patch.progression !== vernier.progression);
        setVernier(next);
        if (variantChanged) {
          resetRunCounters('Vernier mode changed — score reset');
          setVernierSign(Math.random() < 0.5 ? -1 : 1);
        } else if ('offsetArcmin' in patch) {
          setStaircase(createStaircaseState());
        }
        break;
      }
      case 'crowding': {
        const next = { ...crowding, ...patch };
        setCrowding(next);
        if ('mode' in patch && patch.mode !== crowding.mode) {
          resetRunCounters('Crowding mode changed — score reset');
        }
        if ('mode' in patch || 'spanLength' in patch) triggerCrowdingStimulus(next);
        break;
      }
      case 'breakCoach': {
        const next = { ...breakCoach, ...patch };
        setBreakCoach(next);
        if ('exercise' in patch || 'workMinutes' in patch || 'breakSeconds' in patch) {
          setIsPaused(false);
          setBlinkPulse(false);
          setBreakIsRest(false);
          setBreakRemSec(next.exercise === 'palming' ? 60 : next.workMinutes * 60);
        }
        break;
      }
      case 'flashMemory': {
        const next = { ...flashMemory, ...patch };
        setFlashMemory(next);
        if ('contentType' in patch && patch.contentType !== flashMemory.contentType) {
          resetRunCounters('Flash type changed — score reset');
          triggerFlashMemory(next);
        } else if ('length' in patch && patch.length !== flashMemory.length) {
          triggerFlashMemory(next);
        }
        break;
      }
    }
  }, [
    acuity,
    astigmatism,
    breakCoach,
    chromatic,
    colorVision,
    contrast,
    crowding,
    flashMemory,
    gabor,
    generateAcuityStimulus,
    generateContrastStimulus,
    glare,
    motionRdk,
    perimetry,
    peripheral,
    readingSpeed,
    resetRunCounters,
    saccades,
    triggerCrowdingStimulus,
    triggerFlashMemory,
    triggerGaborFlash,
    triggerPeripheralFlash,
    vernier,
  ]);

  const handleControl = useCallback((action: Extract<PeerMessage, { type: 'CONTROL' }>['action']) => {
    if (action === 'pause') setIsPaused(true);
    else if (action === 'resume') setIsPaused(false);
    else if (action === 'reset') startMode(activeMode);
    else if (action === 'finish') finishAndSaveSession();
    else if (action === 'clear-amsler') setAmsler((p) => ({ ...p, markedCells: [] }));
    else if (action === 'show-distance-target') setShowDistanceTarget(true);
    else if (action === 'hide-distance-target') setShowDistanceTarget(false);
    else if (action === 'speak') speakText(prompt.promptLabel, true);
    else if (action === 'fullscreen') toggleFullscreen();
    else if (action === 'flip-polarity') {
      if (activeMode === 'contrast') setContrast((p) => ({ ...p, inverted: !p.inverted }));
      else if (activeMode === 'amsler') setAmsler((p) => ({ ...p, inverted: !p.inverted }));
      else if (activeMode === 'legibility')
        setLegibility((p) => ({ ...p, polarity: p.polarity === 'normal' ? 'inverted' : 'normal' }));
      else if (activeMode === 'near-reading')
        setNearReading((p) => ({ ...p, theme: p.theme === 'dark' ? 'white' : 'dark' }));
    } else if (action === 'step-up') {
      if (activeMode === 'acuity') { setAcuity((p) => ({ ...p, logMAR: clamp(Number((p.logMAR + 0.1).toFixed(2)), -0.5, 1.0) })); setStaircase(createStaircaseState()); }
      else if (activeMode === 'contrast') { setContrast((p) => ({ ...p, logCS: clamp(Number((p.logCS - 0.15).toFixed(2)), 0, 3.0) })); setStaircase(createStaircaseState()); }
      else if (activeMode === 'legibility') setLegibility((p) => ({ ...p, fontSizePx: clamp(p.fontSizePx + (p.fontSizePx < 12 ? 1 : 6), 2, 180) }));
      else if (activeMode === 'near-reading') setNearReading((p) => ({ ...p, jaegerIndex: clamp(p.jaegerIndex + 1, 0, JAEGER_LEVELS.length - 1) }));
      else if (activeMode === 'gabor') { setGabor((p) => ({ ...p, contrastPct: clamp(p.contrastPct + 5, 0.1, 100) })); setStaircase(createStaircaseState()); }
      else if (activeMode === 'vernier') { setVernier((p) => ({ ...p, offsetArcmin: clamp(Number((p.offsetArcmin * 1.3).toFixed(2)), 0.05, 15) })); setStaircase(createStaircaseState()); }
      else if (activeMode === 'motion-rdk') { setMotionRdk((p) => ({ ...p, coherencePct: clamp(Number((p.coherencePct * 1.3).toFixed(1)), 2, 100) })); setStaircase(createStaircaseState()); }
      else if (activeMode === 'chromatic') { setChromatic((p) => ({ ...p, deltaE: clamp(Number((p.deltaE * 1.25).toFixed(3)), 0.01, 0.5) })); setStaircase(createStaircaseState()); }
      else if (activeMode === 'glare') { setGlare((p) => ({ ...p, logCS: clamp(Number((p.logCS - 0.15).toFixed(2)), 0, 3.0) })); setStaircase(createStaircaseState()); }
      else if (activeMode === 'accommodative') setAccommodative((p) => ({ ...p, logMAR: clamp(Number((p.logMAR + 0.1).toFixed(1)), -0.2, 1.0) }));
      else if (activeMode === 'crowding') setCrowding((p) => ({ ...p, logMAR: clamp(Number((p.logMAR + 0.1).toFixed(1)), -0.3, 1.0) }));
      else if (activeMode === 'astigmatism' && astigmatism.subMode === 'duochrome') setAstigmatism((p) => ({ ...p, duoLogMAR: clamp(Number((p.duoLogMAR + 0.1).toFixed(1)), -0.1, 1.0) }));
      else if (activeMode === 'astigmatism' && astigmatism.subMode === 'fan') setAstigmatism((p) => ({ ...p, fanAxisDeg: (p.fanAxisDeg + 5) > 180 ? 0 : p.fanAxisDeg + 5 }));
    } else if (action === 'step-down') {
      if (activeMode === 'acuity') { setAcuity((p) => ({ ...p, logMAR: clamp(Number((p.logMAR - 0.1).toFixed(2)), -0.5, 1.0) })); setStaircase(createStaircaseState()); }
      else if (activeMode === 'contrast') { setContrast((p) => ({ ...p, logCS: clamp(Number((p.logCS + 0.15).toFixed(2)), 0, 3.0) })); setStaircase(createStaircaseState()); }
      else if (activeMode === 'legibility') setLegibility((p) => ({ ...p, fontSizePx: clamp(p.fontSizePx - (p.fontSizePx <= 12 ? 1 : 6), 2, 180) }));
      else if (activeMode === 'near-reading') setNearReading((p) => ({ ...p, jaegerIndex: clamp(p.jaegerIndex - 1, 0, JAEGER_LEVELS.length - 1) }));
      else if (activeMode === 'gabor') { setGabor((p) => ({ ...p, contrastPct: clamp(Number((p.contrastPct * 0.7).toFixed(2)), 0.1, 100) })); setStaircase(createStaircaseState()); }
      else if (activeMode === 'vernier') { setVernier((p) => ({ ...p, offsetArcmin: clamp(Number((p.offsetArcmin * 0.72).toFixed(2)), 0.05, 15) })); setStaircase(createStaircaseState()); }
      else if (activeMode === 'motion-rdk') { setMotionRdk((p) => ({ ...p, coherencePct: clamp(Number((p.coherencePct * 0.72).toFixed(1)), 2, 100) })); setStaircase(createStaircaseState()); }
      else if (activeMode === 'chromatic') { setChromatic((p) => ({ ...p, deltaE: clamp(Number((p.deltaE * 0.78).toFixed(3)), 0.01, 0.5) })); setStaircase(createStaircaseState()); }
      else if (activeMode === 'glare') { setGlare((p) => ({ ...p, logCS: clamp(Number((p.logCS + 0.15).toFixed(2)), 0, 3.0) })); setStaircase(createStaircaseState()); }
      else if (activeMode === 'accommodative') setAccommodative((p) => ({ ...p, logMAR: clamp(Number((p.logMAR - 0.1).toFixed(1)), -0.2, 1.0) }));
      else if (activeMode === 'crowding') setCrowding((p) => ({ ...p, logMAR: clamp(Number((p.logMAR - 0.1).toFixed(1)), -0.3, 1.0) }));
      else if (activeMode === 'astigmatism' && astigmatism.subMode === 'duochrome') setAstigmatism((p) => ({ ...p, duoLogMAR: clamp(Number((p.duoLogMAR - 0.1).toFixed(1)), -0.1, 1.0) }));
      else if (activeMode === 'astigmatism' && astigmatism.subMode === 'fan') setAstigmatism((p) => ({ ...p, fanAxisDeg: (p.fanAxisDeg - 5) < 0 ? 180 : p.fanAxisDeg - 5 }));
    } else if (action === 'next') {
      if (activeMode === 'acuity') generateAcuityStimulus();
      else if (activeMode === 'contrast') generateContrastStimulus();
      else if (activeMode === 'gabor') triggerGaborFlash();
      else if (activeMode === 'vernier') setVernierSign(Math.random() < 0.5 ? -1 : 1);
      else if (activeMode === 'motion-rdk') setRdkDir(pickRandom(DIRS4));
      else if (activeMode === 'chromatic') {
        setChromaticTarget(
          chromatic.optotypeSet === 'tumbling-e'
            ? pickRandom(DIRS4)
            : chromatic.optotypeSet === 'numbers'
              ? pickRandom(NUMERIC_OPTOTYPES)
              : pickRandom(SLOAN_LETTERS)
        );
      } else if (activeMode === 'glare') setGlareText(pickRandom(SLOAN_LETTERS));
      else if (activeMode === 'reading-speed') {
        if (readingPhase === 'reading') finishReadingTimer();
        else startReadingTimer();
      }
      else if (activeMode === 'color-vision') {
        setColorVisionDone(false);
        setColorVision((p) => ({ ...p, plateIndex: (p.plateIndex + 1) % activePlates.length }));
      }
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
          accommSwitchTsRef.current = 0; // avoid counting idle pause on next rep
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
    astigmatism.subMode,
    chromatic.optotypeSet,
    finishAndSaveSession,
    finishReadingTimer,
    generateAcuityStimulus,
    generateContrastStimulus,
    generateSaccadeStimulus,
    prompt.promptLabel,
    readingPhase,
    settings.soundEnabled,
    startMode,
    startReadingTimer,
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
    else if (msg.type === 'SET_EYE') switchEye(msg.eye);
    else if (msg.type === 'SET_CONDITION') {
      setSettings((s) => ({
        ...s,
        activeLens: msg.lens,
        ...(msg.tags !== undefined ? { activeTags: msg.tags } : {}),
      }));
    }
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
    if (settings.autoFullscreen) enterFullscreen();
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
  }, [settings.autoFullscreen]);

  const connectRemote = useCallback((code: string, brokerIdx?: number, secretToken?: string) => {
    peerRef.current?.cleanup();
    setRemoteSnapshot(null);
    setLatencyMs(null);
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

  const distanceTargetMeta = useMemo(() => {
    const sz = computeDistanceTargetSize(winSize.width, winSize.height, calibration.pxPerMm);
    return {
      active: showDistanceTarget,
      widthMm: sz.widthMm,
      heightMm: sz.heightMm,
      aspect: DISTANCE_TARGET_ASPECT,
    };
  }, [winSize.width, winSize.height, calibration.pxPerMm, showDistanceTarget]);

  // Push STATE_SYNC to remote (throttled & skips 1 Hz break timer countdown spam)
  const snapshot: SyncedStateSnapshot = useMemo(
    () => ({
      activeMode,
      eye: settings.activeEye,
      lens: settings.activeLens,
      tags: settings.activeTags,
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
      vernier,
      perimetry,
      motionRdk,
      chromatic,
      glare,
      readingSpeed,
      distanceTarget: distanceTargetMeta,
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
      chromatic,
      colorVision,
      contrast,
      crowding,
      distanceTargetMeta,
      flashMemory,
      gabor,
      glare,
      legibility,
      motionRdk,
      nearReading,
      perimetry,
      peripheral,
      prompt,
      readingSpeed,
      saccades,
      settings.activeEye,
      settings.activeLens,
      settings.activeTags,
      vernier,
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

  // Speak prompt automatically when TTS toggle is enabled and mode changes
  useEffect(() => {
    if (role !== 'display' || !activeMode || !settings.ttsEnabled) return;
    speakText(prompt.promptLabel, true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [role, activeMode, settings.ttsEnabled]);

  // Keyboard shortcuts for Solo mode on Display (scoped strictly to active prompt kind!)
  useEffect(() => {
    const onGlobalKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT')) return;
      if (e.key === '?') {
        e.preventDefault();
        setShowShortcuts((v) => !v);
      }
    };
    window.addEventListener('keydown', onGlobalKey);
    return () => window.removeEventListener('keydown', onGlobalKey);
  }, []);

  useEffect(() => {
    if (role !== 'display' || !activeMode) return;
    const isDirectional = prompt.kind === 'direction4' || prompt.kind === 'direction8' || prompt.kind === 'vernier';
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT')) return;
      if (isDirectional && e.key === 'ArrowUp') {
        e.preventDefault();
        handleAnswer('up');
      } else if (isDirectional && e.key === 'ArrowDown') {
        e.preventDefault();
        handleAnswer('down');
      } else if (isDirectional && e.key === 'ArrowLeft') {
        e.preventDefault();
        handleAnswer('left');
      } else if (isDirectional && e.key === 'ArrowRight') {
        e.preventDefault();
        handleAnswer('right');
      } else if (e.key === ' ' && activeMode === 'perimetry') {
        e.preventDefault();
        handleAnswer('seen');
      } else if (e.key === ' ' && prompt.canNext) {
        e.preventDefault();
        handleControl('next');
      } else if ((e.key === '+' || e.key === '=') && prompt.canStepSize) {
        e.preventDefault();
        handleControl('step-up');
      } else if ((e.key === '-' || e.key === '_') && prompt.canStepSize) {
        e.preventDefault();
        handleControl('step-down');
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [activeMode, handleAnswer, handleControl, prompt.canNext, prompt.canStepSize, prompt.kind, role]);

  // Gamepad / Bluetooth controller polling (edge-triggered, zero spam)
  const gamepadPrevRef = useRef<boolean[]>([]);
  useEffect(() => {
    if (role !== 'display' || !activeMode || !navigator.getGamepads) return;
    let raf = 0;
    const poll = () => {
      raf = requestAnimationFrame(poll);
      const pads = navigator.getGamepads();
      const pad = pads.find(Boolean);
      if (!pad) return;
      const pressed = pad.buttons.map((b) => Boolean(b?.pressed));
      const prev = gamepadPrevRef.current;
      const justPressed = (idx: number) => pressed[idx] && !prev[idx];
      if (justPressed(12)) handleAnswer('up');
      else if (justPressed(13)) handleAnswer('down');
      else if (justPressed(14)) handleAnswer('left');
      else if (justPressed(15)) handleAnswer('right');
      else if (justPressed(0) && prompt.canNext) handleControl('next');
      else if (justPressed(1)) handleAnswer('cant-see');
      else if (justPressed(4) && prompt.canStepSize) handleControl('step-down');
      else if (justPressed(5) && prompt.canStepSize) handleControl('step-up');
      else if (justPressed(9)) handleControl('finish');
      gamepadPrevRef.current = pressed;
    };
    raf = requestAnimationFrame(poll);
    return () => cancelAnimationFrame(raf);
  }, [activeMode, handleAnswer, handleControl, prompt.canNext, prompt.canStepSize, role]);

  const remoteUrl = useMemo(
    () => (roomCode ? buildRemoteJoinUrl(roomCode, relayBrokerIdx, roomSecret) : ''),
    [roomCode, relayBrokerIdx, roomSecret]
  );
  const phys = useMemo(() => computePhysicalScreenInches(calibration), [calibration]);
  const dailyStreak = useMemo(() => computeStreakDays(sessions, settings.activeProfileId), [sessions, settings.activeProfileId]);

  const goHome = () => {
    exitFullscreen();
    peerRef.current?.cleanup();
    clearPendingFlashes();
    setConnStatus('idle');
    setConnDetail('');
    setLatencyMs(null);
    setRoomCode('');
    setRoomSecret('');
    setRemoteSnapshot(null);
    setCheckupSteps(null);
    setCheckupIdx(0);
    setCheckupName('');
    setShowDistanceTarget(false);
    setSavedVerdict(null);
    setActiveMode(null);
    setRole('hub');
  };

  // ==================== REMOTE ROLE ====================
  if (role === 'remote') {
    return (
      <Suspense fallback={<div className="min-h-dvh bg-black text-white flex items-center justify-center font-mono text-xs uppercase tracking-widest">Loading Remote…</div>}>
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
      </Suspense>
    );
  }

  // ==================== HUB / LANDING (SWISS OPTICAL BRUTALIST) ====================
  if (role === 'hub') {
    return (
      <div className="min-h-screen bg-white dark:bg-neutral-950 text-black dark:text-white">
        {/* Top Masthead Bar */}
        <header className="sticky top-0 z-30 bg-white dark:bg-neutral-950 border-b border-black dark:border-white">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 h-14 flex items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="w-8 h-8 bg-black dark:bg-white text-white dark:text-black flex items-center justify-center">
                <Eye className="w-4 h-4" />
              </div>
              <div className="flex items-baseline gap-2.5">
                <span className="font-black text-base uppercase tracking-[0.12em] leading-none">OptiPair</span>
                <span className="hidden sm:inline text-[10px] font-mono uppercase tracking-[0.2em] text-neutral-500">
                  VOL.03 // OPTICAL INSTRUMENT
                </span>
              </div>
            </div>

            <div className="flex items-center gap-1.5 font-mono">
              <button
                onClick={() => setShowRoutines(true)}
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 border border-black dark:border-white text-[10px] font-bold uppercase tracking-wider hover:bg-black hover:text-white dark:hover:bg-white dark:hover:text-black transition"
              >
                <Dumbbell className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Routines</span>
              </button>
              <button
                onClick={() => setShowCheckup(true)}
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 bg-black text-white dark:bg-white dark:text-black text-[10px] font-bold uppercase tracking-wider hover:opacity-80 transition"
              >
                <ClipboardCheck className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Checkup</span>
              </button>
              <button
                onClick={() => setShowCalibration(true)}
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 border border-black dark:border-white text-[10px] font-bold uppercase tracking-wider hover:bg-black hover:text-white dark:hover:bg-white dark:hover:text-black transition"
              >
                <Ruler className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">{phys.diagInches.toFixed(1)}" / {calibration.distanceMeters.toFixed(1)}M</span>
              </button>
              <button
                onClick={() => setShowAnalytics(true)}
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 border border-black dark:border-white text-[10px] font-bold uppercase tracking-wider hover:bg-black hover:text-white dark:hover:bg-white dark:hover:text-black transition"
              >
                <BarChart3 className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Log</span>
                {dailyStreak > 0 && (
                  <span className="bg-black text-white dark:bg-white dark:text-black px-1 text-[9px]">
                    {dailyStreak}D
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
                className="inline-flex items-center gap-1 px-2.5 py-1.5 border border-black dark:border-white text-[10px] font-bold uppercase tracking-wider hover:bg-black hover:text-white dark:hover:bg-white dark:hover:text-black transition"
                title={`Theme: ${settings.theme} (click to cycle)`}
              >
                {settings.theme === 'dark' ? <Sun className="w-3.5 h-3.5" /> : <Moon className="w-3.5 h-3.5" />}
                <span className="hidden md:inline">
                  {settings.theme === 'low-glare' ? 'MIST' : settings.theme === 'dark' ? 'INK' : 'PAPER'}
                </span>
              </button>
            </div>
          </div>
          <div className="optical-ruler w-full" />
        </header>

        <main className="max-w-7xl mx-auto px-4 sm:px-6 py-8 sm:py-12 space-y-12">
          {/* Disclaimer Strip */}
          {settings.showDisclaimerBanner && (
            <div className="flex items-start justify-between gap-3 border border-black dark:border-white bg-neutral-100 dark:bg-neutral-900 px-4 py-3 text-[11px] font-mono">
              <div className="flex items-start gap-2.5">
                <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5" />
                <p>
                  <strong>NOTICE // NON-MEDICAL:</strong> OptiPair is an educational screening &amp; training instrument. Monitor calibration, brightness, and viewing distance affect results. Not a substitute for a clinical eye exam.
                </p>
              </div>
              <button
                onClick={() => setSettings((s) => ({ ...s, showDisclaimerBanner: false }))}
                className="border border-black dark:border-white px-2 py-0.5 text-[10px] font-bold uppercase hover:bg-black hover:text-white dark:hover:bg-white dark:hover:text-black shrink-0 transition"
              >
                OK
              </button>
            </div>
          )}

          {/* Monumental Hero Specimen Plate */}
          <section className="grid grid-cols-1 lg:grid-cols-12 border border-black dark:border-white corner-ticks">
            <div className="lg:col-span-8 p-6 sm:p-10 space-y-6 optical-grid-bg border-b lg:border-b-0 lg:border-r border-black dark:border-white">
              <div className="flex flex-wrap items-center gap-3 text-[10px] font-mono uppercase tracking-[0.25em] text-neutral-500">
                <span>+ 20 SPECIMENS</span>
                <span>/</span>
                <span>LOGMAR -0.5 → 1.0</span>
                <span>/</span>
                <span>LOGCS 0.0 → 3.0</span>
                <span>/</span>
                <span>100% LOCAL</span>
              </div>

              <h1 className="text-5xl sm:text-7xl font-black uppercase tracking-[-0.04em] leading-[0.88]">
                PRECISION
                <br />
                OPTICAL
                <br />
                <span className="inline-block bg-black text-white dark:bg-white dark:text-black px-3 py-0.5 mt-1">
                  DUO LAB.
                </span>
              </h1>

              <p className="text-xs sm:text-sm font-mono text-neutral-600 dark:text-neutral-400 max-w-xl leading-relaxed">
                Pair any monitor, laptop, or tablet as your calibrated Display chart with a phone Remote over AES-256-GCM encrypted WebSockets. Zero backend. Zero tracking.
              </p>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 max-w-xl">
                <button
                  onClick={startDisplayHost}
                  className="group flex items-center justify-between px-5 py-4 bg-black text-white dark:bg-white dark:text-black border border-black dark:border-white font-mono text-xs font-bold uppercase tracking-[0.18em] hover:invert transition"
                >
                  <span className="inline-flex items-center gap-2.5">
                    <Monitor className="w-4 h-4" />
                    Unit 01 / Display
                  </span>
                  <span>→</span>
                </button>
                <button
                  onClick={() => setRole('remote')}
                  className="group flex items-center justify-between px-5 py-4 bg-white dark:bg-neutral-950 border border-black dark:border-white font-mono text-xs font-bold uppercase tracking-[0.18em] hover:bg-black hover:text-white dark:hover:bg-white dark:hover:text-black transition"
                >
                  <span className="inline-flex items-center gap-2.5">
                    <Smartphone className="w-4 h-4" />
                    Unit 02 / Remote
                  </span>
                  <span>→</span>
                </button>
              </div>
            </div>

            {/* Right Spec Sheet Column */}
            <div className="lg:col-span-4 flex flex-col justify-between bg-white dark:bg-neutral-950 font-mono text-xs">
              <div className="p-6 border-b border-black dark:border-white flex items-center justify-between">
                <span className="text-[10px] uppercase tracking-[0.25em] text-neutral-500">PROTOCOL</span>
                <span className="bg-black text-white dark:bg-white dark:text-black px-2 py-0.5 text-[10px] font-bold">
                  E2EE // WSS
                </span>
              </div>
              <div className="divide-y divide-neutral-300 dark:divide-neutral-800 flex-1">
                {[
                  { n: '01', t: 'CALIBRATE SCREEN', d: 'ISO credit card, 10 cm ruler, diagonal entry, or auto-detect.' },
                  { n: '02', t: 'PAIR VIA QR / CODE', d: '128-bit QR secret or PBKDF2 6-char code. Any Wi-Fi / 5G.' },
                  { n: '03', t: 'TEST OR TRAIN', d: 'Eyes-free swipe remote, Examiner key, voice, or Solo keyboard.' },
                ].map((step) => (
                  <div key={step.n} className="p-5 flex items-start gap-4">
                    <span className="text-2xl font-black leading-none text-neutral-300 dark:text-neutral-700">{step.n}</span>
                    <div>
                      <div className="font-bold uppercase tracking-wider text-[11px]">{step.t}</div>
                      <div className="text-[11px] text-neutral-500 mt-1 leading-snug">{step.d}</div>
                    </div>
                  </div>
                ))}
              </div>
              <div className="px-6 py-3 border-t border-black dark:border-white flex items-center justify-between text-[10px] text-neutral-500 uppercase tracking-widest">
                <span>+ SNELLEN</span>
                <span>20/6</span>
                <span>0.10% CS +</span>
              </div>
            </div>
          </section>

          {/* Vision Tests Specimen Ledger (01–12) */}
          <section className="space-y-4">
            <div className="flex items-end justify-between border-b-2 border-black dark:border-white pb-2">
              <h2 className="text-xl sm:text-2xl font-black uppercase tracking-tight">01–12 // Vision Testing</h2>
              <span className="text-[10px] font-mono uppercase tracking-[0.25em] text-neutral-500">Diagnostic Suite</span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 border-t border-l border-black dark:border-white">
              {MODES_CATALOG.filter((m) => m.category === 'test').map((m, idx) => {
                const Icon = ICON_MAP[m.iconName] || Eye;
                return (
                  <button
                    key={m.id}
                    onClick={() => {
                      startDisplayHost();
                      startMode(m.id);
                    }}
                    className="group text-left p-5 border-r border-b border-black dark:border-white bg-white dark:bg-neutral-950 hover:bg-black hover:text-white dark:hover:bg-white dark:hover:text-black transition flex flex-col justify-between gap-5 min-h-[175px]"
                  >
                    <div className="flex items-start justify-between w-full">
                      <span className="text-4xl font-mono font-black leading-none tracking-tighter opacity-25 group-hover:opacity-100">
                        {String(idx + 1).padStart(2, '0')}
                      </span>
                      <Icon className="w-4 h-4 opacity-70 group-hover:opacity-100" />
                    </div>
                    <div className="space-y-1.5">
                      <div className="text-[9px] font-mono uppercase tracking-[0.2em] opacity-60">{m.badge}</div>
                      <div className="font-black text-base uppercase tracking-tight leading-tight">{m.shortTitle}</div>
                      <p className="text-[11px] font-mono opacity-65 line-clamp-2">{m.description}</p>
                    </div>
                  </button>
                );
              })}
            </div>
          </section>

          {/* Eye Training Specimen Ledger (13–20) */}
          <section className="space-y-4">
            <div className="flex items-end justify-between border-b-2 border-black dark:border-white pb-2">
              <h2 className="text-xl sm:text-2xl font-black uppercase tracking-tight">13–20 // Eye Training</h2>
              <span className="text-[10px] font-mono uppercase tracking-[0.25em] text-neutral-500">Perceptual Drills</span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 border-t border-l border-black dark:border-white">
              {MODES_CATALOG.filter((m) => m.category === 'train').map((m, idx) => {
                const Icon = ICON_MAP[m.iconName] || Crosshair;
                return (
                  <button
                    key={m.id}
                    onClick={() => {
                      startDisplayHost();
                      startMode(m.id);
                    }}
                    className="group text-left p-5 border-r border-b border-black dark:border-white bg-white dark:bg-neutral-950 hover:bg-black hover:text-white dark:hover:bg-white dark:hover:text-black transition flex flex-col justify-between gap-5 min-h-[175px]"
                  >
                    <div className="flex items-start justify-between w-full">
                      <span className="text-4xl font-mono font-black leading-none tracking-tighter opacity-25 group-hover:opacity-100">
                        {String(idx + 13).padStart(2, '0')}
                      </span>
                      <Icon className="w-4 h-4 opacity-70 group-hover:opacity-100" />
                    </div>
                    <div className="space-y-1.5">
                      <div className="text-[9px] font-mono uppercase tracking-[0.2em] opacity-60">{m.badge}</div>
                      <div className="font-black text-base uppercase tracking-tight leading-tight">{m.shortTitle}</div>
                      <p className="text-[11px] font-mono opacity-65 line-clamp-2">{m.description}</p>
                    </div>
                  </button>
                );
              })}
            </div>
          </section>
        </main>

        <footer className="max-w-7xl mx-auto px-4 sm:px-6 pb-8">
          <div className="border-t border-black dark:border-white pt-4 flex flex-wrap items-center justify-between gap-2 text-[10px] font-mono uppercase tracking-[0.2em] text-neutral-500">
            <span>OPTIPAIR // OPEN INSTRUMENT</span>
            <span>ZERO ANALYTICS · LOCALSTORAGE ONLY</span>
          </div>
        </footer>

        <Suspense fallback={null}>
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
        {showCheckup && (
          <CheckupModal
            onStartPreset={(steps, name) => {
              setShowCheckup(false);
              setCheckupSteps(steps);
              setCheckupIdx(0);
              setCheckupName(name);
              startDisplayHost();
              const first = steps[0];
              setSettings((s) => ({ ...s, activeEye: first.eye }));
              if (first.mode === 'distance-target') setShowDistanceTarget(true);
              else startMode(first.mode);
            }}
            onClose={() => setShowCheckup(false)}
          />
        )}
        {showRoutines && (
          <RoutineModal
            resumeLastLevel={settings.resumeLastLevel}
            onToggleResume={() => setSettings((s) => ({ ...s, resumeLastLevel: !s.resumeLastLevel }))}
            onStartRoutine={(steps, name) => {
              setShowRoutines(false);
              setCheckupSteps(steps);
              setCheckupIdx(0);
              setCheckupName(name);
              startDisplayHost();
              const first = steps[0];
              setSettings((s) => ({ ...s, activeEye: first.eye }));
              if (first.mode === 'distance-target') setShowDistanceTarget(true);
              else startMode(first.mode);
            }}
            onClose={() => setShowRoutines(false)}
          />
        )}
        {showReport && (
          <PrintableReport
            profile={profiles.find((p) => p.id === settings.activeProfileId)}
            sessions={sessions.filter((s) => s.profileId === settings.activeProfileId)}
            calibration={calibration}
            reportTitle={checkupName ? `${checkupName} Report` : 'Visual Screening Report'}
            onClose={() => setShowReport(false)}
          />
        )}
        {showShortcuts && <ShortcutsModal onClose={() => setShowShortcuts(false)} />}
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
            onOpenReport={() => {
              setShowAnalytics(false);
              setShowReport(true);
            }}
            onClose={() => setShowAnalytics(false)}
          />
        )}
        </Suspense>
      </div>
    );
  }

  // ==================== DISPLAY MODE (SWISS OPTICAL INSTRUMENT) ====================
  const activeMeta = getModeMeta(activeMode);

  return (
    <div className="min-h-screen flex flex-col bg-neutral-100 dark:bg-black text-black dark:text-white">
      {/* Instrument Header */}
      <header className="no-print sticky top-0 z-30 h-13 px-3 sm:px-5 bg-white dark:bg-neutral-950 border-b border-black dark:border-white flex items-center justify-between gap-2 font-mono">
        <div className="flex items-center gap-2 min-w-0">
          <button
            onClick={() => (activeMode ? startMode(null) : goHome())}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 border border-black dark:border-white text-[10px] font-bold uppercase tracking-wider hover:bg-black hover:text-white dark:hover:bg-white dark:hover:text-black transition"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">{activeMode ? 'Lobby' : 'Home'}</span>
          </button>
          <div className="min-w-0">
            <div className="text-[11px] sm:text-xs font-black uppercase tracking-wider truncate">
              {activeMeta?.title ?? 'DISPLAY // LOBBY'}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-1 sm:gap-1.5">
          {/* Eye Selector */}
          <div className="inline-flex border border-black dark:border-white divide-x divide-black dark:divide-white text-[10px] font-bold">
            {(['OD', 'OS', 'OU'] as EyeSide[]).map((eye) => (
              <button
                key={eye}
                onClick={() => switchEye(eye)}
                className={`px-1.5 sm:px-2 py-1 ${
                  settings.activeEye === eye ? 'bg-black text-white dark:bg-white dark:text-black' : 'text-neutral-500'
                }`}
              >
                {eye}
              </button>
            ))}
          </div>

          {/* Lens Condition Selector */}
          <div className="hidden md:inline-flex border border-black dark:border-white divide-x divide-black dark:divide-white text-[10px] font-bold" title="Active eyewear / correction condition">
            {([
              ['uncorrected', 'RAW', 'Uncorrected (no glasses/contacts)'],
              ['glasses', 'GLS', 'Wearing glasses'],
              ['contacts', 'CNT', 'Wearing contacts'],
            ] as [LensCondition, string, string][]).map(([val, lbl, tip]) => (
              <button
                key={val}
                title={tip}
                onClick={() => setSettings((s) => ({ ...s, activeLens: val }))}
                className={`px-1.5 py-1 ${
                  settings.activeLens === val ? 'bg-black text-white dark:bg-white dark:text-black' : 'text-neutral-500'
                }`}
              >
                {lbl}
              </button>
            ))}
          </div>

          {/* Optional Condition Tags (wide screens) */}
          <div className="hidden xl:inline-flex border border-neutral-400 dark:border-neutral-700 divide-x divide-neutral-400 dark:divide-neutral-700 text-[9px] font-bold">
            {(['fresh', 'tired', 'dim'] as ConditionTag[]).map((tag) => {
              const on = settings.activeTags.includes(tag);
              return (
                <button
                  key={tag}
                  title={`Toggle condition tag: ${tag.toUpperCase()}`}
                  onClick={() =>
                    setSettings((s) => ({
                      ...s,
                      activeTags: s.activeTags.includes(tag)
                        ? s.activeTags.filter((t) => t !== tag)
                        : [...s.activeTags, tag],
                    }))
                  }
                  className={`px-1.5 py-1 uppercase ${
                    on ? 'bg-black text-white dark:bg-white dark:text-black' : 'text-neutral-500'
                  }`}
                >
                  {tag}
                </button>
              );
            })}
          </div>

          {/* Wireless Pair Pill */}
          <button
            onClick={() => setShowQrModal(true)}
            className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 text-[10px] font-bold uppercase border transition ${
              connStatus === 'connected'
                ? 'bg-black text-white border-black dark:bg-white dark:text-black dark:border-white'
                : connStatus === 'error'
                  ? 'border-dashed border-black dark:border-white font-black'
                  : 'border-black dark:border-white hover:bg-black hover:text-white dark:hover:bg-white dark:hover:text-black'
            }`}
          >
            <Wifi className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">
              {connStatus === 'connected'
                ? `LINKED${latencyMs ? ` ${latencyMs}MS` : ''}`
                : connStatus === 'error'
                  ? 'ERR'
                  : roomCode}
            </span>
          </button>

          <button
            onClick={() => setShowCalibration(true)}
            className="p-1.5 border border-neutral-400 dark:border-neutral-700 hover:border-black dark:hover:border-white"
            title={`Calibration: ${formatDistance(calibration.distanceMeters)}`}
          >
            <Ruler className="w-4 h-4" />
          </button>
          <button
            onClick={() => setSettings((s) => ({ ...s, soundEnabled: !s.soundEnabled }))}
            className="p-1.5 border border-neutral-400 dark:border-neutral-700 hover:border-black dark:hover:border-white"
            title={settings.soundEnabled ? 'Sound ON' : 'Sound OFF'}
          >
            {settings.soundEnabled ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4 opacity-40" />}
          </button>
          <button
            onClick={() => setSettings((s) => ({ ...s, ttsEnabled: !s.ttsEnabled }))}
            className={`hidden md:inline-flex items-center px-2 py-1.5 border text-[10px] font-bold ${
              settings.ttsEnabled
                ? 'bg-black text-white border-black dark:bg-white dark:text-black dark:border-white'
                : 'border-neutral-400 dark:border-neutral-700 text-neutral-500'
            }`}
            title="Toggle spoken voice prompts (TTS)"
          >
            TTS
          </button>
          <button
            onClick={() => setShowRoutines(true)}
            className="hidden lg:inline-flex items-center gap-1 px-2 py-1.5 border border-black dark:border-white text-[10px] font-bold uppercase hover:bg-black hover:text-white dark:hover:bg-white dark:hover:text-black"
            title="Start Daily Training Routine"
          >
            <Dumbbell className="w-3.5 h-3.5" />
            Routines
          </button>
          <button
            onClick={() => setShowCheckup(true)}
            className="hidden sm:inline-flex items-center gap-1 px-2 py-1.5 border border-black dark:border-white text-[10px] font-bold uppercase hover:bg-black hover:text-white dark:hover:bg-white dark:hover:text-black"
            title="Start Guided Checkup wizard"
          >
            <ClipboardCheck className="w-3.5 h-3.5" />
            Checkup
          </button>
          <button
            onClick={() => setShowShortcuts(true)}
            className="hidden sm:inline-flex p-1.5 border border-neutral-400 dark:border-neutral-700 hover:border-black dark:hover:border-white"
            title="Keyboard shortcuts & Gamepad (?)"
          >
            <Keyboard className="w-4 h-4" />
          </button>
          <button
            onClick={() => setShowAnalytics(true)}
            className="p-1.5 border border-neutral-400 dark:border-neutral-700 hover:border-black dark:hover:border-white"
            title="Progress & Profiles"
          >
            <BarChart3 className="w-4 h-4" />
          </button>
          {activeMode && (
            <button
              onClick={() => setShowControls((v) => !v)}
              className={`p-1.5 border ${showControls ? 'bg-black text-white border-black dark:bg-white dark:text-black dark:border-white' : 'border-neutral-400 dark:border-neutral-700'}`}
              title="Toggle side controls"
            >
              <SlidersHorizontal className="w-4 h-4" />
            </button>
          )}
          <button
            onClick={() => toggleFullscreen()}
            className="p-1.5 border border-neutral-400 dark:border-neutral-700 hover:border-black dark:hover:border-white"
            title="Toggle fullscreen"
          >
            {isFullscreen ? <Minimize className="w-4 h-4" /> : <Maximize className="w-4 h-4" />}
          </button>
        </div>
      </header>

      {/* Active Guided Checkup Wizard Bar */}
      {checkupSteps && checkupSteps[checkupIdx] && (
        <div className="no-print bg-black text-white dark:bg-white dark:text-black px-4 py-2 font-mono text-xs flex flex-wrap items-center justify-between gap-2 border-b border-black dark:border-white">
          <div className="flex flex-wrap items-center gap-2 min-w-0">
            <span className="bg-white text-black dark:bg-black dark:text-white px-2 py-0.5 text-[10px] font-black uppercase shrink-0">
              {checkupName} · {checkupIdx + 1}/{checkupSteps.length}
            </span>
            <span className="font-bold uppercase">{checkupSteps[checkupIdx].label}</span>
            <span className="hidden md:inline opacity-75 text-[11px]">— {checkupSteps[checkupIdx].instruction}</span>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            {checkupSteps[checkupIdx].mode === 'distance-target' ? (
              <button
                onClick={() => {
                  const nextIdx = checkupIdx + 1;
                  setShowDistanceTarget(false);
                  if (nextIdx >= checkupSteps.length) {
                    setCheckupSteps(null);
                    setShowReport(true);
                  } else {
                    const nxt = checkupSteps[nextIdx];
                    setCheckupIdx(nextIdx);
                    setSettings((s) => ({ ...s, activeEye: nxt.eye }));
                    if (nxt.mode === 'distance-target') setShowDistanceTarget(true);
                    else startMode(nxt.mode, true);
                  }
                }}
                className="px-3 py-1 bg-white text-black dark:bg-black dark:text-white text-[10px] font-bold uppercase"
              >
                Next Step →
              </button>
            ) : (
              <button
                onClick={finishAndSaveSession}
                className="px-3 py-1 bg-white text-black dark:bg-black dark:text-white text-[10px] font-bold uppercase"
              >
                Save &amp; Next →
              </button>
            )}
            <button
              onClick={() => {
                setCheckupSteps(null);
                setShowDistanceTarget(false);
              }}
              className="px-2 py-1 border border-current text-[10px] uppercase opacity-75 hover:opacity-100"
            >
              Exit
            </button>
          </div>
        </div>
      )}

      {/* Main Content */}
      {!activeMode ? (
        <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 py-8 grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Pairing Ticket */}
          <div className="lg:col-span-4">
            <div className="bg-white dark:bg-neutral-950 border border-black dark:border-white corner-ticks p-6 flex flex-col items-center text-center gap-4">
              <div className="w-full flex items-center justify-between text-[10px] font-mono uppercase tracking-[0.25em] border-b border-black dark:border-white pb-2">
                <span>PAIRING TICKET</span>
                <span>{relayEncrypted ? 'AES-256' : 'HTTP'}</span>
              </div>
              {remoteUrl && <QrCodeBox value={remoteUrl} size={184} />}
              <div className="space-y-1">
                <div className="text-[10px] font-mono uppercase tracking-widest text-neutral-500">Room Code</div>
                <div className="flex items-center justify-center gap-2">
                  <span className="font-mono text-3xl font-black tracking-[0.25em]">{roomCode}</span>
                  <button
                    onClick={() => {
                      navigator.clipboard?.writeText(roomCode).catch(() => undefined);
                      setCopiedCode(true);
                      setTimeout(() => setCopiedCode(false), 1500);
                    }}
                    className="p-1.5 border border-neutral-400 dark:border-neutral-700 hover:border-black dark:hover:border-white"
                    title="Copy code"
                  >
                    <Copy className="w-3.5 h-3.5" />
                  </button>
                </div>
                {copiedCode && <div className="text-[10px] font-mono font-bold uppercase">Copied</div>}
              </div>
              <div
                className={`w-full px-3 py-2 text-[11px] font-mono font-bold border ${
                  connStatus === 'connected'
                    ? 'bg-black text-white border-black dark:bg-white dark:text-black dark:border-white'
                    : connStatus === 'error'
                      ? 'border-dashed border-black dark:border-white'
                      : 'border-neutral-400 dark:border-neutral-700 text-neutral-600 dark:text-neutral-400'
                }`}
              >
                {connDetail || 'WAITING FOR REMOTE…'}
              </div>
              {connStatus === 'error' && (
                <button
                  onClick={startDisplayHost}
                  className="w-full py-2.5 bg-black text-white dark:bg-white dark:text-black text-[11px] font-mono font-bold uppercase tracking-widest"
                >
                  New Room Code
                </button>
              )}
              <div className="w-full pt-2 border-t border-neutral-300 dark:border-neutral-800 space-y-2 text-[10px] font-mono">
                <div className="flex items-center justify-between gap-2">
                  <span className="uppercase text-neutral-500">Lens</span>
                  <div className="inline-flex border border-black dark:border-white divide-x divide-black dark:divide-white font-bold">
                    {([
                      ['uncorrected', 'RAW'],
                      ['glasses', 'GLS'],
                      ['contacts', 'CNT'],
                    ] as [LensCondition, string][]).map(([val, lbl]) => (
                      <button
                        key={val}
                        onClick={() => setSettings((s) => ({ ...s, activeLens: val }))}
                        className={`px-2 py-0.5 ${
                          settings.activeLens === val ? 'bg-black text-white dark:bg-white dark:text-black' : 'text-neutral-500'
                        }`}
                      >
                        {lbl}
                      </button>
                    ))}
                  </div>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="uppercase text-neutral-500">Tags</span>
                  <div className="inline-flex border border-neutral-400 dark:border-neutral-700 divide-x divide-neutral-400 dark:divide-neutral-700 font-bold">
                    {(['fresh', 'tired', 'dim'] as ConditionTag[]).map((tag) => {
                      const on = settings.activeTags.includes(tag);
                      return (
                        <button
                          key={tag}
                          onClick={() =>
                            setSettings((s) => ({
                              ...s,
                              activeTags: s.activeTags.includes(tag)
                                ? s.activeTags.filter((t) => t !== tag)
                                : [...s.activeTags, tag],
                            }))
                          }
                          className={`px-2 py-0.5 uppercase ${
                            on ? 'bg-black text-white dark:bg-white dark:text-black' : 'text-neutral-500'
                          }`}
                        >
                          {tag}
                        </button>
                      );
                    })}
                  </div>
                </div>
                <label className="flex items-center justify-between gap-2 pt-1 cursor-pointer">
                  <span className="uppercase text-neutral-500">Auto Fullscreen</span>
                  <input
                    type="checkbox"
                    checked={settings.autoFullscreen}
                    onChange={() => setSettings((s) => ({ ...s, autoFullscreen: !s.autoFullscreen }))}
                  />
                </label>
              </div>
              <p className="text-[10px] font-mono uppercase tracking-wider text-neutral-500">
                Or pick any specimen to run solo →
              </p>
            </div>
          </div>

          {/* Numbered Mode Matrix */}
          <div className="lg:col-span-8 space-y-6">
            <div>
              <div className="text-[11px] font-mono font-bold uppercase tracking-[0.25em] border-b border-black dark:border-white pb-1.5 mb-0">
                01–12 // Vision Testing
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-3 border-l border-black dark:border-white bg-white dark:bg-neutral-950">
                {MODES_CATALOG.filter((m) => m.category === 'test').map((m, idx) => {
                  const Icon = ICON_MAP[m.iconName] || Eye;
                  return (
                    <button
                      key={m.id}
                      onClick={() => {
                        if (settings.autoFullscreen) enterFullscreen();
                        startMode(m.id);
                      }}
                      className="group text-left p-4 border-r border-b border-black dark:border-white hover:bg-black hover:text-white dark:hover:bg-white dark:hover:text-black transition flex flex-col justify-between gap-4 min-h-[112px]"
                    >
                      <div className="flex items-start justify-between">
                        <span className="text-xl font-mono font-black opacity-30 group-hover:opacity-100">{String(idx + 1).padStart(2, '0')}</span>
                        <Icon className="w-4 h-4 opacity-70" />
                      </div>
                      <div>
                        <div className="text-xs font-black uppercase tracking-tight">{m.shortTitle}</div>
                        <div className="text-[9px] font-mono uppercase tracking-wider opacity-60 mt-0.5">{m.badge}</div>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
            <div>
              <div className="text-[11px] font-mono font-bold uppercase tracking-[0.25em] border-b border-black dark:border-white pb-1.5 mb-0">
                13–20 // Eye Training
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-3 border-l border-black dark:border-white bg-white dark:bg-neutral-950">
                {MODES_CATALOG.filter((m) => m.category === 'train').map((m, idx) => {
                  const Icon = ICON_MAP[m.iconName] || Crosshair;
                  return (
                    <button
                      key={m.id}
                      onClick={() => {
                        if (settings.autoFullscreen) enterFullscreen();
                        startMode(m.id);
                      }}
                      className="group text-left p-4 border-r border-b border-black dark:border-white hover:bg-black hover:text-white dark:hover:bg-white dark:hover:text-black transition flex flex-col justify-between gap-4 min-h-[112px]"
                    >
                      <div className="flex items-start justify-between">
                        <span className="text-xl font-mono font-black opacity-30 group-hover:opacity-100">{String(idx + 13).padStart(2, '0')}</span>
                        <Icon className="w-4 h-4 opacity-70" />
                      </div>
                      <div>
                        <div className="text-xs font-black uppercase tracking-tight">{m.shortTitle}</div>
                        <div className="text-[9px] font-mono uppercase tracking-wider opacity-60 mt-0.5">{m.badge}</div>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        </main>
      ) : (
        <main className="flex-1 flex flex-col lg:flex-row gap-3 p-3 min-h-[calc(100vh-52px)]">
          {/* Primary Test / Training Canvas */}
          <div className="flex-1 overflow-hidden border border-black dark:border-white corner-ticks min-h-[60vh] relative bg-white">
            {activeMode === 'acuity' && (
              <AcuityDisplayView
                config={acuity}
                calibration={calibration}
                currentItems={acuityItems}
                etdrsRows={etdrsRows}
                etdrsCorrect={etdrsCorrect}
                onToggleEtdrsLetter={(key) =>
                  setEtdrsCorrect((prev) => {
                    const next = new Set(prev);
                    if (next.has(key)) next.delete(key);
                    else next.add(key);
                    return next;
                  })
                }
                onToggleEtdrsRow={(rIdx) =>
                  setEtdrsCorrect((prev) => {
                    const next = new Set(prev);
                    const keys = (etdrsRows[rIdx]?.letters ?? []).map((_, c) => `${rIdx}-${c}`);
                    const allSet = keys.every((k) => next.has(k));
                    for (const k of keys) {
                      if (allSet) next.delete(k);
                      else next.add(k);
                    }
                    return next;
                  })
                }
                onSetDistance={(m) => {
                  const next = { ...calibration, distanceMeters: m, updatedAt: Date.now() };
                  setCalibration(next);
                  saveCalibration(next);
                  showToast(`Viewing distance set to ${m.toFixed(1)} m`);
                }}
              />
            )}
            {activeMode === 'vernier' && (
              <VernierDisplayView
                config={vernier}
                calibration={calibration}
                offsetSign={vernierSign}
              />
            )}
            {activeMode === 'contrast' && (
              <ContrastDisplayView
                config={contrast}
                calibration={calibration}
                currentText={contrastText}
                visible={contrastVisible}
                onSetDistance={(m) => {
                  const next = { ...calibration, distanceMeters: m, updatedAt: Date.now() };
                  setCalibration(next);
                  saveCalibration(next);
                  showToast(`Viewing distance set to ${m.toFixed(1)} m`);
                }}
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
                onSelectFanAxis={(deg) => setAstigmatism((p) => ({ ...p, fanAxisDeg: deg }))}
              />
            )}
            {activeMode === 'perimetry' && (
              <PerimetryDisplayView
                config={perimetry}
                points={perimPoints}
                activePointId={
                  !perimComplete && perimQueue.length > 0 && perimCursor < perimQueue.length
                    ? perimQueue[perimCursor]
                    : null
                }
                flashVisible={perimFlash}
                isComplete={perimComplete}
                testedCount={perimPoints.filter((p) => p.seen !== null).length}
                seenCount={perimPoints.filter((p) => p.seen === true).length}
                pedestalPct={calibration.perimetryPedestalPct ?? 0}
                onSeenClick={() => handleAnswer('seen')}
              />
            )}
            {activeMode === 'motion-rdk' && (
              <MotionRdkCanvas
                config={motionRdk}
                calibration={calibration}
                direction={rdkDir}
                visible={rdkVisible}
                isRunning={!isPaused}
              />
            )}
            {activeMode === 'chromatic' && (
              <ChromaticDisplayView
                config={chromatic}
                calibration={calibration}
                currentText={chromaticTarget}
              />
            )}
            {activeMode === 'glare' && (
              <GlareDisplayView
                config={glare}
                calibration={calibration}
                currentText={glareText}
                onSetDistance={(m) => {
                  const next = { ...calibration, distanceMeters: m, updatedAt: Date.now() };
                  setCalibration(next);
                  saveCalibration(next);
                  showToast(`Viewing distance set to ${m.toFixed(1)} m`);
                }}
              />
            )}
            {activeMode === 'reading-speed' && (
              <ReadingSpeedDisplayView
                config={readingSpeed}
                phase={readingPhase}
                elapsedMs={readingElapsedMs}
                wpm={readingWpm}
                quizCorrect={readingQuizCorrect}
                onStart={startReadingTimer}
                onFinishRead={finishReadingTimer}
                onAnswerQuiz={answerReadingQuiz}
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
                onSetDistance={(m) => {
                  const next = { ...calibration, distanceMeters: m, updatedAt: Date.now() };
                  setCalibration(next);
                  saveCalibration(next);
                  showToast(`Viewing distance set to ${m.toFixed(1)} m`);
                }}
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
              <GaborDisplayView
                config={gabor}
                calibration={calibration}
                visible={gaborVisible}
                csfLabel={gabor.subMode === 'csf' ? `CSF ${csfIdx + 1}/5 · ${gabor.spatialFreqCpd} CPD` : undefined}
              />
            )}
            {activeMode === 'crowding' && (
              <TrainCrowdingView
                config={crowding}
                calibration={calibration}
                visible={crowdVisible}
                displayText={crowdText}
                onSetDistance={(m) => {
                  const next = { ...calibration, distanceMeters: m, updatedAt: Date.now() };
                  setCalibration(next);
                  saveCalibration(next);
                  showToast(`Viewing distance set to ${m.toFixed(1)} m`);
                }}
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

            {/* Floating feedback chip (pure B&W brutalist stamp) */}
            {feedback && (
              <div
                className={`absolute top-4 left-1/2 -translate-x-1/2 px-4 py-1.5 text-[11px] font-mono font-bold uppercase tracking-wider border ${
                  feedback.correct
                    ? 'bg-black text-white border-black'
                    : 'bg-white text-black border-2 border-dashed border-black'
                }`}
              >
                {feedback.correct ? '✓ ' : '✕ '}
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
              vernier={vernier}
              perimetry={perimetry}
              motionRdk={motionRdk}
              chromatic={chromatic}
              glare={glare}
              readingSpeed={readingSpeed}
              resumeLastLevel={settings.resumeLastLevel}
              onToggleResumeLastLevel={() =>
                setSettings((s) => ({ ...s, resumeLastLevel: !s.resumeLastLevel }))
              }
              onLaunchChromaticPair={(fg, bg) => {
                setChromatic((prev) => ({
                  ...prev,
                  fgColor: fg,
                  bgColor: bg,
                  presetId: 'custom',
                  subMode: 'staircase',
                  deltaE: DEFAULT_CHROMATIC.deltaE,
                }));
                resetRunCounters(`Testing ${fg.toUpperCase()} on ${bg.toUpperCase()}`);
                setChromaticTarget(pickRandom(SLOAN_LETTERS));
                setActiveMode('chromatic');
              }}
              onPatch={patchSection}
              onAnswer={(v) => handleAnswer(v)}
              onReset={() => startMode(activeMode)}
              onFinish={finishAndSaveSession}
              onNext={() => handleControl('next')}
            />
          )}
        </main>
      )}

      {/* Post-Session Instant Verdict Card */}
      {savedVerdict && (
        <div className="fixed bottom-5 right-5 z-50 w-[min(360px,calc(100vw-2rem))] bg-white dark:bg-neutral-950 border-2 border-black dark:border-white corner-ticks p-4 space-y-2 font-mono shadow-none">
          <div className="flex items-start justify-between gap-2">
            <div>
              <div className="text-[9px] uppercase tracking-[0.25em] text-neutral-500">
                SAVED // {savedVerdict.title} [{savedVerdict.eye}]
              </div>
              <div className="text-sm font-black mt-0.5">{savedVerdict.eval.headline}</div>
            </div>
            <button
              type="button"
              onClick={() => setSavedVerdict(null)}
              className="px-1.5 py-0.5 text-xs border border-neutral-400 hover:border-black dark:hover:border-white"
              aria-label="Dismiss verdict"
            >
              ✕
            </button>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <span className={`px-2 py-0.5 text-[10px] font-bold uppercase ${tierBadgeClass(savedVerdict.eval.tier)}`}>
              {savedVerdict.eval.badge}
            </span>
            <span className="text-[10px] text-neutral-500">{savedVerdict.eval.referenceRange}</span>
          </div>
          <p className="text-[11px] text-neutral-600 dark:text-neutral-400 leading-snug">
            {savedVerdict.eval.summary}
          </p>
          {savedVerdict.eval.caveat && (
            <p className="text-[10px] border-l-2 border-black dark:border-white pl-2 text-neutral-600 dark:text-neutral-400">
              {savedVerdict.eval.caveat}
            </p>
          )}
          <div className="flex justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={() => {
                setSavedVerdict(null);
                setShowAnalytics(true);
              }}
              className="px-3 py-1.5 bg-black text-white dark:bg-white dark:text-black text-[10px] font-bold uppercase tracking-wider"
            >
              Full Analysis →
            </button>
          </div>
        </div>
      )}

      {/* Toast */}
      {toast && !savedVerdict && (
        <div className="fixed bottom-5 right-5 z-50 px-4 py-2.5 bg-black text-white dark:bg-white dark:text-black text-[11px] font-mono font-bold uppercase tracking-wider border border-black dark:border-white">
          {toast}
        </div>
      )}

      {/* QR Pairing Popup Modal */}
      {showQrModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Wireless phone remote pairing"
          onClick={(e) => {
            if (e.target === e.currentTarget) setShowQrModal(false);
          }}
        >
          <div className="w-full max-w-sm bg-white dark:bg-neutral-950 border border-black dark:border-white corner-ticks p-6 text-center space-y-4">
            <div className="text-[10px] font-mono uppercase tracking-[0.25em] text-neutral-500">PAIR // REMOTE</div>
            <h3 className="font-black text-lg uppercase tracking-tight">Wireless Phone Remote</h3>
            {remoteUrl && <QrCodeBox value={remoteUrl} size={200} className="mx-auto" />}
            <div className="font-mono text-3xl font-black tracking-[0.25em]">{roomCode}</div>
            <div className="text-[10px] font-mono font-bold uppercase tracking-wider border-y border-neutral-300 dark:border-neutral-800 py-2">
              {relayEncrypted ? 'QR: 128-BIT AES-GCM // CODE: PBKDF2' : 'WARNING: HTTP UNENCRYPTED'}
            </div>
            <p className="text-[11px] font-mono text-neutral-500">{connDetail || 'Scan with phone camera.'}</p>
            <div className="flex gap-2">
              {connStatus === 'error' && (
                <button
                  onClick={startDisplayHost}
                  className="flex-1 py-2.5 border border-black dark:border-white font-mono font-bold text-xs uppercase"
                >
                  New Code
                </button>
              )}
              <button
                onClick={() => setShowQrModal(false)}
                className="flex-1 py-2.5 bg-black dark:bg-white text-white dark:text-black font-mono font-bold text-xs uppercase tracking-widest"
              >
                Done
              </button>
            </div>
          </div>
        </div>
      )}

      <Suspense fallback={null}>
      {showCalibration && (
        <CalibrationModal
          calibration={calibration}
          onSave={(cal) => {
            setCalibration(cal);
            saveCalibration(cal);
            showToast('Screen calibration updated!');
          }}
          onMeasureWithPhone={() => {
            setShowCalibration(false);
            setShowDistanceTarget(true);
          }}
          onClose={() => setShowCalibration(false)}
        />
      )}
      {showDistanceTarget && (
        <DistanceTargetOverlay
          calibration={calibration}
          isLinked={connStatus === 'connected'}
          onClose={() => setShowDistanceTarget(false)}
        />
      )}
      {showCheckup && (
        <CheckupModal
          onStartPreset={(steps, name) => {
            if (settings.autoFullscreen) enterFullscreen();
            setShowCheckup(false);
            setCheckupSteps(steps);
            setCheckupIdx(0);
            setCheckupName(name);
            const first = steps[0];
            setSettings((s) => ({ ...s, activeEye: first.eye }));
            if (first.mode === 'distance-target') setShowDistanceTarget(true);
            else startMode(first.mode);
          }}
          onClose={() => setShowCheckup(false)}
        />
      )}
      {showRoutines && (
        <RoutineModal
          resumeLastLevel={settings.resumeLastLevel}
          onToggleResume={() => setSettings((s) => ({ ...s, resumeLastLevel: !s.resumeLastLevel }))}
          onStartRoutine={(steps, name) => {
            if (settings.autoFullscreen) enterFullscreen();
            setShowRoutines(false);
            setCheckupSteps(steps);
            setCheckupIdx(0);
            setCheckupName(name);
            const first = steps[0];
            setSettings((s) => ({ ...s, activeEye: first.eye }));
            if (first.mode === 'distance-target') setShowDistanceTarget(true);
            else startMode(first.mode);
          }}
          onClose={() => setShowRoutines(false)}
        />
      )}
      {showReport && (
        <PrintableReport
          profile={profiles.find((p) => p.id === settings.activeProfileId)}
          sessions={sessions.filter((s) => s.profileId === settings.activeProfileId)}
          calibration={calibration}
          reportTitle={checkupName ? `${checkupName} Report` : 'Visual Screening Report'}
          onClose={() => setShowReport(false)}
        />
      )}
      {showShortcuts && <ShortcutsModal onClose={() => setShowShortcuts(false)} />}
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
          onOpenReport={() => {
            setShowAnalytics(false);
            setShowReport(true);
          }}
          onClose={() => setShowAnalytics(false)}
        />
      )}
      </Suspense>
    </div>
  );
}
