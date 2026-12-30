import React from 'react';
import {
  AccommodativeConfig,
  AcuityConfig,
  AmslerConfig,
  AstigmatismConfig,
  BreakCoachConfig,
  ChromaticConfig,
  ColorVisionConfig,
  ContrastConfig,
  CrowdingConfig,
  CvdMode,
  FlashMemoryConfig,
  FontPresetId,
  GaborConfig,
  GlareConfig,
  LegibilityConfig,
  ModeId,
  MotionRdkConfig,
  NearReadingConfig,
  OptotypeSet,
  PerimetryConfig,
  PeripheralConfig,
  PromptDescriptor,
  ReadingSpeedConfig,
  SaccadesConfig,
  ScriptId,
  VernierConfig,
} from '../types';
import { FONT_PRESETS, JAEGER_LEVELS, LEGIBILITY_COLOR_PRESETS, SCRIPT_SAMPLES, SLOAN_LETTERS, SPEED_PASSAGES } from '../lib/catalog';
import { CHROMATIC_PRESETS, CVD_FILTERS } from '../lib/colorScience';
import { formatPrecisionBadge, useDisplayPrecision } from '../lib/displayPrecision';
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
  vernier: VernierConfig;
  perimetry: PerimetryConfig;
  motionRdk: MotionRdkConfig;
  chromatic: ChromaticConfig;
  glare: GlareConfig;
  readingSpeed: ReadingSpeedConfig;
  resumeLastLevel: boolean;
  onToggleResumeLastLevel: () => void;
  onLaunchChromaticPair?: (fg: string, bg: string) => void;
  onPatch: (section: string, patch: Record<string, unknown>) => void;
  onAnswer: (val: string) => void;
  onReset: () => void;
  onFinish: () => void;
  onNext: () => void;
}

const btnToggle = (active: boolean) =>
  `py-2 border text-[11px] font-mono font-bold uppercase tracking-wider transition ${
    active
      ? 'bg-black text-white border-black dark:bg-white dark:text-black dark:border-white'
      : 'border-neutral-400 dark:border-neutral-700 hover:border-black dark:hover:border-white'
  }`;

const inputCls =
  'w-full px-3 py-2 border border-black dark:border-white bg-transparent font-mono text-xs focus:outline-none';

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
  vernier,
  perimetry,
  motionRdk,
  chromatic,
  glare,
  readingSpeed,
  resumeLastLevel,
  onToggleResumeLastLevel,
  onLaunchChromaticPair,
  onPatch,
  onAnswer,
  onReset,
  onFinish,
  onNext,
}) => {
  const [flashInput, setFlashInput] = React.useState('');
  React.useEffect(() => {
    setFlashInput('');
  }, [mode, prompt.kind]);
  const precision = useDisplayPrecision();
  const displayHint = `${precision.tenBitHint ? '10B+ HINT' : `${precision.colorDepth}B`} · ${precision.hdrMedia ? 'HDR' : 'SDR'}`;

  return (
    <aside className="w-full lg:w-80 shrink-0 bg-white dark:bg-neutral-950 border border-black dark:border-white p-4 space-y-4 overflow-y-auto max-h-[calc(100vh-88px)] font-mono">
      {/* Live Telemetry Header */}
      <div className="border-b border-black dark:border-white pb-3 flex items-center justify-between text-xs gap-2">
        <div className="min-w-0">
          <div className="text-[10px] uppercase tracking-widest text-neutral-500">STATUS</div>
          <div className="font-bold truncate">{prompt.promptLabel}</div>
          {prompt.currentMetric && <div className="text-sm font-black mt-0.5">{prompt.currentMetric}</div>}
        </div>
        <div className="text-right text-[11px] shrink-0">
          {prompt.staircase && (
            <div className={`px-1.5 py-0.5 text-[9px] font-bold uppercase mb-0.5 border ${prompt.staircase.complete ? 'bg-black text-white dark:bg-white dark:text-black border-black dark:border-white' : 'border-black dark:border-white'}`}>
              REV {prompt.staircase.reversals}/{prompt.staircase.targetReversals}
            </div>
          )}
          {prompt.trialIndex !== undefined && prompt.totalTrials !== undefined && (
            <div>[{prompt.trialIndex}/{prompt.totalTrials}]</div>
          )}
          {prompt.score !== undefined && (
            <div className="bg-black text-white dark:bg-white dark:text-black px-1.5 py-0.5 font-bold mt-0.5">
              {String(prompt.score).padStart(2, '0')} PTS
            </div>
          )}
        </div>
      </div>

      {/* Mode-specific controls */}
      {mode === 'acuity' && (
        <div className="space-y-3 text-xs">
          <div>
            <label className="block text-[10px] uppercase tracking-widest text-neutral-500 mb-1">Optotype Set</label>
            <select
              value={acuity.optotypeSet}
              onChange={(e) => onPatch('acuity', { optotypeSet: e.target.value as OptotypeSet })}
              className={inputCls}
            >
              <option value="tumbling-e">Tumbling E</option>
              <option value="landolt-c">Landolt C</option>
              <option value="sloan">Sloan Letters</option>
              <option value="crowded-sloan">Crowded Sloan</option>
              <option value="numbers">Numbers (2–9)</option>
              <option value="etdrs">ETDRS Wall Chart (70 letters)</option>
            </select>
          </div>
          {acuity.optotypeSet === 'etdrs' ? (
            <div className="space-y-2 border border-neutral-300 dark:border-neutral-800 p-2.5 text-[10px]">
              <p className="text-neutral-500 leading-snug">
                Tap every letter read correctly on the chart (or click a row label to toggle all 5). Each letter scores <strong>0.02 LogMAR</strong>.
              </p>
              <button onClick={onReset} className="w-full py-2 border border-black dark:border-white font-bold uppercase">
                New Randomized Chart
              </button>
            </div>
          ) : (
            <>
          <div className="grid grid-cols-2 gap-1.5">
            {(['adaptive', 'manual'] as const).map((p) => (
              <button key={p} onClick={() => onPatch('acuity', { progression: p })} className={btnToggle(acuity.progression === p)}>
                {p}
              </button>
            ))}
          </div>
          <div>
            <div className="flex justify-between text-[10px] mb-1">
              <span className="text-neutral-500">LOGMAR</span>
              <span className="font-bold">{acuity.logMAR.toFixed(2)}</span>
            </div>
            <input type="range" min={-0.5} max={1.0} step={0.05} value={acuity.logMAR} onChange={(e) => onPatch('acuity', { logMAR: Number(e.target.value) })} className="opti-slider w-full" />
          </div>
          {(acuity.optotypeSet === 'tumbling-e' || acuity.optotypeSet === 'landolt-c') && (
            <label className="flex items-center justify-between text-[11px]">
              <span>8-Way Directions</span>
              <input type="checkbox" checked={acuity.directions8} onChange={(e) => onPatch('acuity', { directions8: e.target.checked })} />
            </label>
          )}
          {(acuity.optotypeSet === 'sloan' || acuity.optotypeSet === 'crowded-sloan' || acuity.optotypeSet === 'numbers') && (
            <div>
              <div className="flex justify-between text-[10px] mb-1">
                <span className="text-neutral-500">CHARS / ROW</span>
                <span className="font-bold">{acuity.countPerRow}</span>
              </div>
              <input type="range" min={1} max={6} value={acuity.countPerRow} onChange={(e) => onPatch('acuity', { countPerRow: Number(e.target.value) })} className="opti-slider w-full" />
            </div>
          )}
          <label className="flex items-center justify-between text-[11px]">
            <span>Crowding Bars</span>
            <input type="checkbox" checked={acuity.showCrowdingBars} onChange={(e) => onPatch('acuity', { showCrowdingBars: e.target.checked })} />
          </label>
          <div>
            <div className="flex justify-between text-[10px] mb-1">
              <span className="text-neutral-500">DYNAMIC MOTION (DVA)</span>
              <span className="font-bold">{(acuity.motionSpeedDegSec ?? 0) === 0 ? 'STATIC' : `${acuity.motionSpeedDegSec} °/S`}</span>
            </div>
            <input
              type="range"
              min={0}
              max={24}
              step={2}
              value={acuity.motionSpeedDegSec ?? 0}
              onChange={(e) => onPatch('acuity', { motionSpeedDegSec: Number(e.target.value) })}
              className="opti-slider w-full"
            />
          </div>
            </>
          )}
        </div>
      )}

      {mode === 'contrast' && (
        <div className="space-y-3 text-xs">
          <div className="grid grid-cols-2 gap-1.5">
            {(['adaptive', 'manual'] as const).map((p) => (
              <button key={p} onClick={() => onPatch('contrast', { progression: p })} className={btnToggle(contrast.progression === p)}>{p}</button>
            ))}
          </div>
          <div className="grid grid-cols-2 gap-1.5">
            {(['single', 'triplet'] as const).map((m) => (
              <button key={m} onClick={() => onPatch('contrast', { mode: m })} className={btnToggle(contrast.mode === m)}>{m}</button>
            ))}
          </div>
          <div>
            <div className="flex justify-between text-[10px] mb-1">
              <span className="text-neutral-500">LOGCS (MAX 3.00)</span>
              <span className="font-bold">{contrast.logCS.toFixed(2)}</span>
            </div>
            <input type="range" min={0} max={3.0} step={0.05} value={contrast.logCS} onChange={(e) => onPatch('contrast', { logCS: Number(e.target.value) })} className="opti-slider w-full" />
          </div>
          <div>
            <div className="flex justify-between text-[10px] mb-1">
              <span className="text-neutral-500">SIZE (LOGMAR)</span>
              <span className="font-bold">{contrast.letterLogMAR.toFixed(1)}</span>
            </div>
            <input type="range" min={0.0} max={0.9} step={0.1} value={contrast.letterLogMAR} onChange={(e) => onPatch('contrast', { letterLogMAR: Number(e.target.value) })} className="opti-slider w-full" />
          </div>
          <div>
            <div className="flex justify-between text-[10px] mb-1">
              <span className="text-neutral-500">FLASH</span>
              <span className="font-bold">{contrast.flashMs === 0 ? 'STEADY' : `${contrast.flashMs}MS`}</span>
            </div>
            <input type="range" min={0} max={1000} step={50} value={contrast.flashMs} onChange={(e) => onPatch('contrast', { flashMs: Number(e.target.value) })} className="opti-slider w-full" />
          </div>
          <label className="flex items-center justify-between text-[11px]">
            <span>Float16 / HDR (Auto)</span>
            <input type="checkbox" checked={contrast.highPrecision} onChange={(e) => onPatch('contrast', { highPrecision: e.target.checked })} />
          </label>
          <div className="text-[9px] uppercase tracking-wider text-neutral-500 border border-neutral-300 dark:border-neutral-800 px-2 py-1">
            {formatPrecisionBadge(precision, contrast.highPrecision, true)} // {displayHint}
          </div>
          <label className="flex items-center justify-between text-[11px]">
            <span>Sub-8-Bit Dither</span>
            <input type="checkbox" checked={contrast.subBitDither} onChange={(e) => onPatch('contrast', { subBitDither: e.target.checked })} />
          </label>
          <label className="flex items-center justify-between text-[11px]">
            <span>Dark Neutral BG</span>
            <input type="checkbox" checked={contrast.inverted} onChange={(e) => onPatch('contrast', { inverted: e.target.checked })} />
          </label>
        </div>
      )}

      {mode === 'legibility' && (
        <div className="space-y-3 text-xs">
          <div>
            <label className="block text-[10px] uppercase tracking-widest text-neutral-500 mb-1">Specimen Text</label>
            <textarea rows={2} value={legibility.text} onChange={(e) => onPatch('legibility', { text: e.target.value })} className={inputCls} />
          </div>
          <select
            value={legibility.script}
            onChange={(e) => {
              const sc = e.target.value as ScriptId;
              onPatch('legibility', { script: sc, fontPreset: SCRIPT_SAMPLES[sc].defaultFont, text: SCRIPT_SAMPLES[sc].shortText });
            }}
            className={inputCls}
          >
            {Object.values(SCRIPT_SAMPLES).map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}
          </select>
          <select value={legibility.fontPreset} onChange={(e) => onPatch('legibility', { fontPreset: e.target.value as FontPresetId })} className={inputCls}>
            {FONT_PRESETS.map((f) => <option key={f.id} value={f.id}>{f.label}</option>)}
          </select>
          {[
            { label: 'SIZE', key: 'fontSizePx', min: 2, max: 160, step: 1, val: `${legibility.fontSizePx}PX` },
            { label: 'WEIGHT', key: 'fontWeight', min: 400, max: 800, step: 100, val: String(legibility.fontWeight) },
            { label: 'TRACKING', key: 'letterSpacingEm', min: -0.05, max: 0.4, step: 0.01, val: `${legibility.letterSpacingEm.toFixed(2)}EM` },
            { label: 'LEADING', key: 'lineHeight', min: 1.0, max: 2.2, step: 0.05, val: legibility.lineHeight.toFixed(2) },
            { label: 'BLUR', key: 'blurPx', min: 0, max: 8, step: 0.2, val: `${legibility.blurPx.toFixed(1)}PX` },
            { label: 'NOISE', key: 'noisePct', min: 0, max: 100, step: 5, val: `${legibility.noisePct}%` },
            { label: 'GLARE HALO', key: 'glarePct', min: 0, max: 100, step: 5, val: `${legibility.glarePct}%` },
          ].map((s) => (
            <div key={s.key}>
              <div className="flex justify-between text-[10px] mb-1">
                <span className="text-neutral-500">{s.label}</span>
                <span>{s.val}</span>
              </div>
              <input
                type="range"
                min={s.min}
                max={s.max}
                step={s.step}
                value={legibility[s.key as 'fontSizePx' | 'fontWeight' | 'letterSpacingEm' | 'lineHeight' | 'blurPx' | 'noisePct' | 'glarePct']}
                onChange={(e) => onPatch('legibility', { [s.key]: Number(e.target.value) })}
                className="opti-slider w-full"
              />
            </div>
          ))}
          <div>
            <div className="text-[10px] uppercase tracking-widest text-neutral-500 mb-1">CVD Simulator</div>
            <div className="grid grid-cols-5 border border-black dark:border-white divide-x divide-black dark:divide-white text-[9px] font-bold">
              {(['normal', 'protan', 'deutan', 'tritan', 'mono'] as CvdMode[]).map((cm) => (
                <button
                  key={cm}
                  onClick={() => onPatch('legibility', { cvdMode: cm })}
                  title={CVD_FILTERS[cm].label}
                  className={`py-1.5 ${legibility.cvdMode === cm ? 'bg-black text-white dark:bg-white dark:text-black' : ''}`}
                >
                  {CVD_FILTERS[cm].short}
                </button>
              ))}
            </div>
          </div>
          <div className="grid grid-cols-3 gap-1">
            {(['left', 'center', 'right'] as const).map((al) => (
              <button key={al} onClick={() => onPatch('legibility', { align: al })} className={btnToggle(legibility.align === al)}>{al}</button>
            ))}
          </div>
          <div className="flex flex-wrap gap-3 text-[10px] uppercase">
            <label className="inline-flex items-center gap-1"><input type="checkbox" checked={legibility.uppercase} onChange={(e) => onPatch('legibility', { uppercase: e.target.checked })} />Caps</label>
            <label className="inline-flex items-center gap-1"><input type="checkbox" checked={legibility.polarity === 'inverted'} onChange={(e) => onPatch('legibility', { polarity: e.target.checked ? 'inverted' : 'normal' })} />Invert</label>
            <label className="inline-flex items-center gap-1"><input type="checkbox" checked={legibility.showBaselineInfo} onChange={(e) => onPatch('legibility', { showBaselineInfo: e.target.checked })} />WCAG/APCA</label>
            <label className="inline-flex items-center gap-1"><input type="checkbox" checked={legibility.matrixView} onChange={(e) => onPatch('legibility', { matrixView: e.target.checked })} />6-Matrix</label>
          </div>
          <div className="grid grid-cols-2 gap-1.5">
            <label className="flex items-center justify-between px-2 py-1.5 border border-neutral-400 dark:border-neutral-700 text-[10px]">
              <span>FG</span>
              <input type="color" value={legibility.fgColor} onChange={(e) => onPatch('legibility', { fgColor: e.target.value })} className="w-6 h-5" />
            </label>
            <label className="flex items-center justify-between px-2 py-1.5 border border-neutral-400 dark:border-neutral-700 text-[10px]">
              <span>BG</span>
              <input type="color" value={legibility.bgColor} onChange={(e) => onPatch('legibility', { bgColor: e.target.value })} className="w-6 h-5" />
            </label>
          </div>
          <div className="grid grid-cols-2 gap-1">
            {LEGIBILITY_COLOR_PRESETS.map((p) => (
              <button key={p.label} onClick={() => onPatch('legibility', { fgColor: p.fg, bgColor: p.bg, polarity: 'normal' })} className="px-2 py-1.5 text-[9px] font-bold border border-neutral-500" style={{ backgroundColor: p.bg, color: p.fg }}>
                {p.label}
              </button>
            ))}
          </div>
          {onLaunchChromaticPair && (
            <button
              onClick={() => {
                const fg = legibility.polarity === 'inverted' ? legibility.bgColor : legibility.fgColor;
                const bg = legibility.polarity === 'inverted' ? legibility.fgColor : legibility.bgColor;
                onLaunchChromaticPair(fg, bg);
              }}
              className="w-full py-2.5 bg-black text-white dark:bg-white dark:text-black text-[10px] font-bold uppercase tracking-widest"
            >
              Test This Color Pair →
            </button>
          )}
        </div>
      )}

      {mode === 'color-vision' && (
        <div className="space-y-2.5 text-xs">
          <div className="grid grid-cols-3 gap-1.5">
            {(['all', 'red-green', 'tritan'] as const).map((f) => (
              <button key={f} onClick={() => onPatch('colorVision', { filterType: f, plateIndex: 0 })} className={btnToggle(colorVision.filterType === f)}>
                {f}
              </button>
            ))}
          </div>
          <div>
            <div className="text-[10px] uppercase tracking-widest text-neutral-500 mb-1">Dot Density</div>
            <div className="grid grid-cols-3 gap-1">
              {(['standard', 'high', 'ultra'] as const).map((d) => (
                <button key={d} onClick={() => onPatch('colorVision', { density: d })} className={btnToggle(colorVision.density === d)}>
                  {d}
                </button>
              ))}
            </div>
          </div>
          <button
            onClick={() => onPatch('colorVision', { seedOffset: colorVision.seedOffset + 1 })}
            className="w-full py-2 border border-black dark:border-white text-[10px] font-bold uppercase hover:bg-black hover:text-white dark:hover:bg-white dark:hover:text-black"
          >
            Shuffle Dot Pattern (Seed #{colorVision.seedOffset + 1})
          </button>
        </div>
      )}

      {mode === 'astigmatism' && (
        <div className="space-y-2 text-xs">
          <div className="grid grid-cols-3 gap-1">
            {(['clock', 'fan', 'duochrome'] as const).map((s) => (
              <button key={s} onClick={() => onPatch('astigmatism', { subMode: s })} className={btnToggle(astigmatism.subMode === s)}>{s}</button>
            ))}
          </div>
          {astigmatism.subMode === 'clock' ? (
            <button onClick={() => onPatch('astigmatism', { highlightedHour: null })} className="w-full py-2 border border-neutral-400 dark:border-neutral-700 text-[11px] uppercase">
              Clear Hour
            </button>
          ) : astigmatism.subMode === 'fan' ? (
            <div className="space-y-2">
              <div className="flex justify-between text-[10px]">
                <span className="text-neutral-500">5° FINE AXIS</span>
                <span className="font-bold">{astigmatism.fanAxisDeg}°</span>
              </div>
              <input type="range" min={0} max={180} step={5} value={astigmatism.fanAxisDeg} onChange={(e) => onPatch('astigmatism', { fanAxisDeg: Number(e.target.value) })} className="opti-slider w-full" />
              <div className="grid grid-cols-2 gap-1">
                <button onClick={() => onPatch('astigmatism', { fanAxisDeg: Math.max(0, astigmatism.fanAxisDeg - 5) })} className="py-1.5 border border-black dark:border-white text-[10px] font-bold">−5°</button>
                <button onClick={() => onPatch('astigmatism', { fanAxisDeg: Math.min(180, astigmatism.fanAxisDeg + 5) })} className="py-1.5 border border-black dark:border-white text-[10px] font-bold">+5°</button>
              </div>
            </div>
          ) : (
            <div>
              <div className="flex justify-between text-[10px] mb-1">
                <span className="text-neutral-500">SIZE (LOGMAR)</span>
                <span className="font-bold">{astigmatism.duoLogMAR.toFixed(1)}</span>
              </div>
              <input type="range" min={-0.1} max={1.0} step={0.1} value={astigmatism.duoLogMAR} onChange={(e) => onPatch('astigmatism', { duoLogMAR: Number(e.target.value) })} className="opti-slider w-full" />
            </div>
          )}
        </div>
      )}

      {mode === 'near-reading' && (
        <div className="space-y-3 text-xs">
          <div>
            <div className="flex justify-between text-[10px] mb-1">
              <span className="text-neutral-500">JAEGER</span>
              <span className="font-bold">{JAEGER_LEVELS[nearReading.jaegerIndex]?.j} ({JAEGER_LEVELS[nearReading.jaegerIndex]?.n})</span>
            </div>
            <input type="range" min={0} max={JAEGER_LEVELS.length - 1} value={nearReading.jaegerIndex} onChange={(e) => onPatch('nearReading', { jaegerIndex: Number(e.target.value) })} className="opti-slider w-full" />
          </div>
          <select value={nearReading.script} onChange={(e) => { const sc = e.target.value as ScriptId; onPatch('nearReading', { script: sc, fontPreset: SCRIPT_SAMPLES[sc].defaultFont }); }} className={inputCls}>
            {Object.values(SCRIPT_SAMPLES).map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}
          </select>
          <select value={nearReading.fontPreset} onChange={(e) => onPatch('nearReading', { fontPreset: e.target.value as FontPresetId })} className={inputCls}>
            {FONT_PRESETS.map((f) => <option key={f.id} value={f.id}>{f.label}</option>)}
          </select>
          <div className="grid grid-cols-3 gap-1">
            {(['white', 'sepia', 'dark'] as const).map((t) => (
              <button key={t} onClick={() => onPatch('nearReading', { theme: t })} className={btnToggle(nearReading.theme === t)}>{t}</button>
            ))}
          </div>
        </div>
      )}

      {mode === 'amsler' && (
        <div className="space-y-2.5 text-xs">
          <div className="grid grid-cols-2 gap-1.5">
            <button onClick={() => onPatch('amsler', { inverted: !amsler.inverted })} className={btnToggle(amsler.inverted)}>Invert</button>
            <button onClick={() => onPatch('amsler', { markedCells: [] })} className="py-2 border border-neutral-400 dark:border-neutral-700 text-[11px] uppercase">
              Clear ({amsler.markedCells.length})
            </button>
          </div>
          <textarea rows={2} value={amsler.notes} onChange={(e) => onPatch('amsler', { notes: e.target.value })} placeholder="Observation notes…" className={inputCls} />
        </div>
      )}

      {mode === 'saccades' && (
        <div className="space-y-3 text-xs">
          <div className="grid grid-cols-2 gap-1.5">
            {(['saccade', 'pursuit'] as const).map((s) => (
              <button key={s} onClick={() => onPatch('saccades', { subMode: s })} className={btnToggle(saccades.subMode === s)}>{s}</button>
            ))}
          </div>
          {saccades.subMode === 'pursuit' && (
            <>
              <select value={saccades.pattern} onChange={(e) => onPatch('saccades', { pattern: e.target.value })} className={inputCls}>
                <option value="figure8">Figure-8</option>
                <option value="circle">Circle</option>
                <option value="horizontal">Horizontal Sweep</option>
                <option value="vertical">Vertical Sweep</option>
                <option value="random">Unpredictable Weave</option>
              </select>
              <div>
                <div className="flex justify-between text-[10px] mb-1">
                  <span className="text-neutral-500">SPEED</span>
                  <span>{saccades.speedLevel}/15</span>
                </div>
                <input type="range" min={1} max={15} value={saccades.speedLevel} onChange={(e) => onPatch('saccades', { speedLevel: Number(e.target.value) })} className="opti-slider w-full" />
              </div>
            </>
          )}
        </div>
      )}

      {mode === 'accommodative' && (
        <div className="space-y-3 text-xs">
          <div>
            <div className="flex justify-between text-[10px] mb-1">
              <span className="text-neutral-500">REPS</span>
              <span>{accommodative.totalReps}</span>
            </div>
            <input type="range" min={4} max={50} step={2} value={accommodative.totalReps} onChange={(e) => onPatch('accommodative', { totalReps: Number(e.target.value) })} className="opti-slider w-full" />
          </div>
          <div>
            <div className="flex justify-between text-[10px] mb-1">
              <span className="text-neutral-500">SIZE (LOGMAR)</span>
              <span>{accommodative.logMAR.toFixed(1)}</span>
            </div>
            <input type="range" min={-0.2} max={0.8} step={0.1} value={accommodative.logMAR} onChange={(e) => onPatch('accommodative', { logMAR: Number(e.target.value) })} className="opti-slider w-full" />
          </div>
        </div>
      )}

      {mode === 'peripheral' && (
        <div className="space-y-3 text-xs">
          <select value={peripheral.symbolType} onChange={(e) => onPatch('peripheral', { symbolType: e.target.value })} className={inputCls}>
            <option value="direction">Arrows</option>
            <option value="number">Numbers</option>
            <option value="letter">Sloan Letters</option>
          </select>
          <div>
            <div className="flex justify-between text-[10px] mb-1">
              <span className="text-neutral-500">ECCENTRICITY</span>
              <span>{peripheral.eccentricityPct}%</span>
            </div>
            <input type="range" min={20} max={48} value={peripheral.eccentricityPct} onChange={(e) => onPatch('peripheral', { eccentricityPct: Number(e.target.value) })} className="opti-slider w-full" />
          </div>
          <div>
            <div className="flex justify-between text-[10px] mb-1">
              <span className="text-neutral-500">EXPOSURE</span>
              <span>{peripheral.exposureMs}MS</span>
            </div>
            <input type="range" min={50} max={1000} step={25} value={peripheral.exposureMs} onChange={(e) => onPatch('peripheral', { exposureMs: Number(e.target.value) })} className="opti-slider w-full" />
          </div>
        </div>
      )}

      {mode === 'gabor' && (
        <div className="space-y-3 text-xs">
          <div className="grid grid-cols-2 gap-1.5">
            <button onClick={() => onPatch('gabor', { subMode: 'single' })} className={btnToggle(gabor.subMode === 'single')}>Single</button>
            <button onClick={() => onPatch('gabor', { subMode: 'csf' })} className={btnToggle(gabor.subMode === 'csf')}>CSF Curve (5)</button>
          </div>
          {gabor.subMode === 'csf' && (
            <div className="text-[10px] border border-neutral-300 dark:border-neutral-800 p-2 text-neutral-500">
              Sweeps <strong>1.5 → 3 → 6 → 12 → 18 cpd</strong> (4 reversals each) and plots your CSF curve in Log Analysis.
            </div>
          )}
          <div>
            <div className="flex justify-between text-[10px] mb-1">
              <span className="text-neutral-500">CONTRAST</span>
              <span>{gabor.contrastPct.toFixed(2)}%</span>
            </div>
            <input type="range" min={0.1} max={100} step={0.1} value={gabor.contrastPct} onChange={(e) => onPatch('gabor', { contrastPct: Number(e.target.value) })} className="opti-slider w-full" />
          </div>
          {gabor.subMode === 'single' && (
            <div>
              <div className="flex justify-between text-[10px] mb-1">
                <span className="text-neutral-500">SPATIAL FREQ</span>
                <span>{gabor.spatialFreqCpd.toFixed(1)} CPD</span>
              </div>
              <input type="range" min={1} max={24} step={0.5} value={gabor.spatialFreqCpd} onChange={(e) => onPatch('gabor', { spatialFreqCpd: Number(e.target.value) })} className="opti-slider w-full" />
            </div>
          )}
          <div>
            <div className="flex justify-between text-[10px] mb-1">
              <span className="text-neutral-500">PATCH SIZE</span>
              <span>{gabor.sizeDeg.toFixed(1)}°</span>
            </div>
            <input type="range" min={1} max={8} step={0.5} value={gabor.sizeDeg} onChange={(e) => onPatch('gabor', { sizeDeg: Number(e.target.value) })} className="opti-slider w-full" />
          </div>
          <div>
            <div className="flex justify-between text-[10px] mb-1">
              <span className="text-neutral-500">FLASH</span>
              <span>{gabor.flashMs === 0 ? 'STEADY' : `${gabor.flashMs}MS`}</span>
            </div>
            <input type="range" min={0} max={1000} step={50} value={gabor.flashMs} onChange={(e) => onPatch('gabor', { flashMs: Number(e.target.value) })} className="opti-slider w-full" />
          </div>
          <label className="flex items-center justify-between text-[11px]">
            <span>Float16 / HDR (Auto)</span>
            <input type="checkbox" checked={gabor.highPrecision} onChange={(e) => onPatch('gabor', { highPrecision: e.target.checked })} />
          </label>
          <div className="text-[9px] uppercase tracking-wider text-neutral-500 border border-neutral-300 dark:border-neutral-800 px-2 py-1">
            {formatPrecisionBadge(precision, gabor.highPrecision, false)} // {displayHint}
          </div>
          <label className="flex items-center justify-between text-[11px]">
            <span>Sub-8-Bit Dither</span>
            <input type="checkbox" checked={gabor.subBitDither} onChange={(e) => onPatch('gabor', { subBitDither: e.target.checked })} />
          </label>
        </div>
      )}

      {mode === 'crowding' && (
        <div className="space-y-3 text-xs">
          <div className="grid grid-cols-2 gap-1.5">
            {(['flanked', 'span'] as const).map((m) => (
              <button key={m} onClick={() => onPatch('crowding', { mode: m })} className={btnToggle(crowding.mode === m)}>{m}</button>
            ))}
          </div>
          <div>
            <div className="flex justify-between text-[10px] mb-1">
              <span className="text-neutral-500">SIZE (LOGMAR)</span>
              <span>{crowding.logMAR.toFixed(1)}</span>
            </div>
            <input type="range" min={-0.3} max={1.0} step={0.1} value={crowding.logMAR} onChange={(e) => onPatch('crowding', { logMAR: Number(e.target.value) })} className="opti-slider w-full" />
          </div>
          {crowding.mode === 'flanked' ? (
            <div>
              <div className="flex justify-between text-[10px] mb-1">
                <span className="text-neutral-500">SPACING</span>
                <span>{crowding.flankerSpacing.toFixed(2)}×</span>
              </div>
              <input type="range" min={0.85} max={3.0} step={0.05} value={crowding.flankerSpacing} onChange={(e) => onPatch('crowding', { flankerSpacing: Number(e.target.value) })} className="opti-slider w-full" />
            </div>
          ) : (
            <>
              <div>
                <div className="flex justify-between text-[10px] mb-1">
                  <span className="text-neutral-500">SPAN</span>
                  <span>{crowding.spanLength} CHARS</span>
                </div>
                <input type="range" min={3} max={12} value={crowding.spanLength} onChange={(e) => onPatch('crowding', { spanLength: Number(e.target.value) })} className="opti-slider w-full" />
              </div>
              <div>
                <div className="flex justify-between text-[10px] mb-1">
                  <span className="text-neutral-500">EXPOSURE</span>
                  <span>{crowding.exposureMs}MS</span>
                </div>
                <input type="range" min={50} max={1500} step={25} value={crowding.exposureMs} onChange={(e) => onPatch('crowding', { exposureMs: Number(e.target.value) })} className="opti-slider w-full" />
              </div>
            </>
          )}
        </div>
      )}

      {mode === 'break-coach' && (
        <div className="space-y-3 text-xs">
          <div className="grid grid-cols-2 gap-1.5">
            {[
              { id: '20-20-20', label: '20-20-20' },
              { id: 'blink', label: 'Blink' },
              { id: 'palming', label: 'Palming' },
              { id: 'figure8', label: 'Figure-8' },
            ].map((ex) => (
              <button key={ex.id} onClick={() => onPatch('breakCoach', { exercise: ex.id })} className={btnToggle(breakCoach.exercise === ex.id)}>{ex.label}</button>
            ))}
          </div>
          {breakCoach.exercise === '20-20-20' && (
            <div className="grid grid-cols-2 gap-2">
              <div>
                <div className="flex justify-between text-[10px] mb-1"><span>WORK</span><span>{breakCoach.workMinutes}M</span></div>
                <input type="range" min={1} max={60} value={breakCoach.workMinutes} onChange={(e) => onPatch('breakCoach', { workMinutes: Number(e.target.value) })} className="opti-slider w-full" />
              </div>
              <div>
                <div className="flex justify-between text-[10px] mb-1"><span>REST</span><span>{breakCoach.breakSeconds}S</span></div>
                <input type="range" min={10} max={60} step={5} value={breakCoach.breakSeconds} onChange={(e) => onPatch('breakCoach', { breakSeconds: Number(e.target.value) })} className="opti-slider w-full" />
              </div>
            </div>
          )}
          {breakCoach.exercise === 'blink' && (
            <div>
              <div className="flex justify-between text-[10px] mb-1"><span>INTERVAL</span><span>{breakCoach.blinkIntervalSec}S</span></div>
              <input type="range" min={2} max={10} value={breakCoach.blinkIntervalSec} onChange={(e) => onPatch('breakCoach', { blinkIntervalSec: Number(e.target.value) })} className="opti-slider w-full" />
            </div>
          )}
        </div>
      )}

      {mode === 'flash-memory' && (
        <div className="space-y-3 text-xs">
          <div className="grid grid-cols-2 gap-1.5">
            {(['numbers', 'words', 'stroop', 'symbols'] as const).map((ct) => (
              <button key={ct} onClick={() => onPatch('flashMemory', { contentType: ct })} className={btnToggle(flashMemory.contentType === ct)}>{ct}</button>
            ))}
          </div>
          <div>
            <div className="flex justify-between text-[10px] mb-1"><span>EXPOSURE</span><span>{flashMemory.exposureMs}MS</span></div>
            <input type="range" min={20} max={1500} step={10} value={flashMemory.exposureMs} onChange={(e) => onPatch('flashMemory', { exposureMs: Number(e.target.value) })} className="opti-slider w-full" />
          </div>
          {(flashMemory.contentType === 'numbers' || flashMemory.contentType === 'symbols') && (
            <div>
              <div className="flex justify-between text-[10px] mb-1"><span>LENGTH</span><span>{flashMemory.length}</span></div>
              <input type="range" min={2} max={12} value={flashMemory.length} onChange={(e) => onPatch('flashMemory', { length: Number(e.target.value) })} className="opti-slider w-full" />
            </div>
          )}
        </div>
      )}

      {mode === 'vernier' && (
        <div className="space-y-3 text-xs">
          <div className="grid grid-cols-2 gap-1.5">
            {(['adaptive', 'manual'] as const).map((p) => (
              <button key={p} onClick={() => onPatch('vernier', { progression: p })} className={btnToggle(vernier.progression === p)}>{p}</button>
            ))}
          </div>
          <div className="grid grid-cols-2 gap-1.5">
            {(['vertical', 'horizontal'] as const).map((o) => (
              <button key={o} onClick={() => onPatch('vernier', { barOrientation: o })} className={btnToggle(vernier.barOrientation === o)}>{o}</button>
            ))}
          </div>
          <div>
            <div className="flex justify-between text-[10px] mb-1">
              <span className="text-neutral-500">OFFSET (ARCMIN)</span>
              <span className="font-bold">{vernier.offsetArcmin.toFixed(2)}′</span>
            </div>
            <input type="range" min={0.05} max={15} step={0.05} value={vernier.offsetArcmin} onChange={(e) => onPatch('vernier', { offsetArcmin: Number(e.target.value) })} className="opti-slider w-full" />
          </div>
          <div>
            <div className="flex justify-between text-[10px] mb-1">
              <span className="text-neutral-500">GAP (ARCMIN)</span>
              <span>{vernier.gapArcmin.toFixed(1)}′</span>
            </div>
            <input type="range" min={0} max={10} step={0.5} value={vernier.gapArcmin} onChange={(e) => onPatch('vernier', { gapArcmin: Number(e.target.value) })} className="opti-slider w-full" />
          </div>
        </div>
      )}

      {mode === 'perimetry' && (
        <div className="space-y-3 text-xs">
          <div className="grid grid-cols-2 gap-1.5">
            {([16, 24] as const).map((g) => (
              <button key={g} onClick={() => onPatch('perimetry', { gridSize: g })} className={btnToggle(perimetry.gridSize === g)}>{g} Points</button>
            ))}
          </div>
          <div>
            <div className="flex justify-between text-[10px] mb-1">
              <span className="text-neutral-500">SPOT BRIGHTNESS</span>
              <span>{perimetry.spotContrastPct}%</span>
            </div>
            <input type="range" min={10} max={100} step={5} value={perimetry.spotContrastPct} onChange={(e) => onPatch('perimetry', { spotContrastPct: Number(e.target.value) })} className="opti-slider w-full" />
          </div>
          <div>
            <div className="flex justify-between text-[10px] mb-1">
              <span className="text-neutral-500">FLASH</span>
              <span>{perimetry.exposureMs}MS</span>
            </div>
            <input type="range" min={150} max={500} step={25} value={perimetry.exposureMs} onChange={(e) => onPatch('perimetry', { exposureMs: Number(e.target.value) })} className="opti-slider w-full" />
          </div>
        </div>
      )}

      {mode === 'motion-rdk' && (
        <div className="space-y-3 text-xs">
          <div className="grid grid-cols-2 gap-1.5">
            {(['adaptive', 'manual'] as const).map((p) => (
              <button key={p} onClick={() => onPatch('motionRdk', { progression: p })} className={btnToggle(motionRdk.progression === p)}>{p}</button>
            ))}
          </div>
          <div>
            <div className="flex justify-between text-[10px] mb-1">
              <span className="text-neutral-500">COHERENCE</span>
              <span className="font-bold">{motionRdk.coherencePct.toFixed(1)}%</span>
            </div>
            <input type="range" min={2} max={100} step={1} value={motionRdk.coherencePct} onChange={(e) => onPatch('motionRdk', { coherencePct: Number(e.target.value) })} className="opti-slider w-full" />
          </div>
          <div>
            <div className="flex justify-between text-[10px] mb-1">
              <span className="text-neutral-500">SPEED</span>
              <span>{motionRdk.speedDegSec.toFixed(1)} °/S</span>
            </div>
            <input type="range" min={2} max={14} step={0.5} value={motionRdk.speedDegSec} onChange={(e) => onPatch('motionRdk', { speedDegSec: Number(e.target.value) })} className="opti-slider w-full" />
          </div>
          <div>
            <div className="flex justify-between text-[10px] mb-1">
              <span className="text-neutral-500">DOTS</span>
              <span>{motionRdk.dotCount}</span>
            </div>
            <input type="range" min={100} max={400} step={20} value={motionRdk.dotCount} onChange={(e) => onPatch('motionRdk', { dotCount: Number(e.target.value) })} className="opti-slider w-full" />
          </div>
        </div>
      )}

      {mode === 'chromatic' && (
        <div className="space-y-3 text-xs">
          <div className="grid grid-cols-3 gap-1">
            {([['staircase', 'ΔE'], ['isoluminant', 'ISO'], ['preset', 'Pairs']] as const).map(([v, lbl]) => (
              <button key={v} onClick={() => onPatch('chromatic', { subMode: v })} className={btnToggle(chromatic.subMode === v)}>
                {lbl}
              </button>
            ))}
          </div>
          <div className="grid grid-cols-2 gap-1.5">
            {(['adaptive', 'manual'] as const).map((p) => (
              <button key={p} onClick={() => onPatch('chromatic', { progression: p })} className={btnToggle(chromatic.progression === p)}>
                {p}
              </button>
            ))}
          </div>
          <select value={chromatic.optotypeSet} onChange={(e) => onPatch('chromatic', { optotypeSet: e.target.value })} className={inputCls}>
            <option value="sloan">Sloan Letters</option>
            <option value="tumbling-e">Tumbling E (4-Way)</option>
            <option value="numbers">Digits (2–9)</option>
          </select>
          <div>
            <div className="flex justify-between text-[10px] mb-1">
              <span className="text-neutral-500">OKLAB ΔE</span>
              <span className="font-bold">{chromatic.deltaE.toFixed(3)}</span>
            </div>
            <input type="range" min={0.01} max={0.5} step={0.005} value={chromatic.deltaE} onChange={(e) => onPatch('chromatic', { deltaE: Number(e.target.value) })} className="opti-slider w-full" />
          </div>
          <div>
            <div className="flex justify-between text-[10px] mb-1">
              <span className="text-neutral-500">SIZE (LOGMAR)</span>
              <span>{chromatic.logMAR.toFixed(1)}</span>
            </div>
            <input type="range" min={-0.1} max={1.0} step={0.1} value={chromatic.logMAR} onChange={(e) => onPatch('chromatic', { logMAR: Number(e.target.value) })} className="opti-slider w-full" />
          </div>
          <label className="flex items-center justify-between text-[11px]">
            <span>Luminance Noise Mask</span>
            <input type="checkbox" checked={chromatic.luminanceNoise} onChange={(e) => onPatch('chromatic', { luminanceNoise: e.target.checked })} />
          </label>
          <div className="grid grid-cols-2 gap-1.5">
            <label className="flex items-center justify-between px-2 py-1.5 border border-neutral-400 dark:border-neutral-700 text-[10px]">
              <span>FG</span>
              <input type="color" value={chromatic.fgColor} onChange={(e) => onPatch('chromatic', { fgColor: e.target.value, presetId: 'custom' })} className="w-6 h-5" />
            </label>
            <label className="flex items-center justify-between px-2 py-1.5 border border-neutral-400 dark:border-neutral-700 text-[10px]">
              <span>BG</span>
              <input type="color" value={chromatic.bgColor} onChange={(e) => onPatch('chromatic', { bgColor: e.target.value, presetId: 'custom' })} className="w-6 h-5" />
            </label>
          </div>
          <div className="grid grid-cols-2 gap-1">
            {CHROMATIC_PRESETS.filter((p) => p.id !== 'custom').map((p) => (
              <button
                key={p.id}
                onClick={() => onPatch('chromatic', { presetId: p.id, fgColor: p.fg, bgColor: p.bg })}
                className={`px-2 py-1.5 text-[9px] font-bold border ${chromatic.presetId === p.id ? 'border-2 border-black dark:border-white' : 'border-neutral-500'}`}
                style={{ backgroundColor: p.bg, color: p.fg }}
              >
                {p.label}
              </button>
            ))}
          </div>
        </div>
      )}

      {mode === 'glare' && (
        <div className="space-y-3 text-xs">
          <div className="grid grid-cols-2 gap-1.5">
            {(['adaptive', 'manual'] as const).map((p) => (
              <button key={p} onClick={() => onPatch('glare', { progression: p })} className={btnToggle(glare.progression === p)}>
                {p}
              </button>
            ))}
          </div>
          <div className="grid grid-cols-3 gap-1">
            {(['ring', 'headlight', 'scatter'] as const).map((pat) => (
              <button key={pat} onClick={() => onPatch('glare', { glarePattern: pat })} className={btnToggle(glare.glarePattern === pat)}>
                {pat}
              </button>
            ))}
          </div>
          <div>
            <div className="flex justify-between text-[10px] mb-1">
              <span className="text-neutral-500">GLARE INTENSITY</span>
              <span className="font-bold">{glare.glareIntensityPct}%</span>
            </div>
            <input type="range" min={0} max={100} step={5} value={glare.glareIntensityPct} onChange={(e) => onPatch('glare', { glareIntensityPct: Number(e.target.value) })} className="opti-slider w-full" />
          </div>
          <div>
            <div className="flex justify-between text-[10px] mb-1">
              <span className="text-neutral-500">LOGCS</span>
              <span className="font-bold">{glare.logCS.toFixed(2)}</span>
            </div>
            <input type="range" min={0} max={3.0} step={0.15} value={glare.logCS} onChange={(e) => onPatch('glare', { logCS: Number(e.target.value) })} className="opti-slider w-full" />
          </div>
          <div>
            <div className="flex justify-between text-[10px] mb-1">
              <span className="text-neutral-500">SIZE (LOGMAR)</span>
              <span>{glare.letterLogMAR.toFixed(1)}</span>
            </div>
            <input type="range" min={0.0} max={0.9} step={0.1} value={glare.letterLogMAR} onChange={(e) => onPatch('glare', { letterLogMAR: Number(e.target.value) })} className="opti-slider w-full" />
          </div>
          <label className="flex items-center justify-between text-[11px]">
            <span>Float16 / HDR (Auto)</span>
            <input type="checkbox" checked={glare.highPrecision} onChange={(e) => onPatch('glare', { highPrecision: e.target.checked })} />
          </label>
          <label className="flex items-center justify-between text-[11px]">
            <span>Dark Neutral BG</span>
            <input type="checkbox" checked={glare.inverted} onChange={(e) => onPatch('glare', { inverted: e.target.checked })} />
          </label>
        </div>
      )}

      {mode === 'reading-speed' && (
        <div className="space-y-3 text-xs">
          <select value={readingSpeed.passageIndex} onChange={(e) => onPatch('readingSpeed', { passageIndex: Number(e.target.value), customText: '' })} className={inputCls}>
            {SPEED_PASSAGES.map((p, idx) => <option key={p.id} value={idx}>{idx + 1}. {p.title}</option>)}
          </select>
          <select value={readingSpeed.script} onChange={(e) => onPatch('readingSpeed', { script: e.target.value as ScriptId })} className={inputCls}>
            {Object.values(SCRIPT_SAMPLES).map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}
          </select>
          <select value={readingSpeed.fontPreset} onChange={(e) => onPatch('readingSpeed', { fontPreset: e.target.value as FontPresetId })} className={inputCls}>
            {FONT_PRESETS.map((f) => <option key={f.id} value={f.id}>{f.label}</option>)}
          </select>
          <div>
            <div className="flex justify-between text-[10px] mb-1">
              <span className="text-neutral-500">FONT SIZE</span>
              <span>{readingSpeed.fontSizePx}PX</span>
            </div>
            <input type="range" min={12} max={42} step={1} value={readingSpeed.fontSizePx} onChange={(e) => onPatch('readingSpeed', { fontSizePx: Number(e.target.value) })} className="opti-slider w-full" />
          </div>
          <div className="grid grid-cols-2 gap-1.5">
            <label className="flex items-center justify-between px-2 py-1.5 border border-neutral-400 dark:border-neutral-700 text-[10px]">
              <span>FG</span>
              <input type="color" value={readingSpeed.fgColor} onChange={(e) => onPatch('readingSpeed', { fgColor: e.target.value })} className="w-6 h-5" />
            </label>
            <label className="flex items-center justify-between px-2 py-1.5 border border-neutral-400 dark:border-neutral-700 text-[10px]">
              <span>BG</span>
              <input type="color" value={readingSpeed.bgColor} onChange={(e) => onPatch('readingSpeed', { bgColor: e.target.value })} className="w-6 h-5" />
            </label>
          </div>
          <div className="grid grid-cols-2 gap-1">
            {LEGIBILITY_COLOR_PRESETS.slice(0, 6).map((p) => (
              <button key={p.label} onClick={() => onPatch('readingSpeed', { fgColor: p.fg, bgColor: p.bg })} className="px-2 py-1.5 text-[9px] font-bold border border-neutral-500" style={{ backgroundColor: p.bg, color: p.fg }}>
                {p.label}
              </button>
            ))}
          </div>
        </div>
      )}

      {(mode === 'gabor' || mode === 'peripheral' || mode === 'crowding' || mode === 'flash-memory' || mode === 'motion-rdk') && (
        <label className="flex items-center justify-between text-[10px] uppercase border-t border-neutral-300 dark:border-neutral-800 pt-2">
          <span>Resume Last Level</span>
          <input type="checkbox" checked={resumeLastLevel} onChange={onToggleResumeLastLevel} />
        </label>
      )}

      {/* Solo / Quick Answer Section */}
      <div className="pt-3 border-t border-black dark:border-white space-y-2.5">
        <div className="text-[9px] uppercase tracking-[0.25em] text-neutral-500">
          INPUT // KEYBOARD OR SOLO
        </div>

        {prompt.kind === 'direction4' && (
          <div className="grid grid-cols-3 gap-1">
            <div />
            <button onClick={() => onAnswer('up')} className="py-2.5 border border-black dark:border-white hover:bg-black hover:text-white dark:hover:bg-white dark:hover:text-black flex justify-center"><ArrowUp className="w-4 h-4" /></button>
            <div />
            <button onClick={() => onAnswer('left')} className="py-2.5 border border-black dark:border-white hover:bg-black hover:text-white dark:hover:bg-white dark:hover:text-black flex justify-center"><ArrowLeft className="w-4 h-4" /></button>
            <button onClick={() => onAnswer('cant-see')} className="py-2.5 border border-dashed border-neutral-500 text-[10px] font-bold uppercase">Skip</button>
            <button onClick={() => onAnswer('right')} className="py-2.5 border border-black dark:border-white hover:bg-black hover:text-white dark:hover:bg-white dark:hover:text-black flex justify-center"><ArrowRight className="w-4 h-4" /></button>
            <div />
            <button onClick={() => onAnswer('down')} className="py-2.5 border border-black dark:border-white hover:bg-black hover:text-white dark:hover:bg-white dark:hover:text-black flex justify-center"><ArrowDown className="w-4 h-4" /></button>
            <div />
          </div>
        )}

        {prompt.kind === 'direction8' && (
          <div className="grid grid-cols-3 gap-1 text-sm font-bold">
            {[['up-left', '↖'], ['up', '↑'], ['up-right', '↗'], ['left', '←'], ['cant-see', '—'], ['right', '→'], ['down-left', '↙'], ['down', '↓'], ['down-right', '↘']].map(([v, sym]) => (
              <button
                key={v}
                onClick={() => onAnswer(v)}
                className="py-2.5 border border-black dark:border-white hover:bg-black hover:text-white dark:hover:bg-white dark:hover:text-black"
              >
                {sym}
              </button>
            ))}
          </div>
        )}

        {prompt.kind === 'letters' && (
          <div className="grid grid-cols-5 border-t border-l border-black dark:border-white">
            {(prompt.choices || [...SLOAN_LETTERS]).map((ch) => (
              <button
                key={ch}
                onClick={() => onAnswer(ch)}
                className="py-2.5 border-r border-b border-black dark:border-white hover:bg-black hover:text-white dark:hover:bg-white dark:hover:text-black text-sm font-black font-optotype transition"
              >
                {ch}
              </button>
            ))}
          </div>
        )}

        {prompt.kind === 'numbers' && (
          <div className="grid grid-cols-4 border-t border-l border-black dark:border-white">
            {(prompt.choices || ['2', '3', '4', '5', '6', '7', '8', '9']).map((num) => (
              <button
                key={num}
                onClick={() => onAnswer(num)}
                className="py-2.5 border-r border-b border-black dark:border-white hover:bg-black hover:text-white dark:hover:bg-white dark:hover:text-black text-sm font-black font-mono transition"
              >
                {num}
              </button>
            ))}
          </div>
        )}

        {prompt.kind === 'accommodative' && (
          <button
            onClick={onNext}
            className="w-full py-3 bg-black text-white dark:bg-white dark:text-black text-xs font-black uppercase tracking-wider"
          >
            CRISP // Switch Focus
          </button>
        )}

        {(prompt.kind === 'color-vision' || prompt.kind === 'flash-text') && (
          <div className="space-y-1.5">
            <div className="flex">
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
                placeholder="ANSWER…"
                className="flex-1 px-3 py-2 border border-black dark:border-white border-r-0 bg-transparent text-xs font-mono focus:outline-none"
              />
              <button
                onClick={() => {
                  if (!flashInput.trim()) return;
                  onAnswer(flashInput.trim());
                  setFlashInput('');
                }}
                className="px-4 bg-black text-white dark:bg-white dark:text-black text-xs font-bold uppercase"
              >
                OK
              </button>
            </div>
            {prompt.kind === 'color-vision' && (
              <button
                onClick={() => {
                  onAnswer('nothing');
                  setFlashInput('');
                }}
                className="w-full py-2 border border-dashed border-neutral-500 text-[10px] font-bold uppercase hover:border-black dark:hover:border-white"
              >
                See Nothing / Blank
              </button>
            )}
          </div>
        )}

        {prompt.kind === 'perimetry' && (
          <button
            onClick={() => onAnswer('seen')}
            className="w-full py-4 bg-black text-white dark:bg-white dark:text-black text-xs font-black uppercase tracking-widest"
          >
            SEEN FLASH (Space)
          </button>
        )}

        {prompt.kind === 'vernier' && (
          <div className="grid grid-cols-2 gap-1.5 text-xs font-bold">
            {vernier.barOrientation === 'vertical' ? (
              <>
                <button onClick={() => onAnswer('left')} className="py-3 border border-black dark:border-white hover:bg-black hover:text-white dark:hover:bg-white dark:hover:text-black">← LEFT</button>
                <button onClick={() => onAnswer('right')} className="py-3 border border-black dark:border-white hover:bg-black hover:text-white dark:hover:bg-white dark:hover:text-black">RIGHT →</button>
              </>
            ) : (
              <>
                <button onClick={() => onAnswer('up')} className="py-3 border border-black dark:border-white hover:bg-black hover:text-white dark:hover:bg-white dark:hover:text-black">↑ UP</button>
                <button onClick={() => onAnswer('down')} className="py-3 border border-black dark:border-white hover:bg-black hover:text-white dark:hover:bg-white dark:hover:text-black">↓ DOWN</button>
              </>
            )}
          </div>
        )}

        {prompt.kind === 'gabor' && (
          <div className="grid grid-cols-2 border-t border-l border-black dark:border-white text-[11px]">
            <button onClick={() => onAnswer('0')} className="py-2.5 border-r border-b border-black dark:border-white font-bold hover:bg-black hover:text-white dark:hover:bg-white dark:hover:text-black">│ 0°</button>
            <button onClick={() => onAnswer('90')} className="py-2.5 border-r border-b border-black dark:border-white font-bold hover:bg-black hover:text-white dark:hover:bg-white dark:hover:text-black">─ 90°</button>
            <button onClick={() => onAnswer('45')} className="py-2.5 border-r border-b border-black dark:border-white font-bold hover:bg-black hover:text-white dark:hover:bg-white dark:hover:text-black">╱ 45°</button>
            <button onClick={() => onAnswer('135')} className="py-2.5 border-r border-b border-black dark:border-white font-bold hover:bg-black hover:text-white dark:hover:bg-white dark:hover:text-black">╲ 135°</button>
          </div>
        )}

        {prompt.kind === 'stroop' && (
          <div className="grid grid-cols-2 border-t border-l border-black dark:border-white text-[11px]">
            {(prompt.choices || ['RED', 'BLUE', 'GREEN', 'AMBER', 'PURPLE']).map((c) => (
              <button key={c} onClick={() => onAnswer(c)} className="py-2 border-r border-b border-black dark:border-white font-bold hover:bg-black hover:text-white dark:hover:bg-white dark:hover:text-black">
                {c}
              </button>
            ))}
          </div>
        )}

        {prompt.kind === 'duochrome' && (
          <div className="grid grid-cols-3 border border-black dark:border-white divide-x divide-black dark:divide-white text-[11px]">
            <button onClick={() => onAnswer('red')} className="py-2.5 bg-[#d62424] text-white font-bold uppercase">Red</button>
            <button onClick={() => onAnswer('equal')} className="py-2.5 bg-neutral-800 text-white font-bold uppercase">Equal</button>
            <button onClick={() => onAnswer('green')} className="py-2.5 bg-[#0b8036] text-white font-bold uppercase">Green</button>
          </div>
        )}

        <div className="grid grid-cols-3 gap-1 pt-1">
          <button
            disabled={prompt.canNext === false}
            onClick={onNext}
            className="py-2 border border-neutral-500 text-[10px] font-bold uppercase hover:border-black dark:hover:border-white disabled:opacity-25 disabled:pointer-events-none"
          >
            Next
          </button>
          <button onClick={onReset} className="inline-flex items-center justify-center gap-1 py-2 border border-neutral-500 text-[10px] font-bold uppercase hover:border-black dark:hover:border-white">
            <RotateCcw className="w-3 h-3" />
            Reset
          </button>
          <button onClick={onFinish} className="inline-flex items-center justify-center gap-1 py-2 bg-black text-white dark:bg-white dark:text-black text-[10px] font-bold uppercase">
            <CheckCircle2 className="w-3 h-3" />
            Save
          </button>
        </div>
      </div>
    </aside>
  );
};
