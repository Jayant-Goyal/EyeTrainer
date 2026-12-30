export interface StaircaseState {
  downStreak: number;
  lastDirection: 'harder' | 'easier' | null;
  reversals: number[];
  trials: number;
  correct: number;
  complete: boolean;
}

export interface StaircaseOptions {
  /** Number of consecutive correct answers required to step harder (2 = 70.7% threshold) */
  downCount?: number;
  /** Number of reversals to auto-complete the staircase */
  targetReversals?: number;
  /** Number of trailing reversals averaged to compute threshold */
  averageLast?: number;
}

export function createStaircaseState(): StaircaseState {
  return {
    downStreak: 0,
    lastDirection: null,
    reversals: [],
    trials: 0,
    correct: 0,
    complete: false,
  };
}

/**
 * Pure 2-down / 1-up (Levitt) adaptive staircase step.
 * - Moves harder after `downCount` consecutive correct answers.
 * - Moves easier after 1 wrong answer.
 * - Records a reversal whenever step direction changes.
 */
export function advanceStaircase(
  state: StaircaseState,
  currentLevel: number,
  isCorrect: boolean,
  stepHarder: (level: number) => number,
  stepEasier: (level: number) => number,
  opts: StaircaseOptions = {}
): { state: StaircaseState; nextLevel: number; reversed: boolean; direction: 'harder' | 'easier' | 'stay' } {
  const downCount = opts.downCount ?? 2;
  const targetReversals = opts.targetReversals ?? 6;

  let downStreak = state.downStreak;
  let lastDirection = state.lastDirection;
  const reversals = [...state.reversals];
  const trials = state.trials + 1;
  const correct = state.correct + (isCorrect ? 1 : 0);
  let nextLevel = currentLevel;
  let direction: 'harder' | 'easier' | 'stay' = 'stay';
  let reversed = false;

  if (isCorrect) {
    downStreak++;
    if (downStreak >= downCount) {
      downStreak = 0;
      direction = 'harder';
      nextLevel = stepHarder(currentLevel);
    }
  } else {
    downStreak = 0;
    direction = 'easier';
    nextLevel = stepEasier(currentLevel);
  }

  if (direction !== 'stay') {
    if (lastDirection !== null && direction !== lastDirection) {
      reversals.push(currentLevel);
      reversed = true;
    }
    lastDirection = direction;
  }

  const complete = reversals.length >= targetReversals;
  return {
    state: {
      downStreak,
      lastDirection,
      reversals,
      trials,
      correct,
      complete,
    },
    nextLevel,
    reversed,
    direction,
  };
}

export function getStaircaseThreshold(
  state: StaircaseState,
  averageLast = 4
): { threshold: number; spread: number; count: number } | null {
  if (state.reversals.length === 0) return null;
  const slice = state.reversals.slice(-averageLast);
  const mean = slice.reduce((a, b) => a + b, 0) / slice.length;
  const variance = slice.reduce((a, b) => a + (b - mean) * (b - mean), 0) / slice.length;
  return {
    threshold: mean,
    spread: Math.sqrt(variance),
    count: slice.length,
  };
}
