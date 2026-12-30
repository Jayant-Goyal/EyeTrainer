import React, { useEffect, useRef } from 'react';
import type { ChromaticConfig, Direction } from '../../types';
import { hexToLinRgb, pairAtOklabDeltaE } from '../../lib/colorScience';

interface Props {
  config: ChromaticConfig;
  text: string; // Sloan letter, digit, or Direction for Tumbling E
  fontSizePx: number;
  cssFamily: string;
}

/**
 * Renders optotypes on a colored background using OKLab ΔE perceptual stepping.
 * Optional `luminanceNoise` adds static-per-trial ±14% pixel luminance checker noise
 * so imperfect display gamma cannot leak an isoluminant target via brightness edges.
 */
export const ChromaticOptotypeCanvas: React.FC<Props> = ({
  config,
  text,
  fontSizePx,
  cssFamily,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const pair = pairAtOklabDeltaE(
    config.fgColor,
    config.bgColor,
    config.deltaE,
    config.subMode === 'isoluminant'
  );

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const safePx = Math.max(12, Math.min(280, fontSizePx));
    const cssW = Math.max(120, Math.min(640, Math.round(safePx * 2.1)));
    const cssH = Math.max(120, Math.min(440, Math.round(safePx * 2.0)));
    const w = Math.round(cssW * dpr);
    const h = Math.round(cssH * dpr);
    canvas.width = w;
    canvas.height = h;
    canvas.style.width = `${cssW}px`;
    canvas.style.height = `${cssH}px`;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    // Mask canvas (white optotype on black)
    const mask = document.createElement('canvas');
    mask.width = w;
    mask.height = h;
    const mctx = mask.getContext('2d');
    if (!mctx) return;
    mctx.fillStyle = '#000000';
    mctx.fillRect(0, 0, w, h);
    mctx.fillStyle = '#ffffff';

    if (config.optotypeSet === 'tumbling-e') {
      const side = safePx * dpr;
      const stroke = side / 5;
      const rotMap: Record<Direction, number> = {
        right: 0,
        down: Math.PI / 2,
        left: Math.PI,
        up: -Math.PI / 2,
      };
      const rot = rotMap[text as Direction] ?? 0;
      mctx.save();
      mctx.translate(w / 2, h / 2);
      mctx.rotate(rot);
      mctx.fillRect(-side / 2, -side / 2, stroke, side);
      mctx.fillRect(-side / 2, -side / 2, side, stroke);
      mctx.fillRect(-side / 2, -stroke / 2, side, stroke);
      mctx.fillRect(-side / 2, side / 2 - stroke, side, stroke);
      mctx.restore();
    } else {
      mctx.font = `800 ${(safePx * dpr * 1.25).toFixed(1)}px ${cssFamily}`;
      mctx.textAlign = 'center';
      mctx.textBaseline = 'middle';
      mctx.fillText(text, w / 2, h / 2 + safePx * 0.04 * dpr);
    }

    const maskData = mctx.getImageData(0, 0, w, h).data;
    const [br, bg, bb] = hexToLinRgb(pair.bgHex);
    const [fr, fg, fb] = hexToLinRgb(pair.fgHex);
    const toByte = (lin: number) => {
      const c = Math.max(0, Math.min(1, lin));
      const s = c <= 0.0031308 ? c * 12.92 : 1.055 * Math.pow(c, 1 / 2.4) - 0.055;
      return Math.round(Math.max(0, Math.min(255, s * 255)));
    };

    const img = ctx.createImageData(w, h);
    const out = img.data;
    const tile = Math.max(2, Math.round(3 * dpr));
    let seed = 0x811c9dc5;
    for (let i = 0; i < text.length; i++) seed = Math.imul(seed ^ text.charCodeAt(i), 0x01000193);

    for (let y = 0; y < h; y++) {
      const ty = Math.floor(y / tile);
      for (let x = 0; x < w; x++) {
        const idx = (y * w + x) * 4;
        const a = maskData[idx] / 255;
        let r = br + (fr - br) * a;
        let g = bg + (fg - bg) * a;
        let b = bb + (fb - bb) * a;

        if (config.luminanceNoise) {
          const tx = Math.floor(x / tile);
          let hval = seed ^ Math.imul(tx + 1, 374761393) ^ Math.imul(ty + 1, 668265263);
          hval = Math.imul(hval ^ (hval >>> 13), 1274126177);
          const u = (((hval ^ (hval >>> 16)) >>> 0) / 4294967296) * 2 - 1;
          const mult = 1 + u * 0.24;
          r *= mult;
          g *= mult;
          b *= mult;
        }

        out[idx] = toByte(r);
        out[idx + 1] = toByte(g);
        out[idx + 2] = toByte(b);
        out[idx + 3] = 255;
      }
    }
    ctx.putImageData(img, 0, 0);
  }, [config.luminanceNoise, config.optotypeSet, cssFamily, fontSizePx, pair.bgHex, pair.fgHex, text]);

  return (
    <canvas
      ref={canvasRef}
      className="select-none max-w-full"
      aria-label="Chromatic text-on-color optotype"
    />
  );
};
