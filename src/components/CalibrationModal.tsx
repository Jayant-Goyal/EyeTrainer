import React, { useEffect, useState } from 'react';
import { Camera, Check, CreditCard, Monitor, Ruler, Sparkles, X } from 'lucide-react';
import type { CalibrationData, PanelType } from '../types';
import {
  CREDIT_CARD_HEIGHT_MM,
  CREDIT_CARD_WIDTH_MM,
  DEVICE_PRESETS,
  RULER_WIDTH_MM,
  computePhysicalScreenInches,
  estimateAutoCalibration,
  formatDistance,
  pxPerMmFromDiagonal,
} from '../lib/calibration';

interface Props {
  calibration: CalibrationData;
  onSave: (cal: CalibrationData) => void;
  onClose: () => void;
  onMeasureWithPhone?: () => void;
}

export const CalibrationModal: React.FC<Props> = ({ calibration, onSave, onClose, onMeasureWithPhone }) => {
  const [tab, setTab] = useState<'auto' | 'manual' | 'card' | 'gamma'>(calibration.method || 'card');
  const [refType, setRefType] = useState<'card' | 'ruler'>('card');
  const [gammaVal, setGammaVal] = useState<number>(calibration.gamma ?? 2.2);
  const [panelType, setPanelType] = useState<PanelType>(calibration.panelType ?? 'auto');
  const [pedestalPct, setPedestalPct] = useState<number>(calibration.perimetryPedestalPct ?? 0);
  const [checks, setChecks] = useState<Record<string, boolean>>({
    nightShift: false,
    brightness: false,
    glare: false,
    lenses: false,
  });
  const minSliderPx = 140;
  const maxSliderPx = Math.max(680, Math.min(1000, typeof window !== 'undefined' ? window.innerWidth - 60 : 820));
  const [cardWidthPx, setCardWidthPx] = useState<number>(() =>
    Math.max(minSliderPx, Math.min(maxSliderPx, Math.round(calibration.pxPerMm * CREDIT_CARD_WIDTH_MM)))
  );
  const [diagonalInput, setDiagonalInput] = useState<string>(
    String(calibration.diagonalInches ?? computePhysicalScreenInches(calibration).diagInches.toFixed(1))
  );
  const [unit, setUnit] = useState<'in' | 'cm'>('in');
  const [distanceM, setDistanceM] = useState<number>(calibration.distanceMeters);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const physical = computePhysicalScreenInches({
    ...calibration,
    pxPerMm:
      tab === 'card'
        ? cardWidthPx / (refType === 'card' ? CREDIT_CARD_WIDTH_MM : RULER_WIDTH_MM)
        : tab === 'manual'
          ? pxPerMmFromDiagonal(
              unit === 'in' ? Number(diagonalInput) || 15.6 : (Number(diagonalInput) || 39.6) / 2.54,
              calibration.screenWidthPx,
              calibration.screenHeightPx
            )
          : calibration.pxPerMm,
  });

  const handleApplyAuto = () => {
    const auto = estimateAutoCalibration();
    onSave({ ...auto, distanceMeters: distanceM, gamma: gammaVal, panelType, perimetryPedestalPct: pedestalPct });
    onClose();
  };

  const handleApplyGamma = () => {
    onSave({
      ...calibration,
      distanceMeters: distanceM,
      gamma: Number(gammaVal.toFixed(2)),
      panelType,
      perimetryPedestalPct: pedestalPct,
      updatedAt: Date.now(),
    });
    onClose();
  };

  const handleApplyManual = () => {
    const val = parseFloat(diagonalInput);
    const diagInches = Number.isFinite(val) && val > 2 ? (unit === 'in' ? val : val / 2.54) : 15.6;
    const pxPerMm = pxPerMmFromDiagonal(diagInches, window.screen.width, window.screen.height);
    onSave({
      pxPerMm,
      method: 'manual',
      diagonalInches: Number(diagInches.toFixed(2)),
      distanceMeters: distanceM,
      gamma: gammaVal,
      panelType,
      perimetryPedestalPct: pedestalPct,
      screenWidthPx: window.screen.width,
      screenHeightPx: window.screen.height,
      devicePixelRatio: window.devicePixelRatio || 1,
      detectedLabel: `Manual ${diagInches.toFixed(1)}" screen`,
      updatedAt: Date.now(),
    });
    onClose();
  };

  const handleApplyCard = () => {
    const mmWidth = refType === 'card' ? CREDIT_CARD_WIDTH_MM : RULER_WIDTH_MM;
    const pxPerMm = Number((cardWidthPx / mmWidth).toFixed(4));
    const estDiag = computePhysicalScreenInches({
      ...calibration,
      pxPerMm,
      screenWidthPx: window.screen.width,
      screenHeightPx: window.screen.height,
    }).diagInches;
    onSave({
      pxPerMm,
      method: 'card',
      diagonalInches: Number(estDiag.toFixed(1)),
      distanceMeters: distanceM,
      gamma: gammaVal,
      panelType,
      perimetryPedestalPct: pedestalPct,
      screenWidthPx: window.screen.width,
      screenHeightPx: window.screen.height,
      devicePixelRatio: window.devicePixelRatio || 1,
      detectedLabel: refType === 'card' ? 'Card-calibrated (true mm)' : 'Ruler-calibrated (true mm)',
      updatedAt: Date.now(),
    });
    onClose();
  };

  const cardAspect = CREDIT_CARD_HEIGHT_MM / CREDIT_CARD_WIDTH_MM;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-3 sm:p-6"
      role="dialog"
      aria-modal="true"
      aria-label="Screen calibration"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-2xl max-h-[92vh] overflow-y-auto bg-white dark:bg-neutral-950 border border-black dark:border-white corner-ticks">
        {/* Header */}
        <div className="sticky top-0 z-10 flex items-center justify-between px-6 py-4 bg-white dark:bg-neutral-950 border-b border-black dark:border-white">
          <div>
            <div className="text-[10px] font-mono uppercase tracking-[0.25em] text-neutral-500">INST // CAL-01</div>
            <h2 className="text-lg font-black uppercase tracking-tight flex items-center gap-2">
              <Ruler className="w-4 h-4" />
              Screen Size &amp; Distance
            </h2>
          </div>
          <button
            onClick={onClose}
            className="p-2 border border-transparent hover:border-black dark:hover:border-white transition"
            aria-label="Close calibration"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 space-y-6">
          {/* Tier tabs */}
          <div className="grid grid-cols-4 border border-black dark:border-white divide-x divide-black dark:divide-white">
            {[
              { id: 'card', label: '01 CARD', icon: CreditCard },
              { id: 'manual', label: '02 SIZE', icon: Monitor },
              { id: 'auto', label: '03 AUTO', icon: Sparkles },
              { id: 'gamma', label: '04 GAMMA', icon: Check },
            ].map((item) => {
              const Icon = item.icon;
              const active = tab === item.id;
              return (
                <button
                  key={item.id}
                  onClick={() => setTab(item.id as 'auto' | 'manual' | 'card' | 'gamma')}
                  className={`flex items-center justify-center gap-1.5 py-3 px-2 text-[10px] font-mono font-bold uppercase tracking-wider transition ${
                    active
                      ? 'bg-black text-white dark:bg-white dark:text-black'
                      : 'hover:bg-neutral-100 dark:hover:bg-neutral-900'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">{item.label}</span>
                </button>
              );
            })}
          </div>

          {/* Tier 3: Visual Card / Ruler */}
          {tab === 'card' && (
            <div className="space-y-4">
              <div className="flex items-center justify-between gap-3 flex-wrap">
                <p className="text-xs font-mono text-neutral-600 dark:text-neutral-400">
                  Match a bank/ID card ({CREDIT_CARD_WIDTH_MM} mm) or 10 cm ruler against the frame.
                </p>
                <div className="inline-flex border border-black dark:border-white divide-x divide-black dark:divide-white text-[10px] font-mono font-bold uppercase">
                  <button
                    onClick={() => {
                      setRefType('card');
                      setCardWidthPx(Math.round((cardWidthPx / RULER_WIDTH_MM) * CREDIT_CARD_WIDTH_MM));
                    }}
                    className={`px-3 py-1.5 ${refType === 'card' ? 'bg-black text-white dark:bg-white dark:text-black' : ''}`}
                  >
                    Card
                  </button>
                  <button
                    onClick={() => {
                      setRefType('ruler');
                      setCardWidthPx(Math.round((cardWidthPx / CREDIT_CARD_WIDTH_MM) * RULER_WIDTH_MM));
                    }}
                    className={`px-3 py-1.5 ${refType === 'ruler' ? 'bg-black text-white dark:bg-white dark:text-black' : ''}`}
                  >
                    10 cm
                  </button>
                </div>
              </div>

              <div className="flex flex-col items-center justify-center border border-dashed border-neutral-500 optical-grid-bg py-8 px-4 overflow-x-auto">
                {refType === 'card' ? (
                  <div
                    className="bg-black dark:bg-white text-white dark:text-black border border-black dark:border-white flex flex-col justify-between p-3.5 shrink-0 transition-[width,height] duration-75"
                    style={{
                      width: `${cardWidthPx}px`,
                      height: `${Math.round(cardWidthPx * cardAspect)}px`,
                    }}
                  >
                    <div className="flex items-center justify-between">
                      <div className="w-8 h-6 border border-current opacity-80" />
                      <span className="text-[10px] font-mono font-bold tracking-widest">85.6 × 54.0 MM</span>
                    </div>
                    <div className="flex items-center justify-between text-[10px] font-mono tracking-widest opacity-80">
                      <span>ISO/IEC 7810 ID-1</span>
                      <span>+</span>
                    </div>
                  </div>
                ) : (
                  <div
                    className="bg-white text-black border-2 border-black flex flex-col justify-between shrink-0"
                    style={{ width: `${cardWidthPx}px`, height: '64px' }}
                  >
                    <div className="flex justify-between w-full px-0.5">
                      {Array.from({ length: 11 }).map((_, cm) => (
                        <div key={cm} className="flex flex-col items-center">
                          <div className="w-[1.5px] h-4 bg-black" />
                          <span className="text-[10px] font-mono font-bold mt-0.5">{cm}</span>
                        </div>
                      ))}
                    </div>
                    <div className="text-center text-[10px] font-mono font-bold uppercase tracking-[0.25em] pb-1">
                      100 MM REFERENCE
                    </div>
                  </div>
                )}
              </div>

              <div className="flex items-center gap-3">
                <button
                  onClick={() => setCardWidthPx((w) => Math.max(minSliderPx, w - 2))}
                  className="w-9 h-9 border border-black dark:border-white text-sm font-mono font-bold hover:bg-black hover:text-white dark:hover:bg-white dark:hover:text-black transition"
                >
                  −
                </button>
                <input
                  type="range"
                  min={minSliderPx}
                  max={maxSliderPx}
                  value={cardWidthPx}
                  onChange={(e) => setCardWidthPx(Number(e.target.value))}
                  className="opti-slider flex-1"
                />
                <button
                  onClick={() => setCardWidthPx((w) => Math.min(maxSliderPx, w + 2))}
                  className="w-9 h-9 border border-black dark:border-white text-sm font-mono font-bold hover:bg-black hover:text-white dark:hover:bg-white dark:hover:text-black transition"
                >
                  +
                </button>
              </div>
              <div className="text-center text-[11px] font-mono text-neutral-500">
                WIDTH: <strong className="text-black dark:text-white">{cardWidthPx}PX</strong> · SCALE:{' '}
                <strong className="text-black dark:text-white">
                  {(cardWidthPx / (refType === 'card' ? CREDIT_CARD_WIDTH_MM : RULER_WIDTH_MM)).toFixed(3)} PX/MM
                </strong>{' '}
                · ZOOM: <strong>100%</strong>
              </div>
            </div>
          )}

          {/* Tier 2: Manual Diagonal */}
          {tab === 'manual' && (
            <div className="space-y-4">
              <div className="flex items-end gap-3">
                <div className="flex-1">
                  <label className="block text-[10px] font-mono font-bold uppercase tracking-widest text-neutral-500 mb-1.5">
                    Screen Diagonal
                  </label>
                  <input
                    type="number"
                    step="0.1"
                    min="3"
                    max="100"
                    value={diagonalInput}
                    onChange={(e) => setDiagonalInput(e.target.value)}
                    className="w-full border border-black dark:border-white bg-transparent px-3.5 py-2.5 text-lg font-mono font-bold focus:outline-none"
                  />
                </div>
                <div className="inline-flex border border-black dark:border-white divide-x divide-black dark:divide-white">
                  {(['in', 'cm'] as const).map((u) => (
                    <button
                      key={u}
                      onClick={() => {
                        if (u === unit) return;
                        const num = parseFloat(diagonalInput);
                        if (Number.isFinite(num)) {
                          setDiagonalInput((u === 'cm' ? num * 2.54 : num / 2.54).toFixed(1));
                        }
                        setUnit(u);
                      }}
                      className={`px-4 py-3 text-xs font-mono font-bold uppercase ${
                        unit === u ? 'bg-black text-white dark:bg-white dark:text-black' : ''
                      }`}
                    >
                      {u}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <div className="text-[10px] font-mono font-bold uppercase tracking-widest text-neutral-500 mb-2">
                  Device Presets
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-4 border-t border-l border-neutral-400 dark:border-neutral-700">
                  {DEVICE_PRESETS.map((preset) => (
                    <button
                      key={preset.id}
                      onClick={() => {
                        setUnit('in');
                        setDiagonalInput(String(preset.diagonalInches));
                      }}
                      className="px-2.5 py-2.5 border-r border-b border-neutral-400 dark:border-neutral-700 text-[11px] font-mono hover:bg-black hover:text-white dark:hover:bg-white dark:hover:text-black transition"
                    >
                      {preset.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* Tier 1: Auto-Detect */}
          {tab === 'auto' && (
            <div className="border border-black dark:border-white divide-y divide-neutral-300 dark:divide-neutral-800 text-xs font-mono">
              <div className="flex justify-between px-4 py-3">
                <span className="text-neutral-500">PROFILE</span>
                <span className="font-bold">{estimateAutoCalibration().detectedLabel}</span>
              </div>
              <div className="flex justify-between px-4 py-3">
                <span className="text-neutral-500">CSS RES</span>
                <span>{window.screen.width} × {window.screen.height} (DPR {(window.devicePixelRatio || 1).toFixed(2)})</span>
              </div>
              <div className="flex justify-between px-4 py-3">
                <span className="text-neutral-500">EST. DIAG</span>
                <span className="font-bold">{estimateAutoCalibration().diagonalInches}"</span>
              </div>
              <div className="px-4 py-3 text-[11px] text-neutral-600 dark:text-neutral-400 bg-neutral-100 dark:bg-neutral-900">
                NOTE: Browsers cannot read physical monitor inches. Use <strong>01 CARD/RULER</strong> once per screen for millimeter accuracy.
              </div>
            </div>
          )}

          {/* Tier 4: Interactive Gray-Blend Gamma Calibrator + Display Integrity Checklist */}
          {tab === 'gamma' && (
            <div className="space-y-4">
              <div className="border border-black dark:border-white p-4 space-y-3">
                <div className="flex items-center justify-between text-xs font-mono">
                  <span className="font-bold uppercase tracking-wider">Display Gamma (Contrast / Gabor)</span>
                  <span className="bg-black text-white dark:bg-white dark:text-black px-2 py-0.5 font-bold">
                    γ = {gammaVal.toFixed(2)}
                  </span>
                </div>
                <p className="text-[11px] font-mono text-neutral-600 dark:text-neutral-400">
                  Step back ~1 m and squint. Slide γ until the solid center box blends seamlessly into the alternating black/white stripes (true 50% linear gray).
                </p>
                <div
                  className="w-full h-36 flex items-center justify-center border border-black dark:border-white"
                  style={{
                    backgroundImage: 'repeating-linear-gradient(to bottom, #000000 0px, #000000 1px, #ffffff 1px, #ffffff 2px)',
                  }}
                >
                  {(() => {
                    const gByte = Math.round(Math.pow(0.5, 1 / gammaVal) * 255);
                    return (
                      <div
                        className="w-28 h-20"
                        style={{ backgroundColor: `rgb(${gByte}, ${gByte}, ${gByte})` }}
                        aria-label="Gamma reference solid gray patch"
                      />
                    );
                  })()}
                </div>
                <div className="flex items-center gap-3">
                  <input
                    type="range"
                    min={1.4}
                    max={3.0}
                    step={0.05}
                    value={gammaVal}
                    onChange={(e) => setGammaVal(Number(e.target.value))}
                    className="opti-slider flex-1"
                  />
                  <button
                    type="button"
                    onClick={() => setGammaVal(2.2)}
                    className="px-2.5 py-1 border border-neutral-400 text-[10px] font-mono uppercase hover:border-black dark:hover:border-white"
                  >
                    Reset 2.2
                  </button>
                </div>
              </div>

              <div className="border border-black dark:border-white p-4 space-y-3 text-xs font-mono">
                <div className="flex items-center justify-between">
                  <span className="font-bold uppercase tracking-wider">Display Panel Profile</span>
                  <span className="text-[10px] text-neutral-500">Logged per session</span>
                </div>
                <div className="grid grid-cols-4 border border-black dark:border-white divide-x divide-black dark:divide-white text-[10px] font-bold">
                  {([
                    ['auto', 'AUTO'],
                    ['lcd', 'LCD'],
                    ['oled', 'OLED'],
                    ['hdr', 'HDR'],
                  ] as [PanelType, string][]).map(([val, lbl]) => (
                    <button
                      key={val}
                      type="button"
                      onClick={() => {
                        setPanelType(val);
                        if (val === 'oled' && pedestalPct === 0) setPedestalPct(4);
                        if (val === 'lcd' && pedestalPct === 4) setPedestalPct(0);
                      }}
                      className={`py-2 uppercase transition ${
                        panelType === val ? 'bg-black text-white dark:bg-white dark:text-black' : ''
                      }`}
                    >
                      {lbl}
                    </button>
                  ))}
                </div>
                <div className="space-y-1">
                  <div className="flex items-center justify-between text-[10px]">
                    <span className="uppercase text-neutral-500">Perimetry Black Pedestal (OLED Crush Guard)</span>
                    <strong>+{pedestalPct}%</strong>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={12}
                    step={1}
                    value={pedestalPct}
                    onChange={(e) => setPedestalPct(Number(e.target.value))}
                    className="opti-slider w-full"
                  />
                  <div className="text-[10px] text-neutral-500">
                    Raises Perimetry background off pure #000000 so dim dots do not crush/smear on OLED panels.
                  </div>
                </div>
              </div>

              <div className="border border-black dark:border-white p-4 space-y-2 text-xs font-mono">
                <div className="text-[10px] font-bold uppercase tracking-widest text-neutral-500">
                  Pre-Test Environment Checklist
                </div>
                {[
                  { key: 'nightShift', label: 'Night Shift / True Tone / Blue-light filter is OFF' },
                  { key: 'brightness', label: 'Screen brightness set steady (75–100%, auto-brightness OFF)' },
                  { key: 'glare', label: 'No window/lamp glare reflecting off the display' },
                  { key: 'lenses', label: 'Wearing usual glasses/contacts (if testing corrected vision)' },
                ].map((item) => (
                  <label key={item.key} className="flex items-center gap-2.5 cursor-pointer py-0.5">
                    <input
                      type="checkbox"
                      checked={Boolean(checks[item.key])}
                      onChange={(e) => setChecks((c) => ({ ...c, [item.key]: e.target.checked }))}
                    />
                    <span className="text-[11px]">{item.label}</span>
                  </label>
                ))}
              </div>
            </div>
          )}

          {/* Viewing Distance */}
          <div className="border border-black dark:border-white p-4 space-y-3">
            <div className="flex items-center justify-between text-xs font-mono">
              <span className="uppercase tracking-widest text-neutral-500">Viewing Distance</span>
              <span className="font-bold">{formatDistance(distanceM)}</span>
            </div>
            <input
              type="range"
              min={0.3}
              max={6.0}
              step={0.1}
              value={distanceM}
              onChange={(e) => setDistanceM(Number(e.target.value))}
              className="opti-slider w-full"
            />
            <div className="flex flex-wrap gap-1.5">
              {[
                { label: '0.4M', v: 0.4 },
                { label: '1.0M', v: 1.0 },
                { label: '2.0M', v: 2.0 },
                { label: '3.0M', v: 3.0 },
                { label: '4.0M', v: 4.0 },
                { label: '6.0M', v: 6.0 },
              ].map((d) => (
                <button
                  key={d.v}
                  onClick={() => setDistanceM(d.v)}
                  className={`px-3 py-1 text-[11px] font-mono font-bold border transition ${
                    Math.abs(distanceM - d.v) < 0.05
                      ? 'bg-black text-white border-black dark:bg-white dark:text-black dark:border-white'
                      : 'border-neutral-400 dark:border-neutral-700 hover:border-black dark:hover:border-white'
                  }`}
                >
                  {d.label}
                </button>
              ))}
            </div>
            {onMeasureWithPhone && (
              <button
                type="button"
                onClick={onMeasureWithPhone}
                className="w-full py-2.5 border border-black dark:border-white bg-neutral-100 dark:bg-neutral-900 hover:bg-black hover:text-white dark:hover:bg-white dark:hover:text-black text-[11px] font-mono font-bold uppercase tracking-wider inline-flex items-center justify-center gap-2 transition"
              >
                <Camera className="w-3.5 h-3.5" />
                Measure Distance With Phone Camera
              </button>
            )}
          </div>

          {/* Readout Strip */}
          <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono bg-neutral-100 dark:bg-neutral-900 border border-neutral-400 dark:border-neutral-700 px-4 py-3">
            <span>
              EST: <strong>{physical.widthCm.toFixed(1)} × {physical.heightCm.toFixed(1)} CM</strong> ({physical.diagInches.toFixed(1)}")
            </span>
            <span>
              20/20 @ {distanceM.toFixed(1)}M ={' '}
              <strong>{(5 * distanceM * 1000 * Math.tan((1 / 60) * (Math.PI / 180))).toFixed(2)} MM</strong>
            </span>
          </div>
        </div>

        {/* Footer */}
        <div className="flex items-center justify-end gap-2 px-6 py-4 border-t border-black dark:border-white bg-neutral-50 dark:bg-neutral-950">
          <button
            onClick={onClose}
            className="px-4 py-2.5 text-xs font-mono font-bold uppercase tracking-widest border border-neutral-400 dark:border-neutral-700 hover:border-black dark:hover:border-white"
          >
            Cancel
          </button>
          <button
            onClick={
              tab === 'card'
                ? handleApplyCard
                : tab === 'manual'
                  ? handleApplyManual
                  : tab === 'gamma'
                    ? handleApplyGamma
                    : handleApplyAuto
            }
            className="inline-flex items-center gap-2 px-5 py-2.5 bg-black dark:bg-white text-white dark:text-black text-xs font-mono font-bold uppercase tracking-widest hover:opacity-80 transition"
          >
            <Check className="w-3.5 h-3.5" />
            Save Calibration
          </button>
        </div>
      </div>
    </div>
  );
};
