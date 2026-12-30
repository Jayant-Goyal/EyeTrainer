import type {
  CalibrationData,
  ConditionTag,
  EyeSide,
  LensCondition,
  ModeCategory,
  ModeId,
  PanelType,
  PeerMessage,
  SessionRecord,
  SyncedStateSnapshot,
  UserProfile,
} from '../types';
import { MODES_CATALOG } from './catalog';

const VALID_MODES = new Set<string>(MODES_CATALOG.map((m) => m.id));
const VALID_EYES = new Set<string>(['OD', 'OS', 'OU']);
const VALID_CATEGORIES = new Set<string>(['test', 'train']);
const DANGEROUS_KEYS = new Set(['__proto__', 'constructor', 'prototype']);
const HEX_COLOR_RE = /^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/;
const SAFE_CELL_RE = /^\d{1,2},\d{1,2}$/;

const FONT_IDS = new Set([
  'optotype',
  'inter',
  'atkinson',
  'lexend',
  'serif',
  'mono',
  'devanagari',
  'tamil',
  'arabic',
  'chinese',
]);
const SCRIPT_IDS = new Set(['latin', 'devanagari', 'tamil', 'arabic', 'chinese']);
const OPTOTYPE_SETS = new Set(['sloan', 'tumbling-e', 'landolt-c', 'numbers', 'crowded-sloan', 'etdrs']);
const COLOR_DENSITIES = new Set(['standard', 'high', 'ultra']);
const GABOR_SUBMODES = new Set(['single', 'csf']);
const VERNIER_ORIENTATIONS = new Set(['vertical', 'horizontal']);
const PROGRESSIONS = new Set(['adaptive', 'manual']);
const COLOR_FILTERS = new Set(['all', 'red-green', 'tritan']);
const ASTIG_SUBMODES = new Set(['clock', 'fan', 'duochrome']);
const LENS_CONDITIONS = new Set<string>(['uncorrected', 'glasses', 'contacts']);
const PANEL_TYPES = new Set<string>(['auto', 'lcd', 'oled', 'hdr']);
const CVD_MODES = new Set<string>(['normal', 'protan', 'deutan', 'tritan', 'mono']);
const CHROMATIC_SUBMODES = new Set<string>(['staircase', 'isoluminant', 'preset']);
const CHROMATIC_OPTOTYPES = new Set<string>(['sloan', 'tumbling-e', 'numbers']);
const GLARE_PATTERNS = new Set<string>(['ring', 'headlight', 'scatter']);
const CONDITION_TAGS = new Set<string>(['fresh', 'tired', 'dim']);
const READING_THEMES = new Set(['white', 'sepia', 'dark']);
const SACCADE_SUBMODES = new Set(['saccade', 'pursuit']);
const SACCADE_PATTERNS = new Set(['horizontal', 'vertical', 'circle', 'figure8', 'random']);
const PERIPH_SYMBOLS = new Set(['direction', 'number', 'letter']);
const CROWD_MODES = new Set(['flanked', 'span']);
const BREAK_EXERCISES = new Set(['20-20-20', 'blink', 'palming', 'figure8']);
const FLASH_TYPES = new Set(['numbers', 'words', 'stroop', 'symbols']);
const ALIGNS = new Set(['center', 'left', 'right']);
const POLARITIES = new Set(['normal', 'inverted']);
const CONTRAST_MODES = new Set(['single', 'triplet']);

function isPlainObject(v: unknown): v is Record<string, unknown> {
  return Boolean(v) && typeof v === 'object' && !Array.isArray(v);
}

function asFiniteNum(v: unknown, min: number, max: number): number | undefined {
  if (typeof v !== 'number' || !Number.isFinite(v)) return undefined;
  return Math.max(min, Math.min(max, v));
}

function asBool(v: unknown): boolean | undefined {
  return typeof v === 'boolean' ? v : undefined;
}

function asStr(v: unknown, maxLen: number): string | undefined {
  return typeof v === 'string' ? v.slice(0, maxLen) : undefined;
}

export function isValidModeId(v: unknown): v is ModeId {
  return typeof v === 'string' && VALID_MODES.has(v);
}

export function isValidEyeSide(v: unknown): v is EyeSide {
  return typeof v === 'string' && VALID_EYES.has(v);
}

export function isSafeHexColor(v: unknown): v is string {
  return typeof v === 'string' && HEX_COLOR_RE.test(v);
}

export function sanitizeCsvCell(v: unknown): string {
  let s = String(v ?? '');
  // Prevent CSV / spreadsheet formula injection (CWE-1236)
  if (/^[=+\-@\t\r]/.test(s)) {
    s = `'${s}`;
  }
  return s.includes(',') || s.includes('"') || s.includes('\n') || s.includes('\r')
    ? `"${s.replace(/"/g, '""')}"`
    : s;
}

export function sanitizeProfile(raw: unknown): UserProfile | null {
  if (!isPlainObject(raw)) return null;
  const id = asStr(raw.id, 64)?.trim();
  const name = asStr(raw.name, 60)?.trim();
  if (!id || !name) return null;
  const avatarColor = isSafeHexColor(raw.avatarColor) ? raw.avatarColor : '#059669';
  const note = asStr(raw.note, 300) ?? '';
  const createdAt = asFiniteNum(raw.createdAt, 0, Date.now() + 86400000) ?? Date.now();
  return { id, name, avatarColor, note, createdAt };
}

export function sanitizeSession(raw: unknown): SessionRecord | null {
  if (!isPlainObject(raw)) return null;
  const id = asStr(raw.id, 64)?.trim();
  const profileId = asStr(raw.profileId, 64)?.trim();
  const mode = raw.mode;
  const eye = raw.eye;
  if (!id || !profileId || !isValidModeId(mode) || !isValidEyeSide(eye)) return null;

  const category: ModeCategory =
    typeof raw.category === 'string' && VALID_CATEGORIES.has(raw.category)
      ? (raw.category as ModeCategory)
      : (MODES_CATALOG.find((m) => m.id === mode)?.category ?? 'test');
  const timestamp = asFiniteNum(raw.timestamp, 0, Date.now() + 86400000);
  const durationSec = asFiniteNum(raw.durationSec, 0, 86400) ?? 0;
  const primaryMetricLabel = asStr(raw.primaryMetricLabel, 48) ?? 'Result';
  const primaryMetricValue = asFiniteNum(raw.primaryMetricValue, -100, 1_000_000) ?? 0;
  const primaryMetricDisplay = asStr(raw.primaryMetricDisplay, 80) ?? String(primaryMetricValue);
  const accuracyPct = asFiniteNum(raw.accuracyPct, 0, 100);
  const trials = asFiniteNum(raw.trials, 0, 100000);
  const distanceMeters = asFiniteNum(raw.distanceMeters, 0.1, 20) ?? 2.0;
  const notes = asStr(raw.notes, 500);

  if (timestamp === undefined) return null;

  const record: SessionRecord = {
    id,
    profileId,
    mode,
    category,
    eye,
    timestamp,
    durationSec,
    primaryMetricLabel,
    primaryMetricValue,
    primaryMetricDisplay,
    distanceMeters,
  };
  if (accuracyPct !== undefined) record.accuracyPct = Math.round(accuracyPct);
  if (trials !== undefined) record.trials = Math.round(trials);
  if (notes !== undefined && notes.length > 0) record.notes = notes;
  if (typeof raw.lens === 'string' && LENS_CONDITIONS.has(raw.lens)) {
    record.lens = raw.lens as LensCondition;
  }
  if (typeof raw.panelType === 'string' && PANEL_TYPES.has(raw.panelType)) {
    record.panelType = raw.panelType as PanelType;
  }
  if (Array.isArray(raw.conditionTags)) {
    const cleanTags = raw.conditionTags.filter(
      (t): t is ConditionTag => typeof t === 'string' && CONDITION_TAGS.has(t)
    );
    if (cleanTags.length > 0) record.conditionTags = [...new Set(cleanTags)];
  }
  if (isPlainObject(raw.details)) {
    const cleanDetails: Record<string, string | number | boolean> = {};
    for (const [k, val] of Object.entries(raw.details)) {
      if (DANGEROUS_KEYS.has(k) || k.length > 40) continue;
      if (typeof val === 'string') cleanDetails[k] = val.slice(0, 80);
      else if (typeof val === 'number' && Number.isFinite(val)) cleanDetails[k] = val;
      else if (typeof val === 'boolean') cleanDetails[k] = val;
    }
    if (Object.keys(cleanDetails).length > 0) record.details = cleanDetails;
  }
  return record;
}

export function sanitizeCalibrationPatch(raw: unknown): Partial<CalibrationData> {
  if (!isPlainObject(raw)) return {};
  const out: Partial<CalibrationData> = {};
  const pxPerMm = asFiniteNum(raw.pxPerMm, 1.0, 20.0);
  if (pxPerMm !== undefined) out.pxPerMm = pxPerMm;
  const diagonalInches = asFiniteNum(raw.diagonalInches, 2, 120);
  if (diagonalInches !== undefined) out.diagonalInches = diagonalInches;
  const distanceMeters = asFiniteNum(raw.distanceMeters, 0.25, 10);
  if (distanceMeters !== undefined) out.distanceMeters = distanceMeters;
  if (raw.method === 'auto' || raw.method === 'manual' || raw.method === 'card') {
    out.method = raw.method;
  }
  const label = asStr(raw.detectedLabel, 80);
  if (label !== undefined) out.detectedLabel = label;
  const gamma = asFiniteNum(raw.gamma, 1.4, 3.0);
  if (gamma !== undefined) out.gamma = Number(gamma.toFixed(2));
  if (typeof raw.panelType === 'string' && PANEL_TYPES.has(raw.panelType)) {
    out.panelType = raw.panelType as PanelType;
  }
  const ped = asFiniteNum(raw.perimetryPedestalPct, 0, 12);
  if (ped !== undefined) out.perimetryPedestalPct = Math.round(ped);
  return out;
}

const VALID_CONFIG_SECTIONS = new Set([
  'acuity',
  'contrast',
  'legibility',
  'colorVision',
  'astigmatism',
  'nearReading',
  'amsler',
  'saccades',
  'accommodative',
  'peripheral',
  'gabor',
  'crowding',
  'breakCoach',
  'flashMemory',
  'vernier',
  'perimetry',
  'motionRdk',
  'chromatic',
  'glare',
  'readingSpeed',
]);

export function sanitizeConfigPatch(
  section: string,
  raw: unknown
): Record<string, unknown> | null {
  if (!VALID_CONFIG_SECTIONS.has(section) || !isPlainObject(raw)) return null;
  const safe: Record<string, unknown> = {};
  for (const k of Object.keys(raw)) {
    if (DANGEROUS_KEYS.has(k)) return null;
  }

  switch (section) {
    case 'acuity': {
      if (typeof raw.optotypeSet === 'string' && OPTOTYPE_SETS.has(raw.optotypeSet)) safe.optotypeSet = raw.optotypeSet;
      if (typeof raw.progression === 'string' && PROGRESSIONS.has(raw.progression)) safe.progression = raw.progression;
      const lm = asFiniteNum(raw.logMAR, -0.5, 1.0);
      if (lm !== undefined) safe.logMAR = Number(lm.toFixed(2));
      const cpr = asFiniteNum(raw.countPerRow, 1, 6);
      if (cpr !== undefined) safe.countPerRow = Math.round(cpr);
      const cb = asBool(raw.showCrowdingBars);
      if (cb !== undefined) safe.showCrowdingBars = cb;
      const d8 = asBool(raw.directions8);
      if (d8 !== undefined) safe.directions8 = d8;
      const ms = asFiniteNum(raw.motionSpeedDegSec, 0, 30);
      if (ms !== undefined) safe.motionSpeedDegSec = Number(ms.toFixed(1));
      break;
    }
    case 'contrast': {
      if (typeof raw.progression === 'string' && PROGRESSIONS.has(raw.progression)) safe.progression = raw.progression;
      const lcs = asFiniteNum(raw.logCS, 0, 3.0);
      if (lcs !== undefined) safe.logCS = Number(lcs.toFixed(2));
      if (typeof raw.mode === 'string' && CONTRAST_MODES.has(raw.mode)) safe.mode = raw.mode;
      if (typeof raw.fontPreset === 'string' && FONT_IDS.has(raw.fontPreset)) safe.fontPreset = raw.fontPreset;
      const inv = asBool(raw.inverted);
      if (inv !== undefined) safe.inverted = inv;
      const llm = asFiniteNum(raw.letterLogMAR, 0.0, 0.9);
      if (llm !== undefined) safe.letterLogMAR = Number(llm.toFixed(1));
      const fms = asFiniteNum(raw.flashMs, 0, 2000);
      if (fms !== undefined) safe.flashMs = Math.round(fms);
      const sbd = asBool(raw.subBitDither);
      if (sbd !== undefined) safe.subBitDither = sbd;
      const hp = asBool(raw.highPrecision);
      if (hp !== undefined) safe.highPrecision = hp;
      break;
    }
    case 'legibility': {
      const text = asStr(raw.text, 500);
      if (text !== undefined) safe.text = text;
      if (typeof raw.script === 'string' && SCRIPT_IDS.has(raw.script)) safe.script = raw.script;
      if (typeof raw.fontPreset === 'string' && FONT_IDS.has(raw.fontPreset)) safe.fontPreset = raw.fontPreset;
      const sz = asFiniteNum(raw.fontSizePx, 2, 200);
      if (sz !== undefined) safe.fontSizePx = Math.round(sz);
      const fw = asFiniteNum(raw.fontWeight, 400, 800);
      if (fw !== undefined) safe.fontWeight = Math.round(fw / 100) * 100;
      const ls = asFiniteNum(raw.letterSpacingEm, -0.05, 0.5);
      if (ls !== undefined) safe.letterSpacingEm = ls;
      const lh = asFiniteNum(raw.lineHeight, 0.9, 2.5);
      if (lh !== undefined) safe.lineHeight = lh;
      if (isSafeHexColor(raw.fgColor)) safe.fgColor = raw.fgColor;
      if (isSafeHexColor(raw.bgColor)) safe.bgColor = raw.bgColor;
      const blur = asFiniteNum(raw.blurPx, 0, 12);
      if (blur !== undefined) safe.blurPx = blur;
      const uc = asBool(raw.uppercase);
      if (uc !== undefined) safe.uppercase = uc;
      if (typeof raw.align === 'string' && ALIGNS.has(raw.align)) safe.align = raw.align;
      if (typeof raw.polarity === 'string' && POLARITIES.has(raw.polarity)) safe.polarity = raw.polarity;
      const info = asBool(raw.showBaselineInfo);
      if (info !== undefined) safe.showBaselineInfo = info;
      if (typeof raw.cvdMode === 'string' && CVD_MODES.has(raw.cvdMode)) safe.cvdMode = raw.cvdMode;
      const mv = asBool(raw.matrixView);
      if (mv !== undefined) safe.matrixView = mv;
      const np = asFiniteNum(raw.noisePct, 0, 100);
      if (np !== undefined) safe.noisePct = Math.round(np);
      const gp = asFiniteNum(raw.glarePct, 0, 100);
      if (gp !== undefined) safe.glarePct = Math.round(gp);
      break;
    }
    case 'colorVision': {
      const idx = asFiniteNum(raw.plateIndex, 0, 50);
      if (idx !== undefined) safe.plateIndex = Math.round(idx);
      if (typeof raw.filterType === 'string' && COLOR_FILTERS.has(raw.filterType)) safe.filterType = raw.filterType;
      if (typeof raw.density === 'string' && COLOR_DENSITIES.has(raw.density)) safe.density = raw.density;
      const so = asFiniteNum(raw.seedOffset, 0, 999999);
      if (so !== undefined) safe.seedOffset = Math.round(so);
      break;
    }
    case 'astigmatism': {
      if (typeof raw.subMode === 'string' && ASTIG_SUBMODES.has(raw.subMode)) safe.subMode = raw.subMode;
      if (raw.highlightedHour === null) safe.highlightedHour = null;
      else {
        const hr = asFiniteNum(raw.highlightedHour, 1, 12);
        if (hr !== undefined) safe.highlightedHour = Math.round(hr);
      }
      const dlm = asFiniteNum(raw.duoLogMAR, -0.1, 1.0);
      if (dlm !== undefined) safe.duoLogMAR = Number(dlm.toFixed(1));
      const fax = asFiniteNum(raw.fanAxisDeg, 0, 180);
      if (fax !== undefined) safe.fanAxisDeg = Math.round(fax / 5) * 5;
      break;
    }
    case 'nearReading': {
      const ji = asFiniteNum(raw.jaegerIndex, 0, 11);
      if (ji !== undefined) safe.jaegerIndex = Math.round(ji);
      if (typeof raw.script === 'string' && SCRIPT_IDS.has(raw.script)) safe.script = raw.script;
      if (typeof raw.fontPreset === 'string' && FONT_IDS.has(raw.fontPreset)) safe.fontPreset = raw.fontPreset;
      if (typeof raw.theme === 'string' && READING_THEMES.has(raw.theme)) safe.theme = raw.theme;
      const cp = asStr(raw.customPassage, 1000);
      if (cp !== undefined) safe.customPassage = cp;
      break;
    }
    case 'amsler': {
      const inv = asBool(raw.inverted);
      if (inv !== undefined) safe.inverted = inv;
      const gsz = asFiniteNum(raw.gridSizeCm, 5, 16);
      if (gsz !== undefined) safe.gridSizeCm = gsz;
      if (Array.isArray(raw.markedCells)) {
        safe.markedCells = raw.markedCells
          .filter((c): c is string => typeof c === 'string' && SAFE_CELL_RE.test(c))
          .slice(0, 400);
      }
      const notes = asStr(raw.notes, 500);
      if (notes !== undefined) safe.notes = notes;
      break;
    }
    case 'saccades': {
      if (typeof raw.subMode === 'string' && SACCADE_SUBMODES.has(raw.subMode)) safe.subMode = raw.subMode;
      if (typeof raw.pattern === 'string' && SACCADE_PATTERNS.has(raw.pattern)) safe.pattern = raw.pattern;
      const spd = asFiniteNum(raw.speedLevel, 1, 15);
      if (spd !== undefined) safe.speedLevel = Math.round(spd);
      const fd = asFiniteNum(raw.flashDurationMs, 150, 5000);
      if (fd !== undefined) safe.flashDurationMs = Math.round(fd);
      const sdc = asBool(raw.showDirectionCheck);
      if (sdc !== undefined) safe.showDirectionCheck = sdc;
      break;
    }
    case 'accommodative': {
      const hs = asFiniteNum(raw.holdSeconds, 1, 15);
      if (hs !== undefined) safe.holdSeconds = Math.round(hs);
      const tr = asFiniteNum(raw.totalReps, 2, 50);
      if (tr !== undefined) safe.totalReps = Math.round(tr);
      const lm = asFiniteNum(raw.logMAR, -0.2, 1.0);
      if (lm !== undefined) safe.logMAR = Number(lm.toFixed(1));
      break;
    }
    case 'peripheral': {
      const ecc = asFiniteNum(raw.eccentricityPct, 15, 48);
      if (ecc !== undefined) safe.eccentricityPct = Math.round(ecc);
      const exp = asFiniteNum(raw.exposureMs, 50, 2000);
      if (exp !== undefined) safe.exposureMs = Math.round(exp);
      const tt = asFiniteNum(raw.totalTrials, 4, 60);
      if (tt !== undefined) safe.totalTrials = Math.round(tt);
      if (typeof raw.symbolType === 'string' && PERIPH_SYMBOLS.has(raw.symbolType)) safe.symbolType = raw.symbolType;
      break;
    }
    case 'gabor': {
      if (typeof raw.subMode === 'string' && GABOR_SUBMODES.has(raw.subMode)) safe.subMode = raw.subMode;
      if (typeof raw.progression === 'string' && PROGRESSIONS.has(raw.progression)) safe.progression = raw.progression;
      const cp = asFiniteNum(raw.contrastPct, 0.1, 100);
      if (cp !== undefined) safe.contrastPct = Number(cp.toFixed(2));
      const sf = asFiniteNum(raw.spatialFreqCpd, 0.5, 24);
      if (sf !== undefined) safe.spatialFreqCpd = sf;
      const sz = asFiniteNum(raw.sizeDeg, 1, 8);
      if (sz !== undefined) safe.sizeDeg = sz;
      const orient = asFiniteNum(raw.orientationDeg, 0, 180);
      if (orient !== undefined && [0, 45, 90, 135].includes(orient)) safe.orientationDeg = orient;
      const fms = asFiniteNum(raw.flashMs, 0, 2000);
      if (fms !== undefined) safe.flashMs = Math.round(fms);
      const sbd = asBool(raw.subBitDither);
      if (sbd !== undefined) safe.subBitDither = sbd;
      const hp = asBool(raw.highPrecision);
      if (hp !== undefined) safe.highPrecision = hp;
      break;
    }
    case 'crowding': {
      if (typeof raw.mode === 'string' && CROWD_MODES.has(raw.mode)) safe.mode = raw.mode;
      const lm = asFiniteNum(raw.logMAR, -0.3, 1.0);
      if (lm !== undefined) safe.logMAR = Number(lm.toFixed(1));
      const fs = asFiniteNum(raw.flankerSpacing, 0.85, 4.0);
      if (fs !== undefined) safe.flankerSpacing = fs;
      const sl = asFiniteNum(raw.spanLength, 3, 12);
      if (sl !== undefined) safe.spanLength = Math.round(sl);
      const exp = asFiniteNum(raw.exposureMs, 50, 2500);
      if (exp !== undefined) safe.exposureMs = Math.round(exp);
      break;
    }
    case 'breakCoach': {
      if (typeof raw.exercise === 'string' && BREAK_EXERCISES.has(raw.exercise)) safe.exercise = raw.exercise;
      const wm = asFiniteNum(raw.workMinutes, 1, 60);
      if (wm !== undefined) safe.workMinutes = Math.round(wm);
      const bs = asFiniteNum(raw.breakSeconds, 5, 120);
      if (bs !== undefined) safe.breakSeconds = Math.round(bs);
      const bi = asFiniteNum(raw.blinkIntervalSec, 2, 15);
      if (bi !== undefined) safe.blinkIntervalSec = Math.round(bi);
      break;
    }
    case 'flashMemory': {
      if (typeof raw.contentType === 'string' && FLASH_TYPES.has(raw.contentType)) safe.contentType = raw.contentType;
      const exp = asFiniteNum(raw.exposureMs, 20, 2000);
      if (exp !== undefined) safe.exposureMs = Math.round(exp);
      const len = asFiniteNum(raw.length, 2, 12);
      if (len !== undefined) safe.length = Math.round(len);
      if (typeof raw.fontPreset === 'string' && FONT_IDS.has(raw.fontPreset)) safe.fontPreset = raw.fontPreset;
      break;
    }
    case 'vernier': {
      if (typeof raw.progression === 'string' && PROGRESSIONS.has(raw.progression)) safe.progression = raw.progression;
      const off = asFiniteNum(raw.offsetArcmin, 0.05, 20);
      if (off !== undefined) safe.offsetArcmin = Number(off.toFixed(2));
      if (typeof raw.barOrientation === 'string' && VERNIER_ORIENTATIONS.has(raw.barOrientation)) safe.barOrientation = raw.barOrientation;
      const gap = asFiniteNum(raw.gapArcmin, 0, 12);
      if (gap !== undefined) safe.gapArcmin = Number(gap.toFixed(1));
      break;
    }
    case 'perimetry': {
      const gs = asFiniteNum(raw.gridSize, 16, 24);
      if (gs === 16 || gs === 24) safe.gridSize = gs;
      const sc = asFiniteNum(raw.spotContrastPct, 5, 100);
      if (sc !== undefined) safe.spotContrastPct = Math.round(sc);
      const exp = asFiniteNum(raw.exposureMs, 150, 600);
      if (exp !== undefined) safe.exposureMs = Math.round(exp);
      break;
    }
    case 'motionRdk': {
      if (typeof raw.progression === 'string' && PROGRESSIONS.has(raw.progression)) safe.progression = raw.progression;
      const coh = asFiniteNum(raw.coherencePct, 2, 100);
      if (coh !== undefined) safe.coherencePct = Number(coh.toFixed(1));
      const spd = asFiniteNum(raw.speedDegSec, 2, 16);
      if (spd !== undefined) safe.speedDegSec = Number(spd.toFixed(1));
      const dc = asFiniteNum(raw.dotCount, 80, 400);
      if (dc !== undefined) safe.dotCount = Math.round(dc);
      const exp = asFiniteNum(raw.exposureMs, 0, 2000);
      if (exp !== undefined) safe.exposureMs = Math.round(exp);
      break;
    }
    case 'chromatic': {
      if (typeof raw.subMode === 'string' && CHROMATIC_SUBMODES.has(raw.subMode)) safe.subMode = raw.subMode;
      const pid = asStr(raw.presetId, 24);
      if (pid !== undefined) safe.presetId = pid;
      if (isSafeHexColor(raw.fgColor)) safe.fgColor = raw.fgColor;
      if (isSafeHexColor(raw.bgColor)) safe.bgColor = raw.bgColor;
      if (typeof raw.optotypeSet === 'string' && CHROMATIC_OPTOTYPES.has(raw.optotypeSet)) safe.optotypeSet = raw.optotypeSet;
      const lm = asFiniteNum(raw.logMAR, -0.3, 1.0);
      if (lm !== undefined) safe.logMAR = Number(lm.toFixed(2));
      const de = asFiniteNum(raw.deltaE, 0.005, 0.55);
      if (de !== undefined) safe.deltaE = Number(de.toFixed(3));
      const ln = asBool(raw.luminanceNoise);
      if (ln !== undefined) safe.luminanceNoise = ln;
      if (typeof raw.progression === 'string' && PROGRESSIONS.has(raw.progression)) safe.progression = raw.progression;
      break;
    }
    case 'glare': {
      if (typeof raw.progression === 'string' && PROGRESSIONS.has(raw.progression)) safe.progression = raw.progression;
      const lcs = asFiniteNum(raw.logCS, 0, 3.0);
      if (lcs !== undefined) safe.logCS = Number(lcs.toFixed(2));
      const llm = asFiniteNum(raw.letterLogMAR, 0.0, 0.9);
      if (llm !== undefined) safe.letterLogMAR = Number(llm.toFixed(1));
      const gi = asFiniteNum(raw.glareIntensityPct, 0, 100);
      if (gi !== undefined) safe.glareIntensityPct = Math.round(gi);
      if (typeof raw.glarePattern === 'string' && GLARE_PATTERNS.has(raw.glarePattern)) safe.glarePattern = raw.glarePattern;
      const inv = asBool(raw.inverted);
      if (inv !== undefined) safe.inverted = inv;
      const hp = asBool(raw.highPrecision);
      if (hp !== undefined) safe.highPrecision = hp;
      break;
    }
    case 'readingSpeed': {
      const pi = asFiniteNum(raw.passageIndex, 0, 10);
      if (pi !== undefined) safe.passageIndex = Math.round(pi);
      if (typeof raw.script === 'string' && SCRIPT_IDS.has(raw.script)) safe.script = raw.script;
      if (typeof raw.fontPreset === 'string' && FONT_IDS.has(raw.fontPreset)) safe.fontPreset = raw.fontPreset;
      if (isSafeHexColor(raw.fgColor)) safe.fgColor = raw.fgColor;
      if (isSafeHexColor(raw.bgColor)) safe.bgColor = raw.bgColor;
      const sz = asFiniteNum(raw.fontSizePx, 10, 64);
      if (sz !== undefined) safe.fontSizePx = Math.round(sz);
      const ct = asStr(raw.customText, 2000);
      if (ct !== undefined) safe.customText = ct;
      break;
    }
  }
  return Object.keys(safe).length > 0 ? safe : null;
}

const VALID_CONTROLS = new Set([
  'start',
  'pause',
  'resume',
  'next',
  'prev',
  'reset',
  'finish',
  'step-up',
  'step-down',
  'flip-polarity',
  'speak',
  'fullscreen',
  'clear-amsler',
  'show-distance-target',
  'hide-distance-target',
]);

export function validatePeerMessage(raw: unknown): PeerMessage | null {
  if (!isPlainObject(raw) || typeof raw.type !== 'string') return null;

  switch (raw.type) {
    case 'HELLO':
      if ((raw.role !== 'display' && raw.role !== 'remote') || typeof raw.label !== 'string') return null;
      return { type: 'HELLO', role: raw.role, label: raw.label.slice(0, 48), version: Number(raw.version) || 1 };
    case 'PING':
    case 'PONG': {
      const ts = asFiniteNum(raw.ts, 0, Date.now() + 60000);
      if (ts === undefined) return null;
      return { type: raw.type, ts };
    }
    case 'STATE_SYNC':
      if (!isPlainObject(raw.snapshot)) return null;
      if (typeof raw.snapshot.updatedAt !== 'number' || !Number.isFinite(raw.snapshot.updatedAt)) return null;
      return { type: 'STATE_SYNC', snapshot: raw.snapshot as unknown as SyncedStateSnapshot };
    case 'SET_MODE':
      if (raw.mode !== null && !isValidModeId(raw.mode)) return null;
      return { type: 'SET_MODE', mode: raw.mode };
    case 'SET_EYE':
      if (!isValidEyeSide(raw.eye)) return null;
      return { type: 'SET_EYE', eye: raw.eye };
    case 'SET_CONDITION': {
      if (typeof raw.lens !== 'string' || !LENS_CONDITIONS.has(raw.lens)) return null;
      const tags = Array.isArray(raw.tags)
        ? [...new Set(raw.tags.filter((t): t is ConditionTag => typeof t === 'string' && CONDITION_TAGS.has(t)))]
        : undefined;
      return { type: 'SET_CONDITION', lens: raw.lens as LensCondition, ...(tags ? { tags } : {}) };
    }
    case 'ANSWER': {
      const val = asStr(raw.value, 64);
      if (val === undefined) return null;
      const src =
        raw.source === 'button' ||
        raw.source === 'swipe' ||
        raw.source === 'voice' ||
        raw.source === 'text' ||
        raw.source === 'examiner'
          ? raw.source
          : 'button';
      return { type: 'ANSWER', value: val, source: src };
    }
    case 'EXAMINER_MARK':
      if (raw.result !== 'correct' && raw.result !== 'wrong' && raw.result !== 'skip') return null;
      return { type: 'EXAMINER_MARK', result: raw.result };
    case 'CONTROL':
      if (typeof raw.action !== 'string' || !VALID_CONTROLS.has(raw.action)) return null;
      return { type: 'CONTROL', action: raw.action as Extract<PeerMessage, { type: 'CONTROL' }>['action'] };
    case 'UPDATE_CONFIG': {
      if (typeof raw.section !== 'string') return null;
      const patch = sanitizeConfigPatch(raw.section, raw.patch);
      if (!patch) return null;
      return { type: 'UPDATE_CONFIG', section: raw.section as keyof SyncedStateSnapshot, patch };
    }
    case 'UPDATE_CALIBRATION': {
      const patch = sanitizeCalibrationPatch(raw.patch);
      if (Object.keys(patch).length === 0) return null;
      return { type: 'UPDATE_CALIBRATION', patch };
    }
    default:
      return null;
  }
}
