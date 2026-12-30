import React, { useEffect } from 'react';
import { Printer, X } from 'lucide-react';
import type { CalibrationData, SessionRecord, UserProfile } from '../types';
import { analyzeProfile, tierBadgeClass } from '../lib/scoreAnalysis';

interface Props {
  profile: UserProfile | undefined;
  sessions: SessionRecord[];
  calibration: CalibrationData;
  reportTitle?: string;
  onClose: () => void;
}

export const PrintableReport: React.FC<Props> = ({
  profile,
  sessions,
  calibration,
  reportTitle = 'Visual Screening Report',
  onClose,
}) => {
  const analysis = analyzeProfile(sessions);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  return (
    <div
      className="fixed inset-0 z-50 bg-black/80 overflow-y-auto p-3 sm:p-6 print:static print:bg-white print:p-0"
      role="dialog"
      aria-modal="true"
      aria-label="Printable optical report"
    >
      {/* Toolbar (hidden when printing) */}
      <div className="no-print max-w-[820px] mx-auto mb-3 flex items-center justify-between gap-2 bg-black text-white border border-white px-4 py-2.5 font-mono">
        <span className="text-xs font-bold uppercase tracking-wider">A4 Print / PDF Preview</span>
        <div className="flex gap-2">
          <button
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 px-4 py-1.5 bg-white text-black text-xs font-bold uppercase"
          >
            <Printer className="w-3.5 h-3.5" />
            Print / Save PDF
          </button>
          <button
            onClick={onClose}
            className="p-1.5 border border-neutral-600 hover:border-white"
            aria-label="Close report"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Crisp A4 Swiss Brutalist Report Sheet */}
      <div className="max-w-[820px] mx-auto bg-white text-black border-2 border-black p-8 sm:p-10 font-mono space-y-6 print:border-0 print:p-4">
        <header className="flex items-start justify-between border-b-2 border-black pb-4 gap-4">
          <div>
            <div className="text-[10px] uppercase tracking-[0.28em] text-neutral-500">
              OPTIPAIR // VOL.03 OPTICAL INSTRUMENT
            </div>
            <h1 className="text-2xl font-black uppercase tracking-tight mt-1">{reportTitle}</h1>
            <div className="text-xs mt-1">
              Subject: <strong>{profile?.name ?? 'Default'}</strong> · Generated:{' '}
              {new Date().toLocaleDateString()} {new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
            </div>
          </div>
          <div className="text-right text-[10px] uppercase space-y-0.5 shrink-0">
            <div>CAL: <strong>{calibration.method.toUpperCase()}</strong> ({calibration.pxPerMm.toFixed(2)} px/mm)</div>
            <div>DIST: <strong>{calibration.distanceMeters.toFixed(2)} M</strong></div>
            <div>GAMMA: <strong>{(calibration.gamma ?? 2.2).toFixed(2)}</strong></div>
            <div>SESSIONS: <strong>{sessions.length}</strong></div>
          </div>
        </header>

        {/* Overall Verdict */}
        <section className="border-2 border-black p-4 flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="text-[10px] uppercase tracking-[0.25em] text-neutral-500">Overall Screening Summary</div>
            <div className="text-lg font-black uppercase mt-0.5">{analysis.overallHeadline}</div>
            <p className="text-xs text-neutral-700 mt-0.5">{analysis.overallSummary}</p>
          </div>
          <span className={`px-3 py-1.5 text-xs font-black uppercase ${analysis.counts.flagged > 0 ? tierBadgeClass('flagged') : analysis.counts.below > 0 ? tierBadgeClass('below') : tierBadgeClass('exceptional')}`}>
            {analysis.overallBadge}
          </span>
        </section>

        {/* Inter-Eye Symmetry */}
        {analysis.asymmetry.length > 0 && (
          <section className="space-y-2">
            <h2 className="text-xs font-black uppercase tracking-[0.25em] border-b border-black pb-1">
              Inter-Eye Symmetry (OD vs OS)
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              {analysis.asymmetry.map((a) => (
                <div key={a.mode} className={`p-3 ${a.flagged ? 'border-2 border-dashed border-black' : 'border border-black'}`}>
                  <div className="flex justify-between font-bold uppercase">
                    <span>{a.title}</span>
                    <span>{a.flagged ? 'ASYMMETRY' : 'BALANCED'}</span>
                  </div>
                  <div className="mt-1">OD: {a.odDisplay} · OS: {a.osDisplay} · Δ {a.deltaText}</div>
                  <div className="text-[10px] text-neutral-600 mt-0.5">{a.message}</div>
                </div>
              ))}
            </div>
          </section>
        )}

        {/* Per-Mode Results Table */}
        <section className="space-y-2">
          <h2 className="text-xs font-black uppercase tracking-[0.25em] border-b border-black pb-1">
            Latest Results By Mode
          </h2>
          {analysis.modeAnalyses.length === 0 ? (
            <div className="text-xs text-neutral-500 py-4">No sessions recorded.</div>
          ) : (
            <table className="w-full text-left text-[11px] border border-black border-collapse">
              <thead className="bg-black text-white uppercase text-[10px]">
                <tr>
                  <th className="p-2 border border-black">Mode / Variant</th>
                  <th className="p-2 border border-black">Eye</th>
                  <th className="p-2 border border-black">Latest</th>
                  <th className="p-2 border border-black">Best</th>
                  <th className="p-2 border border-black">Rating</th>
                  <th className="p-2 border border-black">Dist</th>
                </tr>
              </thead>
              <tbody>
                {analysis.modeAnalyses.map((m) => (
                  <tr key={m.mode}>
                    <td className="p-2 border border-black">
                      <div className="font-bold">{m.title}</div>
                      {typeof m.latest.details?.variant === 'string' && (
                        <div className="text-[9px] text-neutral-600 uppercase">{m.latest.details.variant}</div>
                      )}
                    </td>
                    <td className="p-2 border border-black font-bold">{m.latest.eye}</td>
                    <td className="p-2 border border-black font-bold">{m.latest.primaryMetricDisplay}</td>
                    <td className="p-2 border border-black">{m.bestDisplay}</td>
                    <td className="p-2 border border-black font-bold">{m.evaluation.badge}</td>
                    <td className="p-2 border border-black">{m.latest.distanceMeters.toFixed(1)}M</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </section>

        {/* Recommendations */}
        {analysis.recommendations.length > 0 && (
          <section className="space-y-1.5 border border-black p-4 bg-neutral-50">
            <h2 className="text-[10px] font-black uppercase tracking-[0.25em]">Notes &amp; Next Steps</h2>
            <ul className="list-disc pl-4 text-[11px] space-y-1">
              {analysis.recommendations.map((r, i) => (
                <li key={i}>{r}</li>
              ))}
            </ul>
          </section>
        )}

        <footer className="text-[10px] text-neutral-600 border-t-2 border-black pt-3 leading-relaxed">
          <strong>MEDICAL DISCLAIMER:</strong> OptiPair is a self-directed educational vision screening and training tool — NOT a clinical diagnosis or prescription. Display luminance, ambient glare, calibration accuracy, and viewing distance affect results. Consult a licensed optometrist or ophthalmologist for persistent symptoms, flagged findings, or prescription needs.
        </footer>
      </div>
    </div>
  );
};
