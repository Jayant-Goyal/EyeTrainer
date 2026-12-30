import React from 'react';
import type { PerimetryConfig } from '../../types';

export interface PerimetryPoint {
  id: number;
  xPct: number; // 12..88
  yPct: number; // 14..86
  ring: 1 | 2;
  seen: boolean | null; // null = untested, true = seen, false = missed
}

export function generatePerimetryGrid(gridSize: 16 | 24): PerimetryPoint[] {
  const pts: PerimetryPoint[] = [];
  let id = 0;
  const innerCount = 8;
  const outerCount = gridSize === 24 ? 16 : 8;

  for (let i = 0; i < innerCount; i++) {
    const ang = (i / innerCount) * Math.PI * 2;
    pts.push({
      id: id++,
      xPct: 50 + Math.cos(ang) * 20,
      yPct: 50 + Math.sin(ang) * 20,
      ring: 1,
      seen: null,
    });
  }
  for (let i = 0; i < outerCount; i++) {
    const ang = (i / outerCount) * Math.PI * 2 + (gridSize === 16 ? Math.PI / 8 : 0);
    pts.push({
      id: id++,
      xPct: 50 + Math.cos(ang) * 38,
      yPct: 50 + Math.sin(ang) * 36,
      ring: 2,
      seen: null,
    });
  }
  return pts;
}

interface Props {
  config: PerimetryConfig;
  points: PerimetryPoint[];
  activePointId: number | null;
  flashVisible: boolean;
  isComplete: boolean;
  testedCount: number;
  seenCount: number;
  pedestalPct?: number;
  onSeenClick: () => void;
}

export const PerimetryDisplayView: React.FC<Props> = ({
  config,
  points,
  activePointId,
  flashVisible,
  isComplete,
  testedCount,
  seenCount,
  pedestalPct = 0,
  onSeenClick,
}) => {
  const activePt = activePointId !== null ? points.find((p) => p.id === activePointId) : null;
  const bgByte = Math.round((Math.max(0, Math.min(12, pedestalPct)) / 100) * 255);
  const bgColor = `rgb(${bgByte}, ${bgByte}, ${bgByte})`;
  const lumVal = Math.min(255, Math.round(bgByte + (config.spotContrastPct / 100) * (255 - bgByte)));
  const spotColor = `rgb(${lumVal}, ${lumVal}, ${lumVal})`;

  return (
    <div
      className="relative w-full h-full text-white overflow-hidden select-none flex items-center justify-center cursor-crosshair"
      style={{ backgroundColor: bgColor }}
      onClick={() => {
        if (!isComplete) onSeenClick();
      }}
    >
      {/* Subtle ring reference */}
      <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
        <div className="w-[40vmin] h-[40vmin] rounded-full border border-neutral-800/70" />
        <div className="absolute w-[76vmin] h-[72vmin] rounded-full border border-neutral-800/60" />
      </div>

      {/* Center fixation cross */}
      <div className="pointer-events-none absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 z-10">
        <div className="relative w-8 h-8 flex items-center justify-center">
          <div className="absolute w-8 h-px bg-white" />
          <div className="absolute h-8 w-px bg-white" />
          <div className="w-2 h-2 bg-white" />
        </div>
      </div>

      {/* Active flashing perimetry stimulus */}
      {!isComplete && flashVisible && activePt && (
        <div
          className="pointer-events-none absolute -translate-x-1/2 -translate-y-1/2 rounded-full"
          style={{
            left: `${activePt.xPct}%`,
            top: `${activePt.yPct}%`,
            width: 14,
            height: 14,
            backgroundColor: spotColor,
          }}
        />
      )}

      {/* Results sensitivity map when complete */}
      {isComplete && (
        <div className="pointer-events-none absolute inset-0">
          {points.map((pt) => (
            <div
              key={pt.id}
              className="absolute -translate-x-1/2 -translate-y-1/2 flex items-center justify-center font-mono text-[10px] font-bold"
              style={{ left: `${pt.xPct}%`, top: `${pt.yPct}%` }}
            >
              {pt.seen ? (
                <div className="w-5 h-5 bg-white text-black flex items-center justify-center">✓</div>
              ) : (
                <div className="w-6 h-6 border-2 border-dashed border-white bg-black text-white flex items-center justify-center">
                  ✕
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      {/* Bottom Readout */}
      <div className="pointer-events-none absolute bottom-4 left-1/2 -translate-x-1/2 flex flex-wrap items-center justify-center gap-3 px-4 py-1.5 bg-black border border-neutral-600 text-xs font-mono uppercase">
        <span>
          {isComplete ? 'FIELD MAP COMPLETE' : 'FIXATE CENTER + / TAP OR SPACE WHEN SEEN'}
        </span>
        <span>/</span>
        <span>
          <strong>{seenCount}/{testedCount}</strong> SEEN ({points.length} PTS)
        </span>
        <span>/</span>
        <span>{config.spotContrastPct}%</span>
        {pedestalPct > 0 && (
          <>
            <span>/</span>
            <span>PED +{pedestalPct}%</span>
          </>
        )}
      </div>
    </div>
  );
};
