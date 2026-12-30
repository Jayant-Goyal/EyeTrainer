import React from 'react';
import type { CalibrationData } from '../../types';
import { logMARToSnellen20, optotypeHeightPx } from '../../lib/calibration';
import { useWindowSize } from '../../lib/useWindowSize';

export interface EtdrsRow {
  logMAR: number;
  letters: string[];
}

export const ETDRS_ROWS_LOGMAR = [
  1.0, 0.9, 0.8, 0.7, 0.6, 0.5, 0.4, 0.3, 0.2, 0.1, 0.0, -0.1, -0.2, -0.3,
] as const;

const ETDRS_LETTERS = ['C', 'D', 'H', 'K', 'N', 'O', 'R', 'S', 'V', 'Z'] as const;

export function generateEtdrsChart(seed = 1): EtdrsRow[] {
  let a = (seed * 2654435761) >>> 0;
  const rng = () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  return ETDRS_ROWS_LOGMAR.map((logMAR) => {
    const pool = [...ETDRS_LETTERS];
    const letters: string[] = [];
    for (let i = 0; i < 5; i++) {
      const idx = Math.floor(rng() * pool.length);
      letters.push(pool.splice(idx, 1)[0]);
    }
    return { logMAR, letters };
  });
}

/**
 * Standard ETDRS per-letter LogMAR score:
 * LogMAR = 1.10 - 0.02 * (totalLettersCorrect)
 * (Each full row of 5 letters = 0.10 LogMAR; each letter = 0.02 LogMAR)
 */
export function computeEtdrsLogMAR(correctCount: number): number {
  return Number((1.10 - 0.02 * correctCount).toFixed(2));
}

interface Props {
  rows: EtdrsRow[];
  calibration: CalibrationData;
  markedCorrect: Set<string>; // key `${rowIdx}-${colIdx}`
  onToggleLetter: (key: string) => void;
  onToggleRow: (rowIdx: number) => void;
}

export const EtdrsWallChart: React.FC<Props> = ({
  rows,
  calibration,
  markedCorrect,
  onToggleLetter,
  onToggleRow,
}) => {
  const win = useWindowSize();
  const maxRowWidth = Math.min(win.width - 80, 920);
  const dpr = typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1;
  const scoreLogMAR = computeEtdrsLogMAR(markedCorrect.size);

  return (
    <div className="flex flex-col items-center w-full h-full bg-white text-black overflow-y-auto px-4 py-8 pb-24">
      <div className="w-full max-w-4xl flex flex-col items-center gap-3">
        {rows.map((row, rIdx) => {
          const capPx = optotypeHeightPx(row.logMAR, calibration.distanceMeters, calibration.pxPerMm);
          // Fit 5 letters + 4 gaps (total ~9x cap width) inside container cleanly
          const maxCapForWidth = maxRowWidth / 10.2;
          const clampedCap = Math.max(1, Math.min(capPx, maxCapForWidth));
          const isCapped = capPx > clampedCap + 1.5;
          const isPixelLimited = capPx * dpr < 7;
          const rowFontSize = clampedCap / 0.72;
          const rowAllChecked = row.letters.every((_, cIdx) => markedCorrect.has(`${rIdx}-${cIdx}`));

          return (
            <div
              key={row.logMAR}
              className="w-full flex items-center justify-between gap-3 py-1 border-b border-neutral-100 hover:bg-neutral-50 transition"
            >
              <button
                type="button"
                onClick={() => onToggleRow(rIdx)}
                title="Click to mark entire row read correctly"
                className={`w-28 shrink-0 text-left font-mono text-[10px] px-1.5 py-0.5 border ${
                  rowAllChecked
                    ? 'bg-black text-white border-black'
                    : 'border-neutral-300 text-neutral-600 hover:border-black'
                }`}
              >
                {logMARToSnellen20(row.logMAR)} ({row.logMAR.toFixed(1)})
              </button>

              <div
                className="flex-1 flex items-center justify-center"
                style={{ gap: `${Math.max(2, clampedCap * 0.9)}px` }}
              >
                {row.letters.map((ch, cIdx) => {
                  const key = `${rIdx}-${cIdx}`;
                  const checked = markedCorrect.has(key);
                  return (
                    <button
                      key={key}
                      type="button"
                      onClick={() => onToggleLetter(key)}
                      className={`font-optotype leading-none select-none transition px-0.5 ${
                        checked ? 'bg-black text-white' : 'text-black hover:bg-neutral-200'
                      }`}
                      style={{ fontSize: `${rowFontSize}px`, height: `${Math.max(12, clampedCap)}px`, display: 'inline-flex', alignItems: 'center' }}
                      aria-label={`Row ${row.logMAR.toFixed(1)} letter ${cIdx + 1}: ${ch}${checked ? ' (correct)' : ''}`}
                    >
                      {ch}
                    </button>
                  );
                })}
              </div>

              <div className="w-16 shrink-0 text-right font-mono text-[9px] text-neutral-400 uppercase">
                {isCapped ? 'CAP' : isPixelLimited ? 'PX LIM' : `${capPx.toFixed(0)}PX`}
              </div>
            </div>
          );
        })}
      </div>

      <div className="fixed bottom-4 left-1/2 -translate-x-1/2 z-20 flex flex-wrap items-center justify-center gap-3 px-4 py-1.5 bg-white border border-black text-xs font-mono text-black">
        <span>ETDRS SCORE: <strong>{markedCorrect.size}/70 LETTERS</strong></span>
        <span>/</span>
        <span>LOGMAR <strong>{scoreLogMAR.toFixed(2)}</strong> ({logMARToSnellen20(scoreLogMAR)})</span>
        <span>/</span>
        <span className="text-[10px] text-neutral-500">TAP LETTERS OR ROW LABEL</span>
      </div>
    </div>
  );
};
