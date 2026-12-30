import React, { useEffect } from 'react';
import { X } from 'lucide-react';
import type { CalibrationData } from '../types';
import { useWindowSize } from '../lib/useWindowSize';

export const DISTANCE_TARGET_ASPECT = 1.6;

export function computeDistanceTargetSize(
  winWidth: number,
  winHeight: number,
  pxPerMm: number
): { widthPx: number; heightPx: number; widthMm: number; heightMm: number } {
  const maxW = winWidth * 0.72;
  const maxH = winHeight * 0.56;
  const widthPx = Math.round(Math.max(160, Math.min(maxW, maxH * DISTANCE_TARGET_ASPECT)));
  const heightPx = Math.round(widthPx / DISTANCE_TARGET_ASPECT);
  const safePxPerMm = pxPerMm > 0 ? pxPerMm : 3.78;
  return {
    widthPx,
    heightPx,
    widthMm: Number((widthPx / safePxPerMm).toFixed(1)),
    heightMm: Number((heightPx / safePxPerMm).toFixed(1)),
  };
}

interface Props {
  calibration: CalibrationData;
  isLinked: boolean;
  onClose: () => void;
}

/**
 * Full-screen high-contrast concentric target (white -> black frame -> white -> black center)
 * whose exact physical width in millimeters is computed from `calibration.pxPerMm`.
 * The phone Remote detects this pattern optically to measure viewing distance.
 */
export const DistanceTargetOverlay: React.FC<Props> = ({ calibration, isLinked, onClose }) => {
  const win = useWindowSize();
  const { widthPx, heightPx, widthMm, heightMm } = computeDistanceTargetSize(
    win.width,
    win.height,
    calibration.pxPerMm
  );

  // Outer black ring thickness (~17% of height) and center dark block (~24% of width/height)
  const borderPx = Math.max(16, Math.round(heightPx * 0.17));
  const coreW = Math.round(widthPx * 0.24);
  const coreH = Math.round(heightPx * 0.26);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  return (
    <div
      className="fixed inset-0 z-50 bg-white text-black flex flex-col items-center justify-center select-none"
      role="dialog"
      aria-modal="true"
      aria-label="Camera distance calibration target"
    >
      {/* Keep generous pure-white margin around the target for clean optical segmentation */}
      <div
        className="flex items-center justify-center bg-white"
        style={{
          width: widthPx,
          height: heightPx,
          border: `${borderPx}px solid #000000`,
          boxSizing: 'border-box',
        }}
      >
        <div
          style={{
            width: coreW,
            height: coreH,
            backgroundColor: '#000000',
          }}
        />
      </div>

      {/* Subtle header & footer placed far away from the white margin */}
      <div className="fixed top-4 left-4 right-4 flex items-center justify-between gap-2 text-[11px] font-mono uppercase tracking-wider">
        <div className="px-3 py-1.5 border border-black bg-white">
          OPTICAL TARGET // <strong>{widthMm.toFixed(1)} × {heightMm.toFixed(1)} MM</strong>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-black text-white font-bold hover:opacity-80"
        >
          <X className="w-3.5 h-3.5" />
          Done
        </button>
      </div>

      <div className="fixed bottom-4 left-1/2 -translate-x-1/2 px-4 py-1.5 border border-black bg-white text-[10px] sm:text-[11px] font-mono uppercase tracking-wider text-center max-w-[94%]">
        {isLinked
          ? 'POINT PHONE REAR CAMERA STRAIGHT-ON AT THIS TARGET (TAP DIST ON REMOTE)'
          : 'PAIR PHONE REMOTE TO AUTO-MEASURE · KEEP FULL WHITE MARGIN VISIBLE'}
        {' · '}
        CURRENT: <strong>{calibration.distanceMeters.toFixed(2)}M</strong>
      </div>
    </div>
  );
};
