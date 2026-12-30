import React from 'react';
import type { Direction8 } from '../../types';

const DIRECTION_DEG: Record<Direction8, number> = {
  right: 0,
  'down-right': 45,
  down: 90,
  'down-left': 135,
  left: 180,
  'up-left': 225,
  up: 270,
  'up-right': 315,
};

interface TumblingEProps {
  sizePx: number;
  direction: Direction8;
  color?: string;
  crowded?: boolean;
}

/**
 * Standard 5x5 Snellen Tumbling E:
 * bar thickness = 1/5 height, gaps = 1/5 height.
 */
export const TumblingESvg: React.FC<TumblingEProps> = ({ sizePx, direction, color = '#0f172a', crowded = false }) => {
  const clamped = Math.max(4, sizePx);
  const rotation = DIRECTION_DEG[direction];
  const barThickness = Math.max(1, clamped / 5);
  const gap = clamped * 0.45;
  const content = (
    <svg
      width={clamped}
      height={clamped}
      viewBox="0 0 5 5"
      style={{ transform: `rotate(${rotation}deg)`, display: 'block', shapeRendering: 'crispEdges' }}
      aria-label="Tumbling E optotype"
    >
      <rect x="0" y="0" width="1" height="5" fill={color} />
      <rect x="0" y="0" width="5" height="1" fill={color} />
      <rect x="0" y="2" width="5" height="1" fill={color} />
      <rect x="0" y="4" width="5" height="1" fill={color} />
    </svg>
  );

  if (!crowded) return content;

  return (
    <div className="relative inline-flex items-center justify-center" style={{ padding: gap + barThickness }}>
      <span style={{ position: 'absolute', top: 0, left: gap, right: gap, height: barThickness, background: color }} />
      <span style={{ position: 'absolute', bottom: 0, left: gap, right: gap, height: barThickness, background: color }} />
      <span style={{ position: 'absolute', left: 0, top: gap, bottom: gap, width: barThickness, background: color }} />
      <span style={{ position: 'absolute', right: 0, top: gap, bottom: gap, width: barThickness, background: color }} />
      {content}
    </div>
  );
};

interface LandoltCProps {
  sizePx: number;
  direction: Direction8;
  color?: string;
  crowded?: boolean;
}

/**
 * Standard ISO 8596 Landolt C:
 * outer diameter = 5 units, stroke = 1 unit, gap = 1 unit (points to right at 0 deg).
 */
export const LandoltCSvg: React.FC<LandoltCProps> = ({ sizePx, direction, color = '#0f172a', crowded = false }) => {
  const clamped = Math.max(4, sizePx);
  const rotation = DIRECTION_DEG[direction];
  const barThickness = Math.max(1, clamped / 5);
  const gap = clamped * 0.45;
  // Build C ring using SVG mask so the gap is exact square cut
  const maskId = `lc-${Math.round(clamped)}-${direction}`;

  const content = (
    <svg
      width={clamped}
      height={clamped}
      viewBox="0 0 100 100"
      style={{ transform: `rotate(${rotation}deg)`, display: 'block' }}
      aria-label="Landolt C optotype"
    >
      <defs>
        <mask id={maskId}>
          <rect x="0" y="0" width="100" height="100" fill="white" />
          <circle cx="50" cy="50" r="30" fill="black" />
          <rect x="50" y="40" width="55" height="20" fill="black" />
        </mask>
      </defs>
      <circle cx="50" cy="50" r="50" fill={color} mask={`url(#${maskId})`} />
    </svg>
  );

  if (!crowded) return content;

  return (
    <div className="relative inline-flex items-center justify-center" style={{ padding: gap + barThickness }}>
      <span style={{ position: 'absolute', top: 0, left: gap, right: gap, height: barThickness, background: color }} />
      <span style={{ position: 'absolute', bottom: 0, left: gap, right: gap, height: barThickness, background: color }} />
      <span style={{ position: 'absolute', left: 0, top: gap, bottom: gap, width: barThickness, background: color }} />
      <span style={{ position: 'absolute', right: 0, top: gap, bottom: gap, width: barThickness, background: color }} />
      {content}
    </div>
  );
};

interface LetterOptotypeProps {
  char: string;
  sizePx: number;
  color?: string;
  crowded?: boolean;
  fontClass?: string;
}

export const LetterOptotype: React.FC<LetterOptotypeProps> = ({
  char,
  sizePx,
  color = '#0f172a',
  crowded = false,
  fontClass = 'font-optotype',
}) => {
  const clamped = Math.max(6, sizePx);
  const fontSizePx = clamped / 0.72; // cap-height calibration
  const barThickness = Math.max(1, clamped / 5);
  const gap = clamped * 0.45;

  const glyph = (
    <span
      className={`${fontClass} select-none leading-none inline-flex items-center justify-center`}
      style={{
        fontSize: `${fontSizePx}px`,
        color,
        height: `${clamped}px`,
        lineHeight: 1,
      }}
    >
      {char}
    </span>
  );

  if (!crowded) return glyph;

  return (
    <div className="relative inline-flex items-center justify-center" style={{ padding: gap + barThickness }}>
      <span style={{ position: 'absolute', top: 0, left: gap, right: gap, height: barThickness, background: color }} />
      <span style={{ position: 'absolute', bottom: 0, left: gap, right: gap, height: barThickness, background: color }} />
      <span style={{ position: 'absolute', left: 0, top: gap, bottom: gap, width: barThickness, background: color }} />
      <span style={{ position: 'absolute', right: 0, top: gap, bottom: gap, width: barThickness, background: color }} />
      {glyph}
    </div>
  );
};
