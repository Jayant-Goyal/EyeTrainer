import React, { useEffect, useRef } from 'react';
import type { IshiharaPlate } from '../../lib/catalog';

interface Props {
  plate: IshiharaPlate;
  sizePx?: number;
}

// Deterministic seeded PRNG so plates look stable per plate ID
function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function varyColor(hex: string, rng: () => number): string {
  const num = parseInt(hex.replace('#', ''), 16);
  // Wide luminance scaling (±22%) + subtle hue jitter so brightness cues cannot reveal the digit
  const scale = 0.78 + rng() * 0.44;
  const r = Math.min(255, Math.max(0, Math.round(((num >> 16) & 255) * scale + (rng() - 0.5) * 14)));
  const g = Math.min(255, Math.max(0, Math.round(((num >> 8) & 255) * scale + (rng() - 0.5) * 14)));
  const b = Math.min(255, Math.max(0, Math.round((num & 255) * scale + (rng() - 0.5) * 14)));
  return `rgb(${r},${g},${b})`;
}

export const IshiharaPlateCanvas: React.FC<Props> = ({ plate, sizePx = 380 }) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const dim = sizePx;
    canvas.width = dim * dpr;
    canvas.height = dim * dpr;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.scale(dpr, dpr);
    ctx.clearRect(0, 0, dim, dim);

    // Offscreen mask canvas for number shape
    const mask = document.createElement('canvas');
    mask.width = dim;
    mask.height = dim;
    const mctx = mask.getContext('2d');
    if (!mctx) return;

    mctx.fillStyle = '#000000';
    mctx.fillRect(0, 0, dim, dim);
    mctx.fillStyle = '#ffffff';
    mctx.textAlign = 'center';
    mctx.textBaseline = 'middle';
    const fontScale = plate.number.length >= 3 ? 0.36 : plate.number.length === 2 ? 0.52 : 0.62;
    mctx.font = `800 ${Math.round(dim * fontScale)}px "Inter", "Arial Rounded MT Bold", sans-serif`;
    mctx.fillText(plate.number, dim / 2, dim / 2 + dim * 0.02);

    let maskData: Uint8ClampedArray;
    try {
      maskData = mctx.getImageData(0, 0, dim, dim).data;
    } catch {
      return;
    }
    const isInsideGlyph = (x: number, y: number): boolean => {
      const ix = Math.floor(x);
      const iy = Math.floor(y);
      if (ix < 0 || ix >= dim || iy < 0 || iy >= dim) return false;
      return maskData[(iy * dim + ix) * 4] > 120;
    };

    const rng = mulberry32(plate.id * 9973 + 1337);
    const cx = dim / 2;
    const cy = dim / 2;
    const maxRadius = dim * 0.48;

    interface Dot {
      x: number;
      y: number;
      r: number;
      fg: boolean;
    }

    const dots: Dot[] = [];
    const radii = [dim * 0.032, dim * 0.026, dim * 0.021, dim * 0.017, dim * 0.013];

    // Circle packing passes from larger to smaller dots
    for (let pass = 0; pass < radii.length; pass++) {
      const targetAttempts = 550 + pass * 420;
      const baseR = radii[pass];
      for (let i = 0; i < targetAttempts; i++) {
        const angle = rng() * Math.PI * 2;
        const dist = Math.sqrt(rng()) * (maxRadius - baseR);
        const x = cx + Math.cos(angle) * dist;
        const y = cy + Math.sin(angle) * dist;
        const r = baseR * (0.85 + rng() * 0.3);

        // Ensure dot stays cleanly inside outer disc
        if (Math.hypot(x - cx, y - cy) + r > maxRadius) continue;

        let overlaps = false;
        const pad = dim * 0.004;
        for (let j = 0; j < dots.length; j++) {
          const d = dots[j];
          const minD = d.r + r + pad;
          const dx = d.x - x;
          const dy = d.y - y;
          if (dx * dx + dy * dy < minD * minD) {
            overlaps = true;
            break;
          }
        }
        if (overlaps) continue;

        // Majority check inside dot footprint for crisp edges
        let insideCount = 0;
        const samples = [
          [0, 0],
          [r * 0.55, 0],
          [-r * 0.55, 0],
          [0, r * 0.55],
          [0, -r * 0.55],
        ];
        for (const [ox, oy] of samples) {
          if (isInsideGlyph(x + ox, y + oy)) insideCount++;
        }
        const fg = insideCount >= 3;
        dots.push({ x, y, r, fg });
      }
    }

    // Soft cream backdrop behind disc
    ctx.beginPath();
    ctx.arc(cx, cy, maxRadius + 3, 0, Math.PI * 2);
    ctx.fillStyle = '#f8fafc';
    ctx.fill();

    // Render dots
    for (const d of dots) {
      const palette = d.fg ? plate.fgPalette : plate.bgPalette;
      const baseHex = palette[Math.floor(rng() * palette.length)];
      ctx.beginPath();
      ctx.arc(d.x, d.y, d.r, 0, Math.PI * 2);
      ctx.fillStyle = varyColor(baseHex, rng);
      ctx.fill();
    }
  }, [plate, sizePx]);

  return (
    <canvas
      ref={canvasRef}
      style={{ width: sizePx, height: sizePx }}
      className="rounded-full shadow-inner bg-white"
      aria-label={`Color vision plate ${plate.id}`}
    />
  );
};
