import React, { useEffect, useRef } from 'react';

interface Props {
  sizePx: number;
  contrastPct: number; // 0..100
  cyclesPerPatch: number;
  /**
   * 0 = vertical bars (│)
   * 45 = tilted right / forward-slash (╱) in screen coordinates (y down)
   * 90 = horizontal bars (─)
   * 135 = tilted left / backslash (╲) in screen coordinates (y down)
   */
  orientationDeg: number;
}

function linearToSrgbByte(lin: number): number {
  const c = Math.max(0, Math.min(1, lin));
  const s = c <= 0.0031308 ? c * 12.92 : 1.055 * Math.pow(c, 1 / 2.4) - 0.055;
  return Math.round(Math.max(0, Math.min(255, s * 255)));
}

export const GaborPatchCanvas: React.FC<Props> = ({
  sizePx,
  contrastPct,
  cyclesPerPatch,
  orientationDeg,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const cssDim = Math.max(80, Math.min(460, Math.round(sizePx)));
    const dim = Math.round(cssDim * dpr);
    canvas.width = dim;
    canvas.height = dim;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const img = ctx.createImageData(dim, dim);
    const data = img.data;
    const half = dim / 2;
    const sigma = dim * 0.175;
    const twoSigmaSq = 2 * sigma * sigma;
    const theta = (orientationDeg * Math.PI) / 180;
    const cosT = Math.cos(theta);
    const sinT = Math.sin(theta);
    const freq = (cyclesPerPatch * Math.PI * 2) / dim;
    // Gamma-linearized luminance around mean L = 0.50 (sRGB ≈ 188) for symmetric bright/dark lobes
    const meanLin = 0.5;
    const michelson = Math.max(0.005, Math.min(1, contrastPct / 100));
    const ampLin = meanLin * michelson;

    for (let y = 0; y < dim; y++) {
      const dy = y - half;
      for (let x = 0; x < dim; x++) {
        const dx = x - half;
        const xTheta = dx * cosT + dy * sinT;
        const gaussian = Math.exp(-(dx * dx + dy * dy) / twoSigmaSq);
        const grating = Math.sin(xTheta * freq);
        const val = linearToSrgbByte(meanLin + ampLin * gaussian * grating);
        const idx = (y * dim + x) * 4;
        data[idx] = val;
        data[idx + 1] = val;
        data[idx + 2] = val;
        data[idx + 3] = 255;
      }
    }
    ctx.putImageData(img, 0, 0);
  }, [sizePx, contrastPct, cyclesPerPatch, orientationDeg]);

  // Background matches gamma-linearized L = 0.50 -> sRGB #bcbcbc
  return (
    <canvas
      ref={canvasRef}
      style={{ width: sizePx, height: sizePx, backgroundColor: '#bcbcbc' }}
      className="rounded-2xl shadow-md"
      aria-label="Gabor patch stimulus"
    />
  );
};
