import React from 'react';
import {
  AccommodativeConfig,
  AcuityConfig,
  AmslerConfig,
  AstigmatismConfig,
  BreakCoachConfig,
  ColorVisionConfig,
  ContrastConfig,
  CrowdingConfig,
  FlashMemoryConfig,
  FontPresetId,
  GaborConfig,
  LegibilityConfig,
  ModeId,
  NearReadingConfig,
  OptotypeSet,
  PeripheralConfig,
  PromptDescriptor,
  SaccadesConfig,
  ScriptId,
} from '../types';
import { FONT_PRESETS, JAEGER_LEVELS, LEGIBILITY_COLOR_PRESETS, SCRIPT_SAMPLES, SLOAN_LETTERS } from '../lib/catalog';
import { ArrowDown, ArrowLeft, ArrowRight, ArrowUp, CheckCircle2, RotateCcw } from 'lucide-react';

interface Props {
  mode: ModeId;
  prompt: PromptDescriptor;
  acuity: AcuityConfig;
  contrast: ContrastConfig;
  legibility: LegibilityConfig;
  colorVision: ColorVisionConfig;
  astigmatism: AstigmatismConfig;
  nearReading: NearReadingConfig;
  amsler: AmslerConfig;
  saccades: SaccadesConfig;
  accommodative: AccommodativeConfig;
  peripheral: PeripheralConfig;
  gabor: GaborConfig;
  crowding: CrowdingConfig;
  breakCoach: BreakCoachConfig;
  flashMemory: FlashMemoryConfig;
  onPatch: (section: string, patch: Record<string, unknown>) => void;
  onAnswer: (val: string) => void;
  onReset: () => void;
  onFinish: () => void;
  onNext: () => void;
}

export const DisplayModeControls: React.FC<Props> = ({
  mode,
  prompt,
  acuity,
  contrast,
  legibility,
  colorVision,
  astigmatism,
  nearReading,
  amsler,
  saccades,
  accommodative,
  peripheral,
  gabor,
  crowding,
  breakCoach,
  flashMemory,
  onPatch,
  onAnswer,
  onReset,
  onFinish,
  onNext,
}) => {
  const [flashInput, setFlashInput] = React.useState('');

  return (
    <aside className="w-full lg:w-80 shrink-0 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 space-y-4 overflow-y-auto max-h-[calc(100vh-110px)] shadow-sm">
      {/* Live status */}
      <div className="rounded-2xl bg-slate-50 dark:bg-slate-800/60 p-3 flex items-center justify-between text-xs">
        <div>
          <div className="font-bold text-slate-800 dark:text-slate-100">{prompt.promptLabel}</div>
          {prompt.currentMetric && (
            <div className="font-mono text-emerald-700 dark:text-emerald-400 font-bold">{prompt.currentMetric}</div>
          )}
        </div>
        <div className="text-right font-mono text-slate-500">
          {prompt.trialIndex !== undefined && prompt.totalTrials !== undefined && (
            <div>{prompt.trialIndex}/{prompt.totalTrials}</div>
          )}
          {prompt.score !== undefined && <div>Score: {prompt.score}</div>}
        </div>
      </div>

      {/* Mode-specific configuration */}
      {mode === 'acuity' && (
        <div className="space-y-3 text-xs">
          <div>
            <label className="block font-bold uppercase tracking-wider text-slate-500 mb-1">Optotype Set</label>
            <select
              value={acuity.optotypeSet}
              onChange={(e) => onPatch('acuity', { optotypeSet: e.target.value as OptotypeSet })}
              className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent"
            >
              <option value="tumbling-e">Tumbling E (4-dir)</option>
              <option value="landolt-c">Landolt C (ring gap)</option>
              <option value="sloan">Sloan Letters</option>
              <option value="crowded-sloan">Crowded Sloan</option>
              <option value="numbers">Numbers (2–9)</option>
            </select>
          </div>
          <div className="grid grid-cols-2 gap-2">
            {(['adaptive', 'manual'] as const).map((p) => (
              <button
                key={p}
                onClick={() => onPatch('acuity', { progression: p })}
                className={`py-2 rounded-xl border font-bold capitalize ${
                  acuity.progression === p
                    ? 'bg-emerald-600 text-white border-emerald-600'
                    : 'border-slate-200 dark:border-slate-700'
                }`}
              >
                {p}
              </button>
            ))}
          </div>
          <div>
            <div className="flex justify-between mb-1">
              <span>LogMAR Size</span>
              <span className="font-mono font-bold">{acuity.logMAR.toFixed(2)}</span>
            </div>
            <input
              type="range"
              min={-0.5}
              max={1.0}
              step={0.05}
              value={acuity.logMAR}
              onChange={(e) => onPatch('acuity', { logMAR: Number(e.target.value) })}
              className="opti-slider w-full"
            />
          </div>
          {(acuity.optotypeSet === 'tumbling-e' || acuity.optotypeSet === 'landolt-c') && (
            <label className="flex items-center justify-between">
              <span>8-Way Directions (Hard)</span>
              <input
                type="checkbox"
                checked={acuity.directions8}
                onChange={(e) => onPatch('acuity', { directions8: e.target.checked })}
              />
            </label>
          )}
          {(acuity.optotypeSet === 'sloan' || acuity.optotypeSet === 'crowded-sloan' || acuity.optotypeSet === 'numbers') && (
            <div>
              <div className="flex justify-between mb-1">
                <span>Characters / Row</span>
                <span className="font-mono font-bold">{acuity.countPerRow}</span>
              </div>
              <input
                type="range"
                min={1}
                max={6}
                value={acuity.countPerRow}
                onChange={(e) => onPatch('acuity', { countPerRow: Number(e.target.value) })}
                className="opti-slider w-full"
              />
            </div>
          )}
          <label className="flex items-center justify-between">
            <span>Crowding Bars</span>
            <input
              type="checkbox"
              checked={acuity.showCrowdingBars}
              onChange={(e) => onPatch('acuity', { showCrowdingBars: e.target.checked })}
            />
          </label>
        </div>
      )}

      {mode === 'contrast' && (
        <div className="space-y-3 text-xs">
          <div className="grid grid-cols-2 gap-2">
            {(['adaptive', 'manual'] as const).map((p) => (
              <button
                key={p}
                onClick={() => onPatch('contrast', { progression: p })}
                className={`py-2 rounded-xl border font-bold capitalize ${
                  contrast.progression === p
                    ? 'bg-emerald-600 text-white border-emerald-600'
                    : 'border-slate-200 dark:border-slate-700'
                }`}
              >
                {p}
              </button>
            ))}
          </div>
          <div className="grid grid-cols-2 gap-2">
            {(['single', 'triplet'] as const).map((m) => (
              <button
                key={m}
                onClick={() => onPatch('contrast', { mode: m })}
                className={`py-2 rounded-xl border font-bold capitalize ${
                  contrast.mode === m ? 'bg-indigo-600 text-white border-indigo-600' : 'border-slate-200 dark:border-slate-700'
                }`}
              >
                {m}
              </button>
            ))}
          </div>
          <div>
            <div className="flex justify-between mb-1">
              <span>logCS (max 3.00 = 0.10%)</span>
              <span className="font-mono font-bold">{contrast.logCS.toFixed(2)}</span>
            </div>
            <input
              type="range"
              min={0}
              max={3.0}
              step={0.05}
              value={contrast.logCS}
              onChange={(e) => onPatch('contrast', { logCS: Number(e.target.value) })}
              className="opti-slider w-full"
            />
          </div>
          <div>
            <div className="flex justify-between mb-1">
              <span>Letter Size (LogMAR)</span>
              <span className="font-mono">{contrast.letterLogMAR.toFixed(1)}</span>
            </div>
            <input
              type="range"
              min={0.0}
              max={0.9}
              step={0.1}
              value={contrast.letterLogMAR}
              onChange={(e) => onPatch('contrast', { letterLogMAR: Number(e.target.value) })}
              className="opti-slider w-full"
            />
          </div>
          <div>
            <div className="flex justify-between mb-1">
              <span>Flash Duration (0 = steady)</span>
              <span className="font-mono">{contrast.flashMs === 0 ? 'Steady' : `${contrast.flashMs} ms`}</span>
            </div>
            <input
              type="range"
              min={0}
              max={1000}
              step={50}
              value={contrast.flashMs}
              onChange={(e) => onPatch('contrast', { flashMs: Number(e.target.value) })}
              className="opti-slider w-full"
            />
          </div>
          <label className="flex items-center justify-between">
            <span>Sub-8-bit Dither (Ultra Hard)</span>
            <input
              type="checkbox"
              checked={contrast.subBitDither}
              onChange={(e) => onPatch('contrast', { subBitDither: e.target.checked })}
            />
          </label>
          <label className="flex items-center justify-between">
            <span>Dark Background</span>
            <input
              type="checkbox"
              checked={contrast.inverted}
              onChange={(e) => onPatch('contrast', { inverted: e.target.checked })}
            />
          </label>
        </div>
      )}

      {mode === 'legibility' && (
        <div className="space-y-3 text-xs">
          <div>
            <label className="block font-bold uppercase tracking-wider text-slate-500 mb-1">Custom Text</label>
            <textarea
              rows={2}
              value={legibility.text}
              onChange={(e) => onPatch('legibility', { text: e.target.value })}
              className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent"
            />
          </div>
          <div>
            <label className="block font-bold uppercase tracking-wider text-slate-500 mb-1">Script / Language</label>
            <select
              value={legibility.script}
              onChange={(e) => {
                const sc = e.target.value as ScriptId;
                onPatch('legibility', {
                  script: sc,
                  fontPreset: SCRIPT_SAMPLES[sc].defaultFont,
                  text: SCRIPT_SAMPLES[sc].shortText,
                });
              }}
              className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent"
            >
              {Object.values(SCRIPT_SAMPLES).map((s) => (
                <option key={s.id} value={s.id}>{s.label}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="block font-bold uppercase tracking-wider text-slate-500 mb-1">Font Family</label>
            <select
              value={legibility.fontPreset}
              onChange={(e) => onPatch('legibility', { fontPreset: e.target.value as FontPresetId })}
              className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent"
            >
              {FONT_PRESETS.map((f) => (
                <option key={f.id} value={f.id}>{f.label}</option>
              ))}
            </select>
          </div>
          <div>
            <div className="flex justify-between mb-1">
              <span>Size</span>
              <span className="font-mono">{legibility.fontSizePx}px</span>
            </div>
            <input
              type="range"
              min={10}
              max={160}
              value={legibility.fontSizePx}
              onChange={(e) => onPatch('legibility', { fontSizePx: Number(e.target.value) })}
              className="opti-slider w-full"
            />
          </div>
          <div>
            <div className="flex justify-between mb-1">
              <span>Weight</span>
              <span className="font-mono">{legibility.fontWeight}</span>
            </div>
            <input
              type="range"
              min={400}
              max={800}
              step={100}
              value={legibility.fontWeight}
              onChange={(e) => onPatch('legibility', { fontWeight: Number(e.target.value) })}
              className="opti-slider w-full"
            />
          </div>
          <div>
            <div className="flex justify-between mb-1">
              <span>Letter Spacing</span>
              <span className="font-mono">{legibility.letterSpacingEm.toFixed(2)} em</span>
            </div>
            <input
              type="range"
              min={-0.05}
              max={0.4}
              step={0.01}
              value={legibility.letterSpacingEm}
              onChange={(e) => onPatch('legibility', { letterSpacingEm: Number(e.target.value) })}
              className="opti-slider w-full"
            />
          </div>
          <div>
            <div className="flex justify-between mb-1">
              <span>Line Height</span>
              <span className="font-mono">{legibility.lineHeight.toFixed(2)}</span>
            </div>
            <input
              type="range"
              min={1.0}
              max={2.2}
              step={0.05}
              value={legibility.lineHeight}
              onChange={(e) => onPatch('legibility', { lineHeight: Number(e.target.value) })}
              className="opti-slider w-full"
            />
          </div>
          <div className="grid grid-cols-3 gap-1.5">
            {(['left', 'center', 'right'] as const).map((al) => (
              <button
                key={al}
                onClick={() => onPatch('legibility', { align: al })}
                className={`py-1.5 rounded-lg border text-[11px] font-bold capitalize ${
                  legibility.align === al ? 'bg-indigo-600 text-white border-indigo-600' : 'border-slate-200 dark:border-slate-700'
                }`}
              >
                {al}
              </button>
            ))}
          </div>
          <div className="flex flex-wrap gap-3 text-[11px]">
            <label className="inline-flex items-center gap-1.5">
              <input
                type="checkbox"
                checked={legibility.uppercase}
                onChange={(e) => onPatch('legibility', { uppercase: e.target.checked })}
              />
              Uppercase
            </label>
            <label className="inline-flex items-center gap-1.5">
              <input
                type="checkbox"
                checked={legibility.polarity === 'inverted'}
                onChange={(e) => onPatch('legibility', { polarity: e.target.checked ? 'inverted' : 'normal' })}
              />
              Invert
            </label>
            <label className="inline-flex items-center gap-1.5">
              <input
                type="checkbox"
                checked={legibility.showBaselineInfo}
                onChange={(e) => onPatch('legibility', { showBaselineInfo: e.target.checked })}
              />
              WCAG Pill
            </label>
          </div>
          <div>
            <div className="flex justify-between mb-1">
              <span>Blur Simulation</span>
              <span className="font-mono">{legibility.blurPx.toFixed(1)} px</span>
            </div>
            <input
              type="range"
              min={0}
              max={8}
              step={0.2}
              value={legibility.blurPx}
              onChange={(e) => onPatch('legibility', { blurPx: Number(e.target.value) })}
              className="opti-slider w-full"
            />
          </div>
          <div className="grid grid-cols-2 gap-2">
            <label className="flex items-center justify-between px-2.5 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700">
              <span>Text</span>
              <input
                type="color"
                value={legibility.fgColor}
                onChange={(e) => onPatch('legibility', { fgColor: e.target.value })}
                className="w-6 h-6 rounded"
              />
            </label>
            <label className="flex items-center justify-between px-2.5 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700">
              <span>Bg</span>
              <input
                type="color"
                value={legibility.bgColor}
                onChange={(e) => onPatch('legibility', { bgColor: e.target.value })}
                className="w-6 h-6 rounded"
              />
            </label>
          </div>
          <div className="grid grid-cols-2 gap-1.5">
            {LEGIBILITY_COLOR_PRESETS.map((p) => (
              <button
                key={p.label}
                onClick={() => onPatch('legibility', { fgColor: p.fg, bgColor: p.bg, polarity: 'normal' })}
                className="px-2 py-1.5 rounded-lg text-[10px] font-bold border border-slate-200 dark:border-slate-700"
                style={{ backgroundColor: p.bg, color: p.fg }}
              >
                {p.label}
              </button>
            ))}
          </div>
        </div>
      )}

      {mode === 'color-vision' && (
        <div className="space-y-3 text-xs">
          <div className="grid grid-cols-3 gap-1.5">
            {(['all', 'red-green', 'tritan'] as const).map((f) => (
              <button
                key={f}
                onClick={() => onPatch('colorVision', { filterType: f, plateIndex: 0 })}
                className={`py-2 rounded-xl border font-bold capitalize text-[11px] ${
                  colorVision.filterType === f ? 'bg-emerald-600 text-white border-emerald-600' : 'border-slate-200 dark:border-slate-700'
                }`}
              >
                {f}
              </button>
            ))}
          </div>
        </div>
      )}

      {mode === 'astigmatism' && (
        <div className="space-y-3 text-xs">
          <div className="grid grid-cols-2 gap-2">
            {(['clock', 'duochrome'] as const).map((s) => (
              <button
                key={s}
                onClick={() => onPatch('astigmatism', { subMode: s })}
                className={`py-2 rounded-xl border font-bold capitalize ${
                  astigmatism.subMode === s ? 'bg-emerald-600 text-white border-emerald-600' : 'border-slate-200 dark:border-slate-700'
                }`}
              >
                {s}
              </button>
            ))}
          </div>
          {astigmatism.subMode === 'clock' && (
            <button
              onClick={() => onPatch('astigmatism', { highlightedHour: null })}
              className="w-full py-2 rounded-xl border border-slate-200 dark:border-slate-700 font-semibold"
            >
              Clear Highlighted Hour
            </button>
          )}
        </div>
      )}

      {mode === 'near-reading' && (
        <div className="space-y-3 text-xs">
          <div>
            <div className="flex justify-between mb-1">
              <span>Jaeger Size</span>
              <span className="font-mono font-bold">{JAEGER_LEVELS[nearReading.jaegerIndex]?.j} ({JAEGER_LEVELS[nearReading.jaegerIndex]?.n})</span>
            </div>
            <input
              type="range"
              min={0}
              max={JAEGER_LEVELS.length - 1}
              value={nearReading.jaegerIndex}
              onChange={(e) => onPatch('nearReading', { jaegerIndex: Number(e.target.value) })}
              className="opti-slider w-full"
            />
          </div>
          <select
            value={nearReading.script}
            onChange={(e) => {
              const sc = e.target.value as ScriptId;
              onPatch('nearReading', { script: sc, fontPreset: SCRIPT_SAMPLES[sc].defaultFont });
            }}
            className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent"
          >
            {Object.values(SCRIPT_SAMPLES).map((s) => (
              <option key={s.id} value={s.id}>{s.label}</option>
            ))}
          </select>
          <div className="grid grid-cols-3 gap-1.5">
            {(['white', 'sepia', 'dark'] as const).map((t) => (
              <button
                key={t}
                onClick={() => onPatch('nearReading', { theme: t })}
                className={`py-2 rounded-xl border font-bold capitalize ${
                  nearReading.theme === t ? 'bg-emerald-600 text-white border-emerald-600' : 'border-slate-200 dark:border-slate-700'
                }`}
              >
                {t}
              </button>
            ))}
          </div>
        </div>
      )}

      {mode === 'amsler' && (
        <div className="space-y-3 text-xs">
          <div className="grid grid-cols-2 gap-2">
            <button
              onClick={() => onPatch('amsler', { inverted: !amsler.inverted })}
              className="py-2 rounded-xl border border-slate-200 dark:border-slate-700 font-semibold"
            >
              {amsler.inverted ? 'Black on White' : 'White on Black'}
            </button>
            <button
              onClick={() => onPatch('amsler', { markedCells: [] })}
              className="py-2 rounded-xl border border-slate-200 dark:border-slate-700 font-semibold"
            >
              Clear ({amsler.markedCells.length})
            </button>
          </div>
          <textarea
            rows={2}
            value={amsler.notes}
            onChange={(e) => onPatch('amsler', { notes: e.target.value })}
            placeholder="Optional observation notes…"
            className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent"
          />
        </div>
      )}

      {mode === 'saccades' && (
        <div className="space-y-3 text-xs">
          <div className="grid grid-cols-2 gap-2">
            {(['saccade', 'pursuit'] as const).map((s) => (
              <button
                key={s}
                onClick={() => onPatch('saccades', { subMode: s })}
                className={`py-2 rounded-xl border font-bold capitalize ${
                  saccades.subMode === s ? 'bg-emerald-600 text-white border-emerald-600' : 'border-slate-200 dark:border-slate-700'
                }`}
              >
                {s}
              </button>
            ))}
          </div>
          {saccades.subMode === 'pursuit' && (
            <>
              <select
                value={saccades.pattern}
                onChange={(e) => onPatch('saccades', { pattern: e.target.value })}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent"
              >
                <option value="figure8">Figure-8</option>
                <option value="circle">Circle</option>
                <option value="horizontal">Horizontal Sweep</option>
                <option value="vertical">Vertical Sweep</option>
                <option value="random">Unpredictable Weave</option>
              </select>
              <div>
                <div className="flex justify-between mb-1">
                  <span>Speed</span>
                  <span className="font-mono">{saccades.speedLevel}/15</span>
                </div>
                <input
                  type="range"
                  min={1}
                  max={15}
                  value={saccades.speedLevel}
                  onChange={(e) => onPatch('saccades', { speedLevel: Number(e.target.value) })}
                  className="opti-slider w-full"
                />
              </div>
            </>
          )}
        </div>
      )}

      {mode === 'accommodative' && (
        <div className="space-y-3 text-xs">
          <div>
            <div className="flex justify-between mb-1">
              <span>Total Reps</span>
              <span className="font-mono">{accommodative.totalReps}</span>
            </div>
            <input
              type="range"
              min={4}
              max={50}
              step={2}
              value={accommodative.totalReps}
              onChange={(e) => onPatch('accommodative', { totalReps: Number(e.target.value) })}
              className="opti-slider w-full"
            />
          </div>
          <div>
            <div className="flex justify-between mb-1">
              <span>Letter Size (LogMAR)</span>
              <span className="font-mono">{accommodative.logMAR.toFixed(1)}</span>
            </div>
            <input
              type="range"
              min={-0.2}
              max={0.8}
              step={0.1}
              value={accommodative.logMAR}
              onChange={(e) => onPatch('accommodative', { logMAR: Number(e.target.value) })}
              className="opti-slider w-full"
            />
          </div>
          <p className="text-[11px] text-slate-500">
            Pair a phone Remote for true Near↔Far lens switching!
          </p>
        </div>
      )}

      {mode === 'peripheral' && (
        <div className="space-y-3 text-xs">
          <select
            value={peripheral.symbolType}
            onChange={(e) => onPatch('peripheral', { symbolType: e.target.value })}
            className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent"
          >
            <option value="direction">Arrows (Direction)</option>
            <option value="number">Numbers (2–9)</option>
            <option value="letter">Sloan Letters</option>
          </select>
          <div>
            <div className="flex justify-between mb-1">
              <span>Eccentricity</span>
              <span className="font-mono">{peripheral.eccentricityPct}%</span>
            </div>
            <input
              type="range"
              min={20}
              max={48}
              value={peripheral.eccentricityPct}
              onChange={(e) => onPatch('peripheral', { eccentricityPct: Number(e.target.value) })}
              className="opti-slider w-full"
            />
          </div>
          <div>
            <div className="flex justify-between mb-1">
              <span>Flash Duration</span>
              <span className="font-mono">{peripheral.exposureMs} ms</span>
            </div>
            <input
              type="range"
              min={50}
              max={1000}
              step={25}
              value={peripheral.exposureMs}
              onChange={(e) => onPatch('peripheral', { exposureMs: Number(e.target.value) })}
              className="opti-slider w-full"
            />
          </div>
        </div>
      )}

      {mode === 'gabor' && (
        <div className="space-y-3 text-xs">
          <div>
            <div className="flex justify-between mb-1">
              <span>Contrast (down to 0.1%)</span>
              <span className="font-mono">{gabor.contrastPct.toFixed(2)}%</span>
            </div>
            <input
              type="range"
              min={0.1}
              max={100}
              step={0.1}
              value={gabor.contrastPct}
              onChange={(e) => onPatch('gabor', { contrastPct: Number(e.target.value) })}
              className="opti-slider w-full"
            />
          </div>
          <div>
            <div className="flex justify-between mb-1">
              <span>Spatial Frequency</span>
              <span className="font-mono">{gabor.spatialFreqCpd.toFixed(1)} cpd</span>
            </div>
            <input
              type="range"
              min={1}
              max={24}
              step={0.5}
              value={gabor.spatialFreqCpd}
              onChange={(e) => onPatch('gabor', { spatialFreqCpd: Number(e.target.value) })}
              className="opti-slider w-full"
            />
          </div>
          <div>
            <div className="flex justify-between mb-1">
              <span>Flash Duration (0 = steady)</span>
              <span className="font-mono">{gabor.flashMs === 0 ? 'Steady' : `${gabor.flashMs} ms`}</span>
            </div>
            <input
              type="range"
              min={0}
              max={1000}
              step={50}
              value={gabor.flashMs}
              onChange={(e) => onPatch('gabor', { flashMs: Number(e.target.value) })}
              className="opti-slider w-full"
            />
          </div>
          <label className="flex items-center justify-between">
            <span>Sub-8-bit Dither</span>
            <input
              type="checkbox"
              checked={gabor.subBitDither}
              onChange={(e) => onPatch('gabor', { subBitDither: e.target.checked })}
            />
          </label>
        </div>
      )}

      {mode === 'crowding' && (
        <div className="space-y-3 text-xs">
          <div className="grid grid-cols-2 gap-2">
            {(['flanked', 'span'] as const).map((m) => (
              <button
                key={m}
                onClick={() => onPatch('crowding', { mode: m })}
                className={`py-2 rounded-xl border font-bold capitalize ${
                  crowding.mode === m ? 'bg-emerald-600 text-white border-emerald-600' : 'border-slate-200 dark:border-slate-700'
                }`}
              >
                {m}
              </button>
            ))}
          </div>
          {crowding.mode === 'flanked' ? (
            <div>
              <div className="flex justify-between mb-1">
                <span>Flanker Spacing</span>
                <span className="font-mono">{crowding.flankerSpacing.toFixed(2)}×</span>
              </div>
              <input
                type="range"
                min={0.85}
                max={3.0}
                step={0.05}
                value={crowding.flankerSpacing}
                onChange={(e) => onPatch('crowding', { flankerSpacing: Number(e.target.value) })}
                className="opti-slider w-full"
              />
            </div>
          ) : (
            <>
              <div>
                <div className="flex justify-between mb-1">
                  <span>Span Length</span>
                  <span className="font-mono">{crowding.spanLength} chars</span>
                </div>
                <input
                  type="range"
                  min={3}
                  max={12}
                  value={crowding.spanLength}
                  onChange={(e) => onPatch('crowding', { spanLength: Number(e.target.value) })}
                  className="opti-slider w-full"
                />
              </div>
              <div>
                <div className="flex justify-between mb-1">
                  <span>Flash Duration</span>
                  <span className="font-mono">{crowding.exposureMs} ms</span>
                </div>
                <input
                  type="range"
                  min={50}
                  max={1500}
                  step={25}
                  value={crowding.exposureMs}
                  onChange={(e) => onPatch('crowding', { exposureMs: Number(e.target.value) })}
                  className="opti-slider w-full"
                />
              </div>
            </>
          )}
        </div>
      )}

      {mode === 'break-coach' && (
        <div className="space-y-3 text-xs">
          <div className="grid grid-cols-2 gap-2">
            {[
              { id: '20-20-20', label: '20-20-20' },
              { id: 'blink', label: 'Blink Coach' },
              { id: 'palming', label: 'Palming' },
              { id: 'figure8', label: 'Figure-8' },
            ].map((ex) => (
              <button
                key={ex.id}
                onClick={() => onPatch('breakCoach', { exercise: ex.id })}
                className={`py-2 rounded-xl border font-bold ${
                  breakCoach.exercise === ex.id ? 'bg-teal-600 text-white border-teal-600' : 'border-slate-200 dark:border-slate-700'
                }`}
              >
                {ex.label}
              </button>
            ))}
          </div>
          {breakCoach.exercise === '20-20-20' && (
            <div className="grid grid-cols-2 gap-2">
              <div>
                <div className="flex justify-between mb-1">
                  <span>Work</span>
                  <span className="font-mono">{breakCoach.workMinutes}m</span>
                </div>
                <input
                  type="range"
                  min={1}
                  max={60}
                  value={breakCoach.workMinutes}
                  onChange={(e) => onPatch('breakCoach', { workMinutes: Number(e.target.value) })}
                  className="opti-slider w-full"
                />
              </div>
              <div>
                <div className="flex justify-between mb-1">
                  <span>Break</span>
                  <span className="font-mono">{breakCoach.breakSeconds}s</span>
                </div>
                <input
                  type="range"
                  min={10}
                  max={60}
                  step={5}
                  value={breakCoach.breakSeconds}
                  onChange={(e) => onPatch('breakCoach', { breakSeconds: Number(e.target.value) })}
                  className="opti-slider w-full"
                />
              </div>
            </div>
          )}
          {breakCoach.exercise === 'blink' && (
            <div>
              <div className="flex justify-between mb-1">
                <span>Blink Every</span>
                <span className="font-mono">{breakCoach.blinkIntervalSec}s</span>
              </div>
              <input
                type="range"
                min={2}
                max={10}
                value={breakCoach.blinkIntervalSec}
                onChange={(e) => onPatch('breakCoach', { blinkIntervalSec: Number(e.target.value) })}
                className="opti-slider w-full"
              />
            </div>
          )}
        </div>
      )}

      {mode === 'flash-memory' && (
        <div className="space-y-3 text-xs">
          <div className="grid grid-cols-2 gap-1.5">
            {(['numbers', 'words', 'stroop', 'symbols'] as const).map((ct) => (
              <button
                key={ct}
                onClick={() => onPatch('flashMemory', { contentType: ct })}
                className={`py-2 rounded-xl border font-bold capitalize ${
                  flashMemory.contentType === ct ? 'bg-emerald-600 text-white border-emerald-600' : 'border-slate-200 dark:border-slate-700'
                }`}
              >
                {ct}
              </button>
            ))}
          </div>
          <div>
            <div className="flex justify-between mb-1">
              <span>Exposure (down to 20 ms!)</span>
              <span className="font-mono">{flashMemory.exposureMs} ms</span>
            </div>
            <input
              type="range"
              min={20}
              max={1500}
              step={10}
              value={flashMemory.exposureMs}
              onChange={(e) => onPatch('flashMemory', { exposureMs: Number(e.target.value) })}
              className="opti-slider w-full"
            />
          </div>
          {(flashMemory.contentType === 'numbers' || flashMemory.contentType === 'symbols') && (
            <div>
              <div className="flex justify-between mb-1">
                <span>Length</span>
                <span className="font-mono">{flashMemory.length} chars</span>
              </div>
              <input
                type="range"
                min={2}
                max={12}
                value={flashMemory.length}
                onChange={(e) => onPatch('flashMemory', { length: Number(e.target.value) })}
                className="opti-slider w-full"
              />
            </div>
          )}
        </div>
      )}

      {/* Solo On-Screen Answer Controls */}
      <div className="pt-3 border-t border-slate-200 dark:border-slate-800 space-y-2.5">
        <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
          Solo / Quick Answer (or use keyboard / remote)
        </div>

        {prompt.kind === 'direction4' && (
          <div className="grid grid-cols-3 gap-1.5">
            <div />
            <button onClick={() => onAnswer('up')} className="py-2.5 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-emerald-600 hover:text-white flex justify-center"><ArrowUp className="w-4 h-4" /></button>
            <div />
            <button onClick={() => onAnswer('left')} className="py-2.5 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-emerald-600 hover:text-white flex justify-center"><ArrowLeft className="w-4 h-4" /></button>
            <button onClick={() => onAnswer('cant-see')} className="py-2.5 rounded-xl bg-slate-100 dark:bg-slate-800 text-[10px] font-bold">Skip</button>
            <button onClick={() => onAnswer('right')} className="py-2.5 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-emerald-600 hover:text-white flex justify-center"><ArrowRight className="w-4 h-4" /></button>
            <div />
            <button onClick={() => onAnswer('down')} className="py-2.5 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-emerald-600 hover:text-white flex justify-center"><ArrowDown className="w-4 h-4" /></button>
            <div />
          </div>
        )}

        {prompt.kind === 'direction8' && (
          <div className="grid grid-cols-3 gap-1.5 text-sm font-bold">
            <button onClick={() => onAnswer('up-left')} className="py-2.5 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-emerald-600 hover:text-white">↖</button>
            <button onClick={() => onAnswer('up')} className="py-2.5 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-emerald-600 hover:text-white">↑</button>
            <button onClick={() => onAnswer('up-right')} className="py-2.5 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-emerald-600 hover:text-white">↗</button>
            <button onClick={() => onAnswer('left')} className="py-2.5 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-emerald-600 hover:text-white">←</button>
            <button onClick={() => onAnswer('cant-see')} className="py-2.5 rounded-xl bg-slate-100 dark:bg-slate-800 text-[10px]">Skip</button>
            <button onClick={() => onAnswer('right')} className="py-2.5 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-emerald-600 hover:text-white">→</button>
            <button onClick={() => onAnswer('down-left')} className="py-2.5 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-emerald-600 hover:text-white">↙</button>
            <button onClick={() => onAnswer('down')} className="py-2.5 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-emerald-600 hover:text-white">↓</button>
            <button onClick={() => onAnswer('down-right')} className="py-2.5 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-emerald-600 hover:text-white">↘</button>
          </div>
        )}

        {prompt.kind === 'letters' && (
          <div className="grid grid-cols-5 gap-1.5">
            {(prompt.choices || [...SLOAN_LETTERS]).map((ch) => (
              <button
                key={ch}
                onClick={() => onAnswer(ch)}
                className="py-2 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-emerald-600 hover:text-white text-sm font-bold"
              >
                {ch}
              </button>
            ))}
          </div>
        )}

        {(prompt.kind === 'color-vision' || prompt.kind === 'flash-text' || prompt.kind === 'numbers') && (
          <div className="flex gap-1.5">
            <input
              type="text"
              value={flashInput}
              onChange={(e) => setFlashInput(e.target.value.toUpperCase())}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && flashInput.trim()) {
                  onAnswer(flashInput.trim());
                  setFlashInput('');
                }
              }}
              placeholder="Answer…"
              className="flex-1 px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent text-xs font-mono"
            />
            <button
              onClick={() => {
                if (!flashInput.trim()) return;
                onAnswer(flashInput.trim());
                setFlashInput('');
              }}
              className="px-3.5 py-2 rounded-xl bg-emerald-600 text-white text-xs font-bold"
            >
              OK
            </button>
          </div>
        )}

        {prompt.kind === 'gabor' && (
          <div className="grid grid-cols-2 gap-1.5 text-xs">
            <button onClick={() => onAnswer('0')} className="py-2 rounded-xl bg-slate-100 dark:bg-slate-800 font-bold">Vertical │</button>
            <button onClick={() => onAnswer('90')} className="py-2 rounded-xl bg-slate-100 dark:bg-slate-800 font-bold">Horizontal ─</button>
            <button onClick={() => onAnswer('45')} className="py-2 rounded-xl bg-slate-100 dark:bg-slate-800 font-bold">Tilt ╱</button>
            <button onClick={() => onAnswer('135')} className="py-2 rounded-xl bg-slate-100 dark:bg-slate-800 font-bold">Tilt ╲</button>
          </div>
        )}

        {prompt.kind === 'stroop' && (
          <div className="grid grid-cols-2 gap-1.5 text-xs">
            {(prompt.choices || ['RED', 'BLUE', 'GREEN', 'AMBER', 'PURPLE']).map((c) => (
              <button key={c} onClick={() => onAnswer(c)} className="py-2 rounded-xl bg-slate-100 dark:bg-slate-800 font-bold">
                {c}
              </button>
            ))}
          </div>
        )}

        {prompt.kind === 'duochrome' && (
          <div className="grid grid-cols-3 gap-1.5 text-xs">
            <button onClick={() => onAnswer('red')} className="py-2 rounded-xl bg-red-600 text-white font-bold">Red</button>
            <button onClick={() => onAnswer('equal')} className="py-2 rounded-xl bg-slate-200 dark:bg-slate-700 font-bold">Equal</button>
            <button onClick={() => onAnswer('green')} className="py-2 rounded-xl bg-emerald-700 text-white font-bold">Green</button>
          </div>
        )}

        <div className="grid grid-cols-3 gap-1.5 pt-1">
          <button onClick={onNext} className="py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold">
            Next
          </button>
          <button onClick={onReset} className="inline-flex items-center justify-center gap-1 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold">
            <RotateCcw className="w-3.5 h-3.5" />
            Reset
          </button>
          <button onClick={onFinish} className="inline-flex items-center justify-center gap-1 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold">
            <CheckCircle2 className="w-3.5 h-3.5" />
            Save
          </button>
        </div>
      </div>
    </aside>
  );
};
