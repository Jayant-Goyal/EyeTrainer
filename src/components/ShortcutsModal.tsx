import React, { useEffect } from 'react';
import { Gamepad2, Keyboard, X } from 'lucide-react';

interface Props {
  onClose: () => void;
}

export const ShortcutsModal: React.FC<Props> = ({ onClose }) => {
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
      aria-label="Keyboard shortcuts and gamepad guide"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-lg bg-white dark:bg-neutral-950 border border-black dark:border-white corner-ticks font-mono">
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-black dark:border-white">
          <div className="text-sm font-black uppercase tracking-wider flex items-center gap-2">
            <Keyboard className="w-4 h-4" />
            Controls // Keys &amp; Gamepad
          </div>
          <button onClick={onClose} className="p-1.5 hover:border-black border border-transparent" aria-label="Close">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4 text-xs">
          <div className="space-y-2">
            <div className="text-[10px] font-bold uppercase tracking-[0.25em] text-neutral-500">Keyboard (Display)</div>
            <div className="divide-y divide-neutral-300 dark:divide-neutral-800 border border-black dark:border-white">
              {[
                ['↑ / ↓ / ← / →', 'Direction answer (E, C, Saccades, Peripheral, Vernier)'],
                ['Space', 'Next stimulus / Switch Focus (Near-Far)'],
                ['+ / −', 'Step size larger / smaller'],
                ['?', 'Toggle this shortcuts legend'],
                ['Esc', 'Close active modal or target overlay'],
              ].map(([k, desc]) => (
                <div key={k} className="flex items-center justify-between gap-3 px-3 py-2">
                  <kbd className="px-2 py-0.5 bg-black text-white dark:bg-white dark:text-black font-bold text-[10px] shrink-0">
                    {k}
                  </kbd>
                  <span className="text-right text-[11px] text-neutral-600 dark:text-neutral-400">{desc}</span>
                </div>
              ))}
            </div>
          </div>

          <div className="space-y-2">
            <div className="text-[10px] font-bold uppercase tracking-[0.25em] text-neutral-500 flex items-center gap-1.5">
              <Gamepad2 className="w-3.5 h-3.5" />
              Gamepad / Bluetooth Controller
            </div>
            <div className="divide-y divide-neutral-300 dark:divide-neutral-800 border border-black dark:border-white text-[11px]">
              {[
                ['D-Pad (↑ ↓ ← →)', 'Directional answer (or Left/Right on Vernier)'],
                ['A / Cross (Btn 0)', 'Next / Switch Focus'],
                ['B / Circle (Btn 1)', 'Cannot see / Skip'],
                ['LB / RB (Btn 4/5)', 'Smaller − / Larger +'],
                ['Start (Btn 9)', 'Save session'],
              ].map(([k, desc]) => (
                <div key={k} className="flex items-center justify-between gap-3 px-3 py-2">
                  <span className="font-bold">{k}</span>
                  <span className="text-right text-neutral-600 dark:text-neutral-400">{desc}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
