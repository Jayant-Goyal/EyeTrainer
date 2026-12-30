import { hexToRgb } from './calibration';

export type CvdMode = 'normal' | 'protan' | 'deutan' | 'tritan' | 'mono';

export interface Oklab {
  L: number; // 0..1
  a: number; // ~ -0.4..0.4
  b: number; // ~ -0.4..0.4
}

export function srgbUnitToLin(s: number): number {
  const c = Math.max(0, Math.min(1, s));
  return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
}

export function linToSrgbUnit(lin: number): number {
  const c = Math.max(0, Math.min(1, lin));
  return c <= 0.0031308 ? c * 12.92 : 1.055 * Math.pow(c, 1 / 2.4) - 0.055;
}

export function hexToLinRgb(hex: string): [number, number, number] {
  const rgb = hexToRgb(hex) ?? [0, 0, 0];
  return [srgbUnitToLin(rgb[0] / 255), srgbUnitToLin(rgb[1] / 255), srgbUnitToLin(rgb[2] / 255)];
}

export function linRgbToHex(r: number, g: number, b: number): string {
  const toByte = (x: number) => Math.max(0, Math.min(255, Math.round(linToSrgbUnit(x) * 255)));
  const h = (n: number) => n.toString(16).padStart(2, '0');
  return `#${h(toByte(r))}${h(toByte(g))}${h(toByte(b))}`;
}

export function linRgbToOklab(r: number, g: number, b: number): Oklab {
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  return {
    L: 0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
    a: 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
    b: 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
  };
}

export function oklabToLinRgb(lab: Oklab): [number, number, number] {
  const l_ = lab.L + 0.3963377774 * lab.a + 0.2158037573 * lab.b;
  const m_ = lab.L - 0.1055613458 * lab.a - 0.0638541728 * lab.b;
  const s_ = lab.L - 0.0894841775 * lab.a - 1.291485548 * lab.b;
  const l = l_ * l_ * l_;
  const m = m_ * m_ * m_;
  const s = s_ * s_ * s_;
  return [
    +4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
    -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
    -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s,
  ];
}

export function hexToOklab(hex: string): Oklab {
  const [r, g, b] = hexToLinRgb(hex);
  return linRgbToOklab(r, g, b);
}

export function oklabToHex(lab: Oklab): string {
  const [r, g, b] = oklabToLinRgb(lab);
  return linRgbToHex(r, g, b);
}

export function oklabDeltaE(a: Oklab, b: Oklab): number {
  return Math.hypot(a.L - b.L, a.a - b.a, a.b - b.b);
}

/**
 * Steps `fgHex` toward `bgHex` in perceptually uniform OKLab space so the
 * resulting pair sits at the requested ΔE (clamped to the pair's max distance).
 */
export function pairAtOklabDeltaE(
  fgHex: string,
  bgHex: string,
  targetDeltaE: number,
  preserveIsoluminance = false
): { fgHex: string; bgHex: string; fgLab: Oklab; bgLab: Oklab; achievedDeltaE: number } {
  const fgRaw = hexToOklab(fgHex);
  const bgLab = hexToOklab(bgHex);

  let dirA = fgRaw.a - bgLab.a;
  let dirB = fgRaw.b - bgLab.b;
  let dirL = preserveIsoluminance ? 0 : fgRaw.L - bgLab.L;

  // If isoluminance mode was requested on an achromatic pair (e.g. black/white), fall back to Red-Green axis
  if (preserveIsoluminance && Math.hypot(dirA, dirB) < 0.02) {
    dirA = 0.18;
    dirB = 0.03;
  }

  const dist = Math.hypot(dirL, dirA, dirB);
  if (dist < 1e-5) {
    return { fgHex: bgHex, bgHex, fgLab: bgLab, bgLab, achievedDeltaE: 0 };
  }

  const step = Math.max(0.002, Math.min(0.8, targetDeltaE));
  const scale = preserveIsoluminance ? step / dist : Math.min(1, step / dist);
  let fgLab: Oklab = {
    L: Math.max(0, Math.min(1, bgLab.L + dirL * scale)),
    a: bgLab.a + dirA * scale,
    b: bgLab.b + dirB * scale,
  };

  // Gamut-safe binary shrink if isoluminant chroma escapes sRGB
  const inGamut = (lab: Oklab) => {
    const [r, g, b] = oklabToLinRgb(lab);
    return r >= -0.002 && r <= 1.002 && g >= -0.002 && g <= 1.002 && b >= -0.002 && b <= 1.002;
  };
  if (!inGamut(fgLab)) {
    let lo = 0;
    let hi = 1;
    for (let i = 0; i < 12; i++) {
      const mid = (lo + hi) / 2;
      const cand: Oklab = {
        L: fgLab.L,
        a: bgLab.a + (fgLab.a - bgLab.a) * mid,
        b: bgLab.b + (fgLab.b - bgLab.b) * mid,
      };
      if (inGamut(cand)) lo = mid;
      else hi = mid;
    }
    fgLab = {
      L: fgLab.L,
      a: bgLab.a + (fgLab.a - bgLab.a) * lo,
      b: bgLab.b + (fgLab.b - bgLab.b) * lo,
    };
  }

  const outFgHex = oklabToHex(fgLab);
  const actualFgLab = hexToOklab(outFgHex);
  return {
    fgHex: outFgHex,
    bgHex,
    fgLab: actualFgLab,
    bgLab,
    achievedDeltaE: oklabDeltaE(actualFgLab, bgLab),
  };
}

/**
 * APCA-W3 0.0.98G-4g perceptual luminance contrast (returns signed Lc from -108 to +106).
 * Positive = dark text on light bg; Negative = light text on dark bg.
 */
export function calcApcaLc(fgHex: string, bgHex: string): number {
  const [fr, fg, fb] = hexToLinRgb(fgHex);
  const [br, bg, bb] = hexToLinRgb(bgHex);
  let yTxt = 0.2126729 * fr + 0.7151522 * fg + 0.072175 * fb;
  let yBg = 0.2126729 * br + 0.7151522 * bg + 0.072175 * bb;
  const blkThrs = 0.022;
  const blkClmp = 1.414;
  if (yTxt < blkThrs) yTxt += Math.pow(blkThrs - yTxt, blkClmp);
  if (yBg < blkThrs) yBg += Math.pow(blkThrs - yBg, blkClmp);
  if (Math.abs(yBg - yTxt) < 0.0005) return 0;

  let sapc = 0;
  if (yBg > yTxt) {
    sapc = (Math.pow(yBg, 0.56) - Math.pow(yTxt, 0.57)) * 1.14;
    return sapc < 0.1 ? 0 : (sapc - 0.027) * 100;
  }
  sapc = (Math.pow(yBg, 0.65) - Math.pow(yTxt, 0.62)) * 1.14;
  return sapc > -0.1 ? 0 : (sapc + 0.027) * 100;
}

export function apcaRatingBadge(lc: number): { label: string; note: string } {
  const a = Math.abs(lc);
  if (a >= 90) return { label: 'LC 90+ BODY', note: 'Preferred body text' };
  if (a >= 75) return { label: 'LC 75+ TEXT', note: 'Fluent reading text' };
  if (a >= 60) return { label: 'LC 60+ LARGE', note: 'Large / bold text' };
  if (a >= 45) return { label: 'LC 45+ UI', note: 'Headlines / icons only' };
  if (a >= 30) return { label: 'LC 30 FAINT', note: 'Spot/decorative only' };
  return { label: 'LC LOW', note: 'Insufficient contrast' };
}

/**
 * Machado (2009) / standard linear-space approximations for SVG feColorMatrix values.
 */
export const CVD_FILTERS: Record<CvdMode, { label: string; short: string; matrix?: string }> = {
  normal: { label: 'Normal Trichromat', short: 'NORM' },
  protan: {
    label: 'Protanopia (Red-Weak)',
    short: 'PROT',
    matrix: '0.567 0.433 0 0 0  0.558 0.442 0 0 0  0 0.242 0.758 0 0  0 0 0 1 0',
  },
  deutan: {
    label: 'Deuteranopia (Green-Weak)',
    short: 'DEUT',
    matrix: '0.625 0.375 0 0 0  0.700 0.300 0 0 0  0 0.300 0.700 0 0  0 0 0 1 0',
  },
  tritan: {
    label: 'Tritanopia (Blue-Yellow)',
    short: 'TRIT',
    matrix: '0.950 0.050 0 0 0  0 0.433 0.567 0 0  0 0.475 0.525 0 0  0 0 0 1 0',
  },
  mono: {
    label: 'Achromatopsia (Mono)',
    short: 'MONO',
    matrix: '0.299 0.587 0.114 0 0  0.299 0.587 0.114 0 0  0.299 0.587 0.114 0 0  0 0 0 1 0',
  },
};

export interface ChromaticPreset {
  id: string;
  label: string;
  axis: string;
  fg: string;
  bg: string;
}

export const CHROMATIC_PRESETS: ChromaticPreset[] = [
  { id: 'rg-iso', label: 'Red on Green', axis: 'L–M (R–G)', fg: '#c45c5c', bg: '#5a8f63' },
  { id: 'by-iso', label: 'Blue on Yellow', axis: 'S–(L+M)', fg: '#5b72c9', bg: '#b8a94f' },
  { id: 'rb-stereo', label: 'Red on Blue', axis: 'Chromostereopsis', fg: '#ef4444', bg: '#1d4ed8' },
  { id: 'yw-glare', label: 'Yellow on White', axis: 'UI Low-LC', fg: '#eab308', bg: '#ffffff' },
  { id: 'gb-dark', label: 'Green on Black', axis: 'HUD Dark', fg: '#22c55e', bg: '#09090b' },
  { id: 'cyan-red', label: 'Cyan on Red', axis: 'Opponent', fg: '#22d3ee', bg: '#b91c1c' },
  { id: 'pink-gray', label: 'Rose on Slate', axis: 'Subtle Tint', fg: '#f472b6', bg: '#475569' },
  { id: 'custom', label: 'Custom Pair', axis: 'Lab Import', fg: '#dc2626', bg: '#1e3a8a' },
];
