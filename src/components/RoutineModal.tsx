import React, { useEffect } from 'react';
import { Dumbbell, Play, X } from 'lucide-react';
import type { CheckupStep } from './CheckupModal';

export const EYE_RESET_ROUTINE: CheckupStep[] = [
  { id: 'r-brk', mode: 'break-coach', eye: 'OU', label: 'Blink & Relax · 2 min', instruction: 'Follow the blink cadence or Figure-8 mobility, then tap Save & Next.' },
  { id: 'r-sac', mode: 'saccades', eye: 'OU', label: 'Smooth Pursuit · Tracking', instruction: 'Trace target smoothly without moving your head, then Save & Next.' },
  { id: 'r-acc', mode: 'accommodative', eye: 'OU', label: 'Near-Far Rock · 10 reps', instruction: 'Alternate focus between Display and Remote, then Save to finish.' },
];

export const SHARP_FOCUS_ROUTINE: CheckupStep[] = [
  { id: 's-acc', mode: 'accommodative', eye: 'OU', label: 'Near-Far Focus Rock', instruction: 'Rapid focus transitions between screen and phone.' },
  { id: 's-crd', mode: 'crowding', eye: 'OU', label: 'Crowding & Visual Span', instruction: 'Pick out center letters tightly flanked by neighbors.' },
  { id: 's-per', mode: 'peripheral', eye: 'OU', label: 'Peripheral Awareness', instruction: 'Keep gaze on center + while answering outer flashes.' },
  { id: 's-ver', mode: 'vernier', eye: 'OU', label: 'Vernier Hyperacuity', instruction: 'Detect ultra-fine sub-pixel bar misalignment.' },
];

export const CONTRAST_SPEED_ROUTINE: CheckupStep[] = [
  { id: 'c-gab', mode: 'gabor', eye: 'OU', label: 'Gabor Contrast Training', instruction: 'Complete 6 reversals or save threshold, then Next.' },
  { id: 'c-rdk', mode: 'motion-rdk', eye: 'OU', label: 'Motion Coherence (RDK)', instruction: 'Detect coherent dot flow direction down to low %.' },
  { id: 'c-fls', mode: 'flash-memory', eye: 'OU', label: 'Tachistoscope Flash Drill', instruction: 'Recall rapid flashed digits, words, or Stroop ink.' },
];

interface Props {
  resumeLastLevel: boolean;
  onToggleResume: () => void;
  onStartRoutine: (steps: CheckupStep[], name: string) => void;
  onClose: () => void;
}

export const RoutineModal: React.FC<Props> = ({
  resumeLastLevel,
  onToggleResume,
  onStartRoutine,
  onClose,
}) => {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const routines = [
    { name: 'Eye Reset', time: '5 MIN', tag: 'Fatigue Relief', desc: 'Gentle blink recovery, smooth pursuit tracking, and relaxed focus switching.', steps: EYE_RESET_ROUTINE },
    { name: 'Sharp Focus', time: '10 MIN', tag: 'Acuity & Span', desc: 'Ciliary focus rock, visual crowding resistance, outer-field flashes, and hyperacuity.', steps: SHARP_FOCUS_ROUTINE },
    { name: 'Contrast & Speed', time: '8 MIN', tag: 'Neural Processing', desc: 'Low-contrast Gabor gratings, coherent motion RDK, and rapid flash recognition.', steps: CONTRAST_SPEED_ROUTINE },
  ];

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Daily Training Routines"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-3xl bg-white dark:bg-neutral-950 border border-black dark:border-white corner-ticks font-mono">
        <div className="flex items-center justify-between px-6 py-4 border-b border-black dark:border-white">
          <div>
            <div className="text-[10px] uppercase tracking-[0.25em] text-neutral-500">TRAIN // DAILY-PLANS</div>
            <h2 className="text-lg font-black uppercase tracking-tight flex items-center gap-2">
              <Dumbbell className="w-4 h-4" />
              Guided Training Routines
            </h2>
          </div>
          <button onClick={onClose} className="p-2 border border-transparent hover:border-black dark:hover:border-white" aria-label="Close">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 space-y-4">
          <label className="flex items-center justify-between gap-3 border border-black dark:border-white px-4 py-3 text-xs cursor-pointer bg-neutral-100 dark:bg-neutral-900">
            <div>
              <div className="font-bold uppercase">Resume Last Difficulty Level</div>
              <div className="text-[10px] text-neutral-500">
                When ON, training drills remember where you left off per profile &amp; eye.
              </div>
            </div>
            <input type="checkbox" checked={resumeLastLevel} onChange={onToggleResume} />
          </label>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            {routines.map((rt, i) => (
              <div key={rt.name} className="border border-black dark:border-white p-4 flex flex-col justify-between gap-4">
                <div className="space-y-2">
                  <div className="flex items-center justify-between text-[10px] font-bold uppercase">
                    <span className="px-1.5 py-0.5 bg-black text-white dark:bg-white dark:text-black">0{i + 1}</span>
                    <span className="text-neutral-500">{rt.time}</span>
                  </div>
                  <div className="text-sm font-black uppercase">{rt.name}</div>
                  <div className="text-[9px] uppercase tracking-widest text-neutral-500">{rt.tag}</div>
                  <p className="text-[10px] text-neutral-600 dark:text-neutral-400 leading-snug">{rt.desc}</p>
                  <ol className="text-[10px] space-y-0.5 list-decimal pl-4 text-neutral-500">
                    {rt.steps.map((s) => (
                      <li key={s.id}>{s.label}</li>
                    ))}
                  </ol>
                </div>
                <button
                  onClick={() => onStartRoutine(rt.steps, rt.name)}
                  className="w-full py-2.5 bg-black text-white dark:bg-white dark:text-black text-[11px] font-bold uppercase tracking-widest inline-flex items-center justify-center gap-1.5"
                >
                  <Play className="w-3.5 h-3.5" />
                  Start
                </button>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};
