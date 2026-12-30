import React, { useEffect, useRef } from 'react';
import type { ContrastPairResult } from '../../lib/calibration';

interface Props {
  text: string;
  fontSizePx: number;
  cssFamily: string;
  pair: ContrastPairResult;
  subBitDither: boolean;
}

/**
 * Renders optotypes on a native-DPR canvas so that contrasts below the 8-bit
 * integer 1/255 step can be accurately rendered via fine 1x1 stochastic
 * luminance dithering between the two bracketing neutral gray levels.
 */
export const DitheredContrastCanvas: React.FC<Props> = ({
  text,
  fontSizePx,
  cssFamily,
  pair,
  subBitDither,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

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

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    // Mask canvas with white text on black
    const mask = document.createElement('canvas');
    mask.width = w;
    mask.height = h;
    const mctx = mask.getContext('2d');
    if (!mctx) return;

    mctx.fillStyle = '#000000';
    mctx.fillRect(0, 0, w, h);
    mctx.fillStyle = '#ffffff';
    mctx.textAlign = 'center';
    mctx.textBaseline = 'middle';
    const canvasFontPx = Math.max(1, safeFontPx * dpr);
    mctx.font = `700 ${canvasFontPx.toFixed(2)}px ${cssFamily}`;
    const letterGap = safeFontPx * 0.18 * dpr;
    if (text.length === 1) {
      mctx.fillText(text, w / 2, h / 2 + safeFontPx * 0.03 * dpr);
    } else {
      const totalSpan = text.split('').reduce((acc, ch) => acc + mctx.measureText(ch).width, 0) + letterGap * (text.length - 1);
      let curX = (w - totalSpan) / 2;
      for (const ch of text) {
        const cw = mctx.measureText(ch).width;
        mctx.fillText(ch, curX + cw / 2, h / 2 + safeFontPx * 0.03 * dpr);
        curX += cw + letterGap;
      }
    }

    let maskData: Uint8ClampedArray;
    try {
      maskData = mctx.getImageData(0, 0, w, h).data;
    } catch {
      return;
    }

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
  }, [text, fontSizePx, cssFamily, pair, subBitDither]);

  return (
    <canvas
      ref={canvasRef}
      className="select-none max-w-full"
      aria-label={`Contrast sensitivity optotype ${text.length === 1 ? 'letter' : 'triplet'}`}
    />
  );
};
