import React, { useEffect, useRef } from 'react';

interface Props {
  sizePx: number;
  contrastPct: number; // 0..100
  cyclesPerPatch: number; // e.g. 6..18
  orientationDeg: number; // 0 = vertical bars, 45 = tilted right, 90 = horizontal, 135 = tilted left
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
    const dim = Math.max(80, Math.min(460, Math.round(sizePx)));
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
    const amplitude = (Math.max(0.5, Math.min(100, contrastPct)) / 100) * 127;

    for (let y = 0; y < dim; y++) {
      const dy = y - half;
      for (let x = 0; x < dim; x++) {
        const dx = x - half;
        const xTheta = dx * cosT + dy * sinT;
        const gaussian = Math.exp(-(dx * dx + dy * dy) / twoSigmaSq);
        const grating = Math.sin(xTheta * freq);
        const val = Math.max(0, Math.min(255, Math.round(128 + amplitude * gaussian * grating)));
        const idx = (y * dim + x) * 4;
        data[idx] = val;
        data[idx + 1] = val;
        data[idx + 2] = val;
        data[idx + 3] = 255;
      }
    }
    ctx.putImageData(img, 0, 0);
  }, [sizePx, contrastPct, cyclesPerPatch, orientationDeg]);

  return (
    <canvas
      ref={canvasRef}
      style={{ width: sizePx, height: sizePx, backgroundColor: '#808080' }}
      className="rounded-2xl shadow-md"
      aria-label="Gabor patch stimulus"
    />
  );
};
