import React from 'react';
import { AlertTriangle, RotateCcw } from 'lucide-react';

interface State {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<{ children: React.ReactNode }, State> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): State {
    return {
      hasError: true,
      message: error?.message || 'An unexpected rendering error occurred.',
    };
  }

  componentDidCatch(error: Error): void {
    console.error('OptiPair runtime error:', error);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-dvh bg-white dark:bg-neutral-950 text-black dark:text-white flex items-center justify-center p-6 optical-grid-bg">
          <div className="max-w-md w-full bg-white dark:bg-neutral-950 border border-black dark:border-white corner-ticks p-8 space-y-5 text-center">
            <div className="w-12 h-12 border border-black dark:border-white flex items-center justify-center mx-auto">
              <AlertTriangle className="w-5 h-5" />
            </div>
            <div className="space-y-1">
              <div className="text-[10px] font-mono uppercase tracking-[0.25em] text-neutral-500">ERR // RUNTIME</div>
              <h1 className="text-xl font-black uppercase tracking-tight">System Halted</h1>
            </div>
            <p className="text-xs font-mono text-neutral-600 dark:text-neutral-400 break-words border-y border-neutral-300 dark:border-neutral-800 py-3">
              {this.state.message}
            </p>
            <div className="flex flex-col sm:flex-row gap-2">
              <button
                onClick={() => window.location.reload()}
                className="flex-1 inline-flex items-center justify-center gap-2 py-3 px-4 bg-black dark:bg-white text-white dark:text-black text-xs font-mono font-bold uppercase tracking-widest hover:opacity-80 transition"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                Reload
              </button>
              <button
                onClick={() => {
                  try {
                    localStorage.removeItem('optipair_settings_v1');
                    localStorage.removeItem('optipair_calibration_v1');
                  } catch {
                    // ignore
                  }
                  window.location.href = window.location.pathname;
                }}
                className="py-3 px-4 border border-black dark:border-white text-xs font-mono uppercase tracking-widest hover:bg-black hover:text-white dark:hover:bg-white dark:hover:text-black transition"
              >
                Reset
              </button>
            </div>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
