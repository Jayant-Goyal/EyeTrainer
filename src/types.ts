export type AppRole = 'hub' | 'display' | 'remote';
export type EyeSide = 'OD' | 'OS' | 'OU';
export type ProgressionMode = 'adaptive' | 'manual';
export type ThemeMode = 'light' | 'dark' | 'low-glare';

export type ModeCategory = 'test' | 'train';

export type ModeId =
  | 'acuity'
  | 'contrast'
  | 'legibility'
  | 'color-vision'
  | 'astigmatism'
  | 'near-reading'
  | 'amsler'
  | 'saccades'
  | 'accommodative'
  | 'peripheral'
  | 'gabor'
  | 'crowding'
  | 'break-coach'
  | 'flash-memory'
  | 'vernier'
  | 'perimetry'
  | 'motion-rdk'
  | 'chromatic'
  | 'glare'
  | 'reading-speed';

export type PanelType = 'auto' | 'lcd' | 'oled' | 'hdr';
export type CvdMode = 'normal' | 'protan' | 'deutan' | 'tritan' | 'mono';

export type LensCondition = 'uncorrected' | 'glasses' | 'contacts';
export type ConditionTag = 'fresh' | 'tired' | 'dim';

export type OptotypeSet = 'sloan' | 'tumbling-e' | 'landolt-c' | 'numbers' | 'crowded-sloan' | 'etdrs';
export type Direction = 'up' | 'down' | 'left' | 'right';
export type Direction8 = Direction | 'up-left' | 'up-right' | 'down-left' | 'down-right';

export type ScriptId = 'latin' | 'devanagari' | 'tamil' | 'arabic' | 'chinese';

export type FontPresetId =
  | 'optotype'
  | 'inter'
  | 'atkinson'
  | 'lexend'
  | 'serif'
  | 'mono'
  | 'devanagari'
  | 'tamil'
  | 'arabic'
  | 'chinese';

export interface CalibrationData {
  pxPerMm: number;
  method: 'auto' | 'manual' | 'card';
  diagonalInches?: number;
  distanceMeters: number;
  screenWidthPx: number;
  screenHeightPx: number;
  devicePixelRatio: number;
  detectedLabel: string;
  gamma?: number; // measured display gamma (default 2.2)
  panelType?: PanelType;
  perimetryPedestalPct?: number; // 0..12% raised black floor for OLED near-black crush protection
  updatedAt: number;
}

export interface LegibilityConfig {
  text: string;
  script: ScriptId;
  fontPreset: FontPresetId;
  fontSizePx: number;
  fontWeight: number;
  letterSpacingEm: number;
  lineHeight: number;
  fgColor: string;
  bgColor: string;
  blurPx: number;
  uppercase: boolean;
  align: 'center' | 'left' | 'right';
  polarity: 'normal' | 'inverted';
  showBaselineInfo: boolean;
  cvdMode: CvdMode;
  matrixView: boolean;
  noisePct: number;
  glarePct: number;
}

export interface ChromaticConfig {
  subMode: 'staircase' | 'isoluminant' | 'preset';
  presetId: string;
  fgColor: string;
  bgColor: string;
  optotypeSet: 'sloan' | 'tumbling-e' | 'numbers';
  logMAR: number;
  deltaE: number; // OKLab ΔE (0.005..0.55)
  luminanceNoise: boolean;
  progression: ProgressionMode;
}

export interface GlareConfig {
  progression: ProgressionMode;
  logCS: number;
  letterLogMAR: number;
  glareIntensityPct: number; // 0..100%
  glarePattern: 'ring' | 'headlight' | 'scatter';
  inverted: boolean;
  highPrecision: boolean;
}

export interface ReadingSpeedConfig {
  passageIndex: number;
  script: ScriptId;
  fontPreset: FontPresetId;
  fgColor: string;
  bgColor: string;
  fontSizePx: number;
  customText: string;
}

export interface AcuityConfig {
  optotypeSet: OptotypeSet;
  progression: ProgressionMode;
  logMAR: number;
  countPerRow: number;
  showCrowdingBars: boolean;
  directions8: boolean;
  motionSpeedDegSec?: number; // 0 = static, 2–30 deg/s Dynamic Visual Acuity
}

export interface ContrastConfig {
  progression: ProgressionMode;
  logCS: number; // 0.00 (100%) to 3.00 (0.10% sub-bit)
  mode: 'single' | 'triplet';
  fontPreset: FontPresetId;
  inverted: boolean;
  letterLogMAR: number; // 0.8 (large) down to 0.0 (20/20 tiny)
  flashMs: number; // 0 = steady, 100-1500 = brief flash
  subBitDither: boolean;
  highPrecision: boolean; // opt-in float16/HDR canvas when supported
}

export interface ColorVisionConfig {
  plateIndex: number;
  filterType: 'all' | 'red-green' | 'tritan';
  density: 'standard' | 'high' | 'ultra';
  seedOffset: number;
}

export interface AstigmatismConfig {
  subMode: 'clock' | 'fan' | 'duochrome';
  clockStepDeg: number;
  highlightedHour: number | null;
  fanAxisDeg: number; // 0..180 in 5-deg increments
  duoLogMAR: number;
}

export interface NearReadingConfig {
  jaegerIndex: number; // 0 (J1) to 9 (J12)
  script: ScriptId;
  fontPreset: FontPresetId;
  theme: 'white' | 'sepia' | 'dark';
  customPassage: string;
}

export interface AmslerConfig {
  inverted: boolean;
  gridSizeCm: number;
  markedCells: string[]; // "r,c"
  notes: string;
}

export interface SaccadesConfig {
  subMode: 'saccade' | 'pursuit';
  pattern: 'horizontal' | 'vertical' | 'circle' | 'figure8' | 'random';
  speedLevel: number; // 1-10
  flashDurationMs: number;
  showDirectionCheck: boolean;
}

export interface AccommodativeConfig {
  holdSeconds: number;
  totalReps: number;
  logMAR: number;
}

export interface PeripheralConfig {
  eccentricityPct: number; // 20-45% from center
  exposureMs: number;
  totalTrials: number;
  symbolType: 'direction' | 'number' | 'letter';
}

export interface GaborConfig {
  subMode: 'single' | 'csf';
  progression: ProgressionMode;
  contrastPct: number; // 0.1 - 100
  spatialFreqCpd: number; // cycles per degree (up to 24)
  sizeDeg: number;
  orientationDeg: number; // 0, 45, 90, 135
  flashMs: number; // 0 = steady, 100-1000 = brief flash
  subBitDither: boolean;
  highPrecision: boolean; // opt-in float16/HDR canvas when supported
}

export interface VernierConfig {
  progression: ProgressionMode;
  offsetArcmin: number; // hyperacuity offset in arcminutes (0.05..20)
  barOrientation: 'vertical' | 'horizontal';
  gapArcmin: number; // gap between top/bottom or left/right bars
}

export interface PerimetryConfig {
  gridSize: 16 | 24;
  spotContrastPct: number; // 5..100
  exposureMs: number; // 150..500
}

export interface MotionRdkConfig {
  progression: ProgressionMode;
  coherencePct: number; // 2..100% of dots moving coherently
  speedDegSec: number; // 2..14 deg/s
  dotCount: number; // 100..400
  exposureMs: number; // 0 = continuous, 250..1500 = brief flash
}

export interface CrowdingConfig {
  mode: 'flanked' | 'span';
  logMAR: number;
  flankerSpacing: number; // multiplier 1.1 to 3.0
  spanLength: number; // 3 to 9
  exposureMs: number;
}

export interface BreakCoachConfig {
  exercise: '20-20-20' | 'blink' | 'palming' | 'figure8';
  workMinutes: number;
  breakSeconds: number;
  blinkIntervalSec: number;
}

export interface FlashMemoryConfig {
  contentType: 'numbers' | 'words' | 'stroop' | 'symbols';
  exposureMs: number;
  length: number;
  fontPreset: FontPresetId;
}

export interface UserProfile {
  id: string;
  name: string;
  avatarColor: string;
  note: string;
  createdAt: number;
}

export interface SessionRecord {
  id: string;
  profileId: string;
  mode: ModeId;
  category: ModeCategory;
  eye: EyeSide;
  timestamp: number;
  durationSec: number;
  primaryMetricLabel: string;
  primaryMetricValue: number;
  primaryMetricDisplay: string;
  accuracyPct?: number;
  trials?: number;
  distanceMeters: number;
  lens?: LensCondition;
  panelType?: PanelType;
  conditionTags?: ConditionTag[];
  details?: Record<string, string | number | boolean>;
  notes?: string;
}

export interface AppSettings {
  theme: ThemeMode;
  soundEnabled: boolean;
  ttsEnabled: boolean;
  hapticsEnabled: boolean;
  wakeLockEnabled: boolean;
  autoFullscreen: boolean;
  examinerMode: boolean;
  activeEye: EyeSide;
  activeLens: LensCondition;
  activeTags: ConditionTag[];
  resumeLastLevel: boolean;
  activeProfileId: string;
  displayMode: 'paired' | 'solo';
  showDisclaimerBanner: boolean;
}

export interface PromptDescriptor {
  kind:
    | 'direction4'
    | 'direction8'
    | 'letters'
    | 'numbers'
    | 'color-vision'
    | 'clock'
    | 'fan'
    | 'duochrome'
    | 'reading'
    | 'amsler'
    | 'accommodative'
    | 'gabor'
    | 'vernier'
    | 'perimetry'
    | 'reading-speed'
    | 'flash-text'
    | 'stroop'
    | 'legibility'
    | 'break-coach'
    | 'pursuit'
    | 'summary';
  promptLabel: string;
  subLabel?: string;
  choices?: string[];
  answerKey?: string; // Visible ONLY when examinerMode is ON on remote
  targetText?: string; // Used by accommodative rock on remote phone
  targetSubText?: string;
  phase?: 'display' | 'remote' | 'wait';
  trialIndex?: number;
  totalTrials?: number;
  score?: number;
  streak?: number;
  currentMetric?: string;
  canStepSize?: boolean;
  canFlipPolarity?: boolean;
  canPause?: boolean;
  canNext?: boolean;
  isPaused?: boolean;
  isRunning?: boolean;
  feedback?: { correct: boolean; text: string; ts: number } | null;
  staircase?: {
    reversals: number;
    targetReversals: number;
    downStreak: number;
    complete: boolean;
    label?: string;
  };
  checkup?: {
    active: boolean;
    stepIndex: number;
    totalSteps: number;
    stepLabel: string;
  };
}

export interface SyncedStateSnapshot {
  activeMode: ModeId | null;
  eye: EyeSide;
  lens?: LensCondition;
  tags?: ConditionTag[];
  calibration: CalibrationData;
  prompt: PromptDescriptor;
  legibility: LegibilityConfig;
  acuity: AcuityConfig;
  contrast: ContrastConfig;
  colorVision: ColorVisionConfig;
  astigmatism: AstigmatismConfig;
  nearReading: NearReadingConfig;
  amsler: AmslerConfig;
  saccades: SaccadesConfig;
  accommodative: AccommodativeConfig;
  peripheral: PeripheralConfig;
  gabor: GaborConfig;
  crowding: CrowdingConfig;
  breakCoach: BreakCoachConfig;
  flashMemory: FlashMemoryConfig;
  vernier: VernierConfig;
  perimetry: PerimetryConfig;
  motionRdk: MotionRdkConfig;
  chromatic: ChromaticConfig;
  glare: GlareConfig;
  readingSpeed: ReadingSpeedConfig;
  sessionSummary?: SessionRecord | null;
  distanceTarget?: {
    active: boolean;
    widthMm: number;
    heightMm: number;
    aspect: number;
  };
  updatedAt: number;
}

export type PeerMessage =
  | { type: 'HELLO'; role: 'display' | 'remote'; label: string; version: number }
  | { type: 'PING'; ts: number }
  | { type: 'PONG'; ts: number }
  | { type: 'STATE_SYNC'; snapshot: SyncedStateSnapshot }
  | { type: 'SET_MODE'; mode: ModeId | null }
  | { type: 'SET_EYE'; eye: EyeSide }
  | { type: 'SET_CONDITION'; lens: LensCondition; tags?: ConditionTag[] }
  | { type: 'ANSWER'; value: string; source: 'button' | 'swipe' | 'voice' | 'text' | 'examiner' }
  | { type: 'EXAMINER_MARK'; result: 'correct' | 'wrong' | 'skip' }
  | { type: 'CONTROL'; action: 'start' | 'pause' | 'resume' | 'next' | 'prev' | 'reset' | 'finish' | 'step-up' | 'step-down' | 'flip-polarity' | 'speak' | 'fullscreen' | 'clear-amsler' | 'show-distance-target' | 'hide-distance-target' }
  | { type: 'UPDATE_CONFIG'; section: keyof SyncedStateSnapshot; patch: Record<string, unknown> }
  | { type: 'UPDATE_CALIBRATION'; patch: Partial<CalibrationData> };

export interface ModeMeta {
  id: ModeId;
  category: ModeCategory;
  title: string;
  shortTitle: string;
  description: string;
  clinicalNote: string;
  accent: string;
  badge: string;
  recommendedDistanceM: number;
  iconName: string;
}
