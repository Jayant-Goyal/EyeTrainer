import type { FontPresetId, ModeMeta, ScriptId } from '../types';

export const SLOAN_LETTERS = ['C', 'D', 'H', 'K', 'N', 'O', 'R', 'S', 'V', 'Z'] as const;
export const NUMERIC_OPTOTYPES = ['2', '3', '4', '5', '6', '7', '8', '9'] as const;

export const LOGMAR_STEPS = [
  1.0, 0.9, 0.8, 0.7, 0.6, 0.5, 0.4, 0.3, 0.2, 0.1, 0.0, -0.1, -0.2, -0.3, -0.4, -0.5,
] as const;

export const LOGCS_STEPS = [
  0.0, 0.15, 0.3, 0.45, 0.6, 0.75, 0.9, 1.05, 1.2, 1.35, 1.5, 1.65, 1.8, 1.95, 2.1, 2.25, 2.4, 2.55, 2.7, 2.85, 3.0,
] as const;

export interface FontPresetMeta {
  id: FontPresetId;
  label: string;
  cssFamily: string;
  className: string;
  note: string;
}

export const FONT_PRESETS: FontPresetMeta[] = [
  { id: 'optotype', label: 'Optotype Sans', cssFamily: "'Inter', 'Arial', sans-serif", className: 'font-optotype', note: 'Clean geometric Sloan-like sans' },
  { id: 'inter', label: 'Inter', cssFamily: "'Inter', system-ui, sans-serif", className: 'font-sans', note: 'Modern crisp UI sans-serif' },
  { id: 'atkinson', label: 'Atkinson Hyperlegible', cssFamily: "'Atkinson Hyperlegible', sans-serif", className: 'font-atkinson', note: 'Designed for low-vision distinction' },
  { id: 'lexend', label: 'Lexend (Reading)', cssFamily: "'Lexend', sans-serif", className: 'font-lexend', note: 'Reduces crowding & improves fluency' },
  { id: 'serif', label: 'Merriweather Serif', cssFamily: "'Merriweather', Georgia, serif", className: 'font-serif', note: 'Classic book/reading serif' },
  { id: 'mono', label: 'JetBrains Mono', cssFamily: "'JetBrains Mono', monospace", className: 'font-mono', note: 'Fixed-width code & digit clarity' },
  { id: 'devanagari', label: 'Devanagari (Hindi)', cssFamily: "'Noto Sans Devanagari', sans-serif", className: 'font-devanagari', note: 'हिन्दी / मराठी / संस्कृत' },
  { id: 'tamil', label: 'Tamil', cssFamily: "'Noto Sans Tamil', sans-serif", className: 'font-tamil', note: 'தமிழ்' },
  { id: 'arabic', label: 'Arabic (RTL)', cssFamily: "'Noto Sans Arabic', sans-serif", className: 'font-arabic', note: 'العربية' },
  { id: 'chinese', label: 'Chinese (SC)', cssFamily: "'Noto Sans SC', sans-serif", className: 'font-sc', note: '简体中文' },
];

export interface ScriptSample {
  id: ScriptId;
  label: string;
  defaultFont: FontPresetId;
  dir: 'ltr' | 'rtl';
  shortText: string;
  readingPassage: string;
}

export const SCRIPT_SAMPLES: Record<ScriptId, ScriptSample> = {
  latin: {
    id: 'latin',
    label: 'Latin (English)',
    defaultFont: 'inter',
    dir: 'ltr',
    shortText: 'The quick brown fox jumps over the lazy dog 1234567890',
    readingPassage:
      'Clear comfortable vision depends on good lighting, natural blinking, and balanced focus across near and far distances. Read this line steadily without squinting or leaning forward.',
  },
  devanagari: {
    id: 'devanagari',
    label: 'Devanagari (हिन्दी)',
    defaultFont: 'devanagari',
    dir: 'ltr',
    shortText: 'स्पष्ट दृष्टि के लिए नियमित विश्राम और उचित प्रकाश आवश्यक है १२३४५',
    readingPassage:
      'स्पष्ट और आरामदायक दृष्टि के लिए अच्छे प्रकाश में पढ़ें। हर बीस मिनट के बाद दूर की किसी वस्तु को बीस सेकंड तक देखें और धीरे-धीरे पलकें झपकाएँ।',
  },
  tamil: {
    id: 'tamil',
    label: 'Tamil (தமிழ்)',
    defaultFont: 'tamil',
    dir: 'ltr',
    shortText: 'தெளிவான பார்வைக்கு நல்ல வெளிச்சமும் ஓய்வும் அவசியம் 12345',
    readingPassage:
      'தெளிவான மற்றும் ஆரோக்கியமான பார்வைக்கு நல்ல வெளிச்சத்தில் படிக்கவும். இருபது நிமிடங்களுக்கு ஒருமுறை தூரத்தில் உள்ள பொருளை இருபது விநாடிகள் கவனிக்கவும்.',
  },
  arabic: {
    id: 'arabic',
    label: 'Arabic (العربية)',
    defaultFont: 'arabic',
    dir: 'rtl',
    shortText: 'الرؤية الواضحة تحتاج إلى إضاءة جيدة وراحة منتظمة للعين ١٢٣٤٥',
    readingPassage:
      'تعتمد الرؤية المريحة على الإضاءة المتوازنة والرمش المنتظم. اقرأ هذا السطر بهدوء دون إجهاد العينين، وخذ استراحة قصيرة كل عشرين دقيقة.',
  },
  chinese: {
    id: 'chinese',
    label: 'Chinese (中文)',
    defaultFont: 'chinese',
    dir: 'ltr',
    shortText: '清晰的视觉需要良好的光线与规律的眼部休息 1234567890',
    readingPassage:
      '舒适清晰的视力离不开柔和充足的照明与自然眨眼。请保持正常阅读距离，不要眯眼或前倾。每用眼二十分钟后，请向远处眺望二十秒以放松睫状肌。',
  },
};

export interface JaegerLevel {
  j: string;
  n: string;
  logMAR: number;
  pointSize: number;
  capHeightMmAt40cm: number;
}

// Calibrated physical reading heights at ~40cm (0.4 m) — extends down to ultra-fine J00 micro-print
export const JAEGER_LEVELS: JaegerLevel[] = [
  { j: 'J00', n: 'N2.5', logMAR: -0.2, pointSize: 2.5, capHeightMmAt40cm: 0.37 },
  { j: 'J0', n: 'N3', logMAR: -0.1, pointSize: 3, capHeightMmAt40cm: 0.46 },
  { j: 'J1', n: 'N4', logMAR: 0.0, pointSize: 4, capHeightMmAt40cm: 0.58 },
  { j: 'J1+', n: 'N5', logMAR: 0.1, pointSize: 5, capHeightMmAt40cm: 0.73 },
  { j: 'J2', n: 'N6', logMAR: 0.18, pointSize: 6, capHeightMmAt40cm: 0.88 },
  { j: 'J3', n: 'N7', logMAR: 0.25, pointSize: 7, capHeightMmAt40cm: 1.03 },
  { j: 'J4', n: 'N8', logMAR: 0.3, pointSize: 8, capHeightMmAt40cm: 1.16 },
  { j: 'J5', n: 'N10', logMAR: 0.4, pointSize: 10, capHeightMmAt40cm: 1.46 },
  { j: 'J6', n: 'N12', logMAR: 0.5, pointSize: 12, capHeightMmAt40cm: 1.84 },
  { j: 'J7', n: 'N14', logMAR: 0.6, pointSize: 14, capHeightMmAt40cm: 2.31 },
  { j: 'J9', n: 'N18', logMAR: 0.7, pointSize: 18, capHeightMmAt40cm: 2.91 },
  { j: 'J12', n: 'N24', logMAR: 0.8, pointSize: 24, capHeightMmAt40cm: 3.67 },
];

export interface IshiharaPlate {
  id: number;
  type: 'control' | 'red-green' | 'tritan';
  number: string; // digits shown to normal color vision
  altDeficient: string; // what red-green/tritan deficient might see or "nothing"
  title: string;
  fgPalette: string[];
  bgPalette: string[];
}

export const ISHIHARA_PLATES: IshiharaPlate[] = [
  {
    id: 1,
    type: 'control',
    number: '12',
    altDeficient: '12',
    title: 'Control Plate (Everyone sees 12)',
    fgPalette: ['#f97316', '#ea580c', '#fb923c', '#f59e0b'],
    bgPalette: ['#38bdf8', '#0ea5e9', '#60a5fa', '#7dd3fc'],
  },
  {
    id: 2,
    type: 'red-green',
    number: '8',
    altDeficient: '3',
    title: 'Red-Green Plate A',
    fgPalette: ['#d97757', '#c96244', '#e08963', '#bd5439'],
    bgPalette: ['#7c9a6e', '#8eab7d', '#6d8a60', '#a3b88c'],
  },
  {
    id: 3,
    type: 'red-green',
    number: '6',
    altDeficient: 'nothing',
    title: 'Red-Green Plate B',
    fgPalette: ['#cf5a47', '#dc6c52', '#be4a3b', '#e28264'],
    bgPalette: ['#7f9c6d', '#93ad7e', '#6e895f', '#a6b687'],
  },
  {
    id: 4,
    type: 'red-green',
    number: '29',
    altDeficient: '70',
    title: 'Red-Green Plate C',
    fgPalette: ['#c95f4a', '#d87158', '#b84f3c', '#e08568'],
    bgPalette: ['#74946c', '#89a77e', '#65835e', '#9cb488'],
  },
  {
    id: 5,
    type: 'red-green',
    number: '57',
    altDeficient: '35',
    title: 'Red-Green Plate D',
    fgPalette: ['#cb5a46', '#db6e54', '#b54b3a', '#e3856b'],
    bgPalette: ['#789a6e', '#8ca97d', '#688861', '#a0b88a'],
  },
  {
    id: 6,
    type: 'red-green',
    number: '42',
    altDeficient: '4 or 2',
    title: 'Protan / Deutan Plate E',
    fgPalette: ['#d96d6b', '#c75c5b', '#e2817d', '#b85050'],
    bgPalette: ['#7e9285', '#8fa396', '#6d8174', '#9fb0a5'],
  },
  {
    id: 7,
    type: 'red-green',
    number: '74',
    altDeficient: '21',
    title: 'Red-Green Plate F',
    fgPalette: ['#6c9b5b', '#7eae6b', '#5d884d', '#8fb877'],
    bgPalette: ['#c77a56', '#d68b64', '#b56a47', '#de9c74'],
  },
  {
    id: 8,
    type: 'tritan',
    number: '5',
    altDeficient: 'nothing',
    title: 'Blue-Yellow (Tritan) Plate A',
    // Luminance-matched violet vs muted ochre (avoids dark-purple vs bright-yellow leak)
    fgPalette: ['#a488d9', '#9478c9', '#b59ce5', '#876cb8'],
    bgPalette: ['#b9a45c', '#aa9650', '#c7b269', '#9c8844'],
  },
  {
    id: 9,
    type: 'tritan',
    number: '9',
    altDeficient: 'nothing',
    title: 'Blue-Yellow (Tritan) Plate B',
    fgPalette: ['#6c91dc', '#5b80cc', '#7da2ea', '#4f73be'],
    bgPalette: ['#6fa690', '#609680', '#7eb59f', '#548772'],
  },
  // Hard / Subtle Low-Chroma Screening Plates (Plates 10–15)
  {
    id: 10,
    type: 'red-green',
    number: '16',
    altDeficient: 'nothing',
    title: 'Subtle Red-Green Plate G (Hard)',
    fgPalette: ['#a88c7b', '#b29584', '#9c8070', '#ba9d8c'],
    bgPalette: ['#8e9784', '#98a18e', '#848d7a', '#a1aa97'],
  },
  {
    id: 11,
    type: 'red-green',
    number: '97',
    altDeficient: 'nothing',
    title: 'Subtle Red-Green Plate H (Hard)',
    fgPalette: ['#9f8e83', '#a9988d', '#948378', '#b1a095'],
    bgPalette: ['#8d988c', '#97a296', '#838e82', '#9ea99d'],
  },
  {
    id: 12,
    type: 'red-green',
    number: '38',
    altDeficient: 'nothing',
    title: 'Ultra-Subtle Red-Green Plate I',
    fgPalette: ['#9a8f89', '#a39892', '#90857f', '#aba09a'],
    bgPalette: ['#8e9590', '#979e99', '#858c87', '#a0a7a2'],
  },
  {
    id: 13,
    type: 'tritan',
    number: '45',
    altDeficient: 'nothing',
    title: 'Subtle Tritan Plate C (Hard)',
    fgPalette: ['#8e95b5', '#989fbf', '#838aaa', '#a2a9c8'],
    bgPalette: ['#9a9d8a', '#a4a794', '#909380', '#adb09d'],
  },
  {
    id: 14,
    type: 'tritan',
    number: '63',
    altDeficient: 'nothing',
    title: 'Ultra-Subtle Tritan Plate D',
    fgPalette: ['#8c95a8', '#969fb2', '#828b9e', '#a0a9bc'],
    bgPalette: ['#949a90', '#9ea49a', '#8a9086', '#a8aea4'],
  },
  {
    id: 15,
    type: 'red-green',
    number: '148',
    altDeficient: 'nothing',
    title: '3-Digit Subtle Plate J (Expert)',
    fgPalette: ['#a48b80', '#ad9489', '#998075', '#b59c91'],
    bgPalette: ['#8d9689', '#97a093', '#838c7f', '#a1aa9d'],
  },
];

export const FLASH_WORDS = [
  'FOCUS', 'CLEAR', 'VISION', 'LIGHT', 'SHARP', 'OPTIC', 'SIGHT', 'FRAME', 'ALIGN', 'BLINK',
  'DEPTH', 'RANGE', 'SPARK', 'QUIET', 'SWIFT', 'GLIDE', 'PRISM', 'CHART', 'COLOR', 'SCALE',
  'BRIGHT', 'SMOOTH', 'CALM', 'STEADY', 'ANGLE', 'CURVE', 'TRACK', 'FIELD', 'POINT', 'TRACE',
  'WINDOW', 'FOREST', 'PLANET', 'GARDEN', 'SILVER', 'BRIDGE', 'STREAM', 'MOTION', 'CIRCLE', 'VECTOR',
  'HORIZON', 'SPECTRUM', 'SYMMETRY', 'REFRACT', 'CONTRAST', 'MERIDIAN', 'THRESHOLD', 'LUMINANCE', 'ACUITY', 'PHOTON',
];

export const STROOP_ITEMS = [
  { name: 'RED', hex: '#dc2626' },
  { name: 'BLUE', hex: '#2563eb' },
  { name: 'GREEN', hex: '#16a34a' },
  { name: 'AMBER', hex: '#d97706' },
  { name: 'PURPLE', hex: '#7c3aed' },
  { name: 'CYAN', hex: '#0891b2' },
  { name: 'PINK', hex: '#db2777' },
  { name: 'TEAL', hex: '#0f766e' },
] as const;

export const LEGIBILITY_COLOR_PRESETS = [
  { label: 'Classic Black/White', fg: '#0f172a', bg: '#ffffff' },
  { label: 'Night Dark', fg: '#f8fafc', bg: '#0f172a' },
  { label: 'Warm Sepia', fg: '#3b2f2f', bg: '#fbf3e4' },
  { label: 'High-Vis Yellow/Black', fg: '#facc15', bg: '#09090b' },
  { label: 'Clinical Green/Dark', fg: '#34d399', bg: '#06201a' },
  { label: 'Low Contrast Gray', fg: '#94a3b8', bg: '#f1f5f9' },
  { label: 'Red on Cyan', fg: '#dc2626', bg: '#cffafe' },
  { label: 'Blue on Yellow', fg: '#1d4ed8', bg: '#fef08a' },
];

export const MODES_CATALOG: ModeMeta[] = [
  // Vision Tests (7)
  {
    id: 'acuity',
    category: 'test',
    title: 'Visual Acuity (LogMAR / Snellen)',
    shortTitle: 'Visual Acuity',
    description: 'Calibrated Sloan letters, Tumbling E, Landolt C & numbers with adaptive staircase or manual stepping.',
    clinicalNote: 'Standard 5-arcminute optotype scaling based on calibrated px/mm and viewing distance.',
    accent: 'emerald',
    badge: 'Snellen / LogMAR',
    recommendedDistanceM: 3.0,
    iconName: 'Eye',
  },
  {
    id: 'contrast',
    category: 'test',
    title: 'Contrast Sensitivity (Pelli-Robson)',
    shortTitle: 'Contrast Sensitivity',
    description: 'Progressively fading optotypes measuring subtle shade detection down to 0.56% Weber contrast.',
    clinicalNote: 'Tracks logCS score (0.00 to 2.25) across single letters or Pelli-Robson triplets.',
    accent: 'slate',
    badge: 'logCS',
    recommendedDistanceM: 1.5,
    iconName: 'Contrast',
  },
  {
    id: 'legibility',
    category: 'test',
    title: 'Color & Font Legibility Lab',
    shortTitle: 'Font & Color Lab',
    description: 'Live multi-script playground for size, colors, WCAG contrast, fonts, weight, spacing & blur.',
    clinicalNote: 'Supports Latin, Devanagari, Tamil, Arabic RTL & Chinese with live Remote sliders.',
    accent: 'indigo',
    badge: 'Live Lab',
    recommendedDistanceM: 1.0,
    iconName: 'Type',
  },
  {
    id: 'color-vision',
    category: 'test',
    title: 'Color Vision Screening (Ishihara)',
    shortTitle: 'Color Vision',
    description: 'Procedurally generated pseudoisochromatic dot plates for red-green & blue-yellow screening.',
    clinicalNote: 'Includes control plate, Protan/Deutan plates & Tritan screening. Monitor calibration affects color accuracy.',
    accent: 'amber',
    badge: 'Ishihara-Style',
    recommendedDistanceM: 0.75,
    iconName: 'Palette',
  },
  {
    id: 'astigmatism',
    category: 'test',
    title: 'Astigmatism Dial & Duochrome',
    shortTitle: 'Astigmatism & R/G',
    description: 'Precision radial clock dial to spot sharper meridian axes, plus balanced Red/Green clarity check.',
    clinicalNote: 'Select darkest/clearest clock hours via remote to note potential astigmatic orientation.',
    accent: 'rose',
    badge: 'Clock / Duochrome',
    recommendedDistanceM: 2.0,
    iconName: 'Compass',
  },
  {
    id: 'near-reading',
    category: 'test',
    title: 'Near Vision & Reading Acuity',
    shortTitle: 'Near Reading',
    description: 'Jaeger J1–J12 calibrated reading passages in multiple fonts, scripts, and lighting themes.',
    clinicalNote: 'Measures smallest comfortably readable print and reading speed (WPM).',
    accent: 'teal',
    badge: 'Jaeger J1–J12',
    recommendedDistanceM: 0.4,
    iconName: 'BookOpen',
  },
  {
    id: 'amsler',
    category: 'test',
    title: 'Amsler Grid (Central Field)',
    shortTitle: 'Amsler Grid',
    description: 'Calibrated 10×10 cm central grid to screen for wavy lines, blank spots, or metamorphopsia.',
    clinicalNote: 'Test each eye separately while fixating strictly on the center dot. Click/tap squares to log notes.',
    accent: 'sky',
    badge: '10×10 cm',
    recommendedDistanceM: 0.35,
    iconName: 'Grid3x3',
  },
  // Eye Training (7)
  {
    id: 'saccades',
    category: 'train',
    title: 'Saccades & Smooth Pursuit',
    shortTitle: 'Saccades / Pursuit',
    description: 'Follow moving targets or jump between flashing directional arrows confirmed from the remote.',
    clinicalNote: 'Builds smooth ocular tracking and accurate ballistic eye jumps.',
    accent: 'emerald',
    badge: 'Tracking',
    recommendedDistanceM: 1.5,
    iconName: 'Crosshair',
  },
  {
    id: 'accommodative',
    category: 'train',
    title: 'Near-Far Focus (Accommodative Rock)',
    shortTitle: 'Near-Far Focus',
    description: 'Two-device signature drill! Rapidly switch focus between distant Display and close Remote phone.',
    clinicalNote: 'Trains ciliary lens flexibility and measures average near-to-far refocus speed.',
    accent: 'indigo',
    badge: '2-Device Star',
    recommendedDistanceM: 2.5,
    iconName: 'ArrowLeftRight',
  },
  {
    id: 'peripheral',
    category: 'train',
    title: 'Peripheral Awareness',
    shortTitle: 'Peripheral',
    description: 'Hold gaze on center cross while identifying brief flashes appearing in your outer visual field.',
    clinicalNote: 'Use eyes-free swipe/D-pad on the remote so your gaze stays anchored at center.',
    accent: 'violet',
    badge: 'Outer Field',
    recommendedDistanceM: 0.6,
    iconName: 'Radar',
  },
  {
    id: 'gabor',
    category: 'train',
    title: 'Gabor Patch Contrast Training',
    shortTitle: 'Gabor Patches',
    description: 'Gaussian-windowed sinusoidal gratings at decreasing contrast for neural contrast training.',
    clinicalNote: 'Adaptive staircase finds orientation discrimination threshold in % contrast.',
    accent: 'slate',
    badge: 'Perceptual',
    recommendedDistanceM: 1.0,
    iconName: 'Waves',
  },
  {
    id: 'crowding',
    category: 'train',
    title: 'Crowding & Visual Span',
    shortTitle: 'Crowding / Span',
    description: 'Flanked central letter discrimination and expanding multi-letter flashes to reduce visual crowding.',
    clinicalNote: 'Adjustable flanker spacing and exposure duration (ms).',
    accent: 'amber',
    badge: 'Reading Span',
    recommendedDistanceM: 0.8,
    iconName: 'Maximize2',
  },
  {
    id: 'break-coach',
    category: 'train',
    title: '20-20-20 Break & Blink Coach',
    shortTitle: 'Break & Blink',
    description: 'Guided 20-20-20 distance timer, soft blink metronome, palming rest & slow figure-8 mobility.',
    clinicalNote: 'Reduces digital eye strain during long screen sessions.',
    accent: 'teal',
    badge: 'Wellness',
    recommendedDistanceM: 0.6,
    iconName: 'Timer',
  },
  {
    id: 'flash-memory',
    category: 'train',
    title: 'Flash-Recognition (Tachistoscope)',
    shortTitle: 'Flash Drill',
    description: 'Ultra-brief timed flashes of numbers, words, symbols, or Stroop colors for visual processing speed.',
    clinicalNote: 'Adjust exposure from 50 ms to 1500 ms and track recall accuracy.',
    accent: 'rose',
    badge: 'Speed Drill',
    recommendedDistanceM: 1.0,
    iconName: 'Zap',
  },
  {
    id: 'vernier',
    category: 'test',
    title: 'Vernier Hyperacuity',
    shortTitle: 'Vernier Offset',
    description: 'Sub-pixel aligned line-segment offset test probing neural hyperacuity beyond the 1-pixel screen grid.',
    clinicalNote: 'Healthy eyes detect offsets down to ~0.1–0.5 arcminutes (far finer than a single photoreceptor!).',
    accent: 'slate',
    badge: 'Hyperacuity',
    recommendedDistanceM: 2.0,
    iconName: 'AlignCenterVertical',
  },
  {
    id: 'perimetry',
    category: 'test',
    title: 'Visual Field Perimetry & Blind Spot',
    shortTitle: 'Visual Field',
    description: 'Interactive 16/24-point peripheral sensitivity mapper that plots missed zones and physiological blind spots.',
    clinicalNote: 'Test each eye separately while locked strictly on center +. Tap Seen (Space) when a dot flashes.',
    accent: 'slate',
    badge: 'Field Map',
    recommendedDistanceM: 0.45,
    iconName: 'Target',
  },
  {
    id: 'motion-rdk',
    category: 'train',
    title: 'Motion Coherence (RDK)',
    shortTitle: 'Motion RDK',
    description: 'Random-dot kinematogram measuring directional motion signal detection down to 2% coherence.',
    clinicalNote: 'Targets magnocellular / dorsal-stream motion sensitivity using an adaptive 2-down/1-up staircase.',
    accent: 'slate',
    badge: 'Coherence %',
    recommendedDistanceM: 0.8,
    iconName: 'Move',
  },
  {
    id: 'chromatic',
    category: 'test',
    title: 'Text on Color (Chromatic Acuity)',
    shortTitle: 'Text on Color',
    description: 'OKLab ΔE chromatic contrast staircase, isoluminant color-only letters & luminance-noise masking.',
    clinicalNote: 'Probes R–G (L–M), B–Y, chromostereopsis & custom fg/bg pairs using perceptually uniform fading.',
    accent: 'slate',
    badge: 'OKLab ΔE',
    recommendedDistanceM: 1.0,
    iconName: 'Contrast',
  },
  {
    id: 'glare',
    category: 'test',
    title: 'Glare & Halation Sensitivity',
    shortTitle: 'Glare Test',
    description: 'Low-contrast optotypes surrounded by adjustable bright glare ring, headlights, or haze scatter.',
    clinicalNote: 'Screens disability glare & halation drop compared against baseline contrast sensitivity.',
    accent: 'slate',
    badge: 'Halation / Halo',
    recommendedDistanceM: 1.5,
    iconName: 'Sun',
  },
  {
    id: 'reading-speed',
    category: 'test',
    title: 'Reading Speed (WPM Benchmark)',
    shortTitle: 'Reading Speed',
    description: 'Timed passage reader with comprehension checks to rank font and text-on-color fluency in WPM.',
    clinicalNote: 'Tracks real reading speed across scripts, fonts, and foreground/background color combinations.',
    accent: 'slate',
    badge: 'WPM Bench',
    recommendedDistanceM: 0.5,
    iconName: 'Gauge',
  },
];

export interface SpeedPassage {
  id: string;
  title: string;
  text: string;
  question: string;
  options: string[];
  correctIndex: number;
}

export const SPEED_PASSAGES: SpeedPassage[] = [
  {
    id: 'p-optics',
    title: 'Accommodation & Focus',
    text: 'When your eyes shift from a distant mountain to a printed page, tiny ciliary muscles reshape the crystalline lens to bend incoming light onto the retina. Taking a twenty-second look into the distance relaxes that muscular effort and reduces evening eyestrain caused by prolonged near work.',
    question: 'Which muscle adjusts lens shape for near focus?',
    options: ['Ciliary muscles', 'Retinal rods', 'Tear glands', 'Corneal rim'],
    correctIndex: 0,
  },
  {
    id: 'p-color',
    title: 'Opponent Color Channels',
    text: 'Human color vision combines signals from three cone types into two chromatic opponent channels: red versus green and blue versus yellow. Text printed in two colors of equal brightness can look strangely shimmering because the brain motion pathway prefers luminance contrast over pure hue borders.',
    question: 'Why does isoluminant colored text often shimmer?',
    options: ['Motion prefers luminance', 'Pupils lock wide open', 'Cones shut down', 'Font kerning breaks'],
    correctIndex: 0,
  },
  {
    id: 'p-contrast',
    title: 'Dusk & Glare Vision',
    text: 'Even with sharp twenty-twenty acuity in bright rooms, driving at dusk feels harder when oncoming headlights scatter inside the eye media. Measuring contrast sensitivity beside a bright halo helps reveal whether subtle haze or glare lowers real-world clarity more than a standard black-on-white chart suggests.',
    question: 'What lowers clarity specifically at dusk around headlights?',
    options: ['Light scatter / glare', 'Extra blinking', 'Wide letter spacing', 'Warm room air'],
    correctIndex: 0,
  },
  {
    id: 'p-span',
    title: 'Visual Span & Reading',
    text: 'Fluent readers rarely inspect letters individually. Instead, each short pause grabs a window of roughly seven to twelve characters around the center of gaze. Clear letter shapes, comfortable spacing, and strong luminance contrast widen that effective span and boost reading speed without extra effort.',
    question: 'Roughly how many characters fit in one fluent fixation window?',
    options: ['Seven to twelve', 'One to two', 'Forty to fifty', 'Two to three'],
    correctIndex: 0,
  },
];

export const CSF_FREQUENCIES_CPD = [1.5, 3, 6, 12, 18] as const;

export function getModeMeta(id: string | null): ModeMeta | undefined {
  return MODES_CATALOG.find((m) => m.id === id);
}
