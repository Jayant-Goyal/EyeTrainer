import type { AppSettings, CalibrationData, SessionRecord, UserProfile } from '../types';
import { estimateAutoCalibration } from './calibration';
import { DEFAULT_SETTINGS } from './defaults';
import { isValidEyeSide, sanitizeCalibrationPatch, sanitizeCsvCell, sanitizeProfile, sanitizeSession } from './validation';

const KEYS = {
  profiles: 'optipair_profiles_v1',
  sessions: 'optipair_sessions_v1',
  calibration: 'optipair_calibration_v1',
  settings: 'optipair_settings_v1',
};

export const AVATAR_COLORS = ['#059669', '#4f46e5', '#0284c7', '#d97706', '#e11d48', '#7c3aed', '#0d9488'];
const MAX_SESSIONS = 1000;
const MAX_PROFILES = 50;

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
  const saved = readJSON<unknown>(KEYS.profiles, null);
  if (!Array.isArray(saved)) return defaults;
  const cleaned = saved
    .map(sanitizeProfile)
    .filter((p): p is UserProfile => p !== null)
    .slice(0, MAX_PROFILES);
  return cleaned.length > 0 ? cleaned : defaults;
}

export function saveProfiles(profiles: UserProfile[]): void {
  writeJSON(KEYS.profiles, profiles.slice(0, MAX_PROFILES));
}

export function loadSessions(): SessionRecord[] {
  const saved = readJSON<unknown>(KEYS.sessions, null);
  if (!Array.isArray(saved)) return [];
  return saved
    .map(sanitizeSession)
    .filter((s): s is SessionRecord => s !== null)
    .slice(0, MAX_SESSIONS);
}

export function saveSessions(sessions: SessionRecord[]): void {
  writeJSON(KEYS.sessions, sessions.slice(0, MAX_SESSIONS));
}

export function appendSession(record: SessionRecord): SessionRecord[] {
  const existing = loadSessions();
  const next = [record, ...existing].slice(0, MAX_SESSIONS);
  saveSessions(next);
  return next;
}

export function deleteSessionsForProfile(profileId: string): SessionRecord[] {
  const next = loadSessions().filter((s) => s.profileId !== profileId);
  saveSessions(next);
  return next;
}

export function loadCalibration(): CalibrationData {
  const fallback = estimateAutoCalibration();
  const saved = readJSON<Record<string, unknown> | null>(KEYS.calibration, null);
  if (!saved || typeof saved !== 'object') return fallback;

  const patch = sanitizeCalibrationPatch(saved);
  if (patch.pxPerMm === undefined) return fallback;

  const savedW = typeof saved.screenWidthPx === 'number' ? saved.screenWidthPx : 0;
  const savedH = typeof saved.screenHeightPx === 'number' ? saved.screenHeightPx : 0;
  const savedDpr = typeof saved.devicePixelRatio === 'number' ? saved.devicePixelRatio : 0;
  const curW = window.screen.width;
  const curH = window.screen.height;
  const curDpr = window.devicePixelRatio || 1;

  // If the browser moved to a different monitor/resolution/DPR, re-estimate auto rather than applying stale pxPerMm
  const screenChanged =
    savedW > 0 && savedH > 0 && (savedW !== curW || savedH !== curH || (savedDpr > 0 && Math.abs(savedDpr - curDpr) > 0.25));

  if (screenChanged && patch.method !== 'card') {
    return {
      ...fallback,
      distanceMeters: patch.distanceMeters ?? fallback.distanceMeters,
    };
  }

  return {
    ...fallback,
    ...patch,
    screenWidthPx: curW,
    screenHeightPx: curH,
    devicePixelRatio: curDpr,
  };
}

export function saveCalibration(cal: CalibrationData): void {
  writeJSON(KEYS.calibration, cal);
}

export function loadSettings(): AppSettings {
  const saved = readJSON<Record<string, unknown> | null>(KEYS.settings, null);
  if (!saved || typeof saved !== 'object') return { ...DEFAULT_SETTINGS };
  return {
    ...DEFAULT_SETTINGS,
    theme: saved.theme === 'light' || saved.theme === 'dark' || saved.theme === 'low-glare' ? saved.theme : DEFAULT_SETTINGS.theme,
    soundEnabled: typeof saved.soundEnabled === 'boolean' ? saved.soundEnabled : DEFAULT_SETTINGS.soundEnabled,
    ttsEnabled: typeof saved.ttsEnabled === 'boolean' ? saved.ttsEnabled : DEFAULT_SETTINGS.ttsEnabled,
    hapticsEnabled: typeof saved.hapticsEnabled === 'boolean' ? saved.hapticsEnabled : DEFAULT_SETTINGS.hapticsEnabled,
    wakeLockEnabled: typeof saved.wakeLockEnabled === 'boolean' ? saved.wakeLockEnabled : DEFAULT_SETTINGS.wakeLockEnabled,
    autoFullscreen: typeof saved.autoFullscreen === 'boolean' ? saved.autoFullscreen : DEFAULT_SETTINGS.autoFullscreen,
    examinerMode: typeof saved.examinerMode === 'boolean' ? saved.examinerMode : DEFAULT_SETTINGS.examinerMode,
    activeEye: isValidEyeSide(saved.activeEye) ? saved.activeEye : DEFAULT_SETTINGS.activeEye,
    activeLens:
      saved.activeLens === 'uncorrected' || saved.activeLens === 'glasses' || saved.activeLens === 'contacts'
        ? saved.activeLens
        : DEFAULT_SETTINGS.activeLens,
    activeTags: Array.isArray(saved.activeTags)
      ? saved.activeTags.filter((t): t is 'fresh' | 'tired' | 'dim' => t === 'fresh' || t === 'tired' || t === 'dim')
      : [],
    resumeLastLevel: typeof saved.resumeLastLevel === 'boolean' ? saved.resumeLastLevel : DEFAULT_SETTINGS.resumeLastLevel,
    activeProfileId: typeof saved.activeProfileId === 'string' && saved.activeProfileId.trim() ? saved.activeProfileId.slice(0, 64) : DEFAULT_SETTINGS.activeProfileId,
    displayMode: saved.displayMode === 'paired' || saved.displayMode === 'solo' ? saved.displayMode : DEFAULT_SETTINGS.displayMode,
    showDisclaimerBanner: typeof saved.showDisclaimerBanner === 'boolean' ? saved.showDisclaimerBanner : DEFAULT_SETTINGS.showDisclaimerBanner,
  };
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
    version: 2,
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
    'Variant',
    'Eye',
    'Lens',
    'Panel',
    'Conditions',
    'Metric',
    'Value',
    'Display',
    'AccuracyPct',
    'Trials',
    'DurationSec',
    'DistanceM',
    'Notes',
  ];
  const rows = sessions.map((s) =>
    [
      new Date(s.timestamp).toISOString(),
      profileMap.get(s.profileId) ?? s.profileId,
      s.category,
      s.mode,
      typeof s.details?.variant === 'string' ? s.details.variant : '',
      s.eye,
      s.lens ?? '',
      s.panelType ?? '',
      s.conditionTags?.join(';') ?? '',
      s.primaryMetricLabel,
      s.primaryMetricValue,
      s.primaryMetricDisplay,
      s.accuracyPct ?? '',
      s.trials ?? '',
      s.durationSec,
      s.distanceMeters,
      s.notes ?? '',
    ]
      .map(sanitizeCsvCell)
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

export function importBackupJSON(raw: string): {
  profiles: UserProfile[];
  sessions: SessionRecord[];
  ok: boolean;
  error?: string;
} {
  try {
    if (raw.length > 5_000_000) {
      return { profiles: loadProfiles(), sessions: loadSessions(), ok: false, error: 'Backup file exceeds 5 MB limit.' };
    }
    const parsed = JSON.parse(raw) as { profiles?: unknown; sessions?: unknown };
    if (!parsed || typeof parsed !== 'object' || (!Array.isArray(parsed.profiles) && !Array.isArray(parsed.sessions))) {
      return { profiles: loadProfiles(), sessions: loadSessions(), ok: false, error: 'Invalid backup file format.' };
    }
    const validProfiles = Array.isArray(parsed.profiles)
      ? parsed.profiles.map(sanitizeProfile).filter((p): p is UserProfile => p !== null).slice(0, MAX_PROFILES)
      : [];
    const validSessions = Array.isArray(parsed.sessions)
      ? parsed.sessions.map(sanitizeSession).filter((s): s is SessionRecord => s !== null).slice(0, MAX_SESSIONS)
      : [];

    if (validProfiles.length === 0 && validSessions.length === 0) {
      return { profiles: loadProfiles(), sessions: loadSessions(), ok: false, error: 'No valid profiles or sessions found in backup.' };
    }

    const profiles = validProfiles.length > 0 ? validProfiles : loadProfiles();
    const sessions = validSessions.length > 0 ? validSessions : loadSessions();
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
