import React, { useEffect, useRef, useState } from 'react';
import {
  AccommodativeConfig,
  BreakCoachConfig,
  CalibrationData,
  CrowdingConfig,
  Direction,
  FlashMemoryConfig,
  GaborConfig,
  PeripheralConfig,
  SaccadesConfig,
} from '../../types';
import { optotypeHeightPx, pxPerDegree } from '../../lib/calibration';
import { FONT_PRESETS } from '../../lib/catalog';
import { GaborPatchCanvas } from '../optotypes/GaborPatchCanvas';
import { LetterOptotype } from '../optotypes/OptotypeGlyph';

const ARROW_ROTATION: Record<Direction, number> = {
  right: 0,
  down: 90,
  left: 180,
  up: 270,
};

export const SaccadesDisplayView: React.FC<{
  config: SaccadesConfig;
  targetPos: { xPct: number; yPct: number };
  direction: Direction;
  isRunning: boolean;
}> = ({ config, targetPos, direction, isRunning }) => {
  const [pursuitPos, setPursuitPos] = useState({ x: 50, y: 50 });
  const elapsedRef = useRef(0);

  useEffect(() => {
    if (config.subMode !== 'pursuit' || !isRunning) return;
    let raf = 0;
    let lastNow = performance.now();
    const speed = 0.25 + config.speedLevel * 0.17;

    const tick = (now: number) => {
      const dt = Math.min(0.1, (now - lastNow) / 1000);
      lastNow = now;
      elapsedRef.current += dt * speed;
      const t = elapsedRef.current;
      let x = 50;
      let y = 50;
      if (config.pattern === 'horizontal') {
        x = 50 + Math.sin(t) * 38;
        y = 50;
      } else if (config.pattern === 'vertical') {
        x = 50;
        y = 50 + Math.sin(t) * 34;
      } else if (config.pattern === 'circle') {
        x = 50 + Math.cos(t) * 30;
        y = 50 + Math.sin(t) * 30;
      } else if (config.pattern === 'random') {
        // Multi-frequency Lissajous weave for unpredictable tracking
        x = 50 + Math.sin(t * 1.13) * 36 * Math.cos(t * 0.37);
        y = 50 + Math.sin(t * 1.71) * 32;
      } else {
        // figure8 (Lissajous 1:2)
        x = 50 + Math.sin(t) * 38;
        y = 50 + Math.sin(t * 2) * 24;
      }
      setPursuitPos({ x, y });
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [config.subMode, config.pattern, config.speedLevel, isRunning]);

  const pos = config.subMode === 'pursuit' ? pursuitPos : { x: targetPos.xPct, y: targetPos.yPct };

  return (
    <div className="relative w-full h-full bg-slate-950 overflow-hidden select-none">
      {/* subtle crosshair guides */}
      <div className="absolute inset-0 pointer-events-none opacity-15">
        <div className="absolute left-1/2 top-0 bottom-0 w-px bg-slate-400" />
        <div className="absolute top-1/2 left-0 right-0 h-px bg-slate-400" />
      </div>

      {/* Moving / flashing target */}
      <div
        className="absolute -translate-x-1/2 -translate-y-1/2 transition-all duration-100 ease-out"
        style={{ left: `${pos.x}%`, top: `${pos.y}%` }}
      >
        {config.subMode === 'pursuit' ? (
          <div className="w-12 h-12 rounded-full bg-emerald-500/25 border-2 border-emerald-400 flex items-center justify-center shadow-[0_0_24px_rgba(52,211,153,0.55)]">
            <div className="w-4 h-4 rounded-full bg-white" />
          </div>
        ) : (
          <div className="w-16 h-16 rounded-2xl bg-emerald-500 text-slate-950 shadow-[0_0_28px_rgba(16,185,129,0.65)] flex items-center justify-center">
            {config.showDirectionCheck ? (
              <svg
                width="34"
                height="34"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="3.2"
                strokeLinecap="round"
                strokeLinejoin="round"
                style={{ transform: `rotate(${ARROW_ROTATION[direction]}deg)` }}
              >
                <path d="M5 12h14" />
                <path d="m12 5 7 7-7 7" />
              </svg>
            ) : (
              <div className="w-4 h-4 rounded-full bg-slate-950" />
            )}
          </div>
        )}
      </div>

      <div className="absolute bottom-4 left-1/2 -translate-x-1/2 px-4 py-1.5 rounded-full bg-slate-900/90 border border-slate-700 text-xs text-slate-300">
        {config.subMode === 'pursuit'
          ? `Smooth Pursuit · ${config.pattern} · Speed ${config.speedLevel}/10`
          : 'Saccade Check · Follow the jump & press/swipe the arrow direction on your remote'}
      </div>
    </div>
  );
};

export const AccommodativeDisplayView: React.FC<{
  config: AccommodativeConfig;
  calibration: CalibrationData;
  phase: 'display' | 'remote' | 'wait';
  currentChar: string;
  rep: number;
}> = ({ config, calibration, phase, currentChar, rep }) => {
  const heightPx = Math.max(28, Math.min(180, optotypeHeightPx(config.logMAR, calibration.distanceMeters, calibration.pxPerMm)));

  return (
    <div
      className={`flex flex-col items-center justify-center w-full h-full px-6 py-10 transition-colors duration-200 ${
        phase === 'display' ? 'bg-white text-slate-900' : 'bg-slate-900 text-slate-400'
      }`}
    >
      <div className="text-xs font-bold uppercase tracking-widest mb-6">
        {phase === 'display' ? (
          <span className="px-3 py-1 rounded-full bg-emerald-100 text-emerald-800">
            LOOK HERE (FAR DISPLAY) · Rep {rep}/{config.totalReps}
          </span>
        ) : (
          <span className="px-3 py-1 rounded-full bg-indigo-500/20 text-indigo-300 border border-indigo-400/30">
            LOOK AT YOUR REMOTE PHONE (NEAR) · Rep {rep}/{config.totalReps}
          </span>
        )}
      </div>

      {phase === 'display' ? (
        <LetterOptotype char={currentChar} sizePx={heightPx} color="#0f172a" />
      ) : (
        <div className="flex flex-col items-center gap-3 text-center">
          <div className="w-20 h-20 rounded-full border-4 border-dashed border-indigo-400/50 animate-pulse flex items-center justify-center">
            <span className="text-3xl font-bold text-indigo-300">↓</span>
          </div>
          <p className="text-lg font-semibold text-slate-200">Read the letter on your phone</p>
          <p className="text-xs text-slate-400">Hold steady until it snaps back here</p>
        </div>
      )}
    </div>
  );
};

export const PeripheralDisplayView: React.FC<{
  config: PeripheralConfig;
  flashVisible: boolean;
  flashPos: { xPct: number; yPct: number };
  flashContent: string;
}> = ({ config, flashVisible, flashPos, flashContent }) => {
  return (
    <div className="relative w-full h-full bg-slate-950 text-white overflow-hidden select-none">
      {/* Subtle eccentricity reference rings */}
      <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
        <div
          className="rounded-full border border-slate-800/80"
          style={{ width: `${config.eccentricityPct * 2}%`, aspectRatio: '1 / 1', maxWidth: '88vh', maxHeight: '88vh' }}
        />
      </div>

      {/* Central fixation cross */}
      <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 pointer-events-none">
        <div className="relative w-8 h-8 flex items-center justify-center">
          <div className="absolute w-8 h-1 bg-emerald-400 rounded-full" />
          <div className="absolute h-8 w-1 bg-emerald-400 rounded-full" />
          <div className="w-2 h-2 rounded-full bg-white" />
        </div>
      </div>

      {/* Peripheral stimulus */}
      {flashVisible && (
        <div
          className="absolute -translate-x-1/2 -translate-y-1/2 w-16 h-16 rounded-2xl bg-amber-400 text-slate-950 flex items-center justify-center font-extrabold text-3xl shadow-[0_0_32px_rgba(251,191,36,0.7)]"
          style={{ left: `${flashPos.xPct}%`, top: `${flashPos.yPct}%` }}
        >
          {config.symbolType === 'direction' ? (
            <svg
              width="34"
              height="34"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="3.2"
              strokeLinecap="round"
              strokeLinejoin="round"
              style={{ transform: `rotate(${ARROW_ROTATION[flashContent as Direction] ?? 0}deg)` }}
            >
              <path d="M5 12h14" />
              <path d="m12 5 7 7-7 7" />
            </svg>
          ) : (
            flashContent
          )}
        </div>
      )}

      <div className="absolute bottom-4 left-1/2 -translate-x-1/2 px-4 py-1.5 rounded-full bg-slate-900/90 border border-slate-700 text-xs text-slate-300">
        Keep eyes locked on the green + cross · Exposure {config.exposureMs} ms
      </div>
    </div>
  );
};

export const GaborDisplayView: React.FC<{
  config: GaborConfig;
  calibration: CalibrationData;
  visible?: boolean;
}> = ({ config, calibration, visible = true }) => {
  const ppd = pxPerDegree(calibration.distanceMeters, calibration.pxPerMm);
  const sizePx = Math.max(180, Math.min(380, ppd * config.sizeDeg));
  // Exact spatial cycles across patch diameter (cpd * degrees)
  const cyclesPerPatch = Math.max(2, Math.min(48, config.spatialFreqCpd * config.sizeDeg));

  return (
    <div
      className="flex flex-col items-center justify-center w-full h-full px-6 py-10 relative"
      style={{ backgroundColor: '#bcbcbc' }}
    >
      {visible ? (
        <GaborPatchCanvas
          sizePx={sizePx}
          contrastPct={config.contrastPct}
          cyclesPerPatch={cyclesPerPatch}
          orientationDeg={config.orientationDeg}
          subBitDither={config.subBitDither}
        />
      ) : (
        <div className="w-2.5 h-2.5 rounded-full bg-slate-600" />
      )}
      <div className="absolute bottom-4 left-1/2 -translate-x-1/2 flex flex-wrap items-center justify-center gap-3 px-4 py-1.5 rounded-full bg-slate-900/80 text-white text-xs font-mono">
        <span>Contrast <strong>{config.contrastPct.toFixed(2)}%</strong></span>
        <span>·</span>
        <span>{config.spatialFreqCpd.toFixed(1)} cpd</span>
        {config.subBitDither && config.contrastPct < 1.5 && <span>· Sub-bit dither</span>}
        {config.flashMs > 0 && <span>· {config.flashMs}ms</span>}
      </div>
    </div>
  );
};

export const CrowdingDisplayView: React.FC<{
  config: CrowdingConfig;
  calibration: CalibrationData;
  visible: boolean;
  displayText: string;
}> = ({ config, calibration, visible, displayText }) => {
  const heightPx = Math.max(24, Math.min(110, optotypeHeightPx(config.logMAR, calibration.distanceMeters, calibration.pxPerMm)));
  const chars = displayText.split('');

  return (
    <div className="flex flex-col items-center justify-center w-full h-full bg-white text-slate-900 px-6 py-10 relative">
      {visible ? (
        config.mode === 'flanked' && chars.length >= 3 ? (
          <div
            className="flex items-center justify-center"
            style={{ gap: `${Math.round(heightPx * (config.flankerSpacing - 0.65))}px` }}
          >
            <LetterOptotype char={chars[0]} sizePx={heightPx} color="#64748b" />
            <LetterOptotype char={chars[1]} sizePx={heightPx} color="#0f172a" />
            <LetterOptotype char={chars[2]} sizePx={heightPx} color="#64748b" />
          </div>
        ) : (
          <div className="font-optotype tracking-[0.18em] text-slate-900" style={{ fontSize: `${heightPx * 1.15}px` }}>
            {displayText}
          </div>
        )
      ) : (
        <div className="w-4 h-4 rounded-full bg-slate-300" />
      )}
      <div className="absolute bottom-4 left-1/2 -translate-x-1/2 px-4 py-1.5 rounded-full bg-slate-100 border border-slate-200 text-xs font-mono text-slate-600">
        {config.mode === 'flanked'
          ? `Identify the CENTER letter · Spacing ${config.flankerSpacing.toFixed(1)}×`
          : `Span Flash · ${config.spanLength} chars · ${config.exposureMs} ms`}
      </div>
    </div>
  );
};

export const BreakCoachDisplayView: React.FC<{
  config: BreakCoachConfig;
  remainingSec: number;
  totalSec: number;
  isBreakPhase: boolean;
  blinkPulse: boolean;
  isRunning: boolean;
}> = ({ config, remainingSec, totalSec, isBreakPhase, blinkPulse, isRunning }) => {
  const [figPos, setFigPos] = useState({ x: 50, y: 50 });
  const elapsedRef = useRef(0);

  useEffect(() => {
    if (config.exercise !== 'figure8' || !isRunning) return;
    let raf = 0;
    let lastNow = performance.now();
    const tick = (now: number) => {
      const dt = Math.min(0.1, (now - lastNow) / 1000);
      lastNow = now;
      elapsedRef.current += dt / 1.4;
      const t = elapsedRef.current;
      setFigPos({
        x: 50 + Math.sin(t) * 34,
        y: 50 + Math.sin(t * 2) * 20,
      });
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [config.exercise, isRunning]);

  const mins = Math.floor(remainingSec / 60);
  const secs = remainingSec % 60;
  const pct = totalSec > 0 ? Math.max(0, Math.min(100, ((totalSec - remainingSec) / totalSec) * 100)) : 0;

  if (config.exercise === 'figure8') {
    return (
      <div className="relative w-full h-full bg-teal-950 text-white overflow-hidden flex items-center justify-center">
        <div
          className="absolute -translate-x-1/2 -translate-y-1/2 w-16 h-16 rounded-full bg-teal-400/30 border-2 border-teal-300 flex items-center justify-center shadow-[0_0_32px_rgba(45,212,191,0.5)]"
          style={{ left: `${figPos.x}%`, top: `${figPos.y}%` }}
        >
          <div className="w-5 h-5 rounded-full bg-white" />
        </div>
        <div className="absolute bottom-6 text-center px-6">
          <div className="text-lg font-bold">Slow Figure-8 Eye Mobility</div>
          <div className="text-xs text-teal-200/80">Keep your head still; trace gently with only your eyes.</div>
        </div>
      </div>
    );
  }

  return (
    <div
      className={`flex flex-col items-center justify-center w-full h-full px-6 py-10 transition-colors duration-500 ${
        config.exercise === 'palming'
          ? 'bg-slate-950 text-slate-200'
          : isBreakPhase
            ? 'bg-emerald-950 text-emerald-50'
            : 'bg-white text-slate-900'
      }`}
    >
      {config.exercise === 'blink' ? (
        <div className="flex flex-col items-center gap-6">
          <div
            className={`w-48 h-48 rounded-full border-4 flex flex-col items-center justify-center transition-all duration-300 ${
              blinkPulse
                ? 'scale-90 bg-emerald-500 border-emerald-300 text-white shadow-[0_0_48px_rgba(16,185,129,0.6)]'
                : 'scale-100 bg-emerald-50 border-emerald-300 text-emerald-900'
            }`}
          >
            <span className="text-3xl font-extrabold">{blinkPulse ? 'BLINK' : 'OPEN'}</span>
            <span className="text-xs mt-1 opacity-75">Every {config.blinkIntervalSec}s</span>
          </div>
          <p className="text-sm opacity-75 max-w-sm text-center">
            Gently close your eyelids completely for half a second, then relax them open to refresh the tear film.
          </p>
        </div>
      ) : (
        <div className="flex flex-col items-center gap-6">
          <div className="relative w-56 h-56 flex items-center justify-center">
            <svg className="w-full h-full -rotate-90" viewBox="0 0 120 120">
              <circle cx="60" cy="60" r="52" fill="none" stroke="currentColor" strokeOpacity="0.14" strokeWidth="8" />
              <circle
                cx="60"
                cy="60"
                r="52"
                fill="none"
                stroke="#10b981"
                strokeWidth="8"
                strokeLinecap="round"
                strokeDasharray={`${2 * Math.PI * 52}`}
                strokeDashoffset={`${2 * Math.PI * 52 * (1 - pct / 100)}`}
              />
            </svg>
            <div className="absolute flex flex-col items-center">
              <span className="text-4xl font-mono font-extrabold">
                {String(mins).padStart(2, '0')}:{String(secs).padStart(2, '0')}
              </span>
              <span className="text-xs uppercase tracking-widest opacity-70 mt-1">
                {config.exercise === 'palming'
                  ? 'Warm Palming'
                  : isBreakPhase
                    ? 'Look 20 ft away'
                    : 'Focus timer'}
              </span>
            </div>
          </div>
          <p className="text-sm opacity-75 max-w-md text-center">
            {config.exercise === 'palming'
              ? 'Rub palms warm and cup them gently over closed eyes without pressing. Breathe slowly.'
              : isBreakPhase
                ? 'Look at something at least 20 feet (6 m) away and blink naturally until the chime.'
                : `Work interval active. You'll get a soft chime to rest for ${config.breakSeconds} seconds.`}
          </p>
        </div>
      )}
    </div>
  );
};

export const FlashMemoryDisplayView: React.FC<{
  config: FlashMemoryConfig;
  visible: boolean;
  text: string;
  inkColor?: string;
}> = ({ config, visible, text, inkColor }) => {
  const preset = FONT_PRESETS.find((f) => f.id === config.fontPreset) ?? FONT_PRESETS[0];

  return (
    <div className="flex flex-col items-center justify-center w-full h-full bg-white text-slate-900 px-6 py-10 relative">
      {visible ? (
        <div
          className={`${preset.className} text-6xl sm:text-8xl font-extrabold tracking-widest select-none`}
          style={{ color: inkColor || '#0f172a' }}
        >
          {text}
        </div>
      ) : (
        <div className="flex flex-col items-center gap-3 text-slate-400">
          <div className="w-3 h-3 rounded-full bg-emerald-500" />
          <span className="text-xs font-mono">Fixate center · Enter what flashed on your remote</span>
        </div>
      )}
      <div className="absolute bottom-4 left-1/2 -translate-x-1/2 px-4 py-1.5 rounded-full bg-slate-100 border border-slate-200 text-xs font-mono text-slate-600">
        {config.contentType.toUpperCase()} · Flash {config.exposureMs} ms
      </div>
    </div>
  );
};
