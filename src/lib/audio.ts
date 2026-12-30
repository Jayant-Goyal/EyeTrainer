let audioCtx: AudioContext | null = null;

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
  if (!Ctx) return null;
  if (!audioCtx) {
    audioCtx = new Ctx();
  }
  if (audioCtx.state === 'suspended') {
    audioCtx.resume().catch(() => undefined);
  }
  return audioCtx;
}

export function playTone(
  freq: number,
  durationMs: number,
  type: OscillatorType = 'sine',
  gainValue = 0.08
): void {
  const ctx = getAudioContext();
  if (!ctx) return;
  try {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, ctx.currentTime);
    gain.gain.setValueAtTime(0.0001, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(gainValue, ctx.currentTime + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + durationMs / 1000);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + durationMs / 1000 + 0.02);
  } catch {
    // Ignore autoplay errors gracefully
  }
}

export function playSound(kind: 'correct' | 'wrong' | 'click' | 'switch' | 'blink' | 'complete', enabled: boolean): void {
  if (!enabled) return;
  switch (kind) {
    case 'correct':
      playTone(587.33, 90, 'sine', 0.08);
      setTimeout(() => playTone(880, 140, 'sine', 0.08), 75);
      break;
    case 'wrong':
      playTone(240, 130, 'triangle', 0.09);
      setTimeout(() => playTone(185, 180, 'triangle', 0.08), 100);
      break;
    case 'click':
      playTone(520, 40, 'sine', 0.045);
      break;
    case 'switch':
      playTone(660, 110, 'sine', 0.08);
      break;
    case 'blink':
      playTone(432, 160, 'sine', 0.035);
      break;
    case 'complete':
      playTone(523.25, 110, 'sine', 0.08);
      setTimeout(() => playTone(659.25, 110, 'sine', 0.08), 100);
      setTimeout(() => playTone(783.99, 200, 'sine', 0.08), 200);
      break;
  }
}

export function triggerHaptic(kind: 'tap' | 'correct' | 'wrong' | 'switch', enabled: boolean): void {
  if (!enabled || typeof navigator === 'undefined' || !navigator.vibrate) return;
  try {
    if (kind === 'tap') navigator.vibrate(15);
    else if (kind === 'correct') navigator.vibrate([20, 30, 20]);
    else if (kind === 'wrong') navigator.vibrate([65, 35, 65]);
    else if (kind === 'switch') navigator.vibrate(45);
  } catch {
    // Ignore unsupported vibration
  }
}

export function speakText(text: string, enabled: boolean): void {
  if (!enabled || typeof window === 'undefined' || !('speechSynthesis' in window)) return;
  try {
    window.speechSynthesis.cancel();
    const utter = new SpeechSynthesisUtterance(text);
    utter.rate = 1.02;
    utter.pitch = 1.0;
    utter.volume = 0.85;
    window.speechSynthesis.speak(utter);
  } catch {
    // Ignore speech errors
  }
}

export async function requestWakeLock(): Promise<WakeLockSentinel | null> {
  try {
    if ('wakeLock' in navigator && navigator.wakeLock) {
      return await navigator.wakeLock.request('screen');
    }
  } catch {
    return null;
  }
  return null;
}

interface FullscreenDoc extends Document {
  webkitFullscreenElement?: Element | null;
  webkitExitFullscreen?: () => Promise<void> | void;
}

interface FullscreenEl extends HTMLElement {
  webkitRequestFullscreen?: () => Promise<void> | void;
}

export function getFullscreenElement(): Element | null {
  if (typeof document === 'undefined') return null;
  const doc = document as FullscreenDoc;
  return doc.fullscreenElement || doc.webkitFullscreenElement || null;
}

export function enterFullscreen(element?: HTMLElement | null): boolean {
  if (typeof document === 'undefined') return false;
  if (getFullscreenElement()) return true;
  const target = (element || document.documentElement) as FullscreenEl;
  try {
    if (target.requestFullscreen) {
      Promise.resolve(target.requestFullscreen()).catch(() => undefined);
      return true;
    }
    if (target.webkitRequestFullscreen) {
      Promise.resolve(target.webkitRequestFullscreen()).catch(() => undefined);
      return true;
    }
  } catch {
    // Ignore browsers blocking fullscreen (e.g. iOS Safari or no user gesture)
  }
  return false;
}

export function exitFullscreen(): void {
  if (typeof document === 'undefined') return;
  if (!getFullscreenElement()) return;
  const doc = document as FullscreenDoc;
  try {
    if (doc.exitFullscreen) {
      Promise.resolve(doc.exitFullscreen()).catch(() => undefined);
    } else if (doc.webkitExitFullscreen) {
      Promise.resolve(doc.webkitExitFullscreen()).catch(() => undefined);
    }
  } catch {
    // Ignore exit errors
  }
}

export function toggleFullscreen(element?: HTMLElement | null): boolean {
  if (typeof document === 'undefined') return false;
  if (getFullscreenElement()) {
    exitFullscreen();
    return false;
  }
  return enterFullscreen(element);
}
