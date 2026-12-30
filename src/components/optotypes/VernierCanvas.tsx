import React, { useEffect, useRef } from 'react';
import type { CalibrationData, VernierConfig } from '../../types';
import { pxPerDegree } from '../../lib/calibration';

interface Props {
  config: VernierConfig;
  calibration: CalibrationData;
  /** Signed direction: -1 = left / up, +1 = right / down */
  offsetSign: -1 | 1;
}

/**
 * Renders two anti-aliased high-contrast line segments separated by a small gap,
 * displaced perpendicularly by `offsetArcmin` arcminutes.
 * Sub-pixel box-coverage anti-aliasing moves the perceptual centroid continuously
 * even below 1 physical pixel — true hyperacuity on standard screens.
 */
export const VernierCanvas: React.FC<Props> = ({ config, calibration, offsetSign }) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const cssW = 360;
    const cssH = 360;
    const w = Math.round(cssW * dpr);
    const h = Math.round(cssH * dpr);
    canvas.width = w;
    canvas.height = h;
    canvas.style.width = `${cssW}px`;
    canvas.style.height = `${cssH}px`;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const ppd = pxPerDegree(calibration.distanceMeters, calibration.pxPerMm) * dpr;
    const pxPerArcmin = ppd / 60;

    const offsetPx = offsetSign * config.offsetArcmin * pxPerArcmin;
    const barLen = Math.min(Math.max(48 * dpr, ppd * 0.9), 125 * dpr);
    const barThick = Math.max(2 * dpr, Math.min(7 * dpr, ppd * 0.045));
    const gapPx = Math.max(1.5 * dpr, config.gapArcmin * pxPerArcmin);

    const img = ctx.createImageData(w, h);
    const data = img.data;
    const cx = w / 2;
    const cy = h / 2;
    const isVert = config.barOrientation === 'vertical';
    const halfThick = barThick / 2;
    const halfGap = gapPx / 2;

    // Exact sub-pixel horizontal/vertical analytical coverage per bar
    const rectCoverage = (
      px: number,
      py: number,
      x0: number,
      x1: number,
      y0: number,
      y1: number
    ): number => {
      const ox = Math.max(0, Math.min(px + 1, x1) - Math.max(px, x0));
      const oy = Math.max(0, Math.min(py + 1, y1) - Math.max(py, y0));
      return ox * oy;
    };

    // Reference bar fixed at center; test bar shifted by exact fractional `offsetPx`
    const b1 = isVert
      ? { x0: cx - halfThick, x1: cx + halfThick, y0: cy + halfGap, y1: cy + halfGap + barLen }
      : { x0: cx + halfGap, x1: cx + halfGap + barLen, y0: cy - halfThick, y1: cy + halfThick };

    const b2 = isVert
      ? {
          x0: cx + offsetPx - halfThick,
          x1: cx + offsetPx + halfThick,
          y0: cy - halfGap - barLen,
          y1: cy - halfGap,
        }
      : {
          x0: cx - halfGap - barLen,
          x1: cx - halfGap,
          y0: cy + offsetPx - halfThick,
          y1: cy + offsetPx + halfThick,
        };

    // Gamma-aware alpha blend (sRGB linear coverage so centroid doesn't shift on sub-pixel edges!)
    const invGamma = 1 / (calibration.gamma ?? 2.2);

    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const cov = Math.min(
          1,
          rectCoverage(x, y, b1.x0, b1.x1, b1.y0, b1.y1) +
            rectCoverage(x, y, b2.x0, b2.x1, b2.y0, b2.y1)
        );
        const lin = 1 - cov;
        const val = cov <= 0 ? 255 : cov >= 1 ? 0 : Math.round(Math.pow(lin, invGamma) * 255);
        const idx = (y * w + x) * 4;
        data[idx] = val;
        data[idx + 1] = val;
        data[idx + 2] = val;
        data[idx + 3] = 255;
      }
    }

    ctx.putImageData(img, 0, 0);
  }, [config, calibration, offsetSign]);

  return (
    <canvas
      ref={canvasRef}
      className="select-none max-w-full"
      aria-label="Vernier hyperacuity offset stimulus"
    />
  );
};
