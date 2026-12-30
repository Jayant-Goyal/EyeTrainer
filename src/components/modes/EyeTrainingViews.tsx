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
import {
  minDistanceForOptotypePx,
  optotypeHeightPx,
  pxPerDegree,
  recommendedDistanceStep,
} from '../../lib/calibration';
import { FONT_PRESETS } from '../../lib/catalog';
import { formatPrecisionBadge, useDisplayPrecision } from '../../lib/displayPrecision';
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

      {/* Moving / flashing monochrome optical target */}
      <div
        className="absolute -translate-x-1/2 -translate-y-1/2 transition-all duration-100 ease-out"
        style={{ left: `${pos.x}%`, top: `${pos.y}%` }}
      >
        {config.subMode === 'pursuit' ? (
          <div className="w-12 h-12 rounded-full border-2 border-white flex items-center justify-center bg-black">
            <div className="w-3.5 h-3.5 rounded-full bg-white" />
          </div>
        ) : (
          <div className="w-16 h-16 bg-white text-black border border-white flex items-center justify-center">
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
              <div className="w-4 h-4 bg-black" />
            )}
          </div>
        )}
      </div>

      <div className="absolute bottom-4 left-1/2 -translate-x-1/2 px-4 py-1.5 bg-black border border-neutral-700 text-[11px] font-mono uppercase tracking-wider text-neutral-300">
        {config.subMode === 'pursuit'
          ? `PURSUIT // ${config.pattern} · SPD ${config.speedLevel}/15`
          : 'SACCADE // TRACK & MATCH ARROW'}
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
  onSetDistance?: (meters: number) => void;
}> = ({ config, calibration, phase, currentChar, rep, onSetDistance }) => {
  const dpr = typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1;
  const rawPx = optotypeHeightPx(config.logMAR, calibration.distanceMeters, calibration.pxPerMm);
  const heightPx = Math.max(1, Math.min(180, rawPx));
  const physPx = rawPx * dpr;
  const isPixelLimited = physPx < 7;
  const recDist = recommendedDistanceStep(
    minDistanceForOptotypePx(config.logMAR, calibration.pxPerMm, dpr, 7)
  );

  return (
    <div
      className={`flex flex-col items-center justify-center w-full h-full px-6 py-10 pb-20 relative transition-colors duration-200 ${
        phase === 'display' ? 'bg-white text-slate-900' : 'bg-slate-900 text-slate-400'
      }`}
    >
      <div className="text-[11px] font-mono font-bold uppercase tracking-[0.2em] mb-6">
        {phase === 'display' ? (
          <span className="px-3 py-1 bg-black text-white">
            LOOK HERE (FAR) · [{rep}/{config.totalReps}]
          </span>
        ) : (
          <span className="px-3 py-1 border border-white text-white">
            LOOK AT REMOTE (NEAR) · [{rep}/{config.totalReps}]
          </span>
        )}
      </div>

      {phase === 'display' ? (
        <LetterOptotype char={currentChar} sizePx={heightPx} color="#000000" />
      ) : (
        <div className="flex flex-col items-center gap-3 text-center">
          <div className="w-20 h-20 border-2 border-dashed border-white animate-pulse flex items-center justify-center">
            <span className="text-3xl font-bold text-white">↓</span>
          </div>
          <p className="text-sm font-mono font-bold uppercase tracking-wider text-white">Read phone target</p>
          <p className="text-[11px] font-mono text-neutral-400">Hold until prompt returns</p>
        </div>
      )}

      <div className="absolute bottom-4 left-1/2 -translate-x-1/2 flex flex-col items-center gap-1.5 max-w-[95%]">
        {isPixelLimited && phase === 'display' && (
          <div className="flex flex-wrap items-center justify-center gap-2 px-3 py-1 bg-black text-white border border-black text-[10px] font-mono uppercase tracking-wider">
            <span>PIXEL LIMIT ({physPx.toFixed(1)}/7 PX) · STEP BACK ≥ {recDist.toFixed(1)}M</span>
            {onSetDistance && recDist > calibration.distanceMeters + 0.1 && (
              <button
                type="button"
                onClick={() => onSetDistance(recDist)}
                className="px-1.5 py-0.5 bg-white text-black font-bold hover:opacity-80"
              >
                SET {recDist.toFixed(1)}M
              </button>
            )}
          </div>
        )}
        <div className={`px-4 py-1.5 text-xs font-mono border ${
          phase === 'display'
            ? 'bg-white border-black text-black'
            : 'bg-black border-neutral-600 text-neutral-300'
        }`}>
          LOGMAR {config.logMAR.toFixed(1)} / {rawPx.toFixed(1)}PX / DIST {calibration.distanceMeters.toFixed(1)}M
        </div>
      </div>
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

      {/* Central fixation cross (pure white reticle) */}
      <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 pointer-events-none">
        <div className="relative w-8 h-8 flex items-center justify-center">
          <div className="absolute w-8 h-px bg-white" />
          <div className="absolute h-8 w-px bg-white" />
          <div className="w-2 h-2 bg-white" />
        </div>
      </div>

      {/* Peripheral stimulus (high-contrast monochrome flash) */}
      {flashVisible && (
        <div
          className="absolute -translate-x-1/2 -translate-y-1/2 w-16 h-16 bg-white text-black border-2 border-white flex items-center justify-center font-black text-3xl"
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

      <div className="absolute bottom-4 left-1/2 -translate-x-1/2 px-4 py-1.5 bg-black border border-neutral-700 text-[11px] font-mono uppercase tracking-wider text-neutral-300">
        FIXATE WHITE + CROSS / EXPOSURE {config.exposureMs}MS
      </div>
    </div>
  );
};

export const GaborDisplayView: React.FC<{
  config: GaborConfig;
  calibration: CalibrationData;
  visible?: boolean;
  csfLabel?: string;
}> = ({ config, calibration, visible = true, csfLabel }) => {
  const precision = useDisplayPrecision();
  const dpr = typeof window !== 'undefined' ? Math.min(window.devicePixelRatio || 1, 2) : 1;
  const ppd = pxPerDegree(calibration.distanceMeters, calibration.pxPerMm);
  const rawSizePx = ppd * config.sizeDeg;
  const sizePx = Math.max(16, Math.min(420, rawSizePx));
  // Exact spatial cycles across patch diameter (cpd * degrees)
  const cyclesPerPatch = Math.max(1, Math.min(48, config.spatialFreqCpd * config.sizeDeg));
  const physDim = sizePx * dpr;
  const isAliasing = cyclesPerPatch * 2 > physDim;
  const usingFloat16 = config.highPrecision && precision.float16Canvas;
  const precisionBadge = formatPrecisionBadge(precision, config.highPrecision, false);

  return (
    <div
      className="flex flex-col items-center justify-center w-full h-full px-6 py-10 pb-20 relative"
      style={{ backgroundColor: '#bcbcbc' }}
    >
      {visible ? (
        <GaborPatchCanvas
          sizePx={sizePx}
          contrastPct={config.contrastPct}
          cyclesPerPatch={cyclesPerPatch}
          orientationDeg={config.orientationDeg}
          subBitDither={config.subBitDither}
          highPrecision={config.highPrecision}
          gamma={calibration.gamma ?? 2.2}
        />
      ) : (
        <div className="w-2.5 h-2.5 bg-neutral-700" />
      )}
      <div className="absolute bottom-4 left-1/2 -translate-x-1/2 flex flex-col items-center gap-1.5 max-w-[95%]">
        {isAliasing && (
          <div className="px-3 py-1 bg-black text-white border border-black text-[10px] font-mono uppercase tracking-wider">
            NYQUIST LIMIT — LOWER CPD OR INCREASE DISTANCE / SIZE
          </div>
        )}
        <div className="flex flex-wrap items-center justify-center gap-3 px-4 py-1.5 bg-black text-white border border-black text-xs font-mono">
          {csfLabel && (
            <>
              <span className="bg-white text-black px-1.5 py-0.5 text-[10px] font-bold">{csfLabel}</span>
              <span>/</span>
            </>
          )}
          <span>CONTRAST <strong>{config.contrastPct.toFixed(2)}%</strong></span>
          <span>/</span>
          <span>{config.spatialFreqCpd.toFixed(1)} CPD</span>
          <span>/</span>
          <span>{config.sizeDeg.toFixed(1)}° ({Math.round(sizePx)}PX)</span>
          <span>/</span>
          <span className={`px-1.5 py-0.5 text-[10px] font-bold ${
            usingFloat16 ? 'bg-white text-black' : 'border border-neutral-500 text-neutral-300'
          }`}>
            {precisionBadge}
          </span>
          {config.flashMs > 0 && <span>/ {config.flashMs}MS</span>}
        </div>
      </div>
    </div>
  );
};

export const CrowdingDisplayView: React.FC<{
  config: CrowdingConfig;
  calibration: CalibrationData;
  visible: boolean;
  displayText: string;
  onSetDistance?: (meters: number) => void;
}> = ({ config, calibration, visible, displayText, onSetDistance }) => {
  const dpr = typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1;
  const rawPx = optotypeHeightPx(config.logMAR, calibration.distanceMeters, calibration.pxPerMm);
  const heightPx = Math.max(1, Math.min(160, rawPx));
  const physPx = rawPx * dpr;
  const isPixelLimited = physPx < 7;
  const recDist = recommendedDistanceStep(
    minDistanceForOptotypePx(config.logMAR, calibration.pxPerMm, dpr, 7)
  );
  const chars = displayText.split('');

  return (
    <div className="flex flex-col items-center justify-center w-full h-full bg-white text-slate-900 px-6 py-10 pb-20 relative">
      {visible ? (
        config.mode === 'flanked' && chars.length >= 3 ? (
          <div
            className="flex items-center justify-center"
            style={{ gap: `${Math.max(0, heightPx * (config.flankerSpacing - 0.65))}px` }}
          >
            <LetterOptotype char={chars[0]} sizePx={heightPx} color="#64748b" />
            <LetterOptotype char={chars[1]} sizePx={heightPx} color="#0f172a" />
            <LetterOptotype char={chars[2]} sizePx={heightPx} color="#64748b" />
          </div>
        ) : (
          <div className="font-optotype tracking-[0.18em] text-slate-900 leading-none" style={{ fontSize: `${heightPx / 0.72}px` }}>
            {displayText}
          </div>
        )
      ) : (
        <div className="w-3 h-3 bg-neutral-400" />
      )}
      <div className="absolute bottom-4 left-1/2 -translate-x-1/2 flex flex-col items-center gap-1.5 max-w-[95%]">
        {isPixelLimited && (
          <div className="flex flex-wrap items-center justify-center gap-2 px-3 py-1 bg-black text-white border border-black text-[10px] font-mono uppercase tracking-wider">
            <span>PIXEL LIMIT ({physPx.toFixed(1)}/7 PX) · STEP BACK ≥ {recDist.toFixed(1)}M</span>
            {onSetDistance && recDist > calibration.distanceMeters + 0.1 && (
              <button
                type="button"
                onClick={() => onSetDistance(recDist)}
                className="px-1.5 py-0.5 bg-white text-black font-bold hover:opacity-80"
              >
                SET {recDist.toFixed(1)}M
              </button>
            )}
          </div>
        )}
        <div className="px-4 py-1.5 bg-white border border-black text-xs font-mono text-black text-center">
          {config.mode === 'flanked'
            ? `CENTER LETTER / SPACING ${config.flankerSpacing.toFixed(2)}× / LOGMAR ${config.logMAR.toFixed(1)} (${rawPx.toFixed(1)}PX)`
            : `SPAN ${config.spanLength} CHARS / ${config.exposureMs}MS / LOGMAR ${config.logMAR.toFixed(1)} (${rawPx.toFixed(1)}PX)`}
        </div>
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
      <div className="relative w-full h-full bg-black text-white overflow-hidden flex items-center justify-center">
        <div
          className="absolute -translate-x-1/2 -translate-y-1/2 w-16 h-16 rounded-full border-2 border-white flex items-center justify-center"
          style={{ left: `${figPos.x}%`, top: `${figPos.y}%` }}
        >
          <div className="w-4 h-4 rounded-full bg-white" />
        </div>
        <div className="absolute bottom-6 text-center px-6 font-mono">
          <div className="text-xs font-bold uppercase tracking-[0.25em]">Figure-8 Mobility</div>
          <div className="text-[11px] text-neutral-400 mt-1">Head still — trace gently with eyes only.</div>
        </div>
      </div>
    );
  }

  return (
    <div
      className={`flex flex-col items-center justify-center w-full h-full px-6 py-10 transition-colors duration-500 ${
        config.exercise === 'palming' || isBreakPhase
          ? 'bg-black text-white'
          : 'bg-white text-black'
      }`}
    >
      {config.exercise === 'blink' ? (
        <div className="flex flex-col items-center gap-6">
          <div
            className={`w-48 h-48 border-2 flex flex-col items-center justify-center transition-all duration-200 font-mono ${
              blinkPulse
                ? 'scale-90 bg-black border-black text-white'
                : 'scale-100 bg-white border-black text-black'
            }`}
          >
            <span className="text-3xl font-black tracking-widest">{blinkPulse ? 'BLINK' : 'OPEN'}</span>
            <span className="text-[10px] mt-1 uppercase tracking-widest opacity-60">{config.blinkIntervalSec}S CADENCE</span>
          </div>
          <p className="text-xs font-mono opacity-70 max-w-sm text-center">
            Close eyelids completely for half a second, then relax open.
          </p>
        </div>
      ) : (
        <div className="flex flex-col items-center gap-6">
          <div className="relative w-56 h-56 flex items-center justify-center">
            <svg className="w-full h-full -rotate-90" viewBox="0 0 120 120">
              <circle cx="60" cy="60" r="52" fill="none" stroke="currentColor" strokeOpacity="0.18" strokeWidth="6" />
              <circle
                cx="60"
                cy="60"
                r="52"
                fill="none"
                stroke="currentColor"
                strokeWidth="6"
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
        <div className="flex flex-col items-center gap-3 text-neutral-500">
          <div className="w-2.5 h-2.5 bg-black" />
          <span className="text-[11px] font-mono uppercase tracking-wider">Fixate center · Enter flashed text</span>
        </div>
      )}
      <div className="absolute bottom-4 left-1/2 -translate-x-1/2 px-4 py-1.5 bg-white border border-black text-xs font-mono text-black uppercase">
        {config.contentType} / FLASH {config.exposureMs}MS
      </div>
    </div>
  );
};
