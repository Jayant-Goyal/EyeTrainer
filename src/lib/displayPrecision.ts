import { useEffect, useState } from 'react';

export interface DisplayPrecisionInfo {
  hdrMedia: boolean;
  tenBitHint: boolean;
  colorDepth: number;
  float16Canvas: boolean;
  float16FillOnly: boolean;
  toneMappingExtended: boolean;
}

interface FloatBufferLike {
  [index: number]: number;
  readonly length: number;
}

export interface Float16ImageDataLike {
  readonly data: FloatBufferLike;
  readonly width: number;
  readonly height: number;
}

interface ContextAttrsExt {
  colorType?: string;
  colorSpace?: string;
  toneMapping?: { mode?: string };
}

interface ExtendedCanvas2D {
  getContextAttributes?: () => ContextAttrsExt;
  createImageData: {
    (sw: number, sh: number): ImageData;
    (sw: number, sh: number, settings: { colorSpace?: string; pixelFormat?: string }): { data: unknown; width: number; height: number };
  };
  putImageData: (imageData: unknown, dx: number, dy: number) => void;
  fillStyle: string | CanvasGradient | CanvasPattern;
  fillRect: (x: number, y: number, w: number, h: number) => void;
  fillText: (text: string, x: number, y: number) => void;
  measureText: (text: string) => TextMetrics;
  textAlign: CanvasTextAlign;
  textBaseline: CanvasTextBaseline;
  font: string;
  clearRect: (x: number, y: number, w: number, h: number) => void;
}

export function srgbByteToLinear(byte: number): number {
  const s = Math.max(0, Math.min(1, byte / 255));
  return s <= 0.04045 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
}

export function linearToSrgbUnit(lin: number): number {
  const c = Math.max(0, lin);
  return c <= 0.0031308 ? c * 12.92 : 1.055 * Math.pow(c, 1 / 2.4) - 0.055;
}

function isFloatImageData(obj: unknown, expectedLen: number): obj is Float16ImageDataLike {
  if (!obj || typeof obj !== 'object') return false;
  const data = (obj as { data?: unknown }).data;
  if (!data || typeof data !== 'object') return false;
  if (data instanceof Uint8ClampedArray) return false;
  return (data as { length?: unknown }).length === expectedLen;
}

export function tryCreateFloat16ImageData(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number
): Float16ImageDataLike | null {
  try {
    const ext = ctx as unknown as ExtendedCanvas2D;
    const img = ext.createImageData(w, h, {
      colorSpace: 'srgb',
      pixelFormat: 'rgba-float16',
    });
    if (isFloatImageData(img, w * h * 4)) {
      return img;
    }
  } catch {
    // Browser does not yet implement rgba-float16 ImageData
  }
  return null;
}

export function requestPrecision2DContext(
  canvas: HTMLCanvasElement,
  wantFloat16: boolean
): {
  ctx: CanvasRenderingContext2D | null;
  isFloat16: boolean;
  toneMappingExtended: boolean;
} {
  if (wantFloat16) {
    try {
      const ctx = canvas.getContext('2d', {
        colorSpace: 'srgb',
        colorType: 'float16',
        toneMapping: { mode: 'extended' },
      } as CanvasRenderingContext2DSettings);
      if (ctx) {
        const attrs = (ctx as unknown as ExtendedCanvas2D).getContextAttributes?.();
        const isFloat16 = attrs?.colorType === 'float16';
        const toneMappingExtended = attrs?.toneMapping?.mode === 'extended';
        return { ctx, isFloat16, toneMappingExtended };
      }
    } catch {
      // Fallback to standard 8-bit 2D context below
    }
  }
  const ctx = canvas.getContext('2d');
  return { ctx, isFloat16: false, toneMappingExtended: false };
}

let cachedProbe: {
  float16Canvas: boolean;
  float16FillOnly: boolean;
  toneMappingExtended: boolean;
} | null = null;

function probeCanvasSupport() {
  if (cachedProbe) return cachedProbe;
  if (typeof document === 'undefined') {
    return { float16Canvas: false, float16FillOnly: false, toneMappingExtended: false };
  }
  try {
    const c = document.createElement('canvas');
    c.width = 2;
    c.height = 2;
    const { ctx, isFloat16, toneMappingExtended } = requestPrecision2DContext(c, true);
    const hasImgData = Boolean(ctx && isFloat16 && tryCreateFloat16ImageData(ctx, 2, 2));
    cachedProbe = {
      float16Canvas: hasImgData,
      float16FillOnly: isFloat16 && !hasImgData,
      toneMappingExtended,
    };
  } catch {
    cachedProbe = { float16Canvas: false, float16FillOnly: false, toneMappingExtended: false };
  }
  return cachedProbe;
}

export function detectDisplayPrecision(): DisplayPrecisionInfo {
  if (typeof window === 'undefined') {
    return {
      hdrMedia: false,
      tenBitHint: false,
      colorDepth: 24,
      float16Canvas: false,
      float16FillOnly: false,
      toneMappingExtended: false,
    };
  }
  const hdrMedia = Boolean(window.matchMedia?.('(dynamic-range: high)').matches);
  const colorDepth = window.screen?.colorDepth ?? 24;
  const tenBitHint = Boolean(window.matchMedia?.('(min-color: 10)').matches) || colorDepth >= 30;
  const canvasCaps = probeCanvasSupport();
  return {
    hdrMedia,
    tenBitHint,
    colorDepth,
    ...canvasCaps,
  };
}

export function useDisplayPrecision(): DisplayPrecisionInfo {
  const [info, setInfo] = useState<DisplayPrecisionInfo>(() => detectDisplayPrecision());

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mqHdr = window.matchMedia('(dynamic-range: high)');
    const mq10 = window.matchMedia('(min-color: 10)');
    const update = () => setInfo(detectDisplayPrecision());
    mqHdr.addEventListener?.('change', update);
    mq10.addEventListener?.('change', update);
    return () => {
      mqHdr.removeEventListener?.('change', update);
      mq10.removeEventListener?.('change', update);
    };
  }, []);

  return info;
}

export function formatPrecisionBadge(
  info: DisplayPrecisionInfo,
  preferFloat16: boolean,
  allowFillOnly = false
): string {
  if (preferFloat16 && info.float16Canvas) {
    return info.hdrMedia && info.toneMappingExtended ? 'FLOAT16 HDR' : 'FLOAT16 10B+';
  }
  if (preferFloat16 && allowFillOnly && info.float16FillOnly) {
    return info.hdrMedia && info.toneMappingExtended ? 'F16 HDR FILL' : 'F16 FILL';
  }
  return '8-BIT DITHER';
}
