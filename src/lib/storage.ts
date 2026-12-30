import type { AppSettings, CalibrationData, SessionRecord, UserProfile } from '../types';
import { estimateAutoCalibration } from './calibration';
import { DEFAULT_SETTINGS } from './defaults';

const KEYS = {
  profiles: 'optipair_profiles_v1',
  sessions: 'optipair_sessions_v1',
  calibration: 'optipair_calibration_v1',
  settings: 'optipair_settings_v1',
};

export const AVATAR_COLORS = ['#059669', '#4f46e5', '#0284c7', '#d97706', '#e11d48', '#7c3aed', '#0d9488'];

function readJSON<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function writeJSON<T>(key: string, value: T): void {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Quota exceeded or private mode
  }
}

export function loadProfiles(): UserProfile[] {
  const defaults: UserProfile[] = [
    {
      id: 'default',
      name: 'Primary Profile',
      avatarColor: '#059669',
      note: 'Personal baseline profile',
      createdAt: Date.now(),
    },
  ];
  const saved = readJSON<UserProfile[]>(KEYS.profiles, defaults);
  return saved.length > 0 ? saved : defaults;
}

export function saveProfiles(profiles: UserProfile[]): void {
  writeJSON(KEYS.profiles, profiles);
}

export function loadSessions(): SessionRecord[] {
  return readJSON<SessionRecord[]>(KEYS.sessions, []);
}

export function saveSessions(sessions: SessionRecord[]): void {
  writeJSON(KEYS.sessions, sessions);
}

export function appendSession(record: SessionRecord): SessionRecord[] {
  const existing = loadSessions();
  const next = [record, ...existing].slice(0, 1000);
  saveSessions(next);
  return next;
}

export function loadCalibration(): CalibrationData {
  const fallback = estimateAutoCalibration();
  const saved = readJSON<CalibrationData | null>(KEYS.calibration, null);
  if (!saved || typeof saved.pxPerMm !== 'number' || !Number.isFinite(saved.pxPerMm) || saved.pxPerMm <= 0.5) {
    return fallback;
  }
  return {
    ...fallback,
    ...saved,
    screenWidthPx: window.screen.width,
    screenHeightPx: window.screen.height,
    devicePixelRatio: window.devicePixelRatio || 1,
  };
}

export function saveCalibration(cal: CalibrationData): void {
  writeJSON(KEYS.calibration, cal);
}

export function loadSettings(): AppSettings {
  const saved = readJSON<Partial<AppSettings>>(KEYS.settings, {});
  return { ...DEFAULT_SETTINGS, ...saved };
}

export function saveSettings(settings: AppSettings): void {
  writeJSON(KEYS.settings, settings);
}

export function computeStreakDays(sessions: SessionRecord[], profileId?: string): number {
  const filtered = profileId ? sessions.filter((s) => s.profileId === profileId) : sessions;
  if (filtered.length === 0) return 0;

  const daySet = new Set<string>();
  for (const s of filtered) {
    const d = new Date(s.timestamp);
    daySet.add(`${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`);
  }

  let streak = 0;
  const cursor = new Date();
  // Allow streak starting today or yesterday
  const todayKey = `${cursor.getFullYear()}-${cursor.getMonth()}-${cursor.getDate()}`;
  if (!daySet.has(todayKey)) {
    cursor.setDate(cursor.getDate() - 1);
  }

  while (true) {
    const k = `${cursor.getFullYear()}-${cursor.getMonth()}-${cursor.getDate()}`;
    if (daySet.has(k)) {
      streak++;
      cursor.setDate(cursor.getDate() - 1);
    } else {
      break;
    }
  }
  return streak;
}

export function exportAllDataJSON(): string {
  const payload = {
    app: 'OptiPair',
    version: 1,
    exportedAt: new Date().toISOString(),
    profiles: loadProfiles(),
    sessions: loadSessions(),
    calibration: loadCalibration(),
    settings: loadSettings(),
  };
  return JSON.stringify(payload, null, 2);
}

export function exportSessionsCSV(sessions: SessionRecord[], profiles: UserProfile[]): string {
  const profileMap = new Map(profiles.map((p) => [p.id, p.name]));
  const header = [
    'Date',
    'Profile',
    'Category',
    'Mode',
    'Eye',
    'Metric',
    'Value',
    'Display',
    'AccuracyPct',
    'Trials',
    'DurationSec',
    'DistanceM',
    'Notes',
  ];
  const escape = (v: unknown) => {
    const s = String(v ?? '');
    return s.includes(',') || s.includes('"') || s.includes('\n') ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const rows = sessions.map((s) =>
    [
      new Date(s.timestamp).toISOString(),
      profileMap.get(s.profileId) ?? s.profileId,
      s.category,
      s.mode,
      s.eye,
      s.primaryMetricLabel,
      s.primaryMetricValue,
      s.primaryMetricDisplay,
      s.accuracyPct ?? '',
      s.trials ?? '',
      s.durationSec,
      s.distanceMeters,
      s.notes ?? '',
    ]
      .map(escape)
      .join(',')
  );
  return [header.join(','), ...rows].join('\n');
}

export function downloadFile(content: string, filename: string, mime: string): void {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function importBackupJSON(raw: string): { profiles: UserProfile[]; sessions: SessionRecord[]; ok: boolean; error?: string } {
  try {
    const parsed = JSON.parse(raw) as { profiles?: UserProfile[]; sessions?: SessionRecord[] };
    if (!parsed || (!Array.isArray(parsed.profiles) && !Array.isArray(parsed.sessions))) {
      return { profiles: loadProfiles(), sessions: loadSessions(), ok: false, error: 'Invalid backup file format.' };
    }
    const profiles = Array.isArray(parsed.profiles) && parsed.profiles.length > 0 ? parsed.profiles : loadProfiles();
    const sessions = Array.isArray(parsed.sessions) ? parsed.sessions : loadSessions();
    saveProfiles(profiles);
    saveSessions(sessions);
    return { profiles, sessions, ok: true };
  } catch (err) {
    return {
      profiles: loadProfiles(),
      sessions: loadSessions(),
      ok: false,
      error: err instanceof Error ? err.message : 'Failed to parse JSON.',
    };
  }
}

export function clearAllData(): void {
  localStorage.removeItem(KEYS.profiles);
  localStorage.removeItem(KEYS.sessions);
  localStorage.removeItem(KEYS.calibration);
  localStorage.removeItem(KEYS.settings);
}
