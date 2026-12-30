import React from 'react';
import type {
  CalibrationData,
  ChromaticConfig,
  GlareConfig,
  ReadingSpeedConfig,
} from '../../types';
import { FONT_PRESETS, SCRIPT_SAMPLES, SPEED_PASSAGES } from '../../lib/catalog';
import {
  contrastColorPair,
  minDistanceForOptotypePx,
  optotypeHeightPx,
  recommendedDistanceStep,
} from '../../lib/calibration';
import { apcaRatingBadge, calcApcaLc, pairAtOklabDeltaE } from '../../lib/colorScience';
import { formatPrecisionBadge, useDisplayPrecision } from '../../lib/displayPrecision';
import { useWindowSize } from '../../lib/useWindowSize';
import { ChromaticOptotypeCanvas } from '../optotypes/ChromaticOptotypeCanvas';
import { DitheredContrastCanvas } from '../optotypes/DitheredContrastCanvas';

export const ChromaticDisplayView: React.FC<{
  config: ChromaticConfig;
  calibration: CalibrationData;
  currentText: string;
}> = ({ config, calibration, currentText }) => {
  const win = useWindowSize();
  const capPx = optotypeHeightPx(config.logMAR, calibration.distanceMeters, calibration.pxPerMm);
  const sizePx = Math.max(24, Math.min(Math.min(win.width * 0.55, win.height * 0.45, 220), capPx / 0.72));
  const preset = FONT_PRESETS[0];
  const pair = pairAtOklabDeltaE(
    config.fgColor,
    config.bgColor,
    config.deltaE,
    config.subMode === 'isoluminant'
  );
  const lc = calcApcaLc(pair.fgHex, pair.bgHex);
  const apca = apcaRatingBadge(lc);

  return (
    <div
      className="flex flex-col items-center justify-center w-full h-full px-6 py-10 pb-20 relative transition-colors duration-200"
      style={{ backgroundColor: pair.bgHex }}
    >
      <ChromaticOptotypeCanvas
        config={config}
        text={currentText}
        fontSizePx={sizePx}
        cssFamily={preset.cssFamily}
      />

      <div className="absolute bottom-4 left-1/2 -translate-x-1/2 flex flex-wrap items-center justify-center gap-2.5 px-4 py-1.5 bg-white text-black border border-black text-xs font-mono max-w-[95%]">
        <span>
          OKLAB ΔE <strong>{pair.achievedDeltaE.toFixed(3)}</strong>
        </span>
        <span>/</span>
        <span>
          APCA <strong>Lc {Math.round(Math.abs(lc))}</strong> ({apca.label})
        </span>
        <span>/</span>
        <span>{config.subMode === 'isoluminant' ? 'ISOLUMINANT' : config.subMode.toUpperCase()}</span>
        {config.luminanceNoise && (
          <>
            <span>/</span>
            <span className="bg-black text-white px-1.5 py-0.5 text-[10px] font-bold">LUM NOISE</span>
          </>
        )}
        <span>/</span>
        <span>
          {pair.fgHex.toUpperCase()} ON {pair.bgHex.toUpperCase()}
        </span>
      </div>
    </div>
  );
};

export const GlareDisplayView: React.FC<{
  config: GlareConfig;
  calibration: CalibrationData;
  currentText: string;
  onSetDistance?: (m: number) => void;
}> = ({ config, calibration, currentText, onSetDistance }) => {
  const win = useWindowSize();
  const dpr = typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1;
  const precision = useDisplayPrecision();
  const pair = contrastColorPair(config.logCS, config.inverted, calibration.gamma ?? 2.2);
  const capPx = optotypeHeightPx(config.letterLogMAR, calibration.distanceMeters, calibration.pxPerMm);
  const maxByScreen = Math.min(win.width * 0.55, win.height * 0.45, 210);
  const sizePx = Math.max(2, Math.min(maxByScreen, capPx / 0.72));
  const physCapPx = capPx * dpr;
  const isPixelLimited = physCapPx < 7;
  const recDist = recommendedDistanceStep(
    minDistanceForOptotypePx(config.letterLogMAR, calibration.pxPerMm, dpr, 7)
  );
  const usingFloat16 = config.highPrecision && (precision.float16Canvas || precision.float16FillOnly);
  const precisionBadge = formatPrecisionBadge(precision, config.highPrecision, true);
  const gAlpha = Math.max(0, Math.min(1, config.glareIntensityPct / 100));

  return (
    <div
      className="flex flex-col items-center justify-center w-full h-full px-6 py-10 pb-20 relative overflow-hidden"
      style={{ backgroundColor: pair.bg }}
    >
      {/* Simulated disability glare overlay */}
      {gAlpha > 0.01 && config.glarePattern === 'ring' && (
        <div
          className="pointer-events-none absolute inset-0"
          style={{
            background: `radial-gradient(circle at 50% 50%, transparent 12%, rgba(255,255,255,${(gAlpha * 0.96).toFixed(2)}) 26%, rgba(255,255,255,${(gAlpha * 0.45).toFixed(2)}) 46%, transparent 72%)`,
          }}
        />
      )}
      {gAlpha > 0.01 && config.glarePattern === 'headlight' && (
        <>
          <div
            className="pointer-events-none absolute inset-0"
            style={{
              background: `radial-gradient(circle at 26% 50%, rgba(255,255,255,${gAlpha.toFixed(2)}) 0%, rgba(255,255,255,${(gAlpha * 0.72).toFixed(2)}) 8%, rgba(255,255,255,${(gAlpha * 0.18).toFixed(2)}) 24%, transparent 45%)`,
            }}
          />
          <div
            className="pointer-events-none absolute inset-0"
            style={{
              background: `radial-gradient(circle at 74% 50%, rgba(255,255,255,${gAlpha.toFixed(2)}) 0%, rgba(255,255,255,${(gAlpha * 0.72).toFixed(2)}) 8%, rgba(255,255,255,${(gAlpha * 0.18).toFixed(2)}) 24%, transparent 45%)`,
            }}
          />
        </>
      )}
      {gAlpha > 0.01 && config.glarePattern === 'scatter' && (
        <div
          className="pointer-events-none absolute inset-0"
          style={{
            background: `radial-gradient(circle at 50% 50%, rgba(255,255,255,${(gAlpha * 0.25).toFixed(2)}) 0%, rgba(255,255,255,${(gAlpha * 0.58).toFixed(2)}) 38%, rgba(255,255,255,${(gAlpha * 0.78).toFixed(2)}) 78%, rgba(255,255,255,${(gAlpha * 0.92).toFixed(2)}) 100%)`,
          }}
        />
      )}

      <div className="relative z-10">
        <DitheredContrastCanvas
          text={currentText}
          fontSizePx={sizePx}
          cssFamily={FONT_PRESETS[0].cssFamily}
          pair={pair}
          subBitDither={true}
          highPrecision={config.highPrecision}
          gamma={calibration.gamma ?? 2.2}
        />
      </div>

      <div className="z-20 absolute bottom-4 left-1/2 -translate-x-1/2 flex flex-col items-center gap-1.5 max-w-[95%]">
        {isPixelLimited && (
          <div className="flex flex-wrap items-center justify-center gap-2 px-3 py-1 bg-black text-white border border-black text-[10px] font-mono uppercase">
            <span>PIXEL LIMIT ({physCapPx.toFixed(1)}/7 PX)</span>
            {onSetDistance && recDist > calibration.distanceMeters + 0.1 && (
              <button
                type="button"
                onClick={() => onSetDistance(recDist)}
                className="bg-white text-black px-1.5 py-0.5 font-bold"
              >
                SET {recDist.toFixed(1)}M
              </button>
            )}
          </div>
        )}
        <div className="flex flex-wrap items-center justify-center gap-2.5 px-4 py-1.5 bg-white text-black border border-black text-xs font-mono">
          <span>LOGCS <strong>{config.logCS.toFixed(2)}</strong></span>
          <span>/</span>
          <span>WEBER <strong>{(usingFloat16 ? pair.nominalPct : pair.contrastPct).toFixed(2)}%</strong></span>
          <span>/</span>
          <span>GLARE <strong>{config.glareIntensityPct}%</strong> ({config.glarePattern.toUpperCase()})</span>
          <span>/</span>
          <span className="border border-black px-1.5 py-0.5 text-[10px] font-bold">{precisionBadge}</span>
        </div>
      </div>
    </div>
  );
};

export const ReadingSpeedDisplayView: React.FC<{
  config: ReadingSpeedConfig;
  phase: 'ready' | 'reading' | 'quiz' | 'done';
  elapsedMs: number;
  wpm: number;
  quizCorrect: boolean | null;
  onStart: () => void;
  onFinishRead: () => void;
  onAnswerQuiz: (idx: number) => void;
}> = ({
  config,
  phase,
  elapsedMs,
  wpm,
  quizCorrect,
  onStart,
  onFinishRead,
  onAnswerQuiz,
}) => {
  const preset = FONT_PRESETS.find((f) => f.id === config.fontPreset) ?? FONT_PRESETS[2];
  const scriptMeta = SCRIPT_SAMPLES[config.script];
  const passage = SPEED_PASSAGES[Math.max(0, Math.min(SPEED_PASSAGES.length - 1, config.passageIndex))];
  const usingCustom = config.customText.trim().length > 0;
  const activeText = usingCustom
    ? config.customText.trim()
    : config.script === 'latin'
      ? passage.text
      : scriptMeta.readingPassage;
  const wordCount = activeText.split(/\s+/).filter(Boolean).length;
  const lc = calcApcaLc(config.fgColor, config.bgColor);
  const apca = apcaRatingBadge(lc);

  return (
    <div
      className="flex flex-col items-center justify-center w-full h-full px-6 sm:px-12 py-10 pb-20 relative overflow-auto transition-colors duration-200"
      style={{ backgroundColor: config.bgColor, color: config.fgColor }}
    >
      <div className="max-w-3xl w-full space-y-6">
        {phase === 'ready' && (
          <div className="bg-white text-black border-2 border-black p-6 space-y-4 font-mono text-center">
            <div className="text-[10px] uppercase tracking-[0.25em] text-neutral-500">
              WPM BENCHMARK // {usingCustom ? 'CUSTOM TEXT' : passage.title}
            </div>
            <div className="text-lg font-black uppercase">
              {wordCount} Words · {preset.label}
            </div>
            <p className="text-xs text-neutral-600 max-w-md mx-auto">
              Read straight through at your natural, comfortable speed. Tap <strong>Done Reading</strong> as soon as you finish the final word.
            </p>
            <button
              type="button"
              onClick={onStart}
              className="px-6 py-3 bg-black text-white text-xs font-bold uppercase tracking-widest hover:opacity-80 transition"
            >
              Start Timer &amp; Reveal Passage
            </button>
          </div>
        )}

        {phase === 'reading' && (
          <div className="space-y-6">
            <p
              dir={scriptMeta.dir}
              className={`${preset.className} leading-relaxed`}
              style={{ fontSize: `${config.fontSizePx}px`, lineHeight: 1.55 }}
            >
              {activeText}
            </p>
            <div className="flex justify-center">
              <button
                type="button"
                onClick={onFinishRead}
                className="px-6 py-3 bg-black text-white border-2 border-white text-xs font-mono font-bold uppercase tracking-widest"
              >
                Done Reading ({(elapsedMs / 1000).toFixed(1)}s)
              </button>
            </div>
          </div>
        )}

        {phase === 'quiz' && !usingCustom && config.script === 'latin' && (
          <div className="bg-white text-black border-2 border-black p-6 space-y-4 font-mono">
            <div className="flex items-center justify-between text-[10px] uppercase tracking-widest text-neutral-500">
              <span>Quick Comprehension Check</span>
              <strong>{wpm} WPM</strong>
            </div>
            <div className="text-base font-black">{passage.question}</div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {passage.options.map((opt, idx) => (
                <button
                  key={opt}
                  type="button"
                  onClick={() => onAnswerQuiz(idx)}
                  className="py-3 px-4 border border-black text-xs font-bold uppercase hover:bg-black hover:text-white transition text-left"
                >
                  {idx + 1}. {opt}
                </button>
              ))}
            </div>
          </div>
        )}

        {phase === 'done' && (
          <div className="bg-white text-black border-2 border-black p-6 space-y-3 font-mono text-center">
            <div className="text-[10px] uppercase tracking-[0.25em] text-neutral-500">BENCHMARK COMPLETE</div>
            <div className="text-4xl font-black">{wpm} WPM</div>
            <div className="text-xs text-neutral-600">
              {wordCount} words in {(elapsedMs / 1000).toFixed(1)}s ·{' '}
              {quizCorrect === null
                ? 'No quiz'
                : quizCorrect
                  ? 'Comprehension ✓'
                  : 'Comprehension ✕'}
            </div>
            <div className="text-[11px] pt-1">
              {preset.label} · {config.fgColor.toUpperCase()} on {config.bgColor.toUpperCase()} · APCA Lc {Math.round(Math.abs(lc))} ({apca.label})
            </div>
            <div className="text-[10px] uppercase tracking-wider text-neutral-500">
              Tap Save in the right panel to record on your WPM leaderboard.
            </div>
          </div>
        )}
      </div>

      <div className="absolute bottom-4 left-1/2 -translate-x-1/2 flex flex-wrap items-center justify-center gap-2.5 px-4 py-1.5 bg-white text-black border border-black text-[11px] font-mono max-w-[95%]">
        <span>{preset.label}</span>
        <span>/</span>
        <span>{config.fontSizePx}PX</span>
        <span>/</span>
        <span>APCA <strong>Lc {Math.round(Math.abs(lc))}</strong> ({apca.label})</span>
        <span>/</span>
        <span>{wordCount}W</span>
      </div>
    </div>
  );
};
