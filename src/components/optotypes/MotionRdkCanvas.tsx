import React, { useEffect, useRef } from 'react';
import type { CalibrationData, Direction, MotionRdkConfig } from '../../types';
import { pxPerDegree } from '../../lib/calibration';

interface Props {
  config: MotionRdkConfig;
  calibration: CalibrationData;
  direction: Direction;
  visible?: boolean;
  isRunning?: boolean;
}

interface Dot {
  x: number;
  y: number;
  vx: number;
  vy: number;
  signal: boolean;
  life: number;
}

const DIR_VEC: Record<Direction, [number, number]> = {
  right: [1, 0],
  left: [-1, 0],
  down: [0, 1],
  up: [0, -1],
};

/**
 * Random-Dot Kinematogram (RDK): circular aperture of white dots on pure black.
 * `coherencePct`% move steadily in `direction`; remaining dots execute random walks
 * with finite lifetime so static tracking cues cannot reveal the answer.
 */
export const MotionRdkCanvas: React.FC<Props> = ({
  config,
  calibration,
  direction,
  visible = true,
  isRunning = true,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !visible) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const cssDim = 340;
    const dim = Math.round(cssDim * dpr);
    canvas.width = dim;
    canvas.height = dim;
    canvas.style.width = `${cssDim}px`;
    canvas.style.height = `${cssDim}px`;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const r = dim * 0.46;
    const cx = dim / 2;
    const cy = dim / 2;
    const ppd = pxPerDegree(calibration.distanceMeters, calibration.pxPerMm) * dpr;
    const speedPxSec = Math.max(24 * dpr, Math.min(480 * dpr, config.speedDegSec * ppd));
    const [dxSig, dySig] = DIR_VEC[direction];
    const sigCount = Math.round((config.coherencePct / 100) * config.dotCount);

    const randInDisc = (): [number, number] => {
      const a = Math.random() * Math.PI * 2;
      const rad = Math.sqrt(Math.random()) * r;
      return [cx + Math.cos(a) * rad, cy + Math.sin(a) * rad];
    };

    const dots: Dot[] = Array.from({ length: config.dotCount }, (_, i) => {
      const [x, y] = randInDisc();
      const isSignal = i < sigCount;
      const randAng = Math.random() * Math.PI * 2;
      return {
        x,
        y,
        vx: isSignal ? dxSig * speedPxSec : Math.cos(randAng) * speedPxSec,
        vy: isSignal ? dySig * speedPxSec : Math.sin(randAng) * speedPxSec,
        signal: isSignal,
        life: Math.random() * 0.65,
      };
    });

    const dotSize = Math.max(2 * dpr, 3 * dpr);
    let raf = 0;
    let lastNow = performance.now();

    const frame = (now: number) => {
      const dt = Math.min(0.05, Math.max(0.001, (now - lastNow) / 1000));
      lastNow = now;

      ctx.fillStyle = '#000000';
      ctx.fillRect(0, 0, dim, dim);

      ctx.save();
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.clip();

      ctx.fillStyle = '#ffffff';
      for (const d of dots) {
        if (isRunning) {
          d.x += d.vx * dt;
          d.y += d.vy * dt;
          d.life -= dt;
          if (d.life <= 0 || Math.hypot(d.x - cx, d.y - cy) > r) {
            const [nx, ny] = randInDisc();
            d.x = nx;
            d.y = ny;
            d.life = 0.25 + Math.random() * 0.45;
            if (!d.signal) {
              const a = Math.random() * Math.PI * 2;
              d.vx = Math.cos(a) * speedPxSec;
              d.vy = Math.sin(a) * speedPxSec;
            }
          }
        }
        ctx.fillRect(d.x - dotSize / 2, d.y - dotSize / 2, dotSize, dotSize);
      }
      ctx.restore();

      // Thin crisp aperture ring
      ctx.strokeStyle = '#737373';
      ctx.lineWidth = Math.max(1, dpr);
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.stroke();

      // Tiny center fixation dot
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(cx, cy, 2.5 * dpr, 0, Math.PI * 2);
      ctx.fill();

      raf = requestAnimationFrame(frame);
    };

    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
  }, [config.coherencePct, config.dotCount, config.speedDegSec, calibration.distanceMeters, calibration.pxPerMm, direction, visible, isRunning]);

  return (
    <div className="flex flex-col items-center justify-center w-full h-full bg-black text-white relative px-4 py-10 pb-20">
      {visible ? (
        <canvas ref={canvasRef} className="select-none max-w-full" aria-label="Random dot motion coherence stimulus" />
      ) : (
        <div className="w-2.5 h-2.5 bg-white/50" />
      )}
      <div className="absolute bottom-4 left-1/2 -translate-x-1/2 flex flex-wrap items-center justify-center gap-3 px-4 py-1.5 bg-black border border-neutral-600 text-xs font-mono">
        <span>COHERENCE <strong>{config.coherencePct.toFixed(1)}%</strong></span>
        <span>/</span>
        <span>{config.speedDegSec.toFixed(1)} DEG/S</span>
        <span>/</span>
        <span>{config.dotCount} DOTS</span>
        {config.exposureMs > 0 && <span>/ {config.exposureMs}MS</span>}
      </div>
    </div>
  );
};
