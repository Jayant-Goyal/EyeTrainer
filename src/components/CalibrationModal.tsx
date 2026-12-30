import React, { useEffect, useState } from 'react';
import { Check, CreditCard, Monitor, Ruler, Sparkles, X } from 'lucide-react';
import type { CalibrationData } from '../types';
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
}

export const CalibrationModal: React.FC<Props> = ({ calibration, onSave, onClose }) => {
  const [tab, setTab] = useState<'auto' | 'manual' | 'card'>(calibration.method || 'card');
  const [refType, setRefType] = useState<'card' | 'ruler'>('card');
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
    onSave({ ...auto, distanceMeters: distanceM });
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
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-xs p-3 sm:p-6"
      role="dialog"
      aria-modal="true"
      aria-label="Screen calibration"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-2xl max-h-[92vh] overflow-y-auto rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 shadow-2xl">
        {/* Header */}
        <div className="sticky top-0 z-10 flex items-center justify-between px-6 py-4 bg-white/95 dark:bg-slate-900/95 backdrop-blur border-b border-slate-200 dark:border-slate-800">
          <div>
            <h2 className="text-lg font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <Ruler className="w-5 h-5 text-emerald-600" />
              Screen Size &amp; Viewing Distance
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Calibrate once for mathematically accurate Snellen, LogMAR, Jaeger &amp; Amsler sizes.
            </p>
          </div>
          <button
            onClick={onClose}
            className="p-2 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-500"
            aria-label="Close calibration"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 space-y-6">
          {/* Tier tabs */}
          <div className="grid grid-cols-3 gap-2 p-1 rounded-2xl bg-slate-100 dark:bg-slate-800">
            {[
              { id: 'card', label: 'Card / Ruler', icon: CreditCard },
              { id: 'manual', label: 'Manual Size', icon: Monitor },
              { id: 'auto', label: 'Auto-Detect', icon: Sparkles },
            ].map((item) => {
              const Icon = item.icon;
              const active = tab === item.id;
              return (
                <button
                  key={item.id}
                  onClick={() => setTab(item.id as 'auto' | 'manual' | 'card')}
                  className={`flex items-center justify-center gap-2 py-2.5 px-3 rounded-xl text-xs sm:text-sm font-semibold transition ${
                    active
                      ? 'bg-white dark:bg-slate-900 text-emerald-700 dark:text-emerald-400 shadow-sm'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  <Icon className="w-4 h-4" />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </div>

          {/* Tier 3: Visual Card / Ruler */}
          {tab === 'card' && (
            <div className="space-y-4">
              <div className="flex items-center justify-between gap-3 flex-wrap">
                <p className="text-sm text-slate-600 dark:text-slate-300">
                  Hold a standard bank/ID card ({CREDIT_CARD_WIDTH_MM} mm wide) or a ruler against your screen and match the box width.
                </p>
                <div className="inline-flex rounded-xl bg-slate-100 dark:bg-slate-800 p-0.5 text-xs font-semibold">
                  <button
                    onClick={() => {
                      setRefType('card');
                      setCardWidthPx(Math.round((cardWidthPx / RULER_WIDTH_MM) * CREDIT_CARD_WIDTH_MM));
                    }}
                    className={`px-3 py-1.5 rounded-lg ${refType === 'card' ? 'bg-white dark:bg-slate-900 shadow text-emerald-700' : 'text-slate-500'}`}
                  >
                    Credit Card
                  </button>
                  <button
                    onClick={() => {
                      setRefType('ruler');
                      setCardWidthPx(Math.round((cardWidthPx / CREDIT_CARD_WIDTH_MM) * RULER_WIDTH_MM));
                    }}
                    className={`px-3 py-1.5 rounded-lg ${refType === 'ruler' ? 'bg-white dark:bg-slate-900 shadow text-emerald-700' : 'text-slate-500'}`}
                  >
                    10 cm Ruler
                  </button>
                </div>
              </div>

              <div className="flex flex-col items-center justify-center rounded-2xl border-2 border-dashed border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60 py-8 px-4 overflow-x-auto">
                {refType === 'card' ? (
                  <div
                    className="rounded-xl bg-gradient-to-br from-emerald-600 via-teal-600 to-indigo-600 text-white shadow-lg flex flex-col justify-between p-3.5 shrink-0 transition-[width,height] duration-75"
                    style={{
                      width: `${cardWidthPx}px`,
                      height: `${Math.round(cardWidthPx * cardAspect)}px`,
                    }}
                  >
                    <div className="flex items-center justify-between">
                      <div className="w-8 h-6 rounded bg-amber-200/90 border border-amber-300" />
                      <span className="text-[10px] font-bold tracking-widest opacity-85">85.6 × 54.0 mm</span>
                    </div>
                    <div className="text-[11px] font-mono tracking-wider opacity-90">ISO/IEC 7810 ID-1</div>
                  </div>
                ) : (
                  <div
                    className="rounded-lg bg-amber-100 border-2 border-amber-500 text-amber-950 shadow-inner flex flex-col justify-between shrink-0"
                    style={{ width: `${cardWidthPx}px`, height: '66px' }}
                  >
                    <div className="flex justify-between w-full px-0.5">
                      {Array.from({ length: 11 }).map((_, cm) => (
                        <div key={cm} className="flex flex-col items-center">
                          <div className="w-[1.5px] h-4 bg-amber-900" />
                          <span className="text-[10px] font-bold mt-0.5">{cm}</span>
                        </div>
                      ))}
                    </div>
                    <div className="text-center text-[10px] font-bold uppercase tracking-widest pb-1">
                      10 cm (100 mm)
                    </div>
                  </div>
                )}
              </div>

              <div className="flex items-center gap-3">
                <button
                  onClick={() => setCardWidthPx((w) => Math.max(minSliderPx, w - 2))}
                  className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-sm font-bold hover:bg-slate-50 dark:hover:bg-slate-800"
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
                  className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-sm font-bold hover:bg-slate-50 dark:hover:bg-slate-800"
                >
                  +
                </button>
              </div>
              <div className="text-center text-xs text-slate-500">
                Width: <strong className="text-slate-800 dark:text-slate-200">{cardWidthPx} CSS px</strong> · Scale:{' '}
                <strong className="text-emerald-700 dark:text-emerald-400">
                  {(cardWidthPx / (refType === 'card' ? CREDIT_CARD_WIDTH_MM : RULER_WIDTH_MM)).toFixed(3)} px/mm
                </strong>
                {' '}· Keep browser zoom at <strong>100%</strong>.
              </div>
            </div>
          )}

          {/* Tier 2: Manual Diagonal */}
          {tab === 'manual' && (
            <div className="space-y-4">
              <div className="flex items-end gap-3">
                <div className="flex-1">
                  <label className="block text-xs font-semibold uppercase tracking-wider text-slate-500 mb-1.5">
                    Screen Diagonal Size
                  </label>
                  <input
                    type="number"
                    step="0.1"
                    min="3"
                    max="100"
                    value={diagonalInput}
                    onChange={(e) => setDiagonalInput(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3.5 py-2.5 text-base font-semibold focus:outline-none focus:ring-2 focus:ring-emerald-500"
                  />
                </div>
                <div className="inline-flex rounded-xl bg-slate-100 dark:bg-slate-800 p-1">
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
                      className={`px-3.5 py-2 rounded-lg text-sm font-bold ${
                        unit === u ? 'bg-white dark:bg-slate-900 text-emerald-700 shadow-sm' : 'text-slate-500'
                      }`}
                    >
                      {u}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <div className="text-xs font-semibold uppercase tracking-wider text-slate-500 mb-2">Quick Presets</div>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  {DEVICE_PRESETS.map((preset) => (
                    <button
                      key={preset.id}
                      onClick={() => {
                        setUnit('in');
                        setDiagonalInput(String(preset.diagonalInches));
                      }}
                      className="px-2.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 hover:border-emerald-500 text-xs font-medium text-slate-700 dark:text-slate-200 text-center transition"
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
            <div className="rounded-2xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/50 p-4 space-y-2 text-sm">
              <div className="flex justify-between">
                <span className="text-slate-500">Detected Profile</span>
                <span className="font-semibold text-slate-900 dark:text-white">{estimateAutoCalibration().detectedLabel}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">CSS Resolution</span>
                <span className="font-mono text-slate-800 dark:text-slate-200">
                  {window.screen.width} × {window.screen.height} px (DPR {(window.devicePixelRatio || 1).toFixed(2)})
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Estimated Physical Size</span>
                <span className="font-semibold text-emerald-700 dark:text-emerald-400">
                  {estimateAutoCalibration().diagonalInches}" diagonal
                </span>
              </div>
              <p className="text-xs text-amber-700 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 rounded-xl p-2.5 mt-2">
                Note: Browsers cannot directly read physical monitor inches. For clinical-style accuracy, use the{' '}
                <strong>Card / Ruler</strong> tab once per device.
              </p>
            </div>
          )}

          {/* Viewing Distance (shared across all tiers) */}
          <div className="rounded-2xl border border-slate-200 dark:border-slate-700 p-4 space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold uppercase tracking-wider text-slate-500">
                Viewing Distance from Display
              </span>
              <span className="text-sm font-bold text-indigo-700 dark:text-indigo-400">{formatDistance(distanceM)}</span>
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
                { label: '40 cm (Reading)', v: 0.4 },
                { label: '1 m', v: 1.0 },
                { label: '2 m', v: 2.0 },
                { label: '3 m (10 ft)', v: 3.0 },
                { label: '4 m', v: 4.0 },
                { label: '6 m (20 ft)', v: 6.0 },
              ].map((d) => (
                <button
                  key={d.v}
                  onClick={() => setDistanceM(d.v)}
                  className={`px-2.5 py-1 rounded-lg text-xs font-semibold border transition ${
                    Math.abs(distanceM - d.v) < 0.05
                      ? 'bg-indigo-600 text-white border-indigo-600'
                      : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:border-indigo-400'
                  }`}
                >
                  {d.label}
                </button>
              ))}
            </div>
          </div>

          {/* Computed preview strip */}
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-900 rounded-2xl px-4 py-3 text-emerald-900 dark:text-emerald-200">
            <span>
              Est. screen: <strong>{physical.widthCm.toFixed(1)} × {physical.heightCm.toFixed(1)} cm</strong> ({physical.diagInches.toFixed(1)}")
            </span>
            <span>
              20/20 letter @ {distanceM.toFixed(1)}m ={' '}
              <strong>{(5 * distanceM * 1000 * Math.tan((1 / 60) * (Math.PI / 180))).toFixed(2)} mm</strong> tall
            </span>
          </div>
        </div>

        {/* Footer */}
        <div className="flex items-center justify-end gap-2 px-6 py-4 border-t border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900">
          <button
            onClick={onClose}
            className="px-4 py-2 rounded-xl text-sm font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-slate-800"
          >
            Cancel
          </button>
          <button
            onClick={tab === 'card' ? handleApplyCard : tab === 'manual' ? handleApplyManual : handleApplyAuto}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-bold shadow-sm transition"
          >
            <Check className="w-4 h-4" />
            Save Calibration
          </button>
        </div>
      </div>
    </div>
  );
};
