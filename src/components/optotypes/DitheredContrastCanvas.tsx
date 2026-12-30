import React, { useEffect, useRef } from 'react';
import type { ContrastPairResult } from '../../lib/calibration';
import {
  linearToSrgbUnit,
  requestPrecision2DContext,
  tryCreateFloat16ImageData,
  useDisplayPrecision,
} from '../../lib/displayPrecision';

interface Props {
  text: string;
  fontSizePx: number;
  cssFamily: string;
  pair: ContrastPairResult;
  subBitDither: boolean;
  highPrecision?: boolean;
  gamma?: number;
}

const srgbUnitFromLinearGamma = (lin: number, gamma: number) =>
  Math.abs(gamma - 2.2) > 0.02
    ? Math.pow(Math.max(0, lin), 1 / gamma)
    : linearToSrgbUnit(lin);

/**
 * Renders optotypes on a native-DPR canvas. Uses an optional float16/HDR
 * 2D canvas when the browser grants it (true >8-bit steps with zero dither),
 * and falls back seamlessly to fine 1x1 stochastic dithering on 8-bit displays.
 */
export const DitheredContrastCanvas: React.FC<Props> = ({
  text,
  fontSizePx,
  cssFamily,
  pair,
  subBitDither,
  highPrecision = true,
  gamma = 2.2,
}) => {
  const safeGamma = Math.max(1.4, Math.min(3.0, Number.isFinite(gamma) ? gamma : 2.2));
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const precision = useDisplayPrecision();
  const useFloat16 = highPrecision && (precision.float16Canvas || precision.float16FillOnly);
  const canvasKey = useFloat16 ? (precision.float16Canvas ? 'f16-img' : 'f16-fill') : 'u8';

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const safeFontPx = Math.max(1, fontSizePx);
    const padX = Math.max(10, safeFontPx * 0.45);
    const cssW = Math.max(40, Math.min(960, Math.round(text.length * safeFontPx * 0.86 + padX * 2)));
    const cssH = Math.max(28, Math.min(400, Math.round(safeFontPx * 1.5)));
    const w = Math.round(cssW * dpr);
    const h = Math.round(cssH * dpr);

    canvas.width = w;
    canvas.height = h;
    canvas.style.width = `${cssW}px`;
    canvas.style.height = `${cssH}px`;

    const { ctx, isFloat16 } = requestPrecision2DContext(canvas, useFloat16);
    if (!ctx) return;

    const drawTextRun = (targetCtx: CanvasRenderingContext2D) => {
      targetCtx.textAlign = 'center';
      targetCtx.textBaseline = 'middle';
      const canvasFontPx = Math.max(1, safeFontPx * dpr);
      targetCtx.font = `700 ${canvasFontPx.toFixed(2)}px ${cssFamily}`;
      const letterGap = safeFontPx * 0.18 * dpr;
      if (text.length === 1) {
        targetCtx.fillText(text, w / 2, h / 2 + safeFontPx * 0.03 * dpr);
      } else {
        const totalSpan =
          text.split('').reduce((acc, ch) => acc + targetCtx.measureText(ch).width, 0) +
          letterGap * (text.length - 1);
        let curX = (w - totalSpan) / 2;
        for (const ch of text) {
          const cw = targetCtx.measureText(ch).width;
          targetCtx.fillText(ch, curX + cw / 2, h / 2 + safeFontPx * 0.03 * dpr);
          curX += cw + letterGap;
        }
      }
    };

    // Path 1: Float16 context with CSS color(srgb ...) direct fill (when rgba-float16 ImageData is unavailable)
    if (isFloat16 && !precision.float16Canvas) {
      const bgS = srgbUnitFromLinearGamma(pair.bgLin, safeGamma);
      const fgS = srgbUnitFromLinearGamma(pair.fgLin, safeGamma);
      ctx.fillStyle = `color(srgb ${bgS.toFixed(6)} ${bgS.toFixed(6)} ${bgS.toFixed(6)})`;
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = `color(srgb ${fgS.toFixed(6)} ${fgS.toFixed(6)} ${fgS.toFixed(6)})`;
      drawTextRun(ctx);
      return;
    }

    // Mask canvas with white text on black
    const mask = document.createElement('canvas');
    mask.width = w;
    mask.height = h;
    const mctx = mask.getContext('2d');
    if (!mctx) return;

    mctx.fillStyle = '#000000';
    mctx.fillRect(0, 0, w, h);
    mctx.fillStyle = '#ffffff';
    drawTextRun(mctx);

    let maskData: Uint8ClampedArray;
    try {
      maskData = mctx.getImageData(0, 0, w, h).data;
    } catch {
      return;
    }

    // Path 2: True rgba-float16 ImageData — exact linear luminance blend, zero 8-bit quantization or dither speckle
    if (isFloat16 && precision.float16Canvas) {
      const f16 = tryCreateFloat16ImageData(ctx, w, h);
      if (f16) {
        const data = f16.data;
        const bgLin = pair.bgLin;
        const diffLin = pair.fgLin - bgLin;
        for (let i = 0; i < w * h; i++) {
          const idx = i * 4;
          const alpha = maskData[idx] / 255;
          const val = Math.max(0, Math.min(1, srgbUnitFromLinearGamma(bgLin + diffLin * alpha, safeGamma)));
          data[idx] = val;
          data[idx + 1] = val;
          data[idx + 2] = val;
          data[idx + 3] = 1.0;
        }
        ctx.putImageData(f16 as unknown as ImageData, 0, 0);
        return;
      }
    }

    // Path 3: Universal 8-bit fallback with native-DPR 1x1 stochastic dithering
    const out = ctx.createImageData(w, h);
    const data = out.data;
    const bgB = pair.bgByte;
    const loB = pair.loByte;
    const hiB = pair.hiByte;
    const useDither = subBitDither && pair.ditherProbLo > 0.005 && pair.ditherProbLo < 0.995;

    // Deterministic fast hash PRNG per native pixel (no flicker between renders, unique per text)
    let seed = 0x811c9dc5;
    for (let i = 0; i < text.length; i++) seed = Math.imul(seed ^ text.charCodeAt(i), 0x01000193);

    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const idx = (y * w + x) * 4;
        const alpha = maskData[idx] / 255;
        let val = bgB;

        if (alpha > 0.01) {
          if (useDither) {
            let r = seed ^ Math.imul(x + 1, 374761393) ^ Math.imul(y + 1, 668265263);
            r = Math.imul(r ^ (r >>> 13), 1274126177);
            const u = ((r ^ (r >>> 16)) >>> 0) / 4294967296;
            const target = u < pair.ditherProbLo ? loB : hiB;
            // Use stochastic edge coverage only for sub-1/255 differences so tiny high-contrast letters stay sharp
            if (Math.abs(target - bgB) <= 1 && Math.abs(loB - bgB) <= 1) {
              let r2 = seed ^ Math.imul(x + 997, 2246822519) ^ Math.imul(y + 313, 3266489917);
              r2 = Math.imul(r2 ^ (r2 >>> 15), 668265263);
              const u2 = ((r2 ^ (r2 >>> 13)) >>> 0) / 4294967296;
              val = u2 < alpha ? target : bgB;
            } else {
              val = Math.round(bgB + (target - bgB) * alpha);
            }
          } else {
            val = Math.round(bgB + (pair.fgByte - bgB) * alpha);
          }
        }

        data[idx] = val;
        data[idx + 1] = val;
        data[idx + 2] = val;
        data[idx + 3] = 255;
      }
    }

    ctx.putImageData(out, 0, 0);
  }, [text, fontSizePx, cssFamily, pair, subBitDither, useFloat16, precision.float16Canvas, safeGamma]);

  return (
    <canvas
      key={canvasKey}
      ref={canvasRef}
      className="select-none max-w-full"
      aria-label={`Contrast sensitivity optotype ${text.length === 1 ? 'letter' : 'triplet'}`}
    />
  );
};
