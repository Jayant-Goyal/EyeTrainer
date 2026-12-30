import React, { useEffect, useMemo, useRef, useState } from 'react';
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
  VernierConfig,
} from '../../types';
import {
  contrastColorPair,
  logMARToDecimal,
  logMARToSnellen20,
  logMARToSnellen6,
  minDistanceForOptotypePx,
  mmToPx,
  optotypeHeightMm,
  optotypeHeightPx,
  pxPerDegree,
  recommendedDistanceStep,
  wcagContrastRatio,
} from '../../lib/calibration';
import { FONT_PRESETS, ISHIHARA_PLATES, JAEGER_LEVELS, LEGIBILITY_COLOR_PRESETS, SCRIPT_SAMPLES } from '../../lib/catalog';
import { CVD_FILTERS, apcaRatingBadge, calcApcaLc } from '../../lib/colorScience';
import { useWindowSize } from '../../lib/useWindowSize';
import { formatPrecisionBadge, useDisplayPrecision } from '../../lib/displayPrecision';
import { LandoltCSvg, LetterOptotype, TumblingESvg } from '../optotypes/OptotypeGlyph';
import { DitheredContrastCanvas } from '../optotypes/DitheredContrastCanvas';
import { IshiharaPlateCanvas } from '../optotypes/IshiharaPlateCanvas';
import { AstigmatismClockDial, AstigmatismFanDial, DuochromeChart } from '../optotypes/AstigmatismVisual';
import { VernierCanvas } from '../optotypes/VernierCanvas';
import { EtdrsWallChart, type EtdrsRow } from '../optotypes/EtdrsWallChart';

export const AcuityDisplayView: React.FC<{
  config: AcuityConfig;
  calibration: CalibrationData;
  currentItems: string[];
  onSetDistance?: (meters: number) => void;
  etdrsRows?: EtdrsRow[];
  etdrsCorrect?: Set<string>;
  onToggleEtdrsLetter?: (key: string) => void;
  onToggleEtdrsRow?: (rowIdx: number) => void;
}> = ({
  config,
  calibration,
  currentItems,
  onSetDistance,
  etdrsRows,
  etdrsCorrect,
  onToggleEtdrsLetter,
  onToggleEtdrsRow,
}) => {
  const win = useWindowSize();
  const [motionOffsetX, setMotionOffsetX] = useState(0);
  const motionSpeed = config.motionSpeedDegSec ?? 0;

  // Dynamic Visual Acuity (DVA) horizontal glide at calibrated deg/sec
  useEffect(() => {
    if (motionSpeed <= 0 || config.optotypeSet === 'etdrs') {
      setMotionOffsetX(0);
      return;
    }
    const ppd = pxPerDegree(calibration.distanceMeters, calibration.pxPerMm);
    const maxShiftPx = Math.max(40, Math.min(win.width * 0.28, 220));
    const speedPxSec = Math.max(20, ppd * motionSpeed);
    let x = 0;
    let dir = 1;
    let lastNow = performance.now();
    let raf = 0;
    const tick = (now: number) => {
      const dt = Math.min(0.05, Math.max(0.001, (now - lastNow) / 1000));
      lastNow = now;
      x += dir * speedPxSec * dt;
      if (x > maxShiftPx) {
        x = maxShiftPx;
        dir = -1;
      } else if (x < -maxShiftPx) {
        x = -maxShiftPx;
        dir = 1;
      }
      setMotionOffsetX(x);
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [motionSpeed, config.optotypeSet, calibration.distanceMeters, calibration.pxPerMm, win.width]);

  if (config.optotypeSet === 'etdrs' && etdrsRows && etdrsCorrect && onToggleEtdrsLetter && onToggleEtdrsRow) {
    return (
      <EtdrsWallChart
        rows={etdrsRows}
        calibration={calibration}
        markedCorrect={etdrsCorrect}
        onToggleLetter={onToggleEtdrsLetter}
        onToggleRow={onToggleEtdrsRow}
      />
    );
  }
  const dpr = typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1;
  const heightPx = optotypeHeightPx(config.logMAR, calibration.distanceMeters, calibration.pxPerMm);
  const heightMm = optotypeHeightMm(config.logMAR, calibration.distanceMeters);
  const isCrowded = config.showCrowdingBars || config.optotypeSet === 'crowded-sloan';
  // Account for 2.3x total footprint when crowding bars wrap the optotype
  const crowdFactor = isCrowded ? 2.35 : 1;
  const maxByScreen = Math.min(win.width * 0.62, win.height * 0.5) / crowdFactor;
  const clampedPx = Math.max(1, Math.min(heightPx, maxByScreen));
  const isGrid5 = config.optotypeSet === 'tumbling-e' || config.optotypeSet === 'landolt-c';
  const minPhysPx = isGrid5 ? 5 : 7;
  const physPx = heightPx * dpr;
  const isPixelLimited = physPx < minPhysPx;
  const recDist = recommendedDistanceStep(
    minDistanceForOptotypePx(config.logMAR, calibration.pxPerMm, dpr, minPhysPx)
  );

  return (
    <div className="flex flex-col items-center justify-center w-full h-full bg-white text-slate-900 px-6 py-10 pb-20 relative overflow-hidden">
      <div
        className="flex flex-wrap items-center justify-center gap-8 sm:gap-12 will-change-transform"
        style={motionSpeed > 0 ? { transform: `translateX(${motionOffsetX.toFixed(1)}px)` } : undefined}
      >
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
              crowded={isCrowded}
            />
          );
        })}
      </div>

      {/* Subtle calibrated readout footer */}
      <div className="absolute bottom-4 left-1/2 -translate-x-1/2 flex flex-col items-center gap-1.5 max-w-[95%]">
        {isPixelLimited && (
          <div className="flex flex-wrap items-center justify-center gap-2 px-3 py-1 bg-black text-white border border-black text-[10px] font-mono uppercase tracking-wider">
            <span>
              PIXEL LIMIT ({physPx.toFixed(1)}/{minPhysPx} PX) · STEP BACK ≥ {recDist.toFixed(1)}M
            </span>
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
        <div className="flex flex-wrap items-center justify-center gap-3 px-4 py-1.5 bg-white border border-black text-xs font-mono text-black">
          <span>LOGMAR <strong>{config.logMAR.toFixed(2)}</strong></span>
          <span>/</span>
          <span><strong>{logMARToSnellen20(config.logMAR)}</strong> ({logMARToSnellen6(config.logMAR)})</span>
          <span>/</span>
          <span>DEC <strong>{logMARToDecimal(config.logMAR)}</strong></span>
          <span>/</span>
          <span>{heightMm.toFixed(1)}MM ({heightPx.toFixed(1)}PX)</span>
          {motionSpeed > 0 && (
            <>
              <span>/</span>
              <span className="bg-black text-white px-1.5 py-0.5 text-[10px] font-bold">
                DVA {motionSpeed} DEG/S
              </span>
            </>
          )}
          {heightPx > clampedPx + 2 && (
            <span className="bg-black text-white px-1.5 py-0.5 text-[10px] font-bold uppercase">Capped</span>
          )}
        </div>
      </div>
    </div>
  );
};

export const ContrastDisplayView: React.FC<{
  config: ContrastConfig;
  calibration: CalibrationData;
  currentText: string;
  visible?: boolean;
  onSetDistance?: (meters: number) => void;
}> = ({ config, calibration, currentText, visible = true, onSetDistance }) => {
  const win = useWindowSize();
  const precision = useDisplayPrecision();
  const dpr = typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1;
  const pair = contrastColorPair(config.logCS, config.inverted, calibration.gamma ?? 2.2);
  const preset = FONT_PRESETS.find((f) => f.id === config.fontPreset) ?? FONT_PRESETS[0];
  const capPx = optotypeHeightPx(config.letterLogMAR, calibration.distanceMeters, calibration.pxPerMm);
  const maxByScreen = Math.min(win.width * 0.65, win.height * 0.52, 240);
  const basePx = capPx / 0.72;
  const sizePx = Math.max(1, Math.min(maxByScreen, basePx));
  const physCapPx = capPx * dpr;
  const isPixelLimited = physCapPx < 7;
  const recDist = recommendedDistanceStep(
    minDistanceForOptotypePx(config.letterLogMAR, calibration.pxPerMm, dpr, 7)
  );
  const usingFloat16 = config.highPrecision && (precision.float16Canvas || precision.float16FillOnly);
  const precisionBadge = formatPrecisionBadge(precision, config.highPrecision, true);

  return (
    <div
      className="flex flex-col items-center justify-center w-full h-full px-6 py-10 pb-20 relative transition-colors duration-200"
      style={{ backgroundColor: pair.bg }}
    >
      {visible ? (
        <DitheredContrastCanvas
          text={currentText}
          fontSizePx={sizePx}
          cssFamily={preset.cssFamily}
          pair={pair}
          subBitDither={config.subBitDither}
          highPrecision={config.highPrecision}
          gamma={calibration.gamma ?? 2.2}
        />
      ) : (
        <div className="w-2.5 h-2.5 opacity-40" style={{ backgroundColor: config.inverted ? '#ffffff' : '#000000' }} />
      )}

      <div className="absolute bottom-4 left-1/2 -translate-x-1/2 flex flex-col items-center gap-1.5 max-w-[95%]">
        {isPixelLimited && (
          <div className={`flex flex-wrap items-center justify-center gap-2 px-3 py-1 text-[10px] font-mono uppercase tracking-wider border ${
            config.inverted ? 'bg-white text-black border-white' : 'bg-black text-white border-black'
          }`}>
            <span>
              PIXEL LIMIT ({physCapPx.toFixed(1)}/7 PX) · STEP BACK ≥ {recDist.toFixed(1)}M
            </span>
            {onSetDistance && recDist > calibration.distanceMeters + 0.1 && (
              <button
                type="button"
                onClick={() => onSetDistance(recDist)}
                className={`px-1.5 py-0.5 font-bold hover:opacity-80 ${
                  config.inverted ? 'bg-black text-white' : 'bg-white text-black'
                }`}
              >
                SET {recDist.toFixed(1)}M
              </button>
            )}
          </div>
        )}
        <div
          className={`flex flex-wrap items-center justify-center gap-3 px-4 py-1.5 text-xs font-mono border ${
            config.inverted
              ? 'bg-neutral-900 border-neutral-500 text-neutral-200'
              : 'bg-white border-black text-black'
          }`}
        >
          <span>LOGCS <strong>{config.logCS.toFixed(2)}</strong></span>
          <span>/</span>
          <span>WEBER <strong>{(usingFloat16 ? pair.nominalPct : pair.contrastPct).toFixed(2)}%</strong></span>
          <span>/</span>
          <span className={`px-1.5 py-0.5 text-[10px] font-bold ${
            usingFloat16
              ? config.inverted ? 'bg-white text-black' : 'bg-black text-white'
              : config.inverted ? 'border border-neutral-500 text-neutral-300' : 'border border-neutral-400 text-neutral-700'
          }`}>
            {precisionBadge}
          </span>
          {!usingFloat16 && (
            <>
              <span>/</span>
              <span>
                {pair.isSubBit && config.subBitDither
                  ? `DITHER ${Math.round((1 - pair.ditherProbLo) * 100)}% OF 1/255`
                  : `${pair.deltaSteps}/255${pair.atBitLimit ? ' FLOOR' : ''}`}
              </span>
            </>
          )}
          <span>/</span>
          <span>LOGMAR {config.letterLogMAR.toFixed(1)} ({capPx.toFixed(1)}PX)</span>
          {config.flashMs > 0 && <span>/ {config.flashMs}MS</span>}
        </div>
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
  const lc = calcApcaLc(fg, bg);
  const apca = apcaRatingBadge(lc);
  const physMm = config.fontSizePx / calibration.pxPerMm;
  const cvd = CVD_FILTERS[config.cvdMode] ?? CVD_FILTERS.normal;
  const cvdFilterId = 'opti-cvd-filter';

  const wcagBadge =
    contrastRatio >= 7
      ? { label: 'AAA', cls: 'bg-black text-white' }
      : contrastRatio >= 4.5
        ? { label: 'AA', cls: 'bg-neutral-700 text-white' }
        : contrastRatio >= 3
          ? { label: 'AA LG', cls: 'bg-neutral-400 text-black' }
          : { label: 'LOW', cls: 'border border-dashed border-black text-black' };

  const matrixPairs = [
    { label: 'Custom Active', fg, bg },
    ...LEGIBILITY_COLOR_PRESETS.filter((p) => !(p.fg === fg && p.bg === bg)).slice(0, 5),
  ];

  const [noiseTick, setNoiseTick] = useState(0);
  useEffect(() => {
    if (config.noisePct <= 0) return;
    const iv = window.setInterval(() => setNoiseTick((t) => (t + 1) % 9999), 110);
    return () => window.clearInterval(iv);
  }, [config.noisePct]);

  const glareAlpha = Math.max(0, Math.min(1, config.glarePct / 100));
  const noiseAlpha = Math.max(0, Math.min(0.8, (config.noisePct / 100) * 0.55));
  const filterStyle = cvd.matrix ? `url(#${cvdFilterId})` : undefined;

  return (
    <div
      className="flex flex-col w-full h-full relative transition-colors duration-200 overflow-hidden"
      style={{ backgroundColor: bg }}
    >
      {/* Hidden SVG color-matrix definition for live CVD simulation */}
      {cvd.matrix && (
        <svg className="absolute w-0 h-0 pointer-events-none" aria-hidden="true">
          <defs>
            <filter id={cvdFilterId}>
              <feColorMatrix type="matrix" values={cvd.matrix} />
            </filter>
          </defs>
        </svg>
      )}

      {/* Optional animated background grain noise */}
      {noiseAlpha > 0 && (
        <div
          className="pointer-events-none absolute inset-0"
          style={{
            opacity: noiseAlpha,
            backgroundImage: `repeating-radial-gradient(circle at ${(noiseTick * 37) % 100}% ${(noiseTick * 53) % 100}%, #000000 0, #ffffff 2px, transparent 4px)`,
            backgroundSize: '18px 18px',
          }}
        />
      )}

      {/* Optional glare halo ring */}
      {glareAlpha > 0 && (
        <div
          className="pointer-events-none absolute inset-0"
          style={{
            background: `radial-gradient(circle at 50% 50%, rgba(255,255,255,${(glareAlpha * 0.15).toFixed(2)}) 10%, rgba(255,255,255,${(glareAlpha * 0.92).toFixed(2)}) 34%, transparent 70%)`,
          }}
        />
      )}

      <div
        className="relative z-10 flex-1 overflow-auto flex items-center justify-center px-6 sm:px-12 py-10 pb-20"
        style={{ filter: filterStyle }}
      >
        {config.matrixView ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 w-full max-w-5xl">
            {matrixPairs.map((mp, idx) => {
              const mpWcag = wcagContrastRatio(mp.fg, mp.bg);
              const mpLc = calcApcaLc(mp.fg, mp.bg);
              const mpBadge = apcaRatingBadge(mpLc);
              return (
                <div
                  key={`${mp.label}-${idx}`}
                  className="border-2 border-black p-4 flex flex-col justify-between gap-3 min-h-[150px]"
                  style={{ backgroundColor: mp.bg, color: mp.fg }}
                >
                  <div
                    dir={scriptMeta.dir}
                    className={`${preset.className} break-words line-clamp-3`}
                    style={{
                      fontSize: `${Math.max(14, Math.min(34, config.fontSizePx * 0.55))}px`,
                      fontWeight: config.fontWeight,
                      letterSpacing: `${config.letterSpacingEm}em`,
                      textTransform: config.uppercase ? 'uppercase' : 'none',
                      filter: config.blurPx > 0 ? `blur(${config.blurPx}px)` : 'none',
                    }}
                  >
                    {config.text || 'Sample Legibility Text'}
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-1 bg-white text-black px-2 py-1 border border-black text-[10px] font-mono">
                    <span className="font-bold uppercase truncate max-w-[110px]">{mp.label}</span>
                    <span>W {mpWcag.toFixed(1)}:1 · Lc {Math.round(Math.abs(mpLc))} ({mpBadge.label.replace('LC ', '')})</span>
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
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
        )}
      </div>

      {config.showBaselineInfo && (
        <div className="z-20 absolute bottom-3 left-1/2 -translate-x-1/2 flex flex-wrap items-center justify-center gap-2 px-4 py-1.5 bg-white text-black border border-black text-[11px] font-mono max-w-[95%]">
          <span className="uppercase">{preset.label}</span>
          <span>/</span>
          <span>{config.fontSizePx}PX ({physMm.toFixed(1)}MM)</span>
          <span>/</span>
          <span>WCAG <strong>{contrastRatio.toFixed(2)}:1</strong></span>
          <span className={`px-1.5 py-0.5 text-[10px] font-bold ${wcagBadge.cls}`}>
            {wcagBadge.label}
          </span>
          <span>/</span>
          <span>APCA <strong>Lc {Math.round(lc)}</strong> ({apca.label})</span>
          {config.cvdMode !== 'normal' && (
            <>
              <span>/</span>
              <span className="bg-black text-white px-1.5 py-0.5 text-[10px] font-bold">
                SIM: {cvd.short}
              </span>
            </>
          )}
          {config.blurPx > 0 && <span>/ BLUR {config.blurPx.toFixed(1)}PX</span>}
          {config.noisePct > 0 && <span>/ NOISE {config.noisePct}%</span>}
          {config.glarePct > 0 && <span>/ GLARE {config.glarePct}%</span>}
        </div>
      )}
    </div>
  );
};

export const ColorVisionDisplayView: React.FC<{
  config: ColorVisionConfig;
}> = ({ config }) => {
  const win = useWindowSize();
  const plates = useMemo(() => {
    if (config.filterType === 'all') return ISHIHARA_PLATES;
    return ISHIHARA_PLATES.filter((p) => p.type === 'control' || p.type === config.filterType);
  }, [config.filterType]);

  const idx = Math.max(0, Math.min(plates.length - 1, config.plateIndex));
  const plate = plates[idx];
  const plateSize = Math.min(400, Math.max(220, Math.min(win.width * 0.72, win.height * 0.56)));

  return (
    <div className="flex flex-col items-center justify-center w-full h-full bg-white text-slate-900 px-6 py-10 gap-5">
      <div className="text-xs font-bold uppercase tracking-widest text-slate-500">
        Plate {idx + 1} of {plates.length} · {plate.type === 'control' ? 'Control' : plate.type === 'tritan' ? 'Blue-Yellow (Tritan)' : 'Red-Green'}
      </div>
      <IshiharaPlateCanvas
        plate={plate}
        sizePx={plateSize}
        density={config.density}
        seedOffset={config.seedOffset}
      />
      <p className="text-xs text-slate-500 max-w-md text-center">
        View straight-on in even lighting with Night Shift / blue-light filters disabled. Enter the number seen (or &quot;Nothing&quot;) on your remote.
      </p>
    </div>
  );
};

export const AstigmatismDisplayView: React.FC<{
  config: AstigmatismConfig;
  calibration: CalibrationData;
  onSelectHour?: (hour: number) => void;
  onSelectFanAxis?: (deg: number) => void;
}> = ({ config, calibration, onSelectHour, onSelectFanAxis }) => {
  const win = useWindowSize();
  const dpr = typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1;
  const dialSize = Math.min(440, Math.max(240, Math.min(win.width * 0.78, win.height * 0.6)));
  const fanSize = Math.min(560, Math.max(280, Math.min(win.width * 0.85, win.height * 0.78)));
  const duoPx = optotypeHeightPx(config.duoLogMAR, calibration.distanceMeters, calibration.pxPerMm);
  const duoPixelLimited = duoPx * dpr < 7;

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
              <p className="text-xs font-mono font-bold uppercase text-black">
                Selected axis: {config.highlightedHour} o&apos;clock (~{(config.highlightedHour % 6) * 30}° meridian)
              </p>
            ) : (
              <p className="text-xs text-slate-500">
                Tap a clock hour on screen or select via your remote if one meridian stands out darker.
              </p>
            )}
          </div>
        </>
      ) : config.subMode === 'fan' ? (
        <>
          <AstigmatismFanDial
            sizePx={fanSize}
            selectedAxisDeg={config.fanAxisDeg}
            onSelectAxis={onSelectFanAxis}
          />
          <div className="text-center space-y-1 font-mono">
            <p className="text-xs font-bold uppercase text-black">
              5° Fine Axis Fan — Selected Meridian: {config.fanAxisDeg}°
            </p>
            <p className="text-[11px] text-neutral-500">
              Tap any spoke or step ±5° on Remote / controls to pinpoint the sharpest, blackest line.
            </p>
          </div>
        </>
      ) : (
        <>
          <DuochromeChart optotypeSizePx={duoPx} />
          <p className="text-sm font-medium text-slate-700 text-center max-w-lg">
            Which luminance-matched background shows sharper, blacker letters — <strong>Red</strong>, <strong>Green</strong>, or <strong>Equal</strong>?
          </p>
          <div className="flex flex-wrap items-center justify-center gap-2 text-[11px] font-mono">
            <span className="px-2.5 py-1 border border-black bg-white">
              LOGMAR {config.duoLogMAR.toFixed(1)} / {duoPx.toFixed(1)}PX
            </span>
            {duoPixelLimited && (
              <span className="px-2.5 py-1 bg-black text-white uppercase">
                Pixel limit — increase distance or size
              </span>
            )}
          </div>
        </>
      )}
    </div>
  );
};

export const NearReadingDisplayView: React.FC<{
  config: NearReadingConfig;
  calibration: CalibrationData;
}> = ({ config, calibration }) => {
  const dpr = typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1;
  const level = JAEGER_LEVELS[Math.max(0, Math.min(JAEGER_LEVELS.length - 1, config.jaegerIndex))];
  const preset = FONT_PRESETS.find((f) => f.id === config.fontPreset) ?? FONT_PRESETS[4];
  const scriptMeta = SCRIPT_SAMPLES[config.script];
  const passage = config.customPassage.trim() || scriptMeta.readingPassage;

  const isClampedDistance = calibration.distanceMeters > 1.2;
  const effDistance = Math.min(1.2, calibration.distanceMeters);
  // Scale physical cap height linearly from calibrated 40 cm Jaeger table
  const capHeightMm = level.capHeightMmAt40cm * (effDistance / 0.4);
  const capHeightPx = mmToPx(capHeightMm, calibration.pxPerMm);
  const capPx = capHeightPx / 0.68;
  const clampedFontPx = Math.max(1, Math.min(72, capPx));
  const physCapPx = capHeightPx * dpr;
  const isPixelLimited = physCapPx < 7;

  const themeClass =
    config.theme === 'dark'
      ? 'bg-neutral-950 text-neutral-100'
      : config.theme === 'sepia'
        ? 'bg-[#fbf3e4] text-[#3b2f2f]'
        : 'bg-white text-slate-900';

  const pillClass =
    config.theme === 'dark'
      ? 'bg-neutral-900 text-neutral-200 border border-neutral-500'
      : 'bg-white text-black border border-black';

  return (
    <div className={`flex flex-col items-center justify-center w-full h-full px-8 sm:px-14 py-12 pb-20 relative transition-colors overflow-auto ${themeClass}`}>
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
      <div className="absolute bottom-4 left-1/2 -translate-x-1/2 flex flex-col items-center gap-1.5 max-w-[95%]">
        {isPixelLimited && (
          <div className="px-3 py-1 bg-black text-white border border-black text-[10px] font-mono uppercase tracking-wider text-center">
            PIXEL LIMIT ({physCapPx.toFixed(1)}/7 PX CAP) — TOO FINE FOR SCREEN PPI AT {Math.round(effDistance * 100)} CM
          </div>
        )}
        <div className={`px-4 py-1.5 text-xs font-mono text-center ${pillClass}`}>
          {Math.round(effDistance * 100)} CM{isClampedDistance ? ' (CAPPED FROM FAR CAL.)' : ''} / FONT {clampedFontPx.toFixed(1)} PX / CAP {capHeightMm.toFixed(2)} MM
        </div>
      </div>
    </div>
  );
};

export const AmslerDisplayView: React.FC<{
  config: AmslerConfig;
  calibration: CalibrationData;
  onToggleCell?: (cellKey: string) => void;
}> = ({ config, calibration, onToggleCell }) => {
  const win = useWindowSize();
  const isDrawingRef = useRef(false);
  const squares = 20; // 20 x 20 squares = 10 cm x 10 cm (5 mm each)
  const targetPx = mmToPx(config.gridSizeCm * 10, calibration.pxPerMm);
  const maxAvail = Math.min(win.width * 0.82, win.height * 0.62, 520);
  const sizePx = Math.max(100, Math.min(targetPx, maxAvail));
  const isShrunk = targetPx > maxAvail + 4;
  const actualCm = (sizePx / calibration.pxPerMm) / 10;
  const cellPx = sizePx / squares;
  const markedSet = useMemo(() => new Set(config.markedCells), [config.markedCells]);

  const bg = config.inverted ? '#09090b' : '#ffffff';
  const line = config.inverted ? '#e2e8f0' : '#0f172a';
  const dot = config.inverted ? '#ffffff' : '#0f172a';

  return (
    <div
      className="flex flex-col items-center justify-center w-full h-full px-4 py-8 gap-3 select-none"
      style={{ backgroundColor: config.inverted ? '#020617' : '#ffffff' }}
      onPointerUp={() => {
        isDrawingRef.current = false;
      }}
      onPointerLeave={() => {
        isDrawingRef.current = false;
      }}
    >
      {isShrunk && (
        <div className="px-3 py-1 bg-black text-white border border-black text-[10px] font-mono uppercase tracking-wider">
          Scaled to {actualCm.toFixed(1)}×{actualCm.toFixed(1)} cm (target {config.gridSizeCm}×{config.gridSizeCm} cm)
        </div>
      )}
      <div
        className="relative shadow-lg border-2 select-none touch-none"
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
                onPointerDown={() => {
                  isDrawingRef.current = true;
                  onToggleCell?.(key);
                }}
                onPointerEnter={() => {
                  if (isDrawingRef.current) onToggleCell?.(key);
                }}
                className="transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-black"
                style={{
                  borderRight: c < squares - 1 ? `1px solid ${line}` : undefined,
                  borderBottom: r < squares - 1 ? `1px solid ${line}` : undefined,
                  backgroundColor: marked ? (config.inverted ? 'rgba(255, 255, 255, 0.55)' : 'rgba(0, 0, 0, 0.45)') : 'transparent',
                }}
                aria-label={`Grid cell ${r + 1},${c + 1}${marked ? ' (marked)' : ''}`}
              />
            );
          })}
        </div>
        {/* Central fixation dot centered cleanly on intersection */}
        <div
          className="pointer-events-none absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 rounded-full"
          style={{
            width: Math.max(8, cellPx * 0.55),
            height: Math.max(8, cellPx * 0.55),
            backgroundColor: dot,
          }}
        />
      </div>
      <div className={`text-xs font-mono text-center max-w-md ${config.inverted ? 'text-neutral-300' : 'text-neutral-600'}`}>
        Fixate center dot with one eye covered. Tap or drag distorted/missing squares.
        {config.markedCells.length > 0 && (
          <span className="ml-2 font-bold bg-black text-white px-1.5 py-0.5">{config.markedCells.length} MARKED</span>
        )}
      </div>
    </div>
  );
};

export const VernierDisplayView: React.FC<{
  config: VernierConfig;
  calibration: CalibrationData;
  offsetSign: -1 | 1;
}> = ({ config, calibration, offsetSign }) => {
  const dpr = typeof window !== 'undefined' ? Math.min(window.devicePixelRatio || 1, 2) : 1;
  const pxPerArcmin = ((Math.max(0.2, calibration.distanceMeters) * 1000 * Math.tan(Math.PI / 180)) * calibration.pxPerMm) / 60;
  const offsetPhysPx = config.offsetArcmin * pxPerArcmin * dpr;

  return (
    <div className="flex flex-col items-center justify-center w-full h-full bg-white text-black px-6 py-10 pb-20 relative">
      <VernierCanvas config={config} calibration={calibration} offsetSign={offsetSign} />
      <div className="absolute bottom-4 left-1/2 -translate-x-1/2 flex flex-wrap items-center justify-center gap-3 px-4 py-1.5 bg-white border border-black text-xs font-mono text-black max-w-[95%]">
        <span>
          OFFSET <strong>{config.offsetArcmin.toFixed(2)}′</strong> ({Math.round(config.offsetArcmin * 60)}″)
        </span>
        <span>/</span>
        <span>{offsetPhysPx.toFixed(2)} PHYS PX (SUB-PX AA)</span>
        <span>/</span>
        <span>{config.barOrientation === 'vertical' ? 'TOP BAR ← / →' : 'LEFT BAR ↑ / ↓'}</span>
      </div>
    </div>
  );
};
