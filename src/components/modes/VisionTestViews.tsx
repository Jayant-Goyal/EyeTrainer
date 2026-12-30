import React, { useMemo } from 'react';
import {
  AcuityConfig,
  AmslerConfig,
  AstigmatismConfig,
  CalibrationData,
  ColorVisionConfig,
  ContrastConfig,
  Direction8,
  LegibilityConfig,
  NearReadingConfig,
} from '../../types';
import {
  contrastColorPair,
  fontSizePxForLogMAR,
  logMARToDecimal,
  logMARToSnellen20,
  logMARToSnellen6,
  mmToPx,
  optotypeHeightMm,
  optotypeHeightPx,
  wcagContrastRatio,
} from '../../lib/calibration';
import { FONT_PRESETS, ISHIHARA_PLATES, JAEGER_LEVELS, SCRIPT_SAMPLES } from '../../lib/catalog';
import { LandoltCSvg, LetterOptotype, TumblingESvg } from '../optotypes/OptotypeGlyph';
import { IshiharaPlateCanvas } from '../optotypes/IshiharaPlateCanvas';
import { AstigmatismClockDial, DuochromeChart } from '../optotypes/AstigmatismVisual';

export const AcuityDisplayView: React.FC<{
  config: AcuityConfig;
  calibration: CalibrationData;
  currentItems: string[];
}> = ({ config, calibration, currentItems }) => {
  const heightPx = optotypeHeightPx(config.logMAR, calibration.distanceMeters, calibration.pxPerMm);
  const heightMm = optotypeHeightMm(config.logMAR, calibration.distanceMeters);
  const clampedPx = Math.min(heightPx, Math.min(window.innerWidth * 0.65, window.innerHeight * 0.52));

  return (
    <div className="flex flex-col items-center justify-center w-full h-full bg-white text-slate-900 px-6 py-10 relative">
      <div className="flex flex-wrap items-center justify-center gap-8 sm:gap-12">
        {currentItems.map((item, idx) => {
          if (config.optotypeSet === 'tumbling-e') {
            return (
              <TumblingESvg
                key={`${item}-${idx}`}
                sizePx={clampedPx}
                direction={item as Direction8}
                crowded={config.showCrowdingBars}
              />
            );
          }
          if (config.optotypeSet === 'landolt-c') {
            return (
              <LandoltCSvg
                key={`${item}-${idx}`}
                sizePx={clampedPx}
                direction={item as Direction8}
                crowded={config.showCrowdingBars}
              />
            );
          }
          return (
            <LetterOptotype
              key={`${item}-${idx}`}
              char={item}
              sizePx={clampedPx}
              crowded={config.showCrowdingBars || config.optotypeSet === 'crowded-sloan'}
            />
          );
        })}
      </div>

      {/* Subtle calibrated readout footer */}
      <div className="absolute bottom-4 left-1/2 -translate-x-1/2 flex flex-wrap items-center justify-center gap-3 px-4 py-1.5 rounded-full bg-slate-100/90 border border-slate-200 text-xs font-mono text-slate-600">
        <span>LogMAR <strong>{config.logMAR.toFixed(1)}</strong></span>
        <span>·</span>
        <span>Snellen <strong>{logMARToSnellen20(config.logMAR)}</strong> ({logMARToSnellen6(config.logMAR)})</span>
        <span>·</span>
        <span>Dec <strong>{logMARToDecimal(config.logMAR)}</strong></span>
        <span>·</span>
        <span>{heightMm.toFixed(1)} mm</span>
        {heightPx > clampedPx + 2 && (
          <span className="text-amber-600 font-semibold">(capped to screen)</span>
        )}
      </div>
    </div>
  );
};

export const ContrastDisplayView: React.FC<{
  config: ContrastConfig;
  calibration: CalibrationData;
  currentText: string;
}> = ({ config, calibration, currentText }) => {
  const { fg, bg, contrastPct, atBitLimit, deltaSteps } = contrastColorPair(config.logCS, config.inverted);
  const preset = FONT_PRESETS.find((f) => f.id === config.fontPreset) ?? FONT_PRESETS[0];
  const basePx = optotypeHeightPx(0.7, Math.min(2, calibration.distanceMeters), calibration.pxPerMm);
  const sizePx = Math.max(44, Math.min(130, basePx));

  return (
    <div
      className="flex flex-col items-center justify-center w-full h-full px-6 py-10 relative transition-colors duration-200"
      style={{ backgroundColor: bg }}
    >
      <div
        className={`${preset.className} select-none tracking-[0.22em] font-bold flex items-center justify-center text-center`}
        style={{
          color: fg,
          fontSize: `${sizePx}px`,
          lineHeight: 1.1,
        }}
      >
        {currentText}
      </div>

      <div
        className={`absolute bottom-4 left-1/2 -translate-x-1/2 flex flex-wrap items-center justify-center gap-3 px-4 py-1.5 rounded-full text-xs font-mono border ${
          config.inverted
            ? 'bg-neutral-900/90 border-neutral-700 text-neutral-300'
            : 'bg-slate-100/90 border-slate-200 text-slate-600'
        }`}
      >
        <span>logCS <strong>{config.logCS.toFixed(2)}</strong></span>
        <span>·</span>
        <span>Contrast <strong>{contrastPct.toFixed(2)}%</strong></span>
        <span>·</span>
        <span>{deltaSteps}/255 step{atBitLimit ? ' (8-bit floor)' : ''}</span>
        <span>·</span>
        <span>{config.mode === 'triplet' ? 'Triplet' : 'Single'}</span>
      </div>
    </div>
  );
};

export const LegibilityDisplayView: React.FC<{
  config: LegibilityConfig;
  calibration: CalibrationData;
}> = ({ config, calibration }) => {
  const preset = FONT_PRESETS.find((f) => f.id === config.fontPreset) ?? FONT_PRESETS[1];
  const scriptMeta = SCRIPT_SAMPLES[config.script];
  const fg = config.polarity === 'inverted' ? config.bgColor : config.fgColor;
  const bg = config.polarity === 'inverted' ? config.fgColor : config.bgColor;
  const contrastRatio = wcagContrastRatio(fg, bg);
  const physMm = config.fontSizePx / calibration.pxPerMm;

  const wcagBadge =
    contrastRatio >= 7
      ? { label: 'AAA', cls: 'bg-emerald-600 text-white' }
      : contrastRatio >= 4.5
        ? { label: 'AA', cls: 'bg-indigo-600 text-white' }
        : contrastRatio >= 3
          ? { label: 'AA Large', cls: 'bg-amber-500 text-white' }
          : { label: 'Low', cls: 'bg-rose-600 text-white' };

  return (
    <div
      className="flex flex-col items-center justify-center w-full h-full px-8 sm:px-14 py-12 relative transition-colors duration-200 overflow-hidden"
      style={{ backgroundColor: bg }}
    >
      <div
        dir={scriptMeta.dir}
        className={`${preset.className} max-w-5xl w-full break-words transition-all duration-150`}
        style={{
          color: fg,
          fontSize: `${config.fontSizePx}px`,
          fontWeight: config.fontWeight,
          letterSpacing: `${config.letterSpacingEm}em`,
          lineHeight: config.lineHeight,
          textAlign: config.align,
          textTransform: config.uppercase ? 'uppercase' : 'none',
          filter: config.blurPx > 0 ? `blur(${config.blurPx}px)` : 'none',
        }}
      >
        {config.text || 'Type custom text from your remote or control panel'}
      </div>

      {config.showBaselineInfo && (
        <div className="absolute bottom-4 left-1/2 -translate-x-1/2 flex flex-wrap items-center justify-center gap-2.5 px-4 py-1.5 rounded-full bg-white/90 text-slate-800 border border-slate-300 shadow-sm text-xs font-mono">
          <span>{preset.label}</span>
          <span>·</span>
          <span>{config.fontSizePx}px ({physMm.toFixed(1)} mm)</span>
          <span>·</span>
          <span>WCAG <strong>{contrastRatio.toFixed(2)}:1</strong></span>
          <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${wcagBadge.cls}`}>
            {wcagBadge.label}
          </span>
          {config.blurPx > 0 && <span>· Blur {config.blurPx.toFixed(1)}px</span>}
        </div>
      )}
    </div>
  );
};

export const ColorVisionDisplayView: React.FC<{
  config: ColorVisionConfig;
}> = ({ config }) => {
  const plates = useMemo(() => {
    if (config.filterType === 'all') return ISHIHARA_PLATES;
    return ISHIHARA_PLATES.filter((p) => p.type === 'control' || p.type === config.filterType);
  }, [config.filterType]);

  const idx = Math.max(0, Math.min(plates.length - 1, config.plateIndex));
  const plate = plates[idx];
  const plateSize = Math.min(400, Math.max(240, Math.min(window.innerWidth * 0.72, window.innerHeight * 0.58)));

  return (
    <div className="flex flex-col items-center justify-center w-full h-full bg-white text-slate-900 px-6 py-10 gap-5">
      <div className="text-xs font-bold uppercase tracking-widest text-slate-500">
        Plate {idx + 1} of {plates.length} · {plate.type === 'control' ? 'Control' : plate.type === 'tritan' ? 'Blue-Yellow (Tritan)' : 'Red-Green'}
      </div>
      <IshiharaPlateCanvas plate={plate} sizePx={plateSize} />
      <p className="text-xs text-slate-500 max-w-md text-center">
        View straight-on in even lighting with no night-shift / blue-light filter enabled. Enter the number seen (or &quot;Nothing&quot;) on your remote.
      </p>
    </div>
  );
};

export const AstigmatismDisplayView: React.FC<{
  config: AstigmatismConfig;
  calibration: CalibrationData;
  onSelectHour?: (hour: number) => void;
}> = ({ config, calibration, onSelectHour }) => {
  const dialSize = Math.min(440, Math.max(250, Math.min(window.innerWidth * 0.78, window.innerHeight * 0.62)));
  const duoPx = optotypeHeightPx(config.duoLogMAR, calibration.distanceMeters, calibration.pxPerMm);

  return (
    <div className="flex flex-col items-center justify-center w-full h-full bg-white text-slate-900 px-6 py-10 gap-5">
      {config.subMode === 'clock' ? (
        <>
          <AstigmatismClockDial
            sizePx={dialSize}
            highlightedHour={config.highlightedHour}
            onSelectHour={onSelectHour}
          />
          <div className="text-center space-y-1">
            <p className="text-sm font-medium text-slate-700">
              Cover one eye. Do all radiating lines look equally dark and crisp?
            </p>
            {config.highlightedHour !== null ? (
              <p className="text-xs font-semibold text-emerald-700">
                Selected clearest axis: {config.highlightedHour} o&apos;clock (~{((config.highlightedHour % 6) * 30)}° meridian)
              </p>
            ) : (
              <p className="text-xs text-slate-500">
                Tap a clock hour on screen or select via your remote if one meridian stands out darker.
              </p>
            )}
          </div>
        </>
      ) : (
        <>
          <DuochromeChart optotypeSizePx={duoPx} />
          <p className="text-sm font-medium text-slate-700 text-center max-w-lg">
            Which background shows sharper, blacker letters — <strong>Red</strong>, <strong>Green</strong>, or <strong>Equal</strong>?
          </p>
        </>
      )}
    </div>
  );
};

export const NearReadingDisplayView: React.FC<{
  config: NearReadingConfig;
  calibration: CalibrationData;
}> = ({ config, calibration }) => {
  const level = JAEGER_LEVELS[Math.max(0, Math.min(JAEGER_LEVELS.length - 1, config.jaegerIndex))];
  const preset = FONT_PRESETS.find((f) => f.id === config.fontPreset) ?? FONT_PRESETS[4];
  const scriptMeta = SCRIPT_SAMPLES[config.script];
  const passage = config.customPassage.trim() || scriptMeta.readingPassage;

  // Calibrated font em size for reading distance (default 0.4 m)
  const capPx = fontSizePxForLogMAR(level.logMAR, Math.min(1.2, calibration.distanceMeters), calibration.pxPerMm, 0.68);
  const clampedFontPx = Math.max(6, Math.min(72, capPx));

  const themeClass =
    config.theme === 'dark'
      ? 'bg-slate-950 text-slate-100'
      : config.theme === 'sepia'
        ? 'bg-[#fbf3e4] text-[#3b2f2f]'
        : 'bg-white text-slate-900';

  return (
    <div className={`flex flex-col items-center justify-center w-full h-full px-8 sm:px-14 py-12 relative transition-colors ${themeClass}`}>
      <div className="max-w-3xl w-full space-y-6">
        <div className="flex items-center justify-between text-xs font-mono opacity-60 border-b border-current/15 pb-2">
          <span>{level.j} ({level.n}) · LogMAR {level.logMAR.toFixed(2)}</span>
          <span>{preset.label}</span>
        </div>
        <p
          dir={scriptMeta.dir}
          className={`${preset.className} leading-relaxed`}
          style={{ fontSize: `${clampedFontPx}px`, lineHeight: 1.5 }}
        >
          {passage}
        </p>
      </div>
      <div className="absolute bottom-4 left-1/2 -translate-x-1/2 px-4 py-1.5 rounded-full bg-slate-900/10 text-xs font-mono">
        Hold at ~{Math.round(Math.min(1.2, calibration.distanceMeters) * 100)} cm · Est. font {clampedFontPx.toFixed(1)} px
      </div>
    </div>
  );
};

export const AmslerDisplayView: React.FC<{
  config: AmslerConfig;
  calibration: CalibrationData;
  onToggleCell?: (cellKey: string) => void;
}> = ({ config, calibration, onToggleCell }) => {
  const squares = 20; // 20 x 20 squares = 10 cm x 10 cm (5 mm each)
  const targetPx = mmToPx(config.gridSizeCm * 10, calibration.pxPerMm);
  const maxAvail = Math.min(window.innerWidth * 0.82, window.innerHeight * 0.64, 520);
  const sizePx = Math.max(220, Math.min(targetPx, maxAvail));
  const cellPx = sizePx / squares;
  const markedSet = useMemo(() => new Set(config.markedCells), [config.markedCells]);

  const bg = config.inverted ? '#09090b' : '#ffffff';
  const line = config.inverted ? '#e2e8f0' : '#0f172a';
  const dot = config.inverted ? '#ffffff' : '#0f172a';

  return (
    <div className="flex flex-col items-center justify-center w-full h-full px-4 py-8 gap-4" style={{ backgroundColor: config.inverted ? '#020617' : '#ffffff' }}>
      <div
        className="relative shadow-lg border-2 select-none"
        style={{ width: sizePx, height: sizePx, backgroundColor: bg, borderColor: line }}
      >
        <div
          className="grid w-full h-full"
          style={{
            gridTemplateColumns: `repeat(${squares}, 1fr)`,
            gridTemplateRows: `repeat(${squares}, 1fr)`,
          }}
        >
          {Array.from({ length: squares * squares }).map((_, i) => {
            const r = Math.floor(i / squares);
            const c = i % squares;
            const key = `${r},${c}`;
            const marked = markedSet.has(key);
            return (
              <button
                key={key}
                type="button"
                onClick={() => onToggleCell?.(key)}
                className="transition-colors focus:outline-none"
                style={{
                  borderRight: c < squares - 1 ? `1px solid ${line}` : undefined,
                  borderBottom: r < squares - 1 ? `1px solid ${line}` : undefined,
                  backgroundColor: marked ? 'rgba(225, 29, 72, 0.55)' : 'transparent',
                }}
                aria-label={`Grid cell ${r + 1},${c + 1}`}
              />
            );
          })}
        </div>
        {/* Central fixation dot */}
        <div
          className="pointer-events-none absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 rounded-full"
          style={{
            width: Math.max(8, cellPx * 0.55),
            height: Math.max(8, cellPx * 0.55),
            backgroundColor: dot,
          }}
        />
      </div>
      <div className={`text-xs text-center max-w-md ${config.inverted ? 'text-slate-300' : 'text-slate-600'}`}>
        Fixate on the center dot with one eye covered. Tap any square that looks wavy, blurred, or missing.
        {config.markedCells.length > 0 && (
          <span className="ml-2 font-bold text-rose-600">{config.markedCells.length} marked</span>
        )}
      </div>
    </div>
  );
};
