import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  Download,
  Plus,
  Printer,
  Trash2,
  TrendingUp,
  Upload,
  X,
} from 'lucide-react';
import type { EyeSide, LensCondition, SessionRecord, UserProfile } from '../types';
import { getModeMeta } from '../lib/catalog';
import { analyzeProfile, evaluateSession, tierBadgeClass } from '../lib/scoreAnalysis';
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
  onOpenReport?: () => void;
  onClose: () => void;
}

// Distinct stroke styles so OD / OS / OU are unmistakably clear in pure black & white
const EYE_STYLES: Record<EyeSide, { dash?: string; shape: 'circle' | 'square' | 'diamond' }> = {
  OD: { dash: undefined, shape: 'circle' },
  OS: { dash: '6 3', shape: 'square' },
  OU: { dash: '2 3', shape: 'diamond' },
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
      <div className="border border-neutral-400 dark:border-neutral-700 p-4 optical-grid-bg">
        <div className="text-xs font-mono font-bold uppercase tracking-wider">{title}</div>
        <div className="text-[10px] font-mono text-neutral-500 mt-0.5">{subtitle}</div>
        <div className="h-24 flex items-center justify-center text-[10px] font-mono uppercase tracking-widest text-neutral-400">
          No Data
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

  const eyes: EyeSide[] = ['OD', 'OS', 'OU'];
  const latest = points[points.length - 1];

  return (
    <div className="border border-black dark:border-white p-4 bg-white dark:bg-neutral-950">
      <div className="flex items-start justify-between gap-2">
        <div>
          <div className="text-xs font-mono font-bold uppercase tracking-wider">{title}</div>
          <div className="text-[10px] font-mono text-neutral-500">{subtitle}</div>
        </div>
        <span className="text-[11px] font-mono font-bold bg-black text-white dark:bg-white dark:text-black px-1.5 py-0.5">
          {latest.eye}: {latest.value.toFixed(2)}{unit}
        </span>
      </div>
      <svg viewBox={`0 0 ${w} ${h}`} className="w-full h-28 mt-2 text-black dark:text-white">
        <line x1={padX} y1={padY} x2={w - padX} y2={padY} stroke="currentColor" strokeOpacity="0.16" />
        <line x1={padX} y1={h / 2} x2={w - padX} y2={h / 2} stroke="currentColor" strokeOpacity="0.16" strokeDasharray="3 3" />
        <line x1={padX} y1={h - padY} x2={w - padX} y2={h - padY} stroke="currentColor" strokeOpacity="0.16" />
        {eyes.map((eye) => {
          const series = points.map((p, idx) => ({ p, idx })).filter((item) => item.p.eye === eye);
          if (series.length < 2) return null;
          const pathD = series
            .map((s, k) => `${k === 0 ? 'M' : 'L'} ${toX(s.idx).toFixed(1)} ${toY(s.p.value).toFixed(1)}`)
            .join(' ');
          return (
            <path
              key={eye}
              d={pathD}
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeDasharray={EYE_STYLES[eye].dash}
            />
          );
        })}
        {points.map((p, i) => {
          const x = toX(i);
          const y = toY(p.value);
          if (p.eye === 'OS') {
            return (
              <rect
                key={`${p.label}-${i}`}
                x={x - 3.5}
                y={y - 3.5}
                width="7"
                height="7"
                fill="currentColor"
              >
                <title>{`${p.label} (${p.eye}): ${p.value.toFixed(2)}${unit}`}</title>
              </rect>
            );
          }
          if (p.eye === 'OU') {
            return (
              <polygon
                key={`${p.label}-${i}`}
                points={`${x},${y - 4.5} ${x + 4.5},${y} ${x},${y + 4.5} ${x - 4.5},${y}`}
                fill="currentColor"
              >
                <title>{`${p.label} (${p.eye}): ${p.value.toFixed(2)}${unit}`}</title>
              </polygon>
            );
          }
          return (
            <circle key={`${p.label}-${i}`} cx={x} cy={y} r="3.8" fill="currentColor">
              <title>{`${p.label} (${p.eye}): ${p.value.toFixed(2)}${unit}`}</title>
            </circle>
          );
        })}
      </svg>
      <div className="flex items-center justify-between text-[9px] font-mono uppercase tracking-wider text-neutral-500 mt-1">
        <span>{lowerIsBetter ? '↑ Lower = Better' : '↑ Higher = Better'}</span>
        <span>● OD · ■ OS · ◆ OU</span>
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
  onOpenReport,
  onClose,
}) => {
  const [eyeFilter, setEyeFilter] = useState<'ALL' | EyeSide>('ALL');
  const [lensFilter, setLensFilter] = useState<'ALL' | LensCondition>('ALL');
  const [variantFilter, setVariantFilter] = useState<string>('ALL');
  const [activeTab, setActiveTab] = useState<'analysis' | 'history'>('analysis');

  // Reset variant filter & clear confirmation when switching subject, eye, or lens filter
  useEffect(() => {
    setVariantFilter('ALL');
    setConfirmClear(false);
  }, [activeProfileId, eyeFilter, lensFilter]);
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

  const profileSessions = useMemo(
    () =>
      sessions.filter(
        (s) =>
          s.profileId === activeProfileId &&
          (eyeFilter === 'ALL' || s.eye === eyeFilter) &&
          (lensFilter === 'ALL' || (s.lens ?? 'uncorrected') === lensFilter)
      ),
    [sessions, activeProfileId, eyeFilter, lensFilter]
  );

  // 12-week (84-day) monochrome activity heatmap data for the active subject
  const heatmapDays = useMemo(() => {
    const counts = new Map<string, number>();
    for (const s of sessions) {
      if (s.profileId !== activeProfileId) continue;
      const d = new Date(s.timestamp);
      const k = `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
      counts.set(k, (counts.get(k) ?? 0) + 1);
    }
    const out: { key: string; label: string; count: number }[] = [];
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    for (let i = 83; i >= 0; i--) {
      const d = new Date(today.getTime() - i * 86400000);
      const k = `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
      out.push({ key: k, label: d.toLocaleDateString(), count: counts.get(k) ?? 0 });
    }
    return out;
  }, [sessions, activeProfileId]);

  // Full profile analysis ignores eyeFilter for OD/OS symmetry check when filter is ALL,
  // and scopes per-mode ratings cleanly to the active eye filter.
  const analysis = useMemo(() => analyzeProfile(profileSessions), [profileSessions]);

  const streak = useMemo(() => computeStreakDays(sessions, activeProfileId), [sessions, activeProfileId]);
  const totalMinutes = useMemo(
    () => Math.round(profileSessions.reduce((acc, s) => acc + (s.durationSec || 0), 0) / 60),
    [profileSessions]
  );

  const availableVariants = useMemo(() => {
    const set = new Set<string>();
    for (const s of profileSessions) {
      if (typeof s.details?.variant === 'string') set.add(s.details.variant);
    }
    return [...set].sort();
  }, [profileSessions]);

  const filteredSessions = useMemo(
    () =>
      variantFilter === 'ALL'
        ? profileSessions
        : profileSessions.filter((s) => s.details?.variant === variantFilter),
    [profileSessions, variantFilter]
  );

  const wpmBoard = useMemo(() => {
    const map = new Map<string, { combo: string; bestWpm: number; runs: number; lastAcc?: number }>();
    for (const s of profileSessions) {
      if (s.mode !== 'reading-speed') continue;
      const combo = typeof s.details?.variant === 'string' ? s.details.variant : 'Default';
      const cur = map.get(combo);
      if (!cur) {
        map.set(combo, { combo, bestWpm: s.primaryMetricValue, runs: 1, lastAcc: s.accuracyPct });
      } else {
        cur.runs += 1;
        if (s.primaryMetricValue > cur.bestWpm) {
          cur.bestWpm = s.primaryMetricValue;
          cur.lastAcc = s.accuracyPct;
        }
      }
    }
    return [...map.values()].sort((a, b) => b.bestWpm - a.bestWpm).slice(0, 6);
  }, [profileSessions]);

  const acuityPoints = useMemo(
    () =>
      filteredSessions
        .filter((s) => s.mode === 'acuity')
        .slice(0, 20)
        .reverse()
        .map((s) => ({ label: new Date(s.timestamp).toLocaleDateString(), value: s.primaryMetricValue, eye: s.eye })),
    [filteredSessions]
  );

  const contrastPoints = useMemo(
    () =>
      filteredSessions
        .filter((s) => s.mode === 'contrast')
        .slice(0, 20)
        .reverse()
        .map((s) => ({ label: new Date(s.timestamp).toLocaleDateString(), value: s.primaryMetricValue, eye: s.eye })),
    [filteredSessions]
  );

  const gaborPoints = useMemo(
    () =>
      filteredSessions
        .filter((s) => s.mode === 'gabor' && !s.details?.csfCurve)
        .slice(0, 20)
        .reverse()
        .map((s) => ({ label: new Date(s.timestamp).toLocaleDateString(), value: s.primaryMetricValue, eye: s.eye })),
    [filteredSessions]
  );

  const csfLatest = useMemo(() => {
    const rec = profileSessions.find((s) => s.mode === 'gabor' && typeof s.details?.csfCurve === 'string');
    if (!rec || typeof rec.details?.csfCurve !== 'string') return null;
    try {
      const pairs = rec.details.csfCurve
        .split(',')
        .map((chunk) => chunk.split(':').map(Number))
        .filter(([f, pct]) => Number.isFinite(f) && f > 0 && Number.isFinite(pct) && pct > 0)
        .map(([freq, pct]) => ({
          label: `${freq}cpd`,
          value: Number(Math.log10(100 / pct).toFixed(2)),
          eye: rec.eye,
        }));
      return pairs.length >= 2 ? pairs : null;
    } catch {
      return null;
    }
  }, [profileSessions]);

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
        setImportMsg(`IMPORTED ${res.sessions.length} SESSIONS.`);
      } else {
        setImportMsg(res.error || 'IMPORT FAILED.');
      }
      e.target.value = '';
    };
    reader.readAsText(file);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-3 sm:p-6"
      role="dialog"
      aria-modal="true"
      aria-label="Profiles, Progress and Data"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-4xl max-h-[92vh] overflow-y-auto bg-white dark:bg-neutral-950 border border-black dark:border-white corner-ticks">
        {/* Header */}
        <div className="sticky top-0 z-10 flex items-center justify-between px-6 py-4 bg-white dark:bg-neutral-950 border-b border-black dark:border-white">
          <div>
            <div className="text-[10px] font-mono uppercase tracking-[0.25em] text-neutral-500">LOG // LOCAL-ARCHIVE</div>
            <h2 className="text-lg font-black uppercase tracking-tight flex items-center gap-2">
              <TrendingUp className="w-4 h-4" />
              Profiles, Telemetry &amp; Export
            </h2>
          </div>
          <div className="flex items-center gap-1.5">
            {onOpenReport && (
              <button
                onClick={onOpenReport}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-black text-white dark:bg-white dark:text-black text-[10px] font-mono font-bold uppercase"
              >
                <Printer className="w-3.5 h-3.5" />
                A4 Report
              </button>
            )}
            <button
              onClick={onClose}
              className="p-2 border border-transparent hover:border-black dark:hover:border-white transition"
              aria-label="Close analytics"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        <div className="p-6 space-y-6">
          {/* Profile bar */}
          <div className="space-y-3">
            <div className="text-[10px] font-mono font-bold uppercase tracking-[0.25em] text-neutral-500">Subjects</div>
            <div className="flex flex-wrap items-center gap-2">
              {profiles.map((p) => (
                <div
                  key={p.id}
                  className={`inline-flex items-center gap-2 pl-2 pr-2.5 py-1.5 border text-xs font-mono font-bold transition ${
                    p.id === activeProfileId
                      ? 'bg-black text-white border-black dark:bg-white dark:text-black dark:border-white'
                      : 'border-neutral-400 dark:border-neutral-700'
                  }`}
                >
                  <button onClick={() => onSelectProfile(p.id)} className="inline-flex items-center gap-1.5">
                    <span className="text-[10px] opacity-60">[{p.name.slice(0, 1).toUpperCase()}]</span>
                    {p.name}
                  </button>
                  {profiles.length > 1 && (
                    <button
                      onClick={() => onDeleteProfile(p.id)}
                      className="opacity-60 hover:opacity-100 ml-0.5"
                      title="Delete profile & its sessions"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              ))}
              <div className="inline-flex items-center gap-1">
                <input
                  value={newName}
                  maxLength={60}
                  onChange={(e) => setNewName(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && handleCreateProfile()}
                  placeholder="NEW SUBJECT"
                  className="px-3 py-1.5 border border-black dark:border-white bg-transparent text-xs font-mono uppercase focus:outline-none w-36"
                />
                <button
                  onClick={handleCreateProfile}
                  className="inline-flex items-center gap-1 px-3 py-1.5 bg-black text-white dark:bg-white dark:text-black text-xs font-mono font-bold uppercase"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Add
                </button>
              </div>
            </div>
          </div>

          {/* KPI Strip */}
          <div className="grid grid-cols-2 sm:grid-cols-4 border-t border-l border-black dark:border-white">
            <div className="p-4 border-r border-b border-black dark:border-white">
              <div className="text-[10px] font-mono uppercase tracking-widest text-neutral-500">Streak</div>
              <div className="text-3xl font-black font-mono mt-1">{String(streak).padStart(2, '0')}D</div>
            </div>
            <div className="p-4 border-r border-b border-black dark:border-white">
              <div className="text-[10px] font-mono uppercase tracking-widest text-neutral-500">Records</div>
              <div className="text-3xl font-black font-mono mt-1">{String(profileSessions.length).padStart(2, '0')}</div>
            </div>
            <div className="p-4 border-r border-b border-black dark:border-white">
              <div className="text-[10px] font-mono uppercase tracking-widest text-neutral-500">Active</div>
              <div className="text-3xl font-black font-mono mt-1">{String(totalMinutes).padStart(2, '0')}M</div>
            </div>
            <div className="p-4 border-r border-b border-black dark:border-white">
              <div className="text-[10px] font-mono uppercase tracking-widest text-neutral-500">Eye / Lens</div>
              <div className="flex flex-wrap gap-1 mt-1.5">
                {(['ALL', 'OD', 'OS', 'OU'] as const).map((e) => (
                  <button
                    key={e}
                    onClick={() => setEyeFilter(e)}
                    className={`px-1.5 py-0.5 border text-[9px] font-mono font-bold ${
                      eyeFilter === e
                        ? 'bg-black text-white border-black dark:bg-white dark:text-black dark:border-white'
                        : 'border-neutral-400 dark:border-neutral-700'
                    }`}
                  >
                    {e}
                  </button>
                ))}
              </div>
              <div className="flex flex-wrap gap-1 mt-1">
                {([['ALL', 'ALL'], ['uncorrected', 'RAW'], ['glasses', 'GLS'], ['contacts', 'CNT']] as const).map(([v, lbl]) => (
                  <button
                    key={v}
                    onClick={() => setLensFilter(v)}
                    className={`px-1.5 py-0.5 border text-[9px] font-mono font-bold ${
                      lensFilter === v
                        ? 'bg-black text-white border-black dark:bg-white dark:text-black dark:border-white'
                        : 'border-neutral-400 dark:border-neutral-700'
                    }`}
                  >
                    {lbl}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Tab Switch: Analysis vs Charts & History */}
          <div className="grid grid-cols-2 border border-black dark:border-white divide-x divide-black dark:divide-white" role="tablist">
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'analysis'}
              onClick={() => setActiveTab('analysis')}
              className={`py-2.5 px-4 text-xs font-mono font-bold uppercase tracking-widest inline-flex items-center justify-center gap-2 transition ${
                activeTab === 'analysis'
                  ? 'bg-black text-white dark:bg-white dark:text-black'
                  : 'hover:bg-neutral-100 dark:hover:bg-neutral-900'
              }`}
            >
              <Activity className="w-3.5 h-3.5" />
              01 // Score Analysis
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'history'}
              onClick={() => setActiveTab('history')}
              className={`py-2.5 px-4 text-xs font-mono font-bold uppercase tracking-widest inline-flex items-center justify-center gap-2 transition ${
                activeTab === 'history'
                  ? 'bg-black text-white dark:bg-white dark:text-black'
                  : 'hover:bg-neutral-100 dark:hover:bg-neutral-900'
              }`}
            >
              <TrendingUp className="w-3.5 h-3.5" />
              02 // Charts &amp; Log
            </button>
          </div>

          {activeTab === 'analysis' && (
            <div className="space-y-5">
              {/* Overall Verdict Banner */}
              <div className="border-2 border-black dark:border-white p-5 bg-white dark:bg-neutral-950 space-y-3">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="space-y-1">
                    <div className="text-[10px] font-mono uppercase tracking-[0.25em] text-neutral-500">
                      VERDICT // {eyeFilter === 'ALL' ? 'ALL EYES' : eyeFilter}
                    </div>
                    <h3 className="text-xl font-black uppercase tracking-tight">{analysis.overallHeadline}</h3>
                    <p className="text-xs font-mono text-neutral-600 dark:text-neutral-400 max-w-2xl">
                      {analysis.overallSummary}
                    </p>
                  </div>
                  <span
                    className={`px-3 py-1.5 text-xs font-mono font-black uppercase tracking-wider shrink-0 ${
                      analysis.counts.flagged > 0
                        ? tierBadgeClass('flagged')
                        : analysis.counts.below > 0
                          ? tierBadgeClass('below')
                          : analysis.totalScored > 0 && analysis.counts.good + analysis.counts.exceptional >= Math.ceil(analysis.totalScored * 0.6)
                            ? tierBadgeClass('exceptional')
                            : tierBadgeClass('typical')
                    }`}
                  >
                    {analysis.overallBadge}
                  </span>
                </div>

                {analysis.totalScored > 0 && (
                  <div className="flex flex-wrap gap-2 pt-2 border-t border-neutral-300 dark:border-neutral-800 text-[10px] font-mono uppercase">
                    <span className="px-2 py-0.5 bg-black text-white dark:bg-white dark:text-black font-bold">
                      EXC: {analysis.counts.exceptional}
                    </span>
                    <span className="px-2 py-0.5 bg-neutral-800 text-white dark:bg-neutral-200 dark:text-black font-bold">
                      STRONG: {analysis.counts.good}
                    </span>
                    <span className="px-2 py-0.5 border border-black dark:border-white">
                      FAIR: {analysis.counts.typical}
                    </span>
                    <span className="px-2 py-0.5 border border-dashed border-black dark:border-white">
                      BELOW: {analysis.counts.below}
                    </span>
                    <span className="px-2 py-0.5 border-2 border-dashed border-black dark:border-white font-black">
                      REVIEW: {analysis.counts.flagged}
                    </span>
                  </div>
                )}
              </div>

              {/* Inter-Eye Symmetry (OD vs OS) */}
              {eyeFilter === 'ALL' && analysis.asymmetry.length > 0 && (
                <div className="space-y-2">
                  <div className="text-[10px] font-mono font-bold uppercase tracking-[0.25em] text-neutral-500">
                    Inter-Eye Symmetry (OD vs OS)
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {analysis.asymmetry.map((note) => (
                      <div
                        key={note.mode}
                        className={`p-3.5 text-xs font-mono space-y-1 ${
                          note.flagged
                            ? 'border-2 border-dashed border-black dark:border-white bg-neutral-100 dark:bg-neutral-900'
                            : 'border border-black dark:border-white'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-bold uppercase">{note.title}</span>
                          <span className={`px-1.5 py-0.5 text-[10px] font-bold uppercase ${note.flagged ? tierBadgeClass('flagged') : tierBadgeClass('good')}`}>
                            {note.flagged ? 'ASYMMETRY' : 'BALANCED'}
                          </span>
                        </div>
                        <div className="text-[11px]">
                          OD: <strong>{note.odDisplay}</strong> · OS: <strong>{note.osDisplay}</strong> · Δ {note.deltaText}
                        </div>
                        <div className="text-[10px] text-neutral-600 dark:text-neutral-400">{note.message}</div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Per-Mode Scorecard */}
              {analysis.modeAnalyses.length > 0 && (
                <div className="space-y-2">
                  <div className="text-[10px] font-mono font-bold uppercase tracking-[0.25em] text-neutral-500">
                    Per-Mode Breakdown
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    {analysis.modeAnalyses.map((m) => (
                      <div
                        key={m.mode}
                        className="border border-black dark:border-white p-4 bg-white dark:bg-neutral-950 flex flex-col justify-between gap-3"
                      >
                        <div className="space-y-1.5">
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0">
                              <div className="text-xs font-mono font-black uppercase tracking-tight">
                                {m.title}
                              </div>
                              {typeof m.latest.details?.variant === 'string' && (
                                <div className="text-[10px] font-mono uppercase text-neutral-600 dark:text-neutral-300">
                                  Latest: {m.latest.details.variant}
                                </div>
                              )}
                              <div className="text-[10px] font-mono text-neutral-500">
                                {m.evaluation.referenceRange} · {m.count} run{m.count === 1 ? '' : 's'}
                              </div>
                            </div>
                            <span className={`px-2 py-0.5 text-[10px] font-mono font-bold uppercase shrink-0 ${tierBadgeClass(m.evaluation.tier)}`}>
                              {m.evaluation.badge}
                            </span>
                          </div>

                          <div className="text-sm font-mono font-bold">
                            {m.evaluation.headline}
                          </div>
                          <p className="text-[11px] font-mono text-neutral-600 dark:text-neutral-400 leading-relaxed">
                            {m.evaluation.summary}
                          </p>
                          {m.evaluation.caveat && (
                            <p className="text-[10px] font-mono border-l-2 border-black dark:border-white pl-2 text-neutral-600 dark:text-neutral-400">
                              NOTE: {m.evaluation.caveat}
                            </p>
                          )}
                        </div>

                        <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-neutral-300 dark:border-neutral-800 text-[10px] font-mono uppercase">
                          <span>
                            BEST: <strong>{m.bestDisplay}</strong> · EYE: <strong>{m.latest.eye}</strong>
                          </span>
                          <span className="font-bold">
                            {m.trend === 'improving'
                              ? `↑ IMPROVING${m.deltaLabel ? ` (${m.deltaLabel})` : ''}`
                              : m.trend === 'declining'
                                ? `↓ DECLINING${m.deltaLabel ? ` (${m.deltaLabel})` : ''}`
                                : m.trend === 'steady'
                                  ? '→ STEADY'
                                  : '• BASELINE'}
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* 12-Week Monochrome Consistency Heatmap */}
              <div className="border border-black dark:border-white p-4 space-y-2">
                <div className="flex items-center justify-between text-[10px] font-mono uppercase tracking-[0.2em]">
                  <span className="font-bold">12-Week Activity Heatmap</span>
                  <span className="text-neutral-500">0 → 5+ / DAY</span>
                </div>
                <div className="grid grid-cols-12 sm:grid-cols-[repeat(28,minmax(0,1fr))] gap-1">
                  {heatmapDays.map((day) => {
                    const shade =
                      day.count === 0
                        ? 'bg-neutral-100 dark:bg-neutral-900 border border-neutral-300 dark:border-neutral-800'
                        : day.count === 1
                          ? 'bg-neutral-300 dark:bg-neutral-700'
                          : day.count === 2
                            ? 'bg-neutral-500 dark:bg-neutral-500'
                            : day.count <= 4
                              ? 'bg-neutral-800 dark:bg-neutral-300'
                              : 'bg-black dark:bg-white';
                    return (
                      <div
                        key={day.key}
                        title={`${day.label}: ${day.count} session${day.count === 1 ? '' : 's'}`}
                        className={`aspect-square w-full ${shade}`}
                      />
                    );
                  })}
                </div>
              </div>

              {/* Personal Best PR Wall */}
              {analysis.modeAnalyses.length > 0 && (
                <div className="space-y-2">
                  <div className="text-[10px] font-mono font-bold uppercase tracking-[0.25em] text-neutral-500">
                    Personal Best Wall ({lensFilter === 'ALL' ? 'ALL LENSES' : lensFilter.toUpperCase()})
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-4 border-t border-l border-black dark:border-white">
                    {analysis.modeAnalyses
                      .filter((m) => m.evaluation.tier !== 'info')
                      .slice(0, 8)
                      .map((m) => (
                        <div key={`pr-${m.mode}`} className="p-3 border-r border-b border-black dark:border-white bg-white dark:bg-neutral-950 font-mono">
                          <div className="text-[9px] uppercase text-neutral-500 truncate">{m.title}</div>
                          <div className="text-xs font-black mt-0.5 truncate">{m.bestDisplay}</div>
                        </div>
                      ))}
                  </div>
                </div>
              )}

              {/* Reading Speed WPM Leaderboard */}
              {wpmBoard.length > 0 && (
                <div className="border border-black dark:border-white p-4 space-y-2 font-mono">
                  <div className="text-[10px] font-bold uppercase tracking-[0.25em] text-neutral-500">
                    Reading Speed Leaderboard (Font + Color)
                  </div>
                  <div className="divide-y divide-neutral-300 dark:divide-neutral-800 text-xs">
                    {wpmBoard.map((row, idx) => (
                      <div key={row.combo} className="flex items-center justify-between gap-2 py-1.5">
                        <span className="truncate">
                          <strong>#{idx + 1}</strong> {row.combo} <span className="text-neutral-500 text-[10px]">({row.runs}×)</span>
                        </span>
                        <span className="font-black shrink-0">
                          {Math.round(row.bestWpm)} WPM{row.lastAcc !== undefined ? ` · ${row.lastAcc}%` : ''}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Actionable Takeaways */}
              {analysis.recommendations.length > 0 && (
                <div className="border border-black dark:border-white p-4 bg-neutral-100 dark:bg-neutral-900 space-y-2">
                  <div className="text-[10px] font-mono font-bold uppercase tracking-[0.25em]">
                    Recommended Next Steps
                  </div>
                  <ul className="space-y-1.5 text-xs font-mono list-disc pl-4">
                    {analysis.recommendations.map((rec, i) => (
                      <li key={i}>{rec}</li>
                    ))}
                  </ul>
                </div>
              )}

              <div className="text-[10px] font-mono text-neutral-500 border-t border-dashed border-neutral-400 dark:border-neutral-700 pt-3">
                DISCLAIMER: Reference ranges reflect typical healthy adult norms on standardized clinical instruments. Screen brightness, glare, calibration, distance, and pixel pitch affect results. OptiPair is an educational screening/training tool — not a medical diagnosis.
              </div>
            </div>
          )}

          {activeTab === 'history' && (
            <>
              {availableVariants.length > 0 && (
                <div className="flex flex-wrap items-center gap-1.5 text-[10px] font-mono">
                  <span className="text-neutral-500 uppercase tracking-wider mr-1">Variant:</span>
                  <button
                    onClick={() => setVariantFilter('ALL')}
                    className={`px-2 py-0.5 border font-bold uppercase ${variantFilter === 'ALL' ? 'bg-black text-white border-black dark:bg-white dark:text-black dark:border-white' : 'border-neutral-400 dark:border-neutral-700'}`}
                  >
                    All
                  </button>
                  {availableVariants.map((v) => (
                    <button
                      key={v}
                      onClick={() => setVariantFilter(v)}
                      className={`px-2 py-0.5 border font-bold uppercase ${variantFilter === v ? 'bg-black text-white border-black dark:bg-white dark:text-black dark:border-white' : 'border-neutral-400 dark:border-neutral-700'}`}
                    >
                      {v}
                    </button>
                  ))}
                </div>
              )}

              {/* Trend Charts */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <MiniLineChart title="Acuity" subtitle="LogMAR (0.0 = 20/20)" points={acuityPoints} lowerIsBetter />
                <MiniLineChart title="Contrast" subtitle="Pelli-Robson logCS" points={contrastPoints} />
                <MiniLineChart title="Gabor" subtitle="Threshold % contrast" points={gaborPoints} lowerIsBetter unit="%" />
              </div>

              {csfLatest && (
                <MiniLineChart
                  title="CSF Curve (Latest 5-Freq Sweep)"
                  subtitle="logCS across 1.5 → 3 → 6 → 12 → 18 cpd"
                  points={csfLatest}
                />
              )}

              {/* History Ledger */}
              <div className="space-y-2">
                <div className="text-[10px] font-mono font-bold uppercase tracking-[0.25em] text-neutral-500">Session Ledger</div>
                {filteredSessions.length === 0 ? (
                  <div className="border border-dashed border-neutral-500 p-8 text-center text-xs font-mono uppercase tracking-widest text-neutral-500">
                    Empty Ledger
                  </div>
                ) : (
                  <div className="overflow-x-auto border border-black dark:border-white">
                    <table className="w-full text-left text-xs font-mono">
                      <thead className="bg-black text-white dark:bg-white dark:text-black uppercase text-[10px] tracking-wider">
                        <tr>
                          <th className="py-2.5 px-3">Date</th>
                          <th className="py-2.5 px-3">Mode</th>
                          <th className="py-2.5 px-3">Eye</th>
                          <th className="py-2.5 px-3">Result</th>
                          <th className="py-2.5 px-3">Rating</th>
                          <th className="py-2.5 px-3">Acc</th>
                          <th className="py-2.5 px-3">Dist</th>
                          <th className="py-2.5 px-3">Notes</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-neutral-300 dark:divide-neutral-800">
                        {filteredSessions.slice(0, 40).map((s) => {
                          const ev = evaluateSession(s);
                          return (
                            <tr key={s.id} className="hover:bg-neutral-100 dark:hover:bg-neutral-900">
                              <td className="py-2 px-3 whitespace-nowrap text-neutral-500">
                                {new Date(s.timestamp).toLocaleDateString()} {new Date(s.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                              </td>
                              <td className="py-2 px-3 font-bold">
                                <div>{getModeMeta(s.mode)?.shortTitle ?? s.mode}</div>
                                {typeof s.details?.variant === 'string' && (
                                  <div className="text-[9px] font-normal uppercase text-neutral-500">
                                    {s.details.variant}
                                  </div>
                                )}
                              </td>
                              <td className="py-2 px-3">
                                <div>[{s.eye}]</div>
                                {(s.lens || s.panelType || (s.conditionTags && s.conditionTags.length > 0)) && (
                                  <div className="text-[9px] text-neutral-500 uppercase">
                                    {s.lens === 'glasses' ? 'GLS' : s.lens === 'contacts' ? 'CNT' : 'RAW'}
                                    {s.panelType && s.panelType !== 'auto' ? ` · ${s.panelType}` : ''}
                                    {s.conditionTags?.length ? ` · ${s.conditionTags.join(',')}` : ''}
                                  </div>
                                )}
                              </td>
                              <td className="py-2 px-3 font-bold">{s.primaryMetricDisplay}</td>
                              <td className="py-2 px-3 whitespace-nowrap">
                                <span
                                  className={`px-1.5 py-0.5 text-[9px] font-bold uppercase ${tierBadgeClass(ev.tier)}`}
                                  title={ev.summary}
                                >
                                  {ev.badge}
                                </span>
                              </td>
                              <td className="py-2 px-3">{s.accuracyPct !== undefined ? `${s.accuracyPct}%` : '—'}</td>
                              <td className="py-2 px-3 text-neutral-500">{s.distanceMeters.toFixed(1)}M</td>
                              <td className="py-2 px-3 text-neutral-500 max-w-[160px] truncate" title={s.notes || ev.caveat || ''}>
                                {s.notes || ev.caveat || '—'}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </>
          )}

          {/* Export / Import */}
          <div className="flex flex-wrap items-center justify-between gap-3 pt-4 border-t border-black dark:border-white">
            <div className="flex flex-wrap items-center gap-2">
              <button
                onClick={() => downloadFile(exportAllDataJSON(), `optipair-backup-${new Date().toISOString().slice(0, 10)}.json`, 'application/json')}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 border border-black dark:border-white text-[11px] font-mono font-bold uppercase hover:bg-black hover:text-white dark:hover:bg-white dark:hover:text-black transition"
              >
                <Download className="w-3.5 h-3.5" />
                JSON
              </button>
              <button
                onClick={() => downloadFile(exportSessionsCSV(sessions, profiles), `optipair-sessions-${new Date().toISOString().slice(0, 10)}.csv`, 'text/csv')}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 border border-black dark:border-white text-[11px] font-mono font-bold uppercase hover:bg-black hover:text-white dark:hover:bg-white dark:hover:text-black transition"
              >
                <Download className="w-3.5 h-3.5" />
                CSV
              </button>
              <button
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 border border-black dark:border-white text-[11px] font-mono font-bold uppercase hover:bg-black hover:text-white dark:hover:bg-white dark:hover:text-black transition"
              >
                <Upload className="w-3.5 h-3.5" />
                Import
              </button>
              <input ref={fileInputRef} type="file" accept=".json,application/json" onChange={handleImportFile} className="hidden" />
            </div>

            {confirmClear ? (
              <div className="inline-flex items-center gap-2">
                <span className="text-[11px] font-mono font-bold uppercase">Purge All?</span>
                <button
                  onClick={() => {
                    clearAllData();
                    setConfirmClear(false);
                    onClearAll();
                  }}
                  className="px-3 py-1.5 bg-black text-white dark:bg-white dark:text-black text-[11px] font-mono font-bold uppercase"
                >
                  Confirm
                </button>
                <button
                  onClick={() => setConfirmClear(false)}
                  className="px-2.5 py-1.5 border border-neutral-400 text-[11px] font-mono uppercase"
                >
                  Cancel
                </button>
              </div>
            ) : (
              <button
                onClick={() => setConfirmClear(true)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 border border-neutral-400 dark:border-neutral-700 text-[11px] font-mono uppercase hover:border-black dark:hover:border-white transition"
              >
                <Trash2 className="w-3.5 h-3.5" />
                Purge Data
              </button>
            )}
          </div>

          {importMsg && (
            <div className="text-xs font-mono border border-black dark:border-white px-3 py-2 bg-neutral-100 dark:bg-neutral-900">
              {importMsg}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
