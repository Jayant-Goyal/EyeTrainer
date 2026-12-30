import type { EyeSide, ModeId, SessionRecord } from '../types';
import { getModeMeta } from './catalog';
import { logMARToSnellen20 } from './calibration';

export type RatingTier = 'exceptional' | 'good' | 'typical' | 'below' | 'flagged' | 'info';
export type TrendDir = 'improving' | 'steady' | 'declining' | 'na';

export interface SessionEvaluation {
  tier: RatingTier;
  badge: string;
  headline: string;
  summary: string;
  referenceRange: string;
  caveat?: string;
}

export interface ModeAnalysis {
  mode: ModeId;
  title: string;
  category: 'test' | 'train';
  count: number;
  latest: SessionRecord;
  evaluation: SessionEvaluation;
  bestDisplay: string;
  trend: TrendDir;
  deltaLabel?: string;
}

export interface EyeAsymmetryNote {
  mode: ModeId;
  title: string;
  odDisplay: string;
  osDisplay: string;
  deltaText: string;
  flagged: boolean;
  message: string;
}

export interface ProfileAnalysis {
  totalScored: number;
  counts: Record<RatingTier, number>;
  overallBadge: string;
  overallHeadline: string;
  overallSummary: string;
  modeAnalyses: ModeAnalysis[];
  asymmetry: EyeAsymmetryNote[];
  recommendations: string[];
  caveats: string[];
}

export function tierBadgeClass(tier: RatingTier): string {
  switch (tier) {
    case 'exceptional':
      return 'bg-black text-white border border-black dark:bg-white dark:text-black dark:border-white';
    case 'good':
      return 'bg-neutral-800 text-white border border-neutral-800 dark:bg-neutral-200 dark:text-black dark:border-neutral-200';
    case 'typical':
      return 'bg-white text-black border border-black dark:bg-neutral-950 dark:text-white dark:border-white';
    case 'below':
      return 'bg-neutral-100 text-black border border-dashed border-black dark:bg-neutral-900 dark:text-white dark:border-white';
    case 'flagged':
      return 'bg-white text-black border-2 border-dashed border-black font-black dark:bg-neutral-950 dark:text-white dark:border-white';
    case 'info':
      return 'bg-transparent text-neutral-600 border border-neutral-400 dark:text-neutral-400 dark:border-neutral-700';
  }
}

export function evaluateSession(s: SessionRecord): SessionEvaluation {
  const v = s.primaryMetricValue;
  const trials = s.trials;
  const acc = s.accuracyPct;

  switch (s.mode) {
    case 'acuity': {
      const snellen = logMARToSnellen20(v);
      let tier: RatingTier;
      let badge: string;
      let headline: string;
      let summary: string;

      if (v <= -0.2) {
        tier = 'exceptional';
        badge = 'EXCEPTIONAL';
        headline = `${snellen} — Above-normal acuity`;
        summary = `Stronger than standard 20/20 (${v.toFixed(2)} LogMAR). Verify distance & calibration to confirm true physical size.`;
      } else if (v <= 0.05) {
        tier = 'good';
        badge = 'STRONG';
        headline = `${snellen} — Normal 20/20 range`;
        summary = `Meets the classic healthy adult visual acuity benchmark (~20/20 / 6/6).`;
      } else if (v <= 0.2) {
        tier = 'typical';
        badge = 'FAIR';
        headline = `${snellen} — Mildly below 20/20`;
        summary = `Slight blur (~1–2 lines below 20/20). Can result from fatigue, glare, screen calibration, or mild refractive error.`;
      } else if (v <= 0.4) {
        tier = 'below';
        badge = 'BELOW REF';
        headline = `${snellen} — Reduced acuity`;
        summary = `Several lines below 20/20. Check whether glasses/contacts were worn, then consider an optometrist check if consistent.`;
      } else {
        tier = 'flagged';
        badge = 'REVIEW';
        headline = `${snellen} — Significantly reduced`;
        summary = `Well below the 20/20 benchmark. Re-test in good lighting with proper calibration, and schedule an eye exam if it repeats.`;
      }

      const caveats: string[] = [];
      if (s.distanceMeters < 1.5) {
        caveats.push(`Logged at ${s.distanceMeters.toFixed(1)} m — fine optotypes hit screen pixel limits below ~1.5–2.0 m.`);
      }
      if (trials !== undefined && trials < 5) {
        caveats.push(`Only ${trials} trial(s) answered — run 8+ trials for a reliable threshold.`);
      }
      if (acc !== undefined && acc < 55 && trials !== undefined && trials >= 4) {
        caveats.push(`Accuracy was ${acc}% — a single lucky guess may overstate your true threshold.`);
      }
      return {
        tier,
        badge,
        headline,
        summary,
        referenceRange: 'Normal ref: ≤ 0.00 LogMAR (20/20)',
        caveat: caveats.length ? caveats.join(' ') : undefined,
      };
    }

    case 'contrast': {
      let tier: RatingTier;
      let badge: string;
      let headline: string;
      let summary: string;

      if (v >= 2.4) {
        tier = 'exceptional';
        badge = 'EXCEPTIONAL';
        headline = `${v.toFixed(2)} logCS — Ultra-low contrast`;
        summary = `Exceeds standard printed Pelli-Robson ceiling (2.25 logCS). Confirm true bit depth / dithering and zero glare.`;
      } else if (v >= 1.95) {
        tier = 'good';
        badge = 'STRONG';
        headline = `${v.toFixed(2)} logCS — Excellent sensitivity`;
        summary = `Top-end healthy adult Pelli-Robson sensitivity (resolving ≤ 1.1% Weber contrast).`;
      } else if (v >= 1.65) {
        tier = 'typical';
        badge = 'FAIR';
        headline = `${v.toFixed(2)} logCS — Normal adult range`;
        summary = `Solid everyday contrast detection (~1.2–2.2% Weber contrast).`;
      } else if (v >= 1.25) {
        tier = 'below';
        badge = 'BELOW REF';
        headline = `${v.toFixed(2)} logCS — Reduced contrast`;
        summary = `Below typical adult Pelli-Robson norms (1.65–2.00+). Screen reflections or low brightness often lower this score.`;
      } else {
        tier = 'flagged';
        badge = 'REVIEW';
        headline = `${v.toFixed(2)} logCS — Low contrast score`;
        summary = `Markedly below healthy reference. Disable Night Shift, view straight-on, and consider a clinical check if persistent.`;
      }

      const caveats: string[] = [];
      if (v >= 2.25) {
        caveats.push('Above 2.25 logCS relies heavily on Float16/dither accuracy and screen gamma.');
      }
      if (trials !== undefined && trials < 5) {
        caveats.push(`Only ${trials} trial(s) answered — aim for 8+ trials.`);
      }
      if (acc !== undefined && acc < 55 && trials !== undefined && trials >= 4) {
        caveats.push(`Accuracy was ${acc}% — best score may overstate your steady threshold.`);
      }
      return {
        tier,
        badge,
        headline,
        summary,
        referenceRange: 'Normal ref: 1.65–2.25 logCS',
        caveat: caveats.length ? caveats.join(' ') : undefined,
      };
    }

    case 'gabor': {
      let tier: RatingTier;
      let badge: string;
      let headline: string;
      let summary: string;

      if (v <= 1.0) {
        tier = 'exceptional';
        badge = 'EXCEPTIONAL';
        headline = `${v.toFixed(2)}% threshold — Elite detection`;
        summary = `Extremely fine orientation sensitivity. Results under 1.5% depend on dithering / Float16 precision.`;
      } else if (v <= 3.5) {
        tier = 'good';
        badge = 'STRONG';
        headline = `${v.toFixed(2)}% threshold — Sharp sensitivity`;
        summary = `Strong neural contrast discrimination on sinusoidal gratings.`;
      } else if (v <= 8.0) {
        tier = 'typical';
        badge = 'FAIR';
        headline = `${v.toFixed(2)}% threshold — Typical range`;
        summary = `Solid baseline; repeat training sessions often push thresholds lower over time.`;
      } else if (v <= 18.0) {
        tier = 'below';
        badge = 'BELOW REF';
        headline = `${v.toFixed(2)}% threshold — Room to improve`;
        summary = `Higher contrast needed than typical. Check viewing angle, ambient glare, and spatial frequency (cpd).`;
      } else {
        tier = 'flagged';
        badge = 'REVIEW';
        headline = `${v.toFixed(2)}% threshold — High contrast needed`;
        summary = `May reflect high spatial frequency, brief flash timing, glare, or reduced contrast sensitivity.`;
      }

      const caveats: string[] = [];
      if (v <= 1.5) caveats.push('Near 8-bit quantization floor; Float16/dither accuracy matters here.');
      if (trials !== undefined && trials < 5) caveats.push(`Only ${trials} trial(s) answered.`);
      return {
        tier,
        badge,
        headline,
        summary,
        referenceRange: 'Target ref: ≤ 3.5% contrast',
        caveat: caveats.length ? caveats.join(' ') : undefined,
      };
    }

    case 'color-vision': {
      const missedControl = (s.notes || '').includes('Ctrl:');
      const score = acc ?? 0;
      if (missedControl) {
        return {
          tier: 'flagged',
          badge: 'REVIEW',
          headline: 'Control plate missed',
          summary: 'Everyone normally sees the control plate (12). Check color filters, brightness, or re-test carefully.',
          referenceRange: 'Normal ref: 100% control, ≥ 85% overall',
          caveat: s.notes,
        };
      }
      if (score === 100) {
        return {
          tier: 'good',
          badge: 'STRONG',
          headline: 'All plates matched standard',
          summary: 'No red-green or blue-yellow screening misses recorded in this run.',
          referenceRange: 'Normal ref: ≥ 85% across 15 plates',
          caveat: trials !== undefined && trials < 10 ? `Only ${trials} plate(s) tested — run all 15 for full screening.` : undefined,
        };
      }
      if (score >= 85) {
        return {
          tier: 'typical',
          badge: 'FAIR',
          headline: `${score}% — Mostly matched`,
          summary: `1–2 misses can happen on subtle expert plates (10–15) or uncalibrated RGB displays.`,
          referenceRange: 'Normal ref: ≥ 85% across 15 plates',
          caveat: s.notes,
        };
      }
      if (score >= 65) {
        return {
          tier: 'below',
          badge: 'BELOW REF',
          headline: `${score}% — Several misses`,
          summary: `Check that Night Shift / True Tone / blue-light filters are off and re-test. Consider printed Ishihara screening.`,
          referenceRange: 'Normal ref: ≥ 85% across 15 plates',
          caveat: s.notes,
        };
      }
      return {
        tier: 'flagged',
        badge: 'REVIEW',
        headline: `${score}% — Multiple misses`,
        summary: `Consistent with possible color-vision deficiency. Follow up with standardized printed plates or an optometrist.`,
        referenceRange: 'Normal ref: ≥ 85% across 15 plates',
        caveat: s.notes,
      };
    }

    case 'astigmatism': {
      if (s.primaryMetricLabel === 'Duochrome') {
        const disp = s.primaryMetricDisplay.toUpperCase();
        if (disp.includes('NOT SELECTED')) {
          return {
            tier: 'info',
            badge: 'LOGGED',
            headline: 'No duochrome choice recorded',
            summary: 'Select Red, Green, or Equal before saving for an interpretation.',
            referenceRange: 'Balanced ref: Equal clarity',
          };
        }
        if (disp.includes('EQUAL')) {
          return {
            tier: 'good',
            badge: 'STRONG',
            headline: 'Balanced Red / Green clarity',
            summary: 'Both sides reported equally sharp — consistent with balanced focus at the tested distance.',
            referenceRange: 'Balanced ref: Equal clarity',
          };
        }
        if (disp.includes('RED')) {
          return {
            tier: 'typical',
            badge: 'FAIR',
            headline: 'Red background looked clearer',
            summary: 'Red clearer can hint at slight under-correction / myopia at this viewing distance (or uncalibrated red/green gamma).',
            referenceRange: 'Balanced ref: Equal clarity',
          };
        }
        return {
          tier: 'typical',
          badge: 'FAIR',
          headline: 'Green background looked clearer',
          summary: 'Green clearer can hint at slight over-correction / hyperopia at this viewing distance (or screen color bias).',
          referenceRange: 'Balanced ref: Equal clarity',
        };
      }
      if (s.primaryMetricLabel === 'Fan Axis') {
        return {
          tier: 'info',
          badge: 'AXIS LOG',
          headline: `5° Fan axis: ${Math.round(v)}°`,
          summary: 'Recorded preferred meridian on the 5°-resolution astigmatism fan dial. Compare OD vs OS clinically if persistent.',
          referenceRange: 'Balanced ref: All lines equal',
        };
      }
      // Clock dial
      if (v === 0) {
        return {
          tier: 'good',
          badge: 'STRONG',
          headline: 'All meridians appeared equal',
          summary: 'No dominant darker clock-hour axis reported during this check.',
          referenceRange: 'Balanced ref: All equal',
        };
      }
      const deg = (Math.round(v) % 6) * 30;
      return {
        tier: 'flagged',
        badge: 'REVIEW',
        headline: `Axis bias at ${Math.round(v)} o'clock (~${deg}°)`,
        summary: 'One clock meridian stood out darker/sharper, which can occur with uncorrected astigmatism. Worth verifying clinically.',
        referenceRange: 'Balanced ref: All equal',
      };
    }

    case 'near-reading': {
      let tier: RatingTier;
      let badge: string;
      let headline: string;
      let summary: string;

      if (v <= 0.0) {
        tier = 'exceptional';
        badge = 'EXCEPTIONAL';
        headline = `${s.primaryMetricDisplay} — Micro-print level`;
        summary = 'Reads J1 or finer comfortably (≤ 0.00 LogMAR near equivalent).';
      } else if (v <= 0.18) {
        tier = 'good';
        badge = 'STRONG';
        headline = `${s.primaryMetricDisplay} — Fine reading print`;
        summary = 'Typical healthy near acuity equivalent to fine prescription/newspaper labels.';
      } else if (v <= 0.3) {
        tier = 'typical';
        badge = 'FAIR';
        headline = `${s.primaryMetricDisplay} — Standard body print`;
        summary = 'Comfortable for normal books and screens; slightly larger than micro-print.';
      } else if (v <= 0.5) {
        tier = 'below';
        badge = 'BELOW REF';
        headline = `${s.primaryMetricDisplay} — Larger print needed`;
        summary = 'Mildly reduced near reading threshold — common with presbyopia, fatigue, or dim lighting.';
      } else {
        tier = 'flagged';
        badge = 'REVIEW';
        headline = `${s.primaryMetricDisplay} — Large print only`;
        summary = 'Significantly reduced near acuity. Consider a reading/near-prescription check.';
      }

      const caveat =
        s.distanceMeters < 0.35 || s.distanceMeters > 0.6
          ? `Calibrated for ~40 cm (0.4 m); logged at ${s.distanceMeters.toFixed(1)} m.`
          : undefined;
      return {
        tier,
        badge,
        headline,
        summary,
        referenceRange: 'Normal ref: J1–J2 (≤ 0.18 LogMAR)',
        caveat,
      };
    }

    case 'amsler': {
      if (v === 0) {
        return {
          tier: 'good',
          badge: 'STRONG',
          headline: 'No grid distortions marked',
          summary: 'Clean central field check with straight lines and no missing patches reported.',
          referenceRange: 'Normal ref: 0 marked cells',
        };
      }
      return {
        tier: 'flagged',
        badge: 'REVIEW',
        headline: `${Math.round(v)} cell${v === 1 ? '' : 's'} marked`,
        summary:
          v > 3
            ? 'Multiple wavy/missing cells marked. Please consult an optometrist or ophthalmologist promptly, especially if new.'
            : 'Small anomaly marked. Re-test each eye separately with reading glasses if worn, and seek care if repeatable.',
        referenceRange: 'Normal ref: 0 marked cells',
        caveat: s.notes,
      };
    }

    case 'accommodative': {
      if (v <= 0) {
        return {
          tier: 'info',
          badge: 'LOGGED',
          headline: s.primaryMetricDisplay,
          summary: 'Session recorded. Complete 2+ focus switches with the Next/CRISP trigger to track refocus speed.',
          referenceRange: 'Fast ref: ≤ 2.2s / switch',
        };
      }
      const sec = v / 1000;
      if (v <= 1200) {
        return {
          tier: 'exceptional',
          badge: 'EXCEPTIONAL',
          headline: `${sec.toFixed(2)}s / switch — Very fast flexibility`,
          summary: 'Rapid near-to-far refocus response across reps.',
          referenceRange: 'Strong ref: ≤ 2.2s / switch',
        };
      }
      if (v <= 2200) {
        return {
          tier: 'good',
          badge: 'STRONG',
          headline: `${sec.toFixed(2)}s / switch — Crisp refocus`,
          summary: 'Smooth, healthy accommodative rock pacing.',
          referenceRange: 'Strong ref: ≤ 2.2s / switch',
        };
      }
      if (v <= 3500) {
        return {
          tier: 'typical',
          badge: 'FAIR',
          headline: `${sec.toFixed(2)}s / switch — Moderate pace`,
          summary: 'Normal relaxed cadence; can build speed as eye muscles warm up.',
          referenceRange: 'Strong ref: ≤ 2.2s / switch',
        };
      }
      return {
        tier: 'below',
        badge: 'BELOW REF',
        headline: `${sec.toFixed(2)}s / switch — Slow refocus`,
        summary: 'Slow refocus can reflect eye fatigue, dry eyes, or uncorrected near/far focus demand.',
        referenceRange: 'Strong ref: ≤ 2.2s / switch',
      };
    }

    case 'saccades':
    case 'peripheral':
    case 'crowding':
    case 'flash-memory': {
      if (acc === undefined) {
        return {
          tier: 'info',
          badge: 'LOGGED',
          headline: `${s.durationSec}s practice logged`,
          summary: 'Completed untimed or pursuit session without scored trials.',
          referenceRange: 'Drill target: ≥ 75% accuracy',
        };
      }
      let tier: RatingTier;
      let badge: string;
      let summary: string;
      if (acc >= 90) {
        tier = 'exceptional';
        badge = 'EXCEPTIONAL';
        summary = 'High precision — try tightening exposure ms, spacing, or size for extra challenge.';
      } else if (acc >= 75) {
        tier = 'good';
        badge = 'STRONG';
        summary = 'Solid tracking/recognition performance at your current settings.';
      } else if (acc >= 60) {
        tier = 'typical';
        badge = 'FAIR';
        summary = 'Balanced challenge zone — good accuracy for progressive training.';
      } else if (acc >= 45) {
        tier = 'below';
        badge = 'BELOW REF';
        summary = 'Settings may be slightly aggressive right now (try longer exposure or wider spacing).';
      } else {
        tier = 'flagged';
        badge = 'REVIEW';
        summary = 'Low hit rate — slow the pace or increase target size before pushing difficulty higher.';
      }
      return {
        tier,
        badge,
        headline: `${acc}% accuracy (${trials ?? 0} trials)`,
        summary,
        referenceRange: 'Drill target: ≥ 75% accuracy',
        caveat: trials !== undefined && trials < 5 ? `Only ${trials} trial(s) logged — aim for 10+ for stable stats.` : undefined,
      };
    }

    case 'vernier': {
      const arcmin = v;
      let tier: RatingTier;
      let badge: string;
      let summary: string;
      if (arcmin <= 0.5) {
        tier = 'exceptional';
        badge = 'EXCEPTIONAL';
        summary = 'True neural hyperacuity — resolving sub-pixel offset beyond cone spacing.';
      } else if (arcmin <= 1.5) {
        tier = 'good';
        badge = 'STRONG';
        summary = 'Sharp Vernier alignment sensitivity at the tested distance.';
      } else if (arcmin <= 4.0) {
        tier = 'typical';
        badge = 'FAIR';
        summary = 'Solid baseline; repeat runs and crisp calibration refine lower offsets.';
      } else if (arcmin <= 8.0) {
        tier = 'below';
        badge = 'BELOW REF';
        summary = 'Larger offset needed than typical — check distance calibration and glare.';
      } else {
        tier = 'flagged';
        badge = 'REVIEW';
        summary = 'High alignment threshold; verify calibration or repeat in even lighting.';
      }
      return {
        tier,
        badge,
        headline: `${arcmin.toFixed(2)}′ (${Math.round(arcmin * 60)}″) offset`,
        summary,
        referenceRange: 'Target ref: ≤ 1.5′ arcmin',
        caveat: trials !== undefined && trials < 5 ? `Only ${trials} trial(s) logged.` : undefined,
      };
    }

    case 'perimetry': {
      const pct = acc ?? v;
      if (pct >= 94) {
        return {
          tier: 'good',
          badge: 'STRONG',
          headline: `${Math.round(pct)}% field points seen`,
          summary: 'Consistent peripheral detection across the tested grid (1–2 temporal misses can reflect your natural blind spot).',
          referenceRange: 'Screening ref: ≥ 88% seen',
          caveat: s.notes,
        };
      }
      if (pct >= 82) {
        return {
          tier: 'typical',
          badge: 'FAIR',
          headline: `${Math.round(pct)}% field points seen`,
          summary: 'Mostly normal with a few missed points — check strict center fixation and room glare, or re-test that eye.',
          referenceRange: 'Screening ref: ≥ 88% seen',
          caveat: s.notes,
        };
      }
      if (pct >= 68) {
        return {
          tier: 'below',
          badge: 'BELOW REF',
          headline: `${Math.round(pct)}% field points seen`,
          summary: 'Several missed spots outside the center. Verify viewing distance (~45 cm) and repeat with steady fixation.',
          referenceRange: 'Screening ref: ≥ 88% seen',
          caveat: s.notes,
        };
      }
      return {
        tier: 'flagged',
        badge: 'REVIEW',
        headline: `${Math.round(pct)}% field points seen`,
        summary: 'Many peripheral misses recorded. Repeat carefully, and consult an eye-care specialist for formal perimetry if repeatable.',
        referenceRange: 'Screening ref: ≥ 88% seen',
        caveat: s.notes,
      };
    }

    case 'motion-rdk': {
      let tier: RatingTier;
      let badge: string;
      let summary: string;
      if (v <= 15) {
        tier = 'exceptional';
        badge = 'EXCEPTIONAL';
        summary = 'High dorsal-stream motion coherence sensitivity.';
      } else if (v <= 30) {
        tier = 'good';
        badge = 'STRONG';
        summary = 'Sharp motion direction discrimination across noisy dots.';
      } else if (v <= 50) {
        tier = 'typical';
        badge = 'FAIR';
        summary = 'Typical baseline; steady training often improves coherence thresholds.';
      } else if (v <= 70) {
        tier = 'below';
        badge = 'BELOW REF';
        summary = 'Higher coherence needed — verify screen refresh smoothness and viewing distance.';
      } else {
        tier = 'flagged';
        badge = 'REVIEW';
        summary = 'High motion threshold; retry at a steadier pace or lower dot speed.';
      }
      return {
        tier,
        badge,
        headline: `${v.toFixed(1)}% coherence threshold`,
        summary,
        referenceRange: 'Target ref: ≤ 30% coherence',
        caveat: trials !== undefined && trials < 5 ? `Only ${trials} trial(s) logged.` : undefined,
      };
    }

    case 'chromatic': {
      let tier: RatingTier;
      let badge: string;
      let summary: string;
      if (v <= 0.04) {
        tier = 'exceptional';
        badge = 'EXCEPTIONAL';
        summary = 'Ultra-fine chromatic discrimination (very low OKLab ΔE).';
      } else if (v <= 0.09) {
        tier = 'good';
        badge = 'STRONG';
        summary = 'Strong text-on-color discrimination across the tested axis.';
      } else if (v <= 0.16) {
        tier = 'typical';
        badge = 'FAIR';
        summary = 'Comfortable color-contrast sensitivity; monitor calibration strongly affects subtle ΔE.';
      } else if (v <= 0.28) {
        tier = 'below';
        badge = 'BELOW REF';
        summary = 'Elevated chromatic ΔE needed — check Night Shift / True Tone and screen color gamut.';
      } else {
        tier = 'flagged';
        badge = 'REVIEW';
        summary = 'High chromatic threshold on this pair. Verify color filters and re-test straight-on.';
      }
      return {
        tier,
        badge,
        headline: `ΔE ${v.toFixed(3)} OKLab threshold`,
        summary,
        referenceRange: 'Target ref: ΔE ≤ 0.09 OKLab',
        caveat: trials !== undefined && trials < 5 ? `Only ${trials} trial(s) logged.` : undefined,
      };
    }

    case 'glare': {
      let tier: RatingTier;
      let badge: string;
      let summary: string;
      if (v >= 2.0) {
        tier = 'exceptional';
        badge = 'EXCEPTIONAL';
        summary = 'Outstanding glare resistance — minimal contrast loss next to bright halation.';
      } else if (v >= 1.65) {
        tier = 'good';
        badge = 'STRONG';
        summary = 'Solid contrast retention under simulated headlight/ring glare.';
      } else if (v >= 1.3) {
        tier = 'typical';
        badge = 'FAIR';
        summary = 'Moderate glare drop — common on bright screens or with light corneal/lens scatter.';
      } else if (v >= 0.95) {
        tier = 'below';
        badge = 'BELOW REF';
        summary = 'Noticeable disability glare sensitivity — clean glasses/screen and re-test in even ambient light.';
      } else {
        tier = 'flagged';
        badge = 'REVIEW';
        summary = 'Significant contrast loss under glare. Consider discussing night-driving glare with an optometrist.';
      }
      return {
        tier,
        badge,
        headline: `${v.toFixed(2)} logCS under glare`,
        summary,
        referenceRange: 'Ref under glare: ≥ 1.65 logCS',
        caveat: trials !== undefined && trials < 5 ? `Only ${trials} trial(s) logged.` : undefined,
      };
    }

    case 'reading-speed': {
      let tier: RatingTier;
      let badge: string;
      let summary: string;
      if (v >= 280) {
        tier = 'exceptional';
        badge = 'EXCEPTIONAL';
        summary = 'Very rapid fluent reading on this font + color combination.';
      } else if (v >= 200) {
        tier = 'good';
        badge = 'STRONG';
        summary = 'Strong adult reading speed benchmark.';
      } else if (v >= 140) {
        tier = 'typical';
        badge = 'FAIR';
        summary = 'Comfortable reading pace; compare fonts & colors in Analytics to find your fastest pair.';
      } else if (v >= 90) {
        tier = 'below';
        badge = 'BELOW REF';
        summary = 'Slower reading speed — try larger text, higher APCA contrast, or Atkinson/Lexend.';
      } else {
        tier = 'flagged';
        badge = 'REVIEW';
        summary = 'Very slow reading speed on this pairing — check contrast ratio and text size.';
      }
      return {
        tier,
        badge,
        headline: `${Math.round(v)} WPM`,
        summary,
        referenceRange: 'Fluent adult ref: 200–280 WPM',
        caveat: acc !== undefined && acc < 100 ? 'Comprehension answer missed — prioritize accuracy alongside speed.' : undefined,
      };
    }

    default:
      return {
        tier: 'info',
        badge: 'LOGGED',
        headline: s.primaryMetricDisplay,
        summary: `Completed in ${Math.max(1, Math.round(s.durationSec / 60))} min.`,
        referenceRange: 'Wellness / exploration log',
      };
  }
}

function lowerIsBetterForMode(mode: ModeId): boolean | null {
  switch (mode) {
    case 'acuity':
    case 'gabor':
    case 'near-reading':
    case 'accommodative':
    case 'amsler':
    case 'vernier':
    case 'motion-rdk':
    case 'chromatic':
      return true;
    case 'contrast':
    case 'glare':
    case 'reading-speed':
    case 'color-vision':
    case 'perimetry':
    case 'saccades':
    case 'peripheral':
    case 'crowding':
    case 'flash-memory':
      return false;
    default:
      return null;
  }
}

function minDeltaForTrend(mode: ModeId): number {
  switch (mode) {
    case 'acuity':
      return 0.05;
    case 'contrast':
      return 0.15;
    case 'gabor':
      return 0.5;
    case 'near-reading':
      return 0.08;
    case 'accommodative':
      return 250;
    case 'amsler':
      return 1;
    case 'vernier':
      return 0.25;
    case 'motion-rdk':
      return 4;
    case 'chromatic':
      return 0.02;
    case 'glare':
      return 0.15;
    case 'reading-speed':
      return 15;
    default:
      return 5;
  }
}

function formatDelta(mode: ModeId, diff: number): string {
  const sign = diff > 0 ? '+' : '';
  if (mode === 'acuity' || mode === 'contrast' || mode === 'near-reading') return `${sign}${diff.toFixed(2)}`;
  if (mode === 'gabor') return `${sign}${diff.toFixed(1)}%`;
  if (mode === 'accommodative') return `${sign}${(diff / 1000).toFixed(2)}s`;
  if (mode === 'amsler') return `${sign}${Math.round(diff)}`;
  if (mode === 'vernier') return `${sign}${diff.toFixed(2)}′`;
  if (mode === 'motion-rdk') return `${sign}${diff.toFixed(1)}%`;
  if (mode === 'chromatic') return `${sign}${diff.toFixed(3)} ΔE`;
  if (mode === 'glare') return `${sign}${diff.toFixed(2)} logCS`;
  if (mode === 'reading-speed') return `${sign}${Math.round(diff)} WPM`;
  return `${sign}${Math.round(diff)}%`;
}

export function analyzeProfile(sessions: SessionRecord[]): ProfileAnalysis {
  const counts: Record<RatingTier, number> = {
    exceptional: 0,
    good: 0,
    typical: 0,
    below: 0,
    flagged: 0,
    info: 0,
  };

  if (sessions.length === 0) {
    return {
      totalScored: 0,
      counts,
      overallBadge: 'NO DATA',
      overallHeadline: 'Run your first test to generate analysis',
      overallSummary: 'Complete and save any Vision Test or Eye Training session to get ratings, trends, and eye-symmetry checks.',
      modeAnalyses: [],
      asymmetry: [],
      recommendations: [],
      caveats: [],
    };
  }

  // Group sessions by mode (sessions arrive newest-first from storage)
  const byMode = new Map<ModeId, SessionRecord[]>();
  for (const s of sessions) {
    const arr = byMode.get(s.mode) ?? [];
    arr.push(s);
    byMode.set(s.mode, arr);
  }

  const modeAnalyses: ModeAnalysis[] = [];
  const caveats: string[] = [];
  const recommendations: string[] = [];

  for (const [mode, arr] of byMode.entries()) {
    const sorted = [...arr].sort((a, b) => b.timestamp - a.timestamp);
    const latest = sorted[0];
    const evaluation = evaluateSession(latest);
    counts[evaluation.tier]++;

    const meta = getModeMeta(mode);
    const lowerBetter = lowerIsBetterForMode(mode);

    let bestDisplay = latest.primaryMetricDisplay;
    if (lowerBetter !== null && sorted.length > 0) {
      const valid = mode === 'accommodative' ? sorted.filter((x) => x.primaryMetricValue > 0) : sorted;
      if (valid.length > 0) {
        const best = valid.reduce((acc, cur) =>
          lowerBetter
            ? cur.primaryMetricValue < acc.primaryMetricValue
              ? cur
              : acc
            : cur.primaryMetricValue > acc.primaryMetricValue
              ? cur
              : acc
        );
        bestDisplay = best.primaryMetricDisplay;
      }
    }

    let trend: TrendDir = 'na';
    let deltaLabel: string | undefined;
    if (lowerBetter !== null && sorted.length >= 2) {
      const prev = sorted[1];
      const validPair =
        mode !== 'accommodative' || (latest.primaryMetricValue > 0 && prev.primaryMetricValue > 0);
      if (validPair) {
        const diff = latest.primaryMetricValue - prev.primaryMetricValue;
        const eps = minDeltaForTrend(mode);
        if (Math.abs(diff) < eps) {
          trend = 'steady';
        } else {
          const better = lowerBetter ? diff < 0 : diff > 0;
          trend = better ? 'improving' : 'declining';
          deltaLabel = formatDelta(mode, diff);
        }
      }
    }

    if (evaluation.caveat) {
      caveats.push(`${meta?.shortTitle ?? mode}: ${evaluation.caveat}`);
    }

    modeAnalyses.push({
      mode,
      title: meta?.shortTitle ?? mode,
      category: meta?.category ?? 'test',
      count: sorted.length,
      latest,
      evaluation,
      bestDisplay,
      trend,
      deltaLabel,
    });
  }

  // Sort: flagged/below first so issues surface immediately, then tests before training
  const tierOrder: Record<RatingTier, number> = {
    flagged: 0,
    below: 1,
    typical: 2,
    good: 3,
    exceptional: 4,
    info: 5,
  };
  modeAnalyses.sort((a, b) => {
    const t = tierOrder[a.evaluation.tier] - tierOrder[b.evaluation.tier];
    if (t !== 0) return t;
    if (a.category !== b.category) return a.category === 'test' ? -1 : 1;
    return a.title.localeCompare(b.title);
  });

  // Inter-eye OD vs OS asymmetry check (important screening signal)
  const asymmetry: EyeAsymmetryNote[] = [];
  const latestFor = (mode: ModeId, eye: EyeSide) =>
    sessions
      .filter((s) => s.mode === mode && s.eye === eye)
      .sort((a, b) => b.timestamp - a.timestamp)[0];

  const acuityOD = latestFor('acuity', 'OD');
  const acuityOS = latestFor('acuity', 'OS');
  if (acuityOD && acuityOS) {
    const diff = Math.abs(acuityOD.primaryMetricValue - acuityOS.primaryMetricValue);
    const lensMismatch = (acuityOD.lens ?? 'uncorrected') !== (acuityOS.lens ?? 'uncorrected');
    const flagged = diff >= 0.2;
    asymmetry.push({
      mode: 'acuity',
      title: 'Acuity (OD vs OS)',
      odDisplay: `${acuityOD.primaryMetricDisplay}${acuityOD.lens ? ` [${acuityOD.lens}]` : ''}`,
      osDisplay: `${acuityOS.primaryMetricDisplay}${acuityOS.lens ? ` [${acuityOS.lens}]` : ''}`,
      deltaText: `${diff.toFixed(2)} LogMAR`,
      flagged,
      message: lensMismatch
        ? `Mixed lens conditions (${acuityOD.lens ?? 'uncorrected'} vs ${acuityOS.lens ?? 'uncorrected'}) — re-test both eyes identically before comparing.`
        : flagged
          ? 'Noticeable difference (~2+ lines) between right and left eyes — worth confirming with an optometrist.'
          : 'Right and left eye acuity look balanced.',
    });
    if (lensMismatch) {
      recommendations.push('OD and OS acuity were saved under different lens settings — re-test with matching lens condition for a valid comparison.');
    } else if (flagged) {
      recommendations.push(`Inter-eye acuity gap (${diff.toFixed(2)} LogMAR between OD and OS) — consider testing each eye again with proper lighting/glasses.`);
    }
  }

  const csOD = latestFor('contrast', 'OD');
  const csOS = latestFor('contrast', 'OS');
  if (csOD && csOS) {
    const diff = Math.abs(csOD.primaryMetricValue - csOS.primaryMetricValue);
    const lensMismatch = (csOD.lens ?? 'uncorrected') !== (csOS.lens ?? 'uncorrected');
    const flagged = diff >= 0.3;
    asymmetry.push({
      mode: 'contrast',
      title: 'Contrast (OD vs OS)',
      odDisplay: `${csOD.primaryMetricDisplay}${csOD.lens ? ` [${csOD.lens}]` : ''}`,
      osDisplay: `${csOS.primaryMetricDisplay}${csOS.lens ? ` [${csOS.lens}]` : ''}`,
      deltaText: `${diff.toFixed(2)} logCS`,
      flagged,
      message: lensMismatch
        ? `Mixed lens conditions (${csOD.lens ?? 'uncorrected'} vs ${csOS.lens ?? 'uncorrected'}) — compare under matching lenses.`
        : flagged
          ? 'Notable contrast gap between right and left eyes (≥ 0.30 logCS).'
          : 'Right and left eye contrast sensitivity look balanced.',
    });
    if (lensMismatch) {
      recommendations.push('OD and OS contrast runs used different lens settings — re-test identically.');
    } else if (flagged) {
      recommendations.push(`Inter-eye contrast gap (${diff.toFixed(2)} logCS) — re-test OD and OS independently straight-on.`);
    }
  }

  // Flag mixed OLED vs LCD panels across sessions so users don't misinterpret display hardware differences
  const explicitPanels = [...new Set(sessions.map((s) => s.panelType).filter((p): p is NonNullable<typeof p> => Boolean(p && p !== 'auto')))];
  if (explicitPanels.length >= 2) {
    caveats.push(`History mixes multiple panel types (${explicitPanels.map((p) => p.toUpperCase()).join(', ')}) — compare contrast, ΔE & glare scores strictly on the same screen.`);
  }

  // Actionable recommendations
  const flaggedModes = modeAnalyses.filter((m) => m.evaluation.tier === 'flagged');
  const belowModes = modeAnalyses.filter((m) => m.evaluation.tier === 'below');
  const shortDistAcuity = modeAnalyses.find((m) => m.mode === 'acuity' && m.latest.distanceMeters < 1.5);
  if (shortDistAcuity) {
    recommendations.push(`Recalibrate viewing distance to 2.0–3.0 m for Visual Acuity (latest was ${shortDistAcuity.latest.distanceMeters.toFixed(1)} m, which can trigger screen pixel limits).`);
  }
  if (flaggedModes.length > 0) {
    recommendations.push(`Review flagged result(s): ${flaggedModes.map((m) => m.title).join(', ')} — repeat once under even lighting, or discuss with an eye-care professional.`);
  }
  if (belowModes.length > 0) {
    recommendations.push(`Below-reference area(s): ${belowModes.map((m) => m.title).join(', ')} — check glare, viewing distance, and wear prescribed lenses if applicable.`);
  }
  if (!acuityOD || !acuityOS) {
    recommendations.push('Try saving separate OD (right) and OS (left) Visual Acuity runs to unlock inter-eye symmetry checking.');
  }

  const totalScored = counts.exceptional + counts.good + counts.typical + counts.below + counts.flagged;
  const strongCount = counts.exceptional + counts.good;

  let overallBadge = 'LOGGED';
  let overallHeadline = 'Sessions logged';
  let overallSummary = `Showing latest status across ${modeAnalyses.length} mode(s).`;

  if (totalScored > 0) {
    if (counts.flagged > 0) {
      overallBadge = `${counts.flagged} TO REVIEW`;
      overallHeadline = `${counts.flagged} flagged item${counts.flagged > 1 ? 's' : ''} worth checking`;
      overallSummary = `${strongCount} strong, ${counts.typical} fair, ${counts.below} below reference, and ${counts.flagged} flagged across ${totalScored} scored mode(s).`;
    } else if (counts.below > 0) {
      overallBadge = 'MIXED';
      overallHeadline = `Mostly solid, ${counts.below} area${counts.below > 1 ? 's' : ''} below reference`;
      overallSummary = `${strongCount} strong, ${counts.typical} fair, and ${counts.below} below typical adult benchmarks across ${totalScored} scored mode(s).`;
    } else if (strongCount >= Math.ceil(totalScored * 0.6)) {
      overallBadge = 'STRONG';
      overallHeadline = 'Strong overall screening baseline';
      overallSummary = `${strongCount} of ${totalScored} scored mode(s) meet or exceed healthy adult reference ranges, with zero flagged findings.`;
    } else {
      overallBadge = 'FAIR';
      overallHeadline = 'Solid baseline within typical range';
      overallSummary = `${strongCount} strong and ${counts.typical} fair across ${totalScored} scored mode(s), with zero flagged findings.`;
    }
  }

  return {
    totalScored,
    counts,
    overallBadge,
    overallHeadline,
    overallSummary,
    modeAnalyses,
    asymmetry,
    recommendations,
    caveats,
  };
}
