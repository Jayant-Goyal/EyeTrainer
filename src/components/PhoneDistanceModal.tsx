import React, { useEffect, useRef, useState } from 'react';
import { Camera, Check, Crosshair, RotateCcw, SlidersHorizontal, X } from 'lucide-react';
import {
  CameraCalibration,
  DEFAULT_CAM_FOV_DEG,
  clearCameraCalibration,
  computeDistanceMeters,
  computeFocalNormFromReference,
  detectDistanceTarget,
  loadCameraCalibration,
  median,
  saveCameraCalibration,
} from '../lib/cameraDistance';
import { clamp, formatDistance } from '../lib/calibration';

interface Props {
  targetWidthMm: number;
  targetAspect: number;
  currentDistanceM: number;
  onApplyDistance: (meters: number) => void;
  onClose: () => void;
}

export const PhoneDistanceModal: React.FC<Props> = ({
  targetWidthMm,
  targetAspect,
  currentDistanceM,
  onApplyDistance,
  onClose,
}) => {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const overlayRef = useRef<HTMLCanvasElement | null>(null);
  const scanCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const cropCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const samplesRef = useRef<number[]>([]);
  const widthSamplesRef = useRef<number[]>([]);

  const [camCal, setCamCal] = useState<CameraCalibration>(() => loadCameraCalibration());
  const [mode, setMode] = useState<'auto' | 'manual'>('auto');
  const [camError, setCamError] = useState<string | null>(null);
  const [camReady, setCamReady] = useState(false);

  const [status, setStatus] = useState<'searching' | 'locked' | 'tilted'>('searching');
  const [measuredM, setMeasuredM] = useState<number | null>(null);
  const [lastWidthNorm, setLastWidthNorm] = useState<number | null>(null);
  const [manualWidthPct, setManualWidthPct] = useState<number>(28);

  // One-time focal length calibration state
  const [showCalib, setShowCalib] = useState(false);
  const [refDistM, setRefDistM] = useState<number>(0.8);
  const [calibNote, setCalibNote] = useState<string | null>(null);

  // Start rear camera cleanly & stop all tracks on unmount
  useEffect(() => {
    let active = true;
    let stream: MediaStream | null = null;

    if (!navigator.mediaDevices?.getUserMedia) {
      setCamError('Camera API unavailable. Open this page over HTTPS on your phone.');
      return;
    }

    navigator.mediaDevices
      .getUserMedia({
        video: {
          facingMode: { ideal: 'environment' },
          width: { ideal: 1920 },
          height: { ideal: 1080 },
        },
        audio: false,
      })
      .then((s) => {
        if (!active) {
          s.getTracks().forEach((t) => t.stop());
          return;
        }
        stream = s;
        if (videoRef.current) {
          videoRef.current.srcObject = s;
          videoRef.current.play().catch(() => undefined);
          setCamReady(true);
        }
      })
      .catch((err) => {
        if (!active) return;
        const name = (err as { name?: string })?.name;
        if (name === 'NotAllowedError') {
          setCamError('Camera permission denied. Allow camera access and retry.');
        } else if (name === 'NotFoundError') {
          setCamError('No camera detected on this device.');
        } else {
          setCamError('Could not start camera. Ensure HTTPS and no other app is using it.');
        }
      });

    return () => {
      active = false;
      stream?.getTracks().forEach((t) => t.stop());
    };
  }, []);

  // Detection / overlay loop
  useEffect(() => {
    if (!camReady) return;
    scanCanvasRef.current = document.createElement('canvas');
    cropCanvasRef.current = document.createElement('canvas');
    let raf = 0;
    let lastTick = 0;

    const loop = (now: number) => {
      raf = requestAnimationFrame(loop);
      if (now - lastTick < 90) return; // ~11 fps detection — smooth and battery-friendly
      lastTick = now;

      const video = videoRef.current;
      const overlay = overlayRef.current;
      if (!video || !overlay || !video.videoWidth || !video.videoHeight) return;

      const rect = overlay.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const ow = Math.max(1, Math.round(rect.width * dpr));
      const oh = Math.max(1, Math.round(rect.height * dpr));
      if (overlay.width !== ow || overlay.height !== oh) {
        overlay.width = ow;
        overlay.height = oh;
      }
      const octx = overlay.getContext('2d');
      if (!octx) return;
      octx.clearRect(0, 0, ow, oh);

      // Compute exact rendered video sub-rectangle inside object-contain box (avoids letterbox stretch!)
      const videoAspect = video.videoWidth / video.videoHeight;
      const boxAspect = ow / oh;
      let drawW = ow;
      let drawH = oh;
      let drawX = 0;
      let drawY = 0;
      if (videoAspect > boxAspect) {
        drawW = ow;
        drawH = ow / videoAspect;
        drawY = (oh - drawH) / 2;
      } else {
        drawH = oh;
        drawW = oh * videoAspect;
        drawX = (ow - drawW) / 2;
      }

      if (mode === 'manual') {
        // Draw centered scalable bracket matching targetWidthPct of actual video width
        const bw = (manualWidthPct / 100) * drawW;
        const bh = bw / targetAspect;
        const bx = drawX + (drawW - bw) / 2;
        const by = drawY + (drawH - bh) / 2;

        octx.strokeStyle = '#ffffff';
        octx.lineWidth = Math.max(2, 2.5 * dpr);
        octx.setLineDash([8 * dpr, 5 * dpr]);
        octx.strokeRect(bx, by, bw, bh);
        octx.setLineDash([]);

        // Corner ticks
        const tk = Math.min(bw, bh) * 0.22;
        octx.lineWidth = 4 * dpr;
        octx.beginPath();
        octx.moveTo(bx, by + tk); octx.lineTo(bx, by); octx.lineTo(bx + tk, by);
        octx.moveTo(bx + bw - tk, by); octx.lineTo(bx + bw, by); octx.lineTo(bx + bw, by + tk);
        octx.moveTo(bx, by + bh - tk); octx.lineTo(bx, by + bh); octx.lineTo(bx + tk, by + bh);
        octx.moveTo(bx + bw - tk, by + bh); octx.lineTo(bx + bw, by + bh); octx.lineTo(bx + bw, by + bh - tk);
        octx.stroke();

        // Normalize by long video axis max(videoWidth, videoHeight) so portrait & landscape stay consistent
        const maxVideoDim = Math.max(video.videoWidth, video.videoHeight);
        const wNorm = (manualWidthPct / 100) * (video.videoWidth / maxVideoDim);
        const d = computeDistanceMeters(wNorm, targetWidthMm, camCal.focalLengthNorm);
        setLastWidthNorm(wNorm);
        setMeasuredM(clamp(Number(d.toFixed(2)), 0.25, 10));
        setStatus('locked');
        return;
      }

      // AUTO detection mode
      const scan = scanCanvasRef.current!;
      const crop = cropCanvasRef.current!;
      const res = detectDistanceTarget(
        video,
        scan,
        crop,
        targetWidthMm,
        targetAspect,
        camCal.focalLengthNorm
      );

      if (res.found && res.box && res.distanceMeters && res.widthNorm) {
        const bx = drawX + res.box.x * drawW;
        const by = drawY + res.box.y * drawH;
        const bw = res.box.w * drawW;
        const bh = res.box.h * drawH;

        octx.strokeStyle = '#ffffff';
        octx.lineWidth = 3 * dpr;
        octx.setLineDash(res.isTilted ? [8 * dpr, 6 * dpr] : []);
        octx.strokeRect(bx, by, bw, bh);
        octx.setLineDash([]);

        // Center crosshair
        const cx = bx + bw / 2;
        const cy = by + bh / 2;
        octx.lineWidth = 2 * dpr;
        octx.beginPath();
        octx.moveTo(cx - 10 * dpr, cy); octx.lineTo(cx + 10 * dpr, cy);
        octx.moveTo(cx, cy - 10 * dpr); octx.lineTo(cx, cy + 10 * dpr);
        octx.stroke();

        // Smooth last 7 detections with median filter to remove frame jitter
        samplesRef.current.push(res.distanceMeters);
        widthSamplesRef.current.push(res.widthNorm);
        if (samplesRef.current.length > 7) samplesRef.current.shift();
        if (widthSamplesRef.current.length > 7) widthSamplesRef.current.shift();

        setMeasuredM(clamp(Number(median(samplesRef.current).toFixed(2)), 0.25, 10));
        setLastWidthNorm(median(widthSamplesRef.current));
        setStatus(res.isTilted ? 'tilted' : 'locked');
      } else {
        setStatus('searching');
      }
    };

    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [camReady, mode, manualWidthPct, targetWidthMm, targetAspect, camCal.focalLengthNorm]);

  const handleLockCameraCalib = () => {
    if (!lastWidthNorm || lastWidthNorm <= 0) {
      setCalibNote('Lock onto the target first (Auto or Manual).');
      return;
    }
    const nextFocal = clamp(computeFocalNormFromReference(lastWidthNorm, targetWidthMm, refDistM), 0.3, 3.5);
    const next: CameraCalibration = {
      focalLengthNorm: Number(nextFocal.toFixed(4)),
      method: 'calibrated',
      calibratedAt: Date.now(),
      refDistanceM: refDistM,
    };
    saveCameraCalibration(next);
    setCamCal(next);
    samplesRef.current = [];
    setCalibNote(`Camera locked using ${refDistM.toFixed(2)} m reference!`);
    setShowCalib(false);
  };

  const handleResetCamCalib = () => {
    const def = clearCameraCalibration();
    setCamCal(def);
    samplesRef.current = [];
    setCalibNote(`Reset to default ~${DEFAULT_CAM_FOV_DEG}° FOV estimate.`);
  };

  const handleApply = () => {
    if (!measuredM) return;
    onApplyDistance(clamp(Number(measuredM.toFixed(2)), 0.25, 10));
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black text-white flex flex-col font-mono"
      role="dialog"
      aria-modal="true"
      aria-label="Measure viewing distance with camera"
    >
      {/* Top Bar */}
      <div className="flex items-center justify-between px-4 py-3 border-b border-neutral-800 gap-2">
        <div className="min-w-0">
          <div className="text-[9px] uppercase tracking-[0.25em] text-neutral-500">
            OPTICAL RANGEFINDER // {targetWidthMm.toFixed(0)}MM TARGET
          </div>
          <div className="text-xs font-black uppercase truncate">
            {camCal.method === 'calibrated'
              ? `CAM LOCKED (REF ${camCal.refDistanceM?.toFixed(2)}M)`
              : `EST. FOV ~${DEFAULT_CAM_FOV_DEG}°`}
          </div>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="p-2 border border-neutral-700 hover:bg-white hover:text-black transition"
          aria-label="Close rangefinder"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Camera Viewport */}
      <div className="relative flex-1 bg-black flex items-center justify-center overflow-hidden min-h-0">
        {camError ? (
          <div className="max-w-xs text-center space-y-3 p-6 border border-dashed border-neutral-600">
            <Camera className="w-8 h-8 mx-auto opacity-60" />
            <p className="text-xs text-neutral-300">{camError}</p>
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 bg-white text-black text-[11px] font-bold uppercase"
            >
              Close
            </button>
          </div>
        ) : (
          <div className="relative w-full h-full flex items-center justify-center">
            <video
              ref={videoRef}
              playsInline
              muted
              className="w-full h-full object-contain"
            />
            <canvas
              ref={overlayRef}
              className="pointer-events-none absolute inset-0 w-full h-full"
            />
            {/* Status Pill */}
            <div className="absolute top-3 left-1/2 -translate-x-1/2 px-3 py-1 border border-white bg-black/85 text-[10px] font-bold uppercase tracking-widest">
              {status === 'locked'
                ? 'LOCKED ON TARGET'
                : status === 'tilted'
                  ? 'TILTED — AIM STRAIGHT-ON'
                  : 'AIM AT LAPTOP TARGET'}
            </div>
          </div>
        )}
      </div>

      {/* Controls Footer */}
      <div className="p-4 border-t border-neutral-800 bg-black space-y-3">
        {/* Distance Readout */}
        <div className="flex items-end justify-between gap-3">
          <div>
            <div className="text-[10px] uppercase tracking-widest text-neutral-500">Measured Distance</div>
            <div className="text-4xl font-black tracking-tight leading-none mt-1">
              {measuredM ? `${measuredM.toFixed(2)}M` : '—.—M'}
            </div>
            <div className="text-[10px] text-neutral-400 mt-1">
              {measuredM ? formatDistance(measuredM) : 'Hold steady until bracket locks'}
              {' · '}
              Current: {currentDistanceM.toFixed(2)}M
            </div>
          </div>
          <div className="flex border border-neutral-700 divide-x divide-neutral-700 text-[10px] font-bold uppercase">
            <button
              type="button"
              onClick={() => setMode('auto')}
              className={`px-3 py-2 inline-flex items-center gap-1 ${mode === 'auto' ? 'bg-white text-black' : ''}`}
            >
              <Crosshair className="w-3.5 h-3.5" />
              Auto
            </button>
            <button
              type="button"
              onClick={() => setMode('manual')}
              className={`px-3 py-2 inline-flex items-center gap-1 ${mode === 'manual' ? 'bg-white text-black' : ''}`}
            >
              <SlidersHorizontal className="w-3.5 h-3.5" />
              Manual
            </button>
          </div>
        </div>

        {/* Manual Bracket Slider */}
        {mode === 'manual' && (
          <div className="space-y-1">
            <div className="flex justify-between text-[10px] uppercase text-neutral-400">
              <span>Match Outer Black Frame Width</span>
              <span>{manualWidthPct.toFixed(1)}%</span>
            </div>
            <input
              type="range"
              min={4}
              max={88}
              step={0.5}
              value={manualWidthPct}
              onChange={(e) => setManualWidthPct(Number(e.target.value))}
              className="opti-slider w-full"
            />
          </div>
        )}

        {/* Optional 1-Time Focal-Length Calibration */}
        {showCalib && (
          <div className="border border-neutral-600 p-3 space-y-2.5 bg-neutral-950">
            <div className="flex items-center justify-between text-[10px] uppercase font-bold">
              <span>1-Time Camera Calibration</span>
              <button
                type="button"
                onClick={handleResetCamCalib}
                className="inline-flex items-center gap-1 text-neutral-400 hover:text-white"
              >
                <RotateCcw className="w-3 h-3" />
                Reset
              </button>
            </div>
            <p className="text-[10px] text-neutral-400 leading-snug">
              Hold phone straight-on at one measured distance from the laptop screen (use a ruler/tape once), lock the target, then tap Lock Camera.
            </p>
            <div className="flex flex-wrap gap-1.5">
              {[0.5, 0.8, 1.0, 1.5].map((d) => (
                <button
                  key={d}
                  type="button"
                  onClick={() => setRefDistM(d)}
                  className={`px-2.5 py-1 text-[10px] font-bold border ${
                    Math.abs(refDistM - d) < 0.01 ? 'bg-white text-black border-white' : 'border-neutral-700'
                  }`}
                >
                  {d.toFixed(1)}M
                </button>
              ))}
              <input
                type="range"
                min={0.3}
                max={2.5}
                step={0.05}
                value={refDistM}
                onChange={(e) => setRefDistM(Number(e.target.value))}
                className="opti-slider flex-1 min-w-[100px]"
              />
            </div>
            <button
              type="button"
              onClick={handleLockCameraCalib}
              disabled={!lastWidthNorm}
              className="w-full py-2 bg-white text-black text-[11px] font-bold uppercase disabled:opacity-35"
            >
              Lock Camera @ {refDistM.toFixed(2)}M
            </button>
          </div>
        )}

        {calibNote && (
          <div className="text-[10px] text-neutral-300 border-l-2 border-white pl-2">
            {calibNote}
          </div>
        )}

        {/* Action Row */}
        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => setShowCalib((v) => !v)}
            className="px-3 py-3 border border-neutral-600 text-[10px] font-bold uppercase whitespace-nowrap"
          >
            {showCalib ? 'Hide Cal' : 'Calibrate Cam'}
          </button>
          <button
            type="button"
            onClick={handleApply}
            disabled={!measuredM}
            className="flex-1 py-3 bg-white text-black text-xs font-black uppercase tracking-widest inline-flex items-center justify-center gap-1.5 disabled:opacity-35"
          >
            <Check className="w-4 h-4" />
            {measuredM ? `Apply ${measuredM.toFixed(2)}M` : 'Waiting Lock…'}
          </button>
        </div>
      </div>
    </div>
  );
};
