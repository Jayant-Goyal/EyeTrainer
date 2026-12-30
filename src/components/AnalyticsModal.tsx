import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Download,
  Flame,
  Plus,
  Trash2,
  TrendingUp,
  Upload,
  User,
  X,
} from 'lucide-react';
import type { EyeSide, SessionRecord, UserProfile } from '../types';
import { getModeMeta } from '../lib/catalog';
import {
  AVATAR_COLORS,
  clearAllData,
  computeStreakDays,
  downloadFile,
  exportAllDataJSON,
  exportSessionsCSV,
  importBackupJSON,
} from '../lib/storage';

interface Props {
  profiles: UserProfile[];
  activeProfileId: string;
  sessions: SessionRecord[];
  onSelectProfile: (id: string) => void;
  onAddProfile: (profile: UserProfile) => void;
  onDeleteProfile: (id: string) => void;
  onSessionsImported: (profiles: UserProfile[], sessions: SessionRecord[]) => void;
  onClearAll: () => void;
  onClose: () => void;
}

const EYE_COLORS: Record<EyeSide, string> = {
  OD: '#059669',
  OS: '#4f46e5',
  OU: '#0284c7',
};

const MiniLineChart: React.FC<{
  title: string;
  subtitle: string;
  points: { label: string; value: number; eye: EyeSide }[];
  lowerIsBetter?: boolean;
  unit?: string;
}> = ({ title, subtitle, points, lowerIsBetter = false, unit = '' }) => {
  if (points.length === 0) {
    return (
      <div className="rounded-2xl border border-slate-200 dark:border-slate-700 p-4 bg-slate-50/70 dark:bg-slate-800/40">
        <div className="text-sm font-bold text-slate-900 dark:text-white">{title}</div>
        <div className="text-xs text-slate-500 mt-0.5">{subtitle}</div>
        <div className="h-28 flex items-center justify-center text-xs text-slate-400">
          Complete a session to see your trend chart
        </div>
      </div>
    );
  }

  const w = 320;
  const h = 110;
  const padX = 24;
  const padY = 18;
  const values = points.map((p) => p.value);
  const minV = Math.min(...values);
  const maxV = Math.max(...values);
  const isFlat = Math.abs(maxV - minV) < 1e-6;
  const span = Math.max(0.05, maxV - minV);

  const toX = (i: number) =>
    points.length === 1 ? w / 2 : padX + (i / (points.length - 1)) * (w - padX * 2);
  const toY = (v: number) => {
    if (isFlat) return h / 2;
    const norm = (v - minV) / span;
    return lowerIsBetter
      ? h - padY - (1 - norm) * (h - padY * 2)
      : h - padY - norm * (h - padY * 2);
  };

  // Draw separate paths per eye so OD / OS / OU lines never zigzag together
  const eyes: EyeSide[] = ['OD', 'OS', 'OU'];
  const latest = points[points.length - 1];

  return (
    <div className="rounded-2xl border border-slate-200 dark:border-slate-700 p-4 bg-white dark:bg-slate-900">
      <div className="flex items-start justify-between gap-2">
        <div>
          <div className="text-sm font-bold text-slate-900 dark:text-white">{title}</div>
          <div className="text-[11px] text-slate-500">{subtitle}</div>
        </div>
        <span className="text-xs font-mono font-bold text-emerald-700 dark:text-emerald-400">
          Latest ({latest.eye}): {latest.value.toFixed(2)}{unit}
        </span>
      </div>
      <svg viewBox={`0 0 ${w} ${h}`} className="w-full h-28 mt-2">
        <line x1={padX} y1={padY} x2={w - padX} y2={padY} stroke="currentColor" strokeOpacity="0.08" />
        <line x1={padX} y1={h / 2} x2={w - padX} y2={h / 2} stroke="currentColor" strokeOpacity="0.08" />
        <line x1={padX} y1={h - padY} x2={w - padX} y2={h - padY} stroke="currentColor" strokeOpacity="0.08" />
        {eyes.map((eye) => {
          const series = points
            .map((p, idx) => ({ p, idx }))
            .filter((item) => item.p.eye === eye);
          if (series.length < 2) return null;
          const pathD = series
            .map((s, k) => `${k === 0 ? 'M' : 'L'} ${toX(s.idx).toFixed(1)} ${toY(s.p.value).toFixed(1)}`)
            .join(' ');
          return (
            <path
              key={eye}
              d={pathD}
              fill="none"
              stroke={EYE_COLORS[eye]}
              strokeWidth="2.2"
              strokeLinecap="round"
              strokeLinejoin="round"
              opacity="0.85"
            />
          );
        })}
        {points.map((p, i) => (
          <circle
            key={`${p.label}-${i}`}
            cx={toX(i)}
            cy={toY(p.value)}
            r="4.5"
            fill={EYE_COLORS[p.eye]}
            stroke="#ffffff"
            strokeWidth="1.5"
          >
            <title>{`${p.label} (${p.eye}): ${p.value.toFixed(2)}${unit}`}</title>
          </circle>
        ))}
      </svg>
      <div className="flex items-center justify-between text-[10px] text-slate-400 mt-1">
        <span>{lowerIsBetter ? 'Higher = Better (lower value)' : 'Higher = Better'}</span>
        <span className="flex items-center gap-2">
          <span className="inline-flex items-center gap-1"><span className="w-2 h-2 rounded-full bg-emerald-600" />OD</span>
          <span className="inline-flex items-center gap-1"><span className="w-2 h-2 rounded-full bg-indigo-600" />OS</span>
          <span className="inline-flex items-center gap-1"><span className="w-2 h-2 rounded-full bg-sky-600" />OU</span>
        </span>
      </div>
    </div>
  );
};

export const AnalyticsModal: React.FC<Props> = ({
  profiles,
  activeProfileId,
  sessions,
  onSelectProfile,
  onAddProfile,
  onDeleteProfile,
  onSessionsImported,
  onClearAll,
  onClose,
}) => {
  const [eyeFilter, setEyeFilter] = useState<'ALL' | EyeSide>('ALL');
  const [newName, setNewName] = useState('');
  const [importMsg, setImportMsg] = useState<string | null>(null);
  const [confirmClear, setConfirmClear] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const profileSessions = useMemo(() => {
    return sessions.filter((s) => s.profileId === activeProfileId && (eyeFilter === 'ALL' || s.eye === eyeFilter));
  }, [sessions, activeProfileId, eyeFilter]);

  const streak = useMemo(() => computeStreakDays(sessions, activeProfileId), [sessions, activeProfileId]);
  const totalMinutes = useMemo(
    () => Math.round(profileSessions.reduce((acc, s) => acc + (s.durationSec || 0), 0) / 60),
    [profileSessions]
  );

  const acuityPoints = useMemo(
    () =>
      profileSessions
        .filter((s) => s.mode === 'acuity')
        .slice(0, 20)
        .reverse()
        .map((s) => ({ label: new Date(s.timestamp).toLocaleDateString(), value: s.primaryMetricValue, eye: s.eye })),
    [profileSessions]
  );

  const contrastPoints = useMemo(
    () =>
      profileSessions
        .filter((s) => s.mode === 'contrast')
        .slice(0, 20)
        .reverse()
        .map((s) => ({ label: new Date(s.timestamp).toLocaleDateString(), value: s.primaryMetricValue, eye: s.eye })),
    [profileSessions]
  );

  const gaborPoints = useMemo(
    () =>
      profileSessions
        .filter((s) => s.mode === 'gabor')
        .slice(0, 20)
        .reverse()
        .map((s) => ({ label: new Date(s.timestamp).toLocaleDateString(), value: s.primaryMetricValue, eye: s.eye })),
    [profileSessions]
  );

  const handleCreateProfile = () => {
    const trimmed = newName.trim().slice(0, 60);
    if (!trimmed) return;
    const p: UserProfile = {
      id: `p-${Date.now()}`,
      name: trimmed,
      avatarColor: AVATAR_COLORS[profiles.length % AVATAR_COLORS.length],
      note: '',
      createdAt: Date.now(),
    };
    onAddProfile(p);
    onSelectProfile(p.id);
    setNewName('');
  };

  const handleImportFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const res = importBackupJSON(String(reader.result || ''));
      if (res.ok) {
        onSessionsImported(res.profiles, res.sessions);
        setImportMsg(`Imported ${res.sessions.length} valid sessions successfully.`);
      } else {
        setImportMsg(res.error || 'Import failed.');
      }
      e.target.value = '';
    };
    reader.readAsText(file);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-xs p-3 sm:p-6"
      role="dialog"
      aria-modal="true"
      aria-label="Profiles, Progress and Data"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-4xl max-h-[92vh] overflow-y-auto rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 shadow-2xl">
        {/* Header */}
        <div className="sticky top-0 z-10 flex items-center justify-between px-6 py-4 bg-white/95 dark:bg-slate-900/95 backdrop-blur border-b border-slate-200 dark:border-slate-800">
          <div>
            <h2 className="text-lg font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <TrendingUp className="w-5 h-5 text-emerald-600" />
              Profiles, Progress &amp; Data
            </h2>
            <p className="text-xs text-slate-500">100% stored locally in your browser. Zero cloud tracking.</p>
          </div>
          <button
            onClick={onClose}
            className="p-2 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-500"
            aria-label="Close analytics"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 space-y-6">
          {/* Profile bar */}
          <div className="space-y-3">
            <div className="text-xs font-bold uppercase tracking-wider text-slate-500">Profiles</div>
            <div className="flex flex-wrap items-center gap-2">
              {profiles.map((p) => (
                <div
                  key={p.id}
                  className={`inline-flex items-center gap-2 pl-2 pr-2.5 py-1.5 rounded-full border text-xs font-semibold transition ${
                    p.id === activeProfileId
                      ? 'border-emerald-500 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-200'
                      : 'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300'
                  }`}
                >
                  <button
                    onClick={() => onSelectProfile(p.id)}
                    className="inline-flex items-center gap-1.5"
                  >
                    <span
                      className="w-5 h-5 rounded-full text-white flex items-center justify-center text-[10px] font-bold"
                      style={{ backgroundColor: /^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/.test(p.avatarColor) ? p.avatarColor : '#059669' }}
                    >
                      {p.name.slice(0, 1).toUpperCase()}
                    </span>
                    {p.name}
                  </button>
                  {profiles.length > 1 && (
                    <button
                      onClick={() => onDeleteProfile(p.id)}
                      className="text-slate-400 hover:text-rose-600 ml-0.5"
                      title="Delete profile & its sessions"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              ))}
              <div className="inline-flex items-center gap-1.5">
                <input
                  value={newName}
                  maxLength={60}
                  onChange={(e) => setNewName(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && handleCreateProfile()}
                  placeholder="New profile name"
                  className="px-3 py-1.5 rounded-full border border-slate-300 dark:border-slate-700 bg-transparent text-xs focus:outline-none focus:ring-2 focus:ring-emerald-500 w-36"
                />
                <button
                  onClick={handleCreateProfile}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-xs font-semibold"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Add
                </button>
              </div>
            </div>
          </div>

          {/* KPI Summary */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div className="rounded-2xl border border-slate-200 dark:border-slate-700 p-4 bg-slate-50/70 dark:bg-slate-800/40">
              <div className="text-xs text-slate-500 flex items-center gap-1">
                <Flame className="w-3.5 h-3.5 text-amber-500" />
                Daily Streak
              </div>
              <div className="text-2xl font-extrabold text-slate-900 dark:text-white mt-1">{streak} days</div>
            </div>
            <div className="rounded-2xl border border-slate-200 dark:border-slate-700 p-4 bg-slate-50/70 dark:bg-slate-800/40">
              <div className="text-xs text-slate-500">Saved Sessions</div>
              <div className="text-2xl font-extrabold text-slate-900 dark:text-white mt-1">{profileSessions.length}</div>
            </div>
            <div className="rounded-2xl border border-slate-200 dark:border-slate-700 p-4 bg-slate-50/70 dark:bg-slate-800/40">
              <div className="text-xs text-slate-500">Active Minutes</div>
              <div className="text-2xl font-extrabold text-slate-900 dark:text-white mt-1">{totalMinutes} min</div>
            </div>
            <div className="rounded-2xl border border-slate-200 dark:border-slate-700 p-4 bg-slate-50/70 dark:bg-slate-800/40">
              <div className="text-xs text-slate-500 flex items-center gap-1">
                <User className="w-3.5 h-3.5 text-indigo-500" />
                Eye Filter
              </div>
              <div className="flex gap-1 mt-2">
                {(['ALL', 'OD', 'OS', 'OU'] as const).map((e) => (
                  <button
                    key={e}
                    onClick={() => setEyeFilter(e)}
                    className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                      eyeFilter === e
                        ? 'bg-emerald-600 text-white'
                        : 'bg-slate-200 dark:bg-slate-700 text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    {e}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Trend Charts */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <MiniLineChart
              title="Visual Acuity Trend"
              subtitle="LogMAR (0.0 = 20/20)"
              points={acuityPoints}
              lowerIsBetter
            />
            <MiniLineChart
              title="Contrast Sensitivity"
              subtitle="Pelli-Robson logCS"
              points={contrastPoints}
            />
            <MiniLineChart
              title="Gabor Threshold"
              subtitle="Minimum % contrast"
              points={gaborPoints}
              lowerIsBetter
              unit="%"
            />
          </div>

          {/* Recent History Table */}
          <div className="space-y-2">
            <div className="text-xs font-bold uppercase tracking-wider text-slate-500">Recent Sessions</div>
            {profileSessions.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-slate-300 dark:border-slate-700 p-8 text-center text-sm text-slate-400">
                No sessions saved for this profile &amp; eye filter yet.
              </div>
            ) : (
              <div className="overflow-x-auto rounded-2xl border border-slate-200 dark:border-slate-700">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 dark:bg-slate-800 text-slate-500">
                    <tr>
                      <th className="py-2.5 px-3 font-semibold">Date</th>
                      <th className="py-2.5 px-3 font-semibold">Mode</th>
                      <th className="py-2.5 px-3 font-semibold">Eye</th>
                      <th className="py-2.5 px-3 font-semibold">Result</th>
                      <th className="py-2.5 px-3 font-semibold">Acc.</th>
                      <th className="py-2.5 px-3 font-semibold">Dist.</th>
                      <th className="py-2.5 px-3 font-semibold">Notes</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {profileSessions.slice(0, 40).map((s) => (
                      <tr key={s.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                        <td className="py-2 px-3 whitespace-nowrap text-slate-500">
                          {new Date(s.timestamp).toLocaleDateString()} {new Date(s.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                        </td>
                        <td className="py-2 px-3 font-semibold text-slate-800 dark:text-slate-100">
                          {getModeMeta(s.mode)?.shortTitle ?? s.mode}
                        </td>
                        <td className="py-2 px-3">
                          <span className="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 font-mono font-bold text-[10px]">
                            {s.eye}
                          </span>
                        </td>
                        <td className="py-2 px-3 font-mono font-bold text-emerald-700 dark:text-emerald-400">
                          {s.primaryMetricDisplay}
                        </td>
                        <td className="py-2 px-3 font-mono text-slate-600 dark:text-slate-300">
                          {s.accuracyPct !== undefined ? `${s.accuracyPct}%` : '—'}
                        </td>
                        <td className="py-2 px-3 font-mono text-slate-500">{s.distanceMeters.toFixed(1)}m</td>
                        <td className="py-2 px-3 text-slate-500 max-w-[160px] truncate" title={s.notes || ''}>
                          {s.notes || '—'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {/* Export / Import */}
          <div className="flex flex-wrap items-center justify-between gap-3 pt-4 border-t border-slate-200 dark:border-slate-800">
            <div className="flex flex-wrap items-center gap-2">
              <button
                onClick={() => downloadFile(exportAllDataJSON(), `optipair-backup-${new Date().toISOString().slice(0, 10)}.json`, 'application/json')}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold hover:bg-slate-50 dark:hover:bg-slate-800"
              >
                <Download className="w-3.5 h-3.5" />
                Export JSON
              </button>
              <button
                onClick={() => downloadFile(exportSessionsCSV(sessions, profiles), `optipair-sessions-${new Date().toISOString().slice(0, 10)}.csv`, 'text/csv')}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold hover:bg-slate-50 dark:hover:bg-slate-800"
              >
                <Download className="w-3.5 h-3.5" />
                Export CSV
              </button>
              <button
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold hover:bg-slate-50 dark:hover:bg-slate-800"
              >
                <Upload className="w-3.5 h-3.5" />
                Import JSON
              </button>
              <input ref={fileInputRef} type="file" accept=".json,application/json" onChange={handleImportFile} className="hidden" />
            </div>

            {confirmClear ? (
              <div className="inline-flex items-center gap-2">
                <span className="text-xs text-rose-600 font-semibold">Delete all local data?</span>
                <button
                  onClick={() => {
                    clearAllData();
                    setConfirmClear(false);
                    onClearAll();
                  }}
                  className="px-3 py-1.5 rounded-xl bg-rose-600 text-white text-xs font-bold"
                >
                  Confirm Delete
                </button>
                <button
                  onClick={() => setConfirmClear(false)}
                  className="px-2.5 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs"
                >
                  Cancel
                </button>
              </div>
            ) : (
              <button
                onClick={() => setConfirmClear(true)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/30"
              >
                <Trash2 className="w-3.5 h-3.5" />
                Clear Data
              </button>
            )}
          </div>

          {importMsg && (
            <div className="text-xs text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-xl px-3 py-2">
              {importMsg}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
