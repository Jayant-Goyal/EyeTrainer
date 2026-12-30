import React, { useEffect, useRef } from 'react';
import type { IshiharaPlate } from '../../lib/catalog';

interface Props {
  plate: IshiharaPlate;
  sizePx?: number;
  density?: 'standard' | 'high' | 'ultra';
  seedOffset?: number;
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

export const IshiharaPlateCanvas: React.FC<Props> = ({
  plate,
  sizePx = 380,
  density = 'high',
  seedOffset = 0,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const dim = Math.max(120, Math.round(sizePx));
    canvas.width = Math.round(dim * dpr);
    canvas.height = Math.round(dim * dpr);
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
    const fontScale = plate.number.length >= 3 ? 0.40 : plate.number.length === 2 ? 0.56 : 0.66;
    mctx.font = `900 ${Math.round(dim * fontScale)}px "Inter", "Arial Rounded MT Bold", Arial, sans-serif`;
    mctx.fillText(plate.number, dim / 2, dim / 2 + dim * 0.025);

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

    const rng = mulberry32((plate.id + seedOffset * 31) * 9973 + 1337);
    const cx = dim / 2;
    const cy = dim / 2;
    const maxRadius = dim * 0.485;

    interface Dot {
      x: number;
      y: number;
      r: number;
      fg: boolean;
    }

    // Spatial hash grid keeps dense dot packing fast (~15–30 ms) on phones
    const preset =
      density === 'standard'
        ? {
            maxR: dim * 0.0225,
            pad: dim * 0.0022,
            passes: [
              { baseR: dim * 0.0195, attempts: 2400 },
              { baseR: dim * 0.0160, attempts: 3200 },
              { baseR: dim * 0.0130, attempts: 4200 },
              { baseR: dim * 0.0102, attempts: 5200 },
              { baseR: dim * 0.0082, attempts: 6000 },
            ],
          }
        : density === 'ultra'
          ? {
              maxR: dim * 0.0138,
              pad: dim * 0.0008,
              passes: [
                { baseR: dim * 0.0120, attempts: 7000 },
                { baseR: dim * 0.0100, attempts: 9000 },
                { baseR: dim * 0.0084, attempts: 11500 },
                { baseR: dim * 0.0070, attempts: 14000 },
                { baseR: dim * 0.0058, attempts: 17000 },
                { baseR: dim * 0.0047, attempts: 20000 },
                { baseR: dim * 0.0039, attempts: 24000 },
              ],
            }
          : {
              maxR: dim * 0.0165,
              pad: dim * 0.0011,
              passes: [
                { baseR: dim * 0.0145, attempts: 5000 },
                { baseR: dim * 0.0122, attempts: 6500 },
                { baseR: dim * 0.0102, attempts: 8000 },
                { baseR: dim * 0.0086, attempts: 10000 },
                { baseR: dim * 0.0072, attempts: 12000 },
                { baseR: dim * 0.0058, attempts: 15000 },
                { baseR: dim * 0.0048, attempts: 18000 },
              ],
            };
    const maxR = preset.maxR;
    const pad = preset.pad;
    const cellSize = maxR * 2 + pad;
    const gridW = Math.ceil(dim / cellSize) + 1;
    const grid: number[][] = Array.from({ length: gridW * gridW }, () => []);
    const dots: Dot[] = [];

    const hasOverlap = (x: number, y: number, r: number): boolean => {
      const gx = Math.floor(x / cellSize);
      const gy = Math.floor(y / cellSize);
      for (let oy = -1; oy <= 1; oy++) {
        const ny = gy + oy;
        if (ny < 0 || ny >= gridW) continue;
        for (let ox = -1; ox <= 1; ox++) {
          const nx = gx + ox;
          if (nx < 0 || nx >= gridW) continue;
          const bucket = grid[ny * gridW + nx];
          for (let k = 0; k < bucket.length; k++) {
            const d = dots[bucket[k]];
            const minD = d.r + r + pad;
            const dx = d.x - x;
            const dy = d.y - y;
            if (dx * dx + dy * dy < minD * minD) return true;
          }
        }
      }
      return false;
    };

    const passes = preset.passes;

    const sampleOffsets = [
      [0, 0],
      [0.55, 0],
      [-0.55, 0],
      [0, 0.55],
      [0, -0.55],
      [0.39, 0.39],
      [-0.39, 0.39],
      [0.39, -0.39],
      [-0.39, -0.39],
    ];

    for (const pass of passes) {
      for (let i = 0; i < pass.attempts; i++) {
        const angle = rng() * Math.PI * 2;
        const r = pass.baseR * (0.88 + rng() * 0.24);
        const dist = Math.sqrt(rng()) * (maxRadius - r);
        const x = cx + Math.cos(angle) * dist;
        const y = cy + Math.sin(angle) * dist;

        if (hasOverlap(x, y, r)) continue;

        let insideCount = 0;
        for (let s = 0; s < sampleOffsets.length; s++) {
          if (isInsideGlyph(x + sampleOffsets[s][0] * r, y + sampleOffsets[s][1] * r)) {
            insideCount++;
          }
        }
        const fg = insideCount >= 5;
        const idx = dots.length;
        dots.push({ x, y, r, fg });
        const gx = Math.floor(x / cellSize);
        const gy = Math.floor(y / cellSize);
        if (gx >= 0 && gx < gridW && gy >= 0 && gy < gridW) {
          grid[gy * gridW + gx].push(idx);
        }
      }
    }

    // Soft neutral backing behind the disc
    ctx.beginPath();
    ctx.arc(cx, cy, maxRadius + 3, 0, Math.PI * 2);
    ctx.fillStyle = '#f5f5f5';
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
  }, [plate, sizePx, density, seedOffset]);

  return (
    <canvas
      ref={canvasRef}
      style={{ width: sizePx, height: sizePx }}
      className="rounded-full shadow-inner bg-white"
      aria-label={`Color vision plate ${plate.id}`}
    />
  );
};
