import React from 'react';
import { LandoltCSvg, LetterOptotype } from './OptotypeGlyph';

interface ClockProps {
  sizePx: number;
  highlightedHour: number | null;
  onSelectHour?: (hour: number) => void;
}

export const AstigmatismClockDial: React.FC<ClockProps> = ({ sizePx, highlightedHour, onSelectHour }) => {
  const cx = 200;
  const cy = 200;
  const outerR = 152;
  const innerR = 46;
  const hours = [12, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11];

  return (
    <svg
      width={sizePx}
      height={sizePx}
      viewBox="0 0 400 400"
      className="max-w-full h-auto select-none"
      aria-label="Astigmatism clock dial"
    >
      <circle cx={cx} cy={cy} r="192" fill="#ffffff" stroke="#e2e8f0" strokeWidth="2" />
      {hours.map((hour, idx) => {
        const angleDeg = idx * 30 - 90; // 12 at top (-90 deg)
        const rad = (angleDeg * Math.PI) / 180;
        const perpRad = rad + Math.PI / 2;
        const isSelected = highlightedHour === hour;
        const strokeColor = isSelected ? '#000000' : '#737373';
        const offsets = [-6, 0, 6]; // classic triple radiating lines per clock hour

        const labelR = 175;
        const lx = cx + Math.cos(rad) * labelR;
        const ly = cy + Math.sin(rad) * labelR;

        return (
          <g
            key={hour}
            className={onSelectHour ? 'cursor-pointer' : ''}
            onClick={() => onSelectHour?.(hour)}
          >
            {offsets.map((off) => {
              const ox = Math.cos(perpRad) * off;
              const oy = Math.sin(perpRad) * off;
              return (
                <line
                  key={off}
                  x1={cx + Math.cos(rad) * innerR + ox}
                  y1={cy + Math.sin(rad) * innerR + oy}
                  x2={cx + Math.cos(rad) * outerR + ox}
                  y2={cy + Math.sin(rad) * outerR + oy}
                  stroke={highlightedHour === null ? '#000000' : strokeColor}
                  strokeWidth={isSelected ? 5 : 3}
                  strokeLinecap="butt"
                />
              );
            })}
            <circle cx={lx} cy={ly} r="14" fill={isSelected ? '#000000' : 'transparent'} />
            <text
              x={lx}
              y={ly + 1}
              textAnchor="middle"
              dominantBaseline="middle"
              fontSize="15"
              fontWeight="700"
              fill={isSelected ? '#ffffff' : '#000000'}
            >
              {hour}
            </text>
          </g>
        );
      })}
      <circle cx={cx} cy={cy} r="7" fill="#0f172a" />
      <circle cx={cx} cy={cy} r="2.5" fill="#ffffff" />
    </svg>
  );
};

interface DuochromeProps {
  optotypeSizePx: number;
}

export const DuochromeChart: React.FC<DuochromeProps> = ({ optotypeSizePx }) => {
  const letters = ['O', 'C', 'H'];
  const clamped = Math.max(12, Math.min(96, optotypeSizePx));

  return (
    <div className="grid grid-cols-2 w-full max-w-2xl rounded-2xl overflow-hidden shadow-lg border border-slate-200">
      {/* Red side — luminance-matched (#d62424, L ≈ 0.157) */}
      <div
        className="flex flex-col items-center justify-center gap-6 py-14 px-6"
        style={{ backgroundColor: '#d62424' }}
      >
        <div className="text-xs font-bold uppercase tracking-widest text-black/65">RED</div>
        <div className="flex items-center justify-center gap-5">
          {letters.map((ch) => (
            <LetterOptotype key={`r-${ch}`} char={ch} sizePx={clamped} color="#050505" />
          ))}
        </div>
        <div className="flex items-center justify-center gap-5">
          <LandoltCSvg sizePx={clamped * 0.75} direction="up" color="#050505" />
          <LandoltCSvg sizePx={clamped * 0.75} direction="right" color="#050505" />
        </div>
      </div>

      {/* Green side — luminance-matched (#0b8036, L ≈ 0.158) */}
      <div
        className="flex flex-col items-center justify-center gap-6 py-14 px-6"
        style={{ backgroundColor: '#0b8036' }}
      >
        <div className="text-xs font-bold uppercase tracking-widest text-black/65">GREEN</div>
        <div className="flex items-center justify-center gap-5">
          {letters.map((ch) => (
            <LetterOptotype key={`g-${ch}`} char={ch} sizePx={clamped} color="#050505" />
          ))}
        </div>
        <div className="flex items-center justify-center gap-5">
          <LandoltCSvg sizePx={clamped * 0.75} direction="down" color="#050505" />
          <LandoltCSvg sizePx={clamped * 0.75} direction="left" color="#050505" />
        </div>
      </div>
    </div>
  );
};
