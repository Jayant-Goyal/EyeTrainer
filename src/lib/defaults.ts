import type {
  AccommodativeConfig,
  AcuityConfig,
  AmslerConfig,
  AppSettings,
  AstigmatismConfig,
  BreakCoachConfig,
  ChromaticConfig,
  ColorVisionConfig,
  ContrastConfig,
  CrowdingConfig,
  FlashMemoryConfig,
  GaborConfig,
  GlareConfig,
  LegibilityConfig,
  MotionRdkConfig,
  NearReadingConfig,
  PerimetryConfig,
  PeripheralConfig,
  ReadingSpeedConfig,
  SaccadesConfig,
  VernierConfig,
} from '../types';
import { SCRIPT_SAMPLES } from './catalog';

export const DEFAULT_SETTINGS: AppSettings = {
  theme: 'light',
  soundEnabled: true,
  ttsEnabled: false,
  hapticsEnabled: true,
  wakeLockEnabled: true,
  autoFullscreen: true,
  examinerMode: false,
  activeEye: 'OU',
  activeLens: 'uncorrected',
  activeTags: [],
  resumeLastLevel: false,
  activeProfileId: 'default',
  displayMode: 'paired',
  showDisclaimerBanner: true,
};

export const DEFAULT_ACUITY: AcuityConfig = {
  optotypeSet: 'tumbling-e',
  progression: 'adaptive',
  logMAR: 0.4,
  countPerRow: 1,
  showCrowdingBars: false,
  directions8: false,
  motionSpeedDegSec: 0,
};

export const DEFAULT_CONTRAST: ContrastConfig = {
  progression: 'adaptive',
  logCS: 0.6,
  mode: 'single',
  fontPreset: 'optotype',
  inverted: false,
  letterLogMAR: 0.7,
  flashMs: 0,
  subBitDither: true,
  highPrecision: true,
};

export const DEFAULT_LEGIBILITY: LegibilityConfig = {
  text: SCRIPT_SAMPLES.latin.shortText,
  script: 'latin',
  fontPreset: 'atkinson',
  fontSizePx: 48,
  fontWeight: 600,
  letterSpacingEm: 0.02,
  lineHeight: 1.35,
  fgColor: '#0f172a',
  bgColor: '#ffffff',
  blurPx: 0,
  uppercase: false,
  align: 'center',
  polarity: 'normal',
  showBaselineInfo: true,
  cvdMode: 'normal',
  matrixView: false,
  noisePct: 0,
  glarePct: 0,
};

export const DEFAULT_CHROMATIC: ChromaticConfig = {
  subMode: 'staircase',
  presetId: 'rg-iso',
  fgColor: '#c45c5c',
  bgColor: '#5a8f63',
  optotypeSet: 'sloan',
  logMAR: 0.6,
  deltaE: 0.18,
  luminanceNoise: false,
  progression: 'adaptive',
};

export const DEFAULT_GLARE: GlareConfig = {
  progression: 'adaptive',
  logCS: 0.75,
  letterLogMAR: 0.6,
  glareIntensityPct: 75,
  glarePattern: 'ring',
  inverted: true,
  highPrecision: true,
};

export const DEFAULT_READING_SPEED: ReadingSpeedConfig = {
  passageIndex: 0,
  script: 'latin',
  fontPreset: 'atkinson',
  fgColor: '#0f172a',
  bgColor: '#ffffff',
  fontSizePx: 20,
  customText: '',
};

export const DEFAULT_COLOR_VISION: ColorVisionConfig = {
  plateIndex: 0,
  filterType: 'all',
  density: 'high',
  seedOffset: 0,
};

export const DEFAULT_ASTIGMATISM: AstigmatismConfig = {
  subMode: 'clock',
  clockStepDeg: 15,
  highlightedHour: null,
  fanAxisDeg: 90,
  duoLogMAR: 0.3,
};

export const DEFAULT_NEAR_READING: NearReadingConfig = {
  jaegerIndex: 4, // J4 / N8
  script: 'latin',
  fontPreset: 'serif',
  theme: 'white',
  customPassage: '',
};

export const DEFAULT_AMSLER: AmslerConfig = {
  inverted: false,
  gridSizeCm: 10,
  markedCells: [],
  notes: '',
};

export const DEFAULT_SACCADES: SaccadesConfig = {
  subMode: 'saccade',
  pattern: 'figure8',
  speedLevel: 4,
  flashDurationMs: 1200,
  showDirectionCheck: true,
};

export const DEFAULT_ACCOMMODATIVE: AccommodativeConfig = {
  holdSeconds: 4,
  totalReps: 10,
  logMAR: 0.3,
};

export const DEFAULT_PERIPHERAL: PeripheralConfig = {
  eccentricityPct: 35,
  exposureMs: 350,
  totalTrials: 12,
  symbolType: 'direction',
};

export const DEFAULT_GABOR: GaborConfig = {
  subMode: 'single',
  progression: 'adaptive',
  contrastPct: 40,
  spatialFreqCpd: 3.0,
  sizeDeg: 3.0,
  orientationDeg: 45,
  flashMs: 0,
  subBitDither: true,
  highPrecision: true,
};

export const DEFAULT_VERNIER: VernierConfig = {
  progression: 'adaptive',
  offsetArcmin: 4.0,
  barOrientation: 'vertical',
  gapArcmin: 2.0,
};

export const DEFAULT_PERIMETRY: PerimetryConfig = {
  gridSize: 16,
  spotContrastPct: 45,
  exposureMs: 280,
};

export const DEFAULT_MOTION_RDK: MotionRdkConfig = {
  progression: 'adaptive',
  coherencePct: 60,
  speedDegSec: 5,
  dotCount: 220,
  exposureMs: 0,
};

export const DEFAULT_CROWDING: CrowdingConfig = {
  mode: 'flanked',
  logMAR: 0.3,
  flankerSpacing: 1.5,
  spanLength: 4,
  exposureMs: 450,
};

export const DEFAULT_BREAK_COACH: BreakCoachConfig = {
  exercise: '20-20-20',
  workMinutes: 20,
  breakSeconds: 20,
  blinkIntervalSec: 4,
};

export const DEFAULT_FLASH_MEMORY: FlashMemoryConfig = {
  contentType: 'numbers',
  exposureMs: 350,
  length: 4,
  fontPreset: 'optotype',
};
