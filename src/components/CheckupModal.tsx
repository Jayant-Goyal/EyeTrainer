import React, { useEffect } from 'react';
import { ClipboardCheck, Play, X } from 'lucide-react';
import type { EyeSide, ModeId } from '../types';

export interface CheckupStep {
  id: string;
  mode: ModeId | 'distance-target';
  eye: EyeSide;
  label: string;
  instruction: string;
}

export const QUICK_CHECKUP_STEPS: CheckupStep[] = [
  { id: 'q-acu-od', mode: 'acuity', eye: 'OD', label: 'Acuity · Right Eye (OD)', instruction: 'Cover LEFT eye. Answer until staircase completes (6 reversals) or tap Save.' },
  { id: 'q-acu-os', mode: 'acuity', eye: 'OS', label: 'Acuity · Left Eye (OS)', instruction: 'Cover RIGHT eye. Answer until staircase completes (6 reversals) or tap Save.' },
  { id: 'q-con-ou', mode: 'contrast', eye: 'OU', label: 'Contrast · Both Eyes (OU)', instruction: 'Keep both eyes open. Read fading optotypes until complete or tap Save.' },
  { id: 'q-ast-ou', mode: 'astigmatism', eye: 'OU', label: 'Astigmatism · Both Eyes', instruction: 'Check clock dial lines for darkness differences, then tap Save.' },
  { id: 'q-col-ou', mode: 'color-vision', eye: 'OU', label: 'Color Vision · Both Eyes', instruction: 'Work through all 15 plates and tap Save.' },
];

export const FULL_CHECKUP_STEPS: CheckupStep[] = [
  { id: 'f-dist', mode: 'distance-target', eye: 'OU', label: 'Viewing Distance Check', instruction: 'Measure distance with phone camera (DIST) or confirm 2.0–3.0 m, then tap Next Step.' },
  { id: 'f-acu-od', mode: 'acuity', eye: 'OD', label: 'Acuity · Right Eye (OD)', instruction: 'Cover LEFT eye. Complete adaptive staircase (6 reversals), then Save.' },
  { id: 'f-acu-os', mode: 'acuity', eye: 'OS', label: 'Acuity · Left Eye (OS)', instruction: 'Cover RIGHT eye. Complete adaptive staircase (6 reversals), then Save.' },
  { id: 'f-acu-ou', mode: 'acuity', eye: 'OU', label: 'Acuity · Both Eyes (OU)', instruction: 'Both eyes open. Complete adaptive staircase, then Save.' },
  { id: 'f-con-od', mode: 'contrast', eye: 'OD', label: 'Contrast · Right Eye (OD)', instruction: 'Cover LEFT eye. Complete contrast staircase, then Save.' },
  { id: 'f-con-os', mode: 'contrast', eye: 'OS', label: 'Contrast · Left Eye (OS)', instruction: 'Cover RIGHT eye. Complete contrast staircase, then Save.' },
  { id: 'f-ast-od', mode: 'astigmatism', eye: 'OD', label: 'Astigmatism · Right Eye (OD)', instruction: 'Cover LEFT eye. Mark darker meridian (if any), then Save.' },
  { id: 'f-ast-os', mode: 'astigmatism', eye: 'OS', label: 'Astigmatism · Left Eye (OS)', instruction: 'Cover RIGHT eye. Mark darker meridian (if any), then Save.' },
  { id: 'f-col-ou', mode: 'color-vision', eye: 'OU', label: 'Color Vision · Both Eyes', instruction: 'View straight-on with filters off. Complete plates, then Save.' },
  { id: 'f-ams-od', mode: 'amsler', eye: 'OD', label: 'Amsler Grid · Right Eye (OD)', instruction: 'Cover LEFT eye at ~35 cm. Mark any wavy/blank cells, then Save.' },
  { id: 'f-ams-os', mode: 'amsler', eye: 'OS', label: 'Amsler Grid · Left Eye (OS)', instruction: 'Cover RIGHT eye at ~35 cm. Mark any wavy/blank cells, then Save.' },
];

interface Props {
  onStartPreset: (steps: CheckupStep[], name: string) => void;
  onClose: () => void;
}

export const CheckupModal: React.FC<Props> = ({ onStartPreset, onClose }) => {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Guided Checkup"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-2xl bg-white dark:bg-neutral-950 border border-black dark:border-white corner-ticks font-mono">
        <div className="flex items-center justify-between px-6 py-4 border-b border-black dark:border-white">
          <div>
            <div className="text-[10px] uppercase tracking-[0.25em] text-neutral-500">PROTOCOL // AUTO-FLOW</div>
            <h2 className="text-lg font-black uppercase tracking-tight flex items-center gap-2">
              <ClipboardCheck className="w-4 h-4" />
              Guided Checkup Wizard
            </h2>
          </div>
          <button onClick={onClose} className="p-2 border border-transparent hover:border-black dark:hover:border-white" aria-label="Close">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="border border-black dark:border-white p-5 flex flex-col justify-between gap-4">
            <div className="space-y-2">
              <div className="flex items-center justify-between text-[10px] font-bold uppercase">
                <span className="px-2 py-0.5 border border-black dark:border-white">Preset 01</span>
                <span className="text-neutral-500">~3–4 MIN</span>
              </div>
              <h3 className="text-base font-black uppercase">Quick Screen</h3>
              <p className="text-[11px] text-neutral-600 dark:text-neutral-400">
                Fast baseline across both eyes, ending with a printable A4 B&amp;W summary report.
              </p>
              <ol className="text-[10px] space-y-1 pt-1 text-neutral-500 list-decimal pl-4">
                {QUICK_CHECKUP_STEPS.map((s) => (
                  <li key={s.id}>{s.label}</li>
                ))}
              </ol>
            </div>
            <button
              onClick={() => onStartPreset(QUICK_CHECKUP_STEPS, 'Quick Screen')}
              className="w-full py-3 bg-black text-white dark:bg-white dark:text-black text-xs font-bold uppercase tracking-widest inline-flex items-center justify-center gap-2"
            >
              <Play className="w-3.5 h-3.5" />
              Start Quick
            </button>
          </div>

          <div className="border-2 border-black dark:border-white p-5 flex flex-col justify-between gap-4">
            <div className="space-y-2">
              <div className="flex items-center justify-between text-[10px] font-bold uppercase">
                <span className="px-2 py-0.5 bg-black text-white dark:bg-white dark:text-black">Preset 02</span>
                <span className="text-neutral-500">~10 MIN</span>
              </div>
              <h3 className="text-base font-black uppercase">Full Checkup</h3>
              <p className="text-[11px] text-neutral-600 dark:text-neutral-400">
                Distance check + full OD/OS monocular screening (Acuity, Contrast, Astigmatism, Color, Amsler) + A4 report.
              </p>
              <ol className="text-[10px] space-y-0.5 pt-1 text-neutral-500 list-decimal pl-4 max-h-40 overflow-y-auto">
                {FULL_CHECKUP_STEPS.map((s) => (
                  <li key={s.id}>{s.label}</li>
                ))}
              </ol>
            </div>
            <button
              onClick={() => onStartPreset(FULL_CHECKUP_STEPS, 'Full Checkup')}
              className="w-full py-3 bg-black text-white dark:bg-white dark:text-black text-xs font-bold uppercase tracking-widest inline-flex items-center justify-center gap-2"
            >
              <Play className="w-3.5 h-3.5" />
              Start Full
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
