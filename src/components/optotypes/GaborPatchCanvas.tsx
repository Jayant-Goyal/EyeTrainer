import React, { useEffect, useRef } from 'react';
import {
  linearToSrgbUnit,
  requestPrecision2DContext,
  srgbByteToLinear,
  tryCreateFloat16ImageData,
  useDisplayPrecision,
} from '../../lib/displayPrecision';

interface Props {
  sizePx: number;
  contrastPct: number; // 0.1..100
  cyclesPerPatch: number;
  /**
   * 0 = vertical bars (│)
   * 45 = tilted right / forward-slash (╱) in screen coordinates (y down)
   * 90 = horizontal bars (─)
   * 135 = tilted left / backslash (╲) in screen coordinates (y down)
   */
  orientationDeg: number;
  subBitDither?: boolean;
  highPrecision?: boolean;
  gamma?: number;
}

const linearFromByte = (byte: number, gamma: number) =>
  Math.abs(gamma - 2.2) > 0.02 ? Math.pow(byte / 255, gamma) : srgbByteToLinear(byte);

const srgbUnitFromLinear = (lin: number, gamma: number) =>
  Math.abs(gamma - 2.2) > 0.02 ? Math.pow(Math.max(0, lin), 1 / gamma) : linearToSrgbUnit(lin);

export const GaborPatchCanvas: React.FC<Props> = ({
  sizePx,
  contrastPct,
  cyclesPerPatch,
  orientationDeg,
  subBitDither = true,
  highPrecision = true,
  gamma = 2.2,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const precision = useDisplayPrecision();
  const useFloat16 = highPrecision && precision.float16Canvas;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const cssDim = Math.max(16, Math.min(460, Math.round(sizePx)));
    const dim = Math.round(cssDim * dpr);
    canvas.width = dim;
    canvas.height = dim;
    const { ctx, isFloat16 } = requestPrecision2DContext(canvas, useFloat16);
    if (!ctx) return;

    const half = dim / 2;
    const sigma = dim * 0.175;
    const twoSigmaSq = 2 * sigma * sigma;
    const theta = (orientationDeg * Math.PI) / 180;
    const cosT = Math.cos(theta);
    const sinT = Math.sin(theta);
    const freq = (cyclesPerPatch * Math.PI * 2) / dim;
    const safeGamma = Math.max(1.4, Math.min(3.0, Number.isFinite(gamma) ? gamma : 2.2));
    const meanLin = linearFromByte(188, safeGamma);
    const michelson = Math.max(0.0005, Math.min(1, contrastPct / 100));
    const ampLin = Math.min(meanLin, 1 - meanLin) * michelson;

    // Path 1: True rgba-float16 ImageData — smooth >8-bit gradient with zero dither noise
    if (isFloat16) {
      const f16 = tryCreateFloat16ImageData(ctx, dim, dim);
      if (f16) {
        const data = f16.data;
        for (let y = 0; y < dim; y++) {
          const dy = y - half;
          for (let x = 0; x < dim; x++) {
            const dx = x - half;
            const xTheta = dx * cosT + dy * sinT;
            const gaussian = Math.exp(-(dx * dx + dy * dy) / twoSigmaSq);
            const grating = Math.sin(xTheta * freq);
            const val = Math.max(0, Math.min(1, srgbUnitFromLinear(meanLin + ampLin * gaussian * grating, safeGamma)));
            const idx = (y * dim + x) * 4;
            data[idx] = val;
            data[idx + 1] = val;
            data[idx + 2] = val;
            data[idx + 3] = 1.0;
          }
        }
        ctx.putImageData(f16 as unknown as ImageData, 0, 0);
        return;
      }
    }

    // Path 2: Universal 8-bit fallback with optional 1x1 stochastic dithering
    const img = ctx.createImageData(dim, dim);
    const data = img.data;
    const seed = (Math.round(orientationDeg) * 7919 + Math.round(contrastPct * 100)) >>> 0;

    for (let y = 0; y < dim; y++) {
      const dy = y - half;
      for (let x = 0; x < dim; x++) {
        const dx = x - half;
        const xTheta = dx * cosT + dy * sinT;
        const gaussian = Math.exp(-(dx * dx + dy * dy) / twoSigmaSq);
        const grating = Math.sin(xTheta * freq);
        const fByte = Math.max(0, Math.min(255, srgbUnitFromLinear(meanLin + ampLin * gaussian * grating, safeGamma) * 255));
        let val: number;
        if (subBitDither) {
          const lo = Math.floor(fByte);
          const frac = fByte - lo;
          let r = seed ^ Math.imul(x + 1, 374761393) ^ Math.imul(y + 1, 668265263);
          r = Math.imul(r ^ (r >>> 13), 1274126177);
          const u = ((r ^ (r >>> 16)) >>> 0) / 4294967296;
          val = u < frac ? Math.min(255, lo + 1) : lo;
        } else {
          val = Math.round(fByte);
        }
        const idx = (y * dim + x) * 4;
        data[idx] = val;
        data[idx + 1] = val;
        data[idx + 2] = val;
        data[idx + 3] = 255;
      }
    }
    ctx.putImageData(img, 0, 0);
  }, [sizePx, contrastPct, cyclesPerPatch, orientationDeg, subBitDither, useFloat16, gamma]);

  // Background matches #bcbcbc (188/255) identically in both float16 and 8-bit modes
  const cssDim = Math.max(16, Math.min(460, Math.round(sizePx)));
  return (
    <canvas
      key={useFloat16 ? 'f16' : 'u8'}
      ref={canvasRef}
      style={{ width: cssDim, height: cssDim, backgroundColor: '#bcbcbc' }}
      className="border border-black/30"
      aria-label="Gabor patch stimulus"
    />
  );
};
