# OptiPair — Two-Device Eye Testing & Vision Training Studio

A GitHub Pages deployable, privacy-first web application that turns any two screens (laptop/monitor/tablet + phone) into a **wireless eye testing and training lab**.

> **Disclaimer:** OptiPair is an educational and personal screening/training tool, not a medical device. It cannot diagnose eye conditions or replace an exam with a qualified optometrist or ophthalmologist.

## Key Features

- **Two-Device Wireless Pairing (Zero Backend):** Uses an **AES-256-GCM encrypted MQTT-over-WSS relay** (multi-broker automatic failover: EMQX, HiveMQ, Mosquitto) with instant **QR code** scanning or a **6-character room code** (`?role=remote&code=XXXXXX`). Works reliably across Wi-Fi, 4G/5G mobile data, and strict firewalls. Includes a full **Solo single-device keyboard fallback**.
- **Smart 3-Tier Screen Calibration:**
  1. Auto-estimate from CSS viewport, DPR & device profile
  2. Manual diagonal size entry (`in` / `cm`) + quick presets
  3. Interactive **ISO credit card (85.6 × 53.98 mm)** / **10 cm ruler** visual calibration for true-to-millimeter Snellen, LogMAR, Jaeger & Amsler sizing
- **7 Vision Testing Modes:**
  1. Visual Acuity (LogMAR / Snellen: Tumbling E, Landolt C, Sloan Letters, Crowded Sloan, Numbers) — Adaptive & Manual
  2. Contrast Sensitivity (Pelli-Robson logCS single/triplet fading optotypes)
  3. Color & Font Legibility Lab (multi-script Latin/Devanagari/Tamil/Arabic RTL/Chinese, live WCAG contrast badge, font presets, spacing, weight, blur simulation)
  4. Color Vision Screening (procedural Ishihara-style red-green & blue-yellow plates)
  5. Astigmatism Clock Dial & Duochrome (Red/Green) clarity check
  6. Near Vision & Reading Acuity (Jaeger J1–J12 passages & themes)
  7. Amsler Grid (calibrated 10×10 cm interactive distortion marking)
- **7 Eye Training Modes:**
  1. Saccades & Smooth Pursuit
  2. Near-Far Focus / Accommodative Rock (two-device star drill!)
  3. Peripheral Awareness
  4. Gabor Patch Contrast Training
  5. Crowding & Visual Span
  6. 20-20-20 Break & Blink Coach (20-20-20 timer, blink cadence, palming, figure-8)
  7. Flash-Recognition / Tachistoscope (Numbers, Words, Stroop, Symbols)
- **Smart Dual-Mode Remote Phone:** Eyes-free swipe gesture pad + big D-pad with haptics/audio, context-aware keypads, Web Speech voice input, and optional **Examiner Mode** (reveals answer key to a helper).
- **100% Local Privacy & Analytics:** Multiple profiles, OD (right) / OS (left) / OU (both) tracking, daily streak, SVG trend charts, JSON/CSV export & import.
- **PWA & Extras:** Installable manifest + service worker, Screen Wake Lock, Fullscreen mode, Light/Dark theme, Audio chimes & TTS cues.

## Local Development

```bash
npm install
npm run dev
```

## Production Build

```bash
npm run build
```

## Deploy to GitHub Pages

This repo ships with [`.github/workflows/deploy.yml`](.github/workflows/deploy.yml) and uses a relative Vite base (`base: './'`).

1. Push the project to a GitHub repository on the `main` branch.
2. Open **Settings → Pages** and set **Source** to **GitHub Actions**.
3. The workflow automatically type-checks, builds `dist/`, and publishes to GitHub Pages.
