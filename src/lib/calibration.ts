import type { CalibrationData } from '../types';

export const CREDIT_CARD_WIDTH_MM = 85.6;
export const CREDIT_CARD_HEIGHT_MM = 53.98;
export const RULER_WIDTH_MM = 100; // 10 cm reference bar

// tan(1 arcminute) = tan((1 / 60) * pi / 180)
const TAN_1_ARCMIN = Math.tan((1 / 60) * (Math.PI / 180));

export interface DevicePreset {
  id: string;
  label: string;
  diagonalInches: number;
  category: 'phone' | 'tablet' | 'laptop' | 'monitor';
}

export const DEVICE_PRESETS: DevicePreset[] = [
  { id: 'phone-61', label: 'Phone 6.1"', diagonalInches: 6.1, category: 'phone' },
  { id: 'phone-67', label: 'Phone 6.7"', diagonalInches: 6.7, category: 'phone' },
  { id: 'tablet-11', label: 'Tablet 11"', diagonalInches: 10.9, category: 'tablet' },
  { id: 'tablet-13', label: 'Tablet 13"', diagonalInches: 12.9, category: 'tablet' },
  { id: 'laptop-13', label: 'Laptop 13.3"', diagonalInches: 13.3, category: 'laptop' },
  { id: 'laptop-14', label: 'Laptop 14"', diagonalInches: 14.0, category: 'laptop' },
  { id: 'laptop-156', label: 'Laptop 15.6"', diagonalInches: 15.6, category: 'laptop' },
  { id: 'laptop-16', label: 'Laptop 16"', diagonalInches: 16.0, category: 'laptop' },
  { id: 'monitor-24', label: 'Monitor 24"', diagonalInches: 23.8, category: 'monitor' },
  { id: 'monitor-27', label: 'Monitor 27"', diagonalInches: 27.0, category: 'monitor' },
  { id: 'monitor-32', label: 'Monitor 32"', diagonalInches: 31.5, category: 'monitor' },
  { id: 'tv-43', label: 'TV / Screen 43"', diagonalInches: 43.0, category: 'monitor' },
];

export function estimateAutoCalibration(): CalibrationData {
  const sw = typeof window !== 'undefined' ? window.screen.width : 1440;
  const sh = typeof window !== 'undefined' ? window.screen.height : 900;
  const dpr = typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1;
  const ua = typeof navigator !== 'undefined' ? navigator.userAgent : '';

  const minSide = Math.min(sw, sh);
  const maxSide = Math.max(sw, sh);
  const isMobile = /iPhone|Android.*Mobile|Mobile/i.test(ua) || minSide <= 500;
  const isTablet = /iPad|Tablet|Android(?!.*Mobile)/i.test(ua) || (!isMobile && minSide >= 600 && maxSide <= 1366 && 'ontouchstart' in window);

  // Measure CSS 1in in px using a probe element if DOM is available
  let cssPxPerInch = 96;
  if (typeof document !== 'undefined') {
    const probe = document.createElement('div');
    probe.style.width = '1in';
    probe.style.position = 'absolute';
    probe.style.left = '-9999px';
    probe.style.visibility = 'hidden';
    document.body.appendChild(probe);
    const measured = probe.getBoundingClientRect().width;
    document.body.removeChild(probe);
    if (measured > 40 && measured < 400) {
      cssPxPerInch = measured;
    }
  }

  let guessedDiagInches = 15.6;
  let detectedLabel = 'Laptop / Desktop (estimated)';
  let defaultDistance = 2.0;

  if (isMobile) {
    guessedDiagInches = 6.3;
    detectedLabel = 'Smartphone (estimated)';
    defaultDistance = 0.4;
  } else if (isTablet) {
    guessedDiagInches = 10.9;
    detectedLabel = 'Tablet (estimated)';
    defaultDistance = 0.6;
  } else if (maxSide >= 2560 && dpr <= 1.25) {
    guessedDiagInches = 27;
    detectedLabel = '27" Desktop Monitor (estimated)';
    defaultDistance = 2.5;
  } else if (maxSide >= 1920 && dpr <= 1.25) {
    guessedDiagInches = 24;
    detectedLabel = '24" Desktop Monitor (estimated)';
    defaultDistance = 2.5;
  } else if (maxSide >= 1440 && dpr >= 1.5) {
    guessedDiagInches = 14.0;
    detectedLabel = 'HiDPI Laptop (estimated)';
    defaultDistance = 2.0;
  }

  // Compute CSS px/mm from guessed diagonal and CSS screen aspect ratio
  const cssDiagPx = Math.hypot(sw, sh);
  const guessedDiagMm = guessedDiagInches * 25.4;
  const pxPerMmEstimate = cssDiagPx > 0 ? cssDiagPx / guessedDiagMm : cssPxPerInch / 25.4;

  // Keep sane bounds
  const pxPerMm = clamp(Number(pxPerMmEstimate.toFixed(3)), 1.5, 16);

  return {
    pxPerMm,
    method: 'auto',
    diagonalInches: guessedDiagInches,
    distanceMeters: defaultDistance,
    screenWidthPx: sw,
    screenHeightPx: sh,
    devicePixelRatio: dpr,
    detectedLabel,
    updatedAt: Date.now(),
  };
}

export function pxPerMmFromDiagonal(diagonalInches: number, screenWidthPx: number, screenHeightPx: number): number {
  const diagCssPx = Math.hypot(screenWidthPx, screenHeightPx);
  const diagMm = diagonalInches * 25.4;
  if (diagMm <= 0 || diagCssPx <= 0) return 3.78;
  return clamp(Number((diagCssPx / diagMm).toFixed(4)), 1.0, 20.0);
}

export function mmToPx(mm: number, pxPerMm: number): number {
  return mm * pxPerMm;
}

export function pxToMm(px: number, pxPerMm: number): number {
  return pxPerMm > 0 ? px / pxPerMm : px / 3.78;
}

/**
 * Physical height (mm) of a standard 5-arcminute optotype (e.g. Snellen E, Landolt C, Sloan letter)
 * at a given viewing distance (meters) and LogMAR value.
 * At LogMAR 0.0 (20/20 / 6/6): total height = 5 arcminutes.
 */
export function optotypeHeightMm(logMAR: number, distanceMeters: number): number {
  const distanceMm = Math.max(0.2, distanceMeters) * 1000;
  const baseHeightMm = 5 * distanceMm * TAN_1_ARCMIN;
  return baseHeightMm * Math.pow(10, logMAR);
}

export function optotypeHeightPx(logMAR: number, distanceMeters: number, pxPerMm: number): number {
  return mmToPx(optotypeHeightMm(logMAR, distanceMeters), pxPerMm);
}

/**
 * Minimum viewing distance (meters) needed so a 5-arcminute optotype at `logMAR`
 * spans at least `minPhysPx` hardware pixels on the current display.
 */
export function minDistanceForOptotypePx(
  logMAR: number,
  pxPerMm: number,
  dpr: number,
  minPhysPx = 5
): number {
  const denom = pxPerMm * 5 * 1000 * TAN_1_ARCMIN * Math.pow(10, logMAR);
  if (denom <= 0 || dpr <= 0) return 3.0;
  return (minPhysPx / dpr) / denom;
}

/**
 * Rounds a minimum recommended distance up to the nearest 0.5 m (capped at 6.0 m).
 */
export function recommendedDistanceStep(minMeters: number): number {
  return clamp(Math.ceil(minMeters * 2) / 2, 0.5, 6.0);
}

/**
 * Converts physical pixels per degree of visual angle at viewing distance.
 */
export function pxPerDegree(distanceMeters: number, pxPerMm: number): number {
  const mmPerDeg = Math.max(0.2, distanceMeters) * 1000 * Math.tan(Math.PI / 180);
  return mmToPx(mmPerDeg, pxPerMm);
}

export function logMARToSnellen20(logMAR: number): string {
  const denom = Math.round(20 * Math.pow(10, logMAR));
  return `20/${denom}`;
}

export function logMARToSnellen6(logMAR: number): string {
  const denom = Math.round(6 * Math.pow(10, logMAR));
  return `6/${denom}`;
}

export function logMARToDecimal(logMAR: number): string {
  const dec = Math.pow(10, -logMAR);
  return dec >= 1 ? dec.toFixed(2) : dec.toFixed(2);
}

/**
 * Estimate physical font em-size in px so that uppercase glyphs roughly match target optotype height.
 * For Inter/Arial/Sloan-style sans caps, cap-height is ~0.72 of font-size em.
 */
export function fontSizePxForLogMAR(logMAR: number, distanceMeters: number, pxPerMm: number, capHeightRatio = 0.72): number {
  const capPx = optotypeHeightPx(logMAR, distanceMeters, pxPerMm);
  return capPx / capHeightRatio;
}

/**
 * Convert Pelli-Robson log contrast sensitivity (logCS) to Weber contrast fraction (0..1).
 * logCS = -log10(contrast), so contrast = 10^(-logCS). Supports up to logCS 3.00 (0.10%).
 */
export function logCSToContrastFraction(logCS: number): number {
  return clamp(Math.pow(10, -logCS), 0.0005, 1);
}

export function logCSToPercent(logCS: number): number {
  return logCSToContrastFraction(logCS) * 100;
}

/**
 * Relative luminance & WCAG 2.1 contrast ratio calculator.
 */
export function hexToRgb(hex: string): [number, number, number] | null {
  const cleaned = hex.replace('#', '').trim();
  if (cleaned.length === 3) {
    const r = parseInt(cleaned[0] + cleaned[0], 16);
    const g = parseInt(cleaned[1] + cleaned[1], 16);
    const b = parseInt(cleaned[2] + cleaned[2], 16);
    return [r, g, b];
  }
  if (cleaned.length === 6) {
    const r = parseInt(cleaned.slice(0, 2), 16);
    const g = parseInt(cleaned.slice(2, 4), 16);
    const b = parseInt(cleaned.slice(4, 6), 16);
    return [r, g, b];
  }
  return null;
}

export function relativeLuminance(hex: string): number {
  const rgb = hexToRgb(hex);
  if (!rgb) return 0;
  const toLinear = (c: number) => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  };
  return 0.2126 * toLinear(rgb[0]) + 0.7152 * toLinear(rgb[1]) + 0.0722 * toLinear(rgb[2]);
}

export function wcagContrastRatio(fgHex: string, bgHex: string): number {
  const l1 = relativeLuminance(fgHex);
  const l2 = relativeLuminance(bgHex);
  const lighter = Math.max(l1, l2);
  const darker = Math.min(l1, l2);
  return (lighter + 0.05) / (darker + 0.05);
}

function linearToSrgbByte(lin: number, gamma = 2.2): number {
  const c = clamp(lin, 0, 1);
  const s =
    Math.abs(gamma - 2.2) > 0.02
      ? Math.pow(c, 1 / gamma)
      : c <= 0.0031308
        ? c * 12.92
        : 1.055 * Math.pow(c, 1 / 2.4) - 0.055;
  return Math.round(clamp(s * 255, 0, 255));
}

function srgbByteToLinear(byte: number, gamma = 2.2): number {
  const s = clamp(byte / 255, 0, 1);
  if (Math.abs(gamma - 2.2) > 0.02) return Math.pow(s, gamma);
  return s <= 0.04045 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
}

function linearToFloatByte(lin: number, gamma = 2.2): number {
  const c = clamp(lin, 0, 1);
  const s =
    Math.abs(gamma - 2.2) > 0.02
      ? Math.pow(c, 1 / gamma)
      : c <= 0.0031308
        ? c * 12.92
        : 1.055 * Math.pow(c, 1 / 2.4) - 0.055;
  return s * 255;
}

export interface ContrastPairResult {
  fg: string;
  bg: string;
  fgLin: number; // exact linear target luminance [0..1] for float16/HDR surfaces
  bgLin: number; // exact linear background luminance [0..1]
  fgByte: number; // nearest integer byte (or lower/higher dither target)
  hiByte: number; // integer byte above target
  loByte: number; // integer byte below target
  bgByte: number;
  ditherProbLo: number; // probability [0..1] of drawing loByte on a 1x1 native pixel
  contrastPct: number;
  nominalPct: number;
  atBitLimit: boolean;
  isSubBit: boolean;
  deltaSteps: number;
}

export function contrastColorPair(logCS: number, inverted: boolean, gamma = 2.2): ContrastPairResult {
  const c = logCSToContrastFraction(logCS);
  const nominalPct = Number((c * 100).toFixed(2));
  const safeGamma = clamp(Number.isFinite(gamma) ? gamma : 2.2, 1.4, 3.0);

  if (!inverted) {
    // True neutral white bg (255,255,255), exact gamma-linearized Weber contrast: L_fg = L_bg * (1 - c)
    const bgByte = 255;
    const bgLin = srgbByteToLinear(bgByte, safeGamma);
    const fgLin = clamp(bgLin * (1 - c), 0, bgLin);
    // Find surrounding integer sRGB bytes bracketing fgLin
    const exactFgFloat = linearToFloatByte(fgLin, safeGamma);
    const loByte = clamp(Math.floor(exactFgFloat), 0, 254);
    const hiByte = clamp(loByte + 1, 1, 255);
    const loLin = srgbByteToLinear(loByte, safeGamma);
    const hiLin = srgbByteToLinear(hiByte, safeGamma);
    const ditherProbLo = hiLin > loLin ? clamp((hiLin - fgLin) / (hiLin - loLin), 0, 1) : 1;
    const isSubBit = hiByte === bgByte && ditherProbLo > 0 && ditherProbLo < 0.99;

    const fgByte = Math.min(254, linearToSrgbByte(fgLin, safeGamma));
    const effLin = isSubBit ? fgLin : srgbByteToLinear(fgByte, safeGamma);
    const actualC = (bgLin - effLin) / bgLin;
    return {
      fg: `rgb(${fgByte}, ${fgByte}, ${fgByte})`,
      bg: '#ffffff',
      fgLin,
      bgLin,
      fgByte,
      hiByte,
      loByte,
      bgByte,
      ditherProbLo,
      contrastPct: Number((actualC * 100).toFixed(2)),
      nominalPct,
      atBitLimit: bgByte - fgByte <= 1,
      isSubBit,
      deltaSteps: bgByte - fgByte,
    };
  }

  // True neutral dark gray bg (56,56,56): exact Weber positive contrast L_fg = L_bg * (1 + c)
  const bgByte = 56;
  const bgLin = srgbByteToLinear(bgByte, safeGamma);
  const fgLin = clamp(bgLin * (1 + c), bgLin, 1.0);
  const exactFgFloat = linearToFloatByte(fgLin, safeGamma);
  const loByte = clamp(Math.floor(exactFgFloat), bgByte, 254);
  const hiByte = clamp(loByte + 1, bgByte + 1, 255);
  const loLin = srgbByteToLinear(loByte, safeGamma);
  const hiLin = srgbByteToLinear(hiByte, safeGamma);
  const ditherProbLo = hiLin > loLin ? clamp((hiLin - fgLin) / (hiLin - loLin), 0, 1) : 0;
  const isSubBit = loByte === bgByte && ditherProbLo > 0.01 && ditherProbLo < 1;

  const fgByte = Math.max(bgByte + 1, linearToSrgbByte(fgLin, safeGamma));
  const effLin = isSubBit ? fgLin : srgbByteToLinear(fgByte, safeGamma);
  const actualWeber = (effLin - bgLin) / bgLin;
  return {
    fg: `rgb(${fgByte}, ${fgByte}, ${fgByte})`,
    bg: `rgb(${bgByte}, ${bgByte}, ${bgByte})`,
    fgLin,
    bgLin,
    fgByte,
    hiByte,
    loByte,
    bgByte,
    ditherProbLo,
    contrastPct: Number((actualWeber * 100).toFixed(2)),
    nominalPct,
    atBitLimit: fgByte - bgByte <= 1,
    isSubBit,
    deltaSteps: fgByte - bgByte,
  };
}

export function metersToFeet(m: number): number {
  return m * 3.28084;
}

export function formatDistance(m: number): string {
  if (m < 1) {
    return `${Math.round(m * 100)} cm (${Math.round(m * 39.37)} in)`;
  }
  return `${m.toFixed(1)} m (${metersToFeet(m).toFixed(1)} ft)`;
}

export function clamp(val: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, val));
}

export function computePhysicalScreenInches(cal: CalibrationData): { widthCm: number; heightCm: number; diagInches: number } {
  const widthMm = pxToMm(cal.screenWidthPx, cal.pxPerMm);
  const heightMm = pxToMm(cal.screenHeightPx, cal.pxPerMm);
  const diagMm = Math.hypot(widthMm, heightMm);
  return {
    widthCm: widthMm / 10,
    heightCm: heightMm / 10,
    diagInches: diagMm / 25.4,
  };
}
