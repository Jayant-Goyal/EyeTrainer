export interface CameraCalibration {
  /** Normalized focal length = focalLengthPx / max(videoWidth, videoHeight) (rotation- & resolution-independent) */
  focalLengthNorm: number;
  method: 'default-fov' | 'calibrated';
  assumedFovDeg?: number;
  calibratedAt?: number;
  refDistanceM?: number;
}

export interface DetectionResult {
  found: boolean;
  /** Normalized outer bounding box [0..1] in video frame coordinates */
  box?: { x: number; y: number; w: number; h: number };
  /** Sub-pixel refined outer width normalized to long video axis max(vw, vh) */
  widthNorm?: number;
  /** Observed aspect ratio (w/h in pixels) */
  aspect?: number;
  /** Ratio observedAspect / targetAspect (1.0 = dead straight-on) */
  tiltRatio?: number;
  isTilted?: boolean;
  distanceMeters?: number;
  reason?: 'no-screen' | 'no-target' | 'too-small' | 'tilted';
}

const CAM_STORAGE_KEY = 'optipair_cam_calib_v1';

// Typical smartphone main rear camera horizontal FOV (~69°, ~26mm full-frame equivalent)
export const DEFAULT_CAM_FOV_DEG = 69;
export const DEFAULT_FOCAL_NORM = 0.5 / Math.tan((DEFAULT_CAM_FOV_DEG * Math.PI) / 360);

export function loadCameraCalibration(): CameraCalibration {
  try {
    const raw = localStorage.getItem(CAM_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<CameraCalibration>;
      if (
        typeof parsed.focalLengthNorm === 'number' &&
        Number.isFinite(parsed.focalLengthNorm) &&
        parsed.focalLengthNorm > 0.25 &&
        parsed.focalLengthNorm < 4.0
      ) {
        return {
          focalLengthNorm: parsed.focalLengthNorm,
          method: parsed.method === 'calibrated' ? 'calibrated' : 'default-fov',
          assumedFovDeg: typeof parsed.assumedFovDeg === 'number' ? parsed.assumedFovDeg : undefined,
          calibratedAt: typeof parsed.calibratedAt === 'number' ? parsed.calibratedAt : undefined,
          refDistanceM: typeof parsed.refDistanceM === 'number' ? parsed.refDistanceM : undefined,
        };
      }
    }
  } catch {
    // ignore storage errors
  }
  return {
    focalLengthNorm: DEFAULT_FOCAL_NORM,
    method: 'default-fov',
    assumedFovDeg: DEFAULT_CAM_FOV_DEG,
  };
}

export function saveCameraCalibration(cal: CameraCalibration): void {
  try {
    localStorage.setItem(CAM_STORAGE_KEY, JSON.stringify(cal));
  } catch {
    // ignore storage errors
  }
}

export function clearCameraCalibration(): CameraCalibration {
  try {
    localStorage.removeItem(CAM_STORAGE_KEY);
  } catch {
    // ignore
  }
  return {
    focalLengthNorm: DEFAULT_FOCAL_NORM,
    method: 'default-fov',
    assumedFovDeg: DEFAULT_CAM_FOV_DEG,
  };
}

export function computeDistanceMeters(
  widthNorm: number,
  targetWidthMm: number,
  focalLengthNorm: number
): number {
  if (widthNorm <= 0 || targetWidthMm <= 0 || focalLengthNorm <= 0) return 0;
  const targetWidthM = targetWidthMm / 1000;
  return (focalLengthNorm * targetWidthM) / widthNorm;
}

export function computeFocalNormFromReference(
  widthNorm: number,
  targetWidthMm: number,
  referenceDistanceM: number
): number {
  if (widthNorm <= 0 || targetWidthMm <= 0 || referenceDistanceM <= 0) return DEFAULT_FOCAL_NORM;
  return (widthNorm * referenceDistanceM) / (targetWidthMm / 1000);
}

export function median(values: number[]): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 0 ? (sorted[mid - 1] + sorted[mid]) / 2 : sorted[mid];
}

/**
 * Pure TypeScript detector for the concentric high-contrast target:
 *   bright white screen -> solid black outer rectangle -> white interior -> solid black center block.
 * Runs BFS on a downscaled luminance frame (~3 ms), then refines outer left/right edges
 * directly on a full-resolution video crop for sub-pixel distance accuracy.
 */
export function detectDistanceTarget(
  video: HTMLVideoElement,
  scanCanvas: HTMLCanvasElement,
  cropCanvas: HTMLCanvasElement,
  targetWidthMm: number,
  targetAspect: number,
  focalLengthNorm: number
): DetectionResult {
  const vw = video.videoWidth;
  const vh = video.videoHeight;
  if (!vw || !vh || video.readyState < 2) return { found: false, reason: 'no-screen' };

  const sw = Math.min(320, vw);
  const sh = Math.max(90, Math.round((vh / vw) * sw));
  if (scanCanvas.width !== sw || scanCanvas.height !== sh) {
    scanCanvas.width = sw;
    scanCanvas.height = sh;
  }
  const sctx = scanCanvas.getContext('2d', { willReadFrequently: true });
  if (!sctx) return { found: false, reason: 'no-screen' };
  sctx.drawImage(video, 0, 0, sw, sh);

  let data: Uint8ClampedArray;
  try {
    data = sctx.getImageData(0, 0, sw, sh).data;
  } catch {
    return { found: false, reason: 'no-screen' };
  }

  // Grayscale luminance array + histogram for adaptive screen/dark threshold
  const total = sw * sh;
  const lum = new Uint8Array(total);
  const hist = new Uint32Array(256);
  for (let i = 0; i < total; i++) {
    const p = i * 4;
    const y = (data[p] * 77 + data[p + 1] * 150 + data[p + 2] * 29) >> 8;
    lum[i] = y;
    hist[y]++;
  }

  const percentile = (frac: number): number => {
    const target = Math.floor(total * frac);
    let acc = 0;
    for (let v = 0; v < 256; v++) {
      acc += hist[v];
      if (acc >= target) return v;
    }
    return 128;
  };

  // Bright screen white peak (p96) vs dark ink (p25) — robust in both bright & dark rooms
  const brightHi = percentile(0.96);
  if (brightHi < 100) return { found: false, reason: 'no-screen' };

  const p20 = percentile(0.2);
  // First locate bright screen region pixels (>= 65% of p96, floor 85)
  const screenThresh = Math.max(85, Math.min(200, Math.round(brightHi * 0.65)));
  // Dark target ink threshold sits cleanly between screen white and dark blacks
  const darkThresh = Math.max(30, Math.min(screenThresh - 25, Math.round(p20 + (brightHi - p20) * 0.42)));

  // Binary dark mask: 1 = dark, 0 = light
  const visited = new Uint8Array(total);
  const queue = new Int32Array(total);

  let bestScore = 0;
  let bestBox: { minX: number; maxX: number; minY: number; maxY: number } | null = null;

  for (let sy = 1; sy < sh - 1; sy++) {
    for (let sx = 1; sx < sw - 1; sx++) {
      const startIdx = sy * sw + sx;
      if (visited[startIdx] || lum[startIdx] > darkThresh) continue;

      // Flood-fill 4-connected dark component
      let head = 0;
      let tail = 0;
      queue[tail++] = startIdx;
      visited[startIdx] = 1;
      let minX = sx;
      let maxX = sx;
      let minY = sy;
      let maxY = sy;
      let touchesBorder = false;

      while (head < tail) {
        const cur = queue[head++];
        const cx = cur % sw;
        const cy = (cur - cx) / sw;
        if (cx === 0 || cy === 0 || cx === sw - 1 || cy === sh - 1) touchesBorder = true;
        if (cx < minX) minX = cx;
        if (cx > maxX) maxX = cx;
        if (cy < minY) minY = cy;
        if (cy > maxY) maxY = cy;

        if (cx > 0) {
          const n = cur - 1;
          if (!visited[n] && lum[n] <= darkThresh) {
            visited[n] = 1;
            queue[tail++] = n;
          }
        }
        if (cx < sw - 1) {
          const n = cur + 1;
          if (!visited[n] && lum[n] <= darkThresh) {
            visited[n] = 1;
            queue[tail++] = n;
          }
        }
        if (cy > 0) {
          const n = cur - sw;
          if (!visited[n] && lum[n] <= darkThresh) {
            visited[n] = 1;
            queue[tail++] = n;
          }
        }
        if (cy < sh - 1) {
          const n = cur + sw;
          if (!visited[n] && lum[n] <= darkThresh) {
            visited[n] = 1;
            queue[tail++] = n;
          }
        }
      }

      if (touchesBorder) continue;
      const bw = maxX - minX + 1;
      const bh = maxY - minY + 1;
      if (bw < 14 || bh < 9 || bw > sw * 0.92 || bh > sh * 0.92) continue;

      const area = tail;
      const boxArea = bw * bh;
      const fillRatio = area / boxArea;
      // Hollow outer black frame occupies ~35–72% of its bounding box
      if (fillRatio < 0.25 || fillRatio > 0.82) continue;

      const obsAspect = bw / bh;
      const aspectRatioErr = obsAspect / targetAspect;
      if (aspectRatioErr < 0.55 || aspectRatioErr > 1.75) continue;

      // Verify bright white margin surrounding all 4 sides (rules out dark objects/bezels)
      const margin = Math.max(2, Math.round(Math.min(bw, bh) * 0.14));
      let marginBright = 0;
      let marginCount = 0;
      const sampleRow = (y: number) => {
        if (y < 0 || y >= sh) return;
        for (let x = minX; x <= maxX; x += Math.max(1, Math.floor(bw / 8))) {
          marginCount++;
          if (lum[y * sw + x] >= screenThresh) marginBright++;
        }
      };
      const sampleCol = (x: number) => {
        if (x < 0 || x >= sw) return;
        for (let y = minY; y <= maxY; y += Math.max(1, Math.floor(bh / 6))) {
          marginCount++;
          if (lum[y * sw + x] >= screenThresh) marginBright++;
        }
      };
      sampleRow(minY - margin);
      sampleRow(maxY + margin);
      sampleCol(minX - margin);
      sampleCol(maxX + margin);
      if (marginCount === 0 || marginBright / marginCount < 0.72) continue;

      // Verify W->B->W->B->W concentric interior:
      // Ring (~0.24..0.38 from center) must be bright white, and center (~0.06) must be dark!
      const midX = (minX + maxX) / 2;
      const midY = (minY + maxY) / 2;
      const innerPts = [
        [midX - bw * 0.26, midY],
        [midX + bw * 0.26, midY],
        [midX, midY - bh * 0.26],
        [midX, midY + bh * 0.26],
      ];
      let innerWhiteHits = 0;
      for (const [px, py] of innerPts) {
        const ix = Math.round(px);
        const iy = Math.round(py);
        if (ix >= 0 && ix < sw && iy >= 0 && iy < sh && lum[iy * sw + ix] >= screenThresh) {
          innerWhiteHits++;
        }
      }
      if (innerWhiteHits < 3) continue;

      // Center block must be dark
      let centerDark = 0;
      let centerSamples = 0;
      for (let dy = -1; dy <= 1; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
          const ix = Math.round(midX + dx);
          const iy = Math.round(midY + dy);
          if (ix >= 0 && ix < sw && iy >= 0 && iy < sh) {
            centerSamples++;
            if (lum[iy * sw + ix] <= darkThresh) centerDark++;
          }
        }
      }
      if (centerSamples === 0 || centerDark / centerSamples < 0.55) continue;

      // Prefer large, well-centered, exact-aspect targets
      const aspectScore = 1 - Math.min(0.9, Math.abs(1 - aspectRatioErr));
      const score = boxArea * aspectScore * (marginBright / marginCount);
      if (score > bestScore) {
        bestScore = score;
        bestBox = { minX, maxX, minY, maxY };
      }
    }
  }

  if (!bestBox) return { found: false, reason: 'no-target' };

  const scaleX = vw / sw;
  const scaleY = vh / sh;
  const rawW = (bestBox.maxX - bestBox.minX + 1) * scaleX;
  const rawH = (bestBox.maxY - bestBox.minY + 1) * scaleY;

  // Sub-pixel edge refinement on a full-resolution horizontal strip covering the target + white margins
  const padX = Math.max(12, Math.round(rawW * 0.14));
  const cropX = Math.max(0, Math.floor(bestBox.minX * scaleX - padX));
  const cropR = Math.min(vw, Math.ceil((bestBox.maxX + 1) * scaleX + padX));
  const cropW = cropR - cropX;
  const cropY = Math.max(0, Math.floor(bestBox.minY * scaleY + rawH * 0.18));
  const cropB = Math.min(vh, Math.ceil(bestBox.minY * scaleY + rawH * 0.82));
  const cropH = Math.max(8, cropB - cropY);

  let refinedWidthPx = rawW;
  try {
    if (cropCanvas.width !== cropW || cropCanvas.height !== cropH) {
      cropCanvas.width = cropW;
      cropCanvas.height = cropH;
    }
    const cctx = cropCanvas.getContext('2d', { willReadFrequently: true });
    if (cctx) {
      cctx.drawImage(video, cropX, cropY, cropW, cropH, 0, 0, cropW, cropH);
      const cdata = cctx.getImageData(0, 0, cropW, cropH).data;
      const rowWidths: number[] = [];
      const rowCount = 9;
      for (let r = 0; r < rowCount; r++) {
        const y = Math.round(((r + 0.5) / rowCount) * (cropH - 1));
        const rowLum = new Float32Array(cropW);
        let rowMin = 255;
        let rowMax = 0;
        for (let x = 0; x < cropW; x++) {
          const p = (y * cropW + x) * 4;
          const v = cdata[p] * 0.299 + cdata[p + 1] * 0.587 + cdata[p + 2] * 0.114;
          rowLum[x] = v;
          if (v < rowMin) rowMin = v;
          if (v > rowMax) rowMax = v;
        }
        if (rowMax - rowMin < 45) continue;
        const mid = (rowMin + rowMax) * 0.5;

        // First downward crossing from left margin (white -> black)
        let leftEdge = -1;
        for (let x = 1; x < Math.floor(cropW * 0.45); x++) {
          if (rowLum[x - 1] > mid && rowLum[x] <= mid) {
            const frac = (rowLum[x - 1] - mid) / Math.max(0.001, rowLum[x - 1] - rowLum[x]);
            leftEdge = x - 1 + frac;
            break;
          }
        }
        // First downward crossing scanning inward from right margin (white -> black)
        let rightEdge = -1;
        for (let x = cropW - 2; x > Math.ceil(cropW * 0.55); x--) {
          if (rowLum[x + 1] > mid && rowLum[x] <= mid) {
            const frac = (rowLum[x + 1] - mid) / Math.max(0.001, rowLum[x + 1] - rowLum[x]);
            rightEdge = x + 1 - frac;
            break;
          }
        }
        if (leftEdge >= 0 && rightEdge > leftEdge + rawW * 0.65 && rightEdge - leftEdge < rawW * 1.25) {
          rowWidths.push(rightEdge - leftEdge);
        }
      }
      if (rowWidths.length >= 3) {
        refinedWidthPx = median(rowWidths);
      }
    }
  } catch {
    // Keep coarse width if crop read fails
  }

  const maxDim = Math.max(vw, vh);
  const widthNorm = refinedWidthPx / maxDim;
  const obsAspect = refinedWidthPx / Math.max(1, rawH);
  const tiltRatio = obsAspect / targetAspect;
  const isTilted = tiltRatio < 0.85 || tiltRatio > 1.18;
  const distanceMeters = computeDistanceMeters(widthNorm, targetWidthMm, focalLengthNorm);

  return {
    found: true,
    box: {
      x: (bestBox.minX * scaleX) / vw,
      y: (bestBox.minY * scaleY) / vh,
      w: rawW / vw,
      h: rawH / vh,
    },
    widthNorm,
    aspect: obsAspect,
    tiltRatio,
    isTilted,
    distanceMeters,
    ...(isTilted ? { reason: 'tilted' as const } : {}),
  };
}
