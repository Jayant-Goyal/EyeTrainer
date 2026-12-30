import type { EyeSide, ModeId } from '../types';

export interface SavedDrillLevel {
  contrastPct?: number;
  coherencePct?: number;
  exposureMs?: number;
  eccentricityPct?: number;
  flankerSpacing?: number;
  spanLength?: number;
  length?: number;
  speedLevel?: number;
  updatedAt: number;
}

const KEY = 'optipair_drill_memory_v1';

function readAll(): Record<string, SavedDrillLevel> {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
      return parsed as Record<string, SavedDrillLevel>;
    }
  } catch {
    // ignore storage errors
  }
  return {};
}

export function saveDrillLevel(
  profileId: string,
  eye: EyeSide,
  mode: ModeId,
  level: Omit<SavedDrillLevel, 'updatedAt'>
): void {
  try {
    const all = readAll();
    all[`${profileId}:${eye}:${mode}`] = { ...level, updatedAt: Date.now() };
    localStorage.setItem(KEY, JSON.stringify(all));
  } catch {
    // ignore storage errors
  }
}

export function loadDrillLevel(
  profileId: string,
  eye: EyeSide,
  mode: ModeId
): SavedDrillLevel | null {
  const entry = readAll()[`${profileId}:${eye}:${mode}`];
  return entry && typeof entry === 'object' ? entry : null;
}
