# Chordline

A real-time webcam hand-tracking air-string musical instrument built with React, TypeScript, Vite, Tailwind CSS, MediaPipe Hand Landmarker, and the Web Audio API.

Pinch both hands to stretch and suspend glowing strings in mid-air, flick across them with your fingers to trigger velocity-sensitive instruments or your own uploaded audio samples, customize gesture routes, tweak reverb/delay/filter FX, and save presets locally in your browser.

---

## Features

- **Real-time dual-hand ML tracking** via MediaPipe (`@mediapipe/tasks-vision`) with 21 smoothed 3D landmarks per hand, aspect-ratio-accurate skeleton alignment, and GPU/CPU fallback.
- **Air-string physics & visuals** with harmonic wave vibrations, spark particles, floating pitch labels, and a toggleable live tracking readout.
- **Low-latency Web Audio engine** with 8 built-in instruments (Air Harp, Glass Pad, Warm Bass, Crystal Bell, Lo-Fi Keys, Sub Kick, Wood Rim, Air Shaker) plus custom `.wav`, `.mp3`, `.ogg`, and `.m4a` sample uploads.
- **Custom gesture mapping** for two-hand pinch pull, string flick, left/right open palm filter & reverb sweeps, left/right fist triggers & mute, peace sign chime, and single-hand pinch.
- **Effects & real-time scope** with master volume, reverb, stereo delay, delay time, low-pass filter cutoff, string decay, and a live waveform oscilloscope.
- **Preset saving & sharing** stored in `localStorage` with JSON export and import.
- **No-webcam fallback** so you can click-drag to stretch new strings and swipe across them with a mouse or trackpad.

---

## Prerequisites

- [Node.js](https://nodejs.org/) v18 or newer (v20+ LTS recommended)
- `npm` (included with Node.js)
- A modern browser (Chrome, Edge, Safari, or Firefox)
- A laptop webcam (optional — mouse/trackpad mode works without one)

> **Camera note:** Browsers only allow webcam access on `http://localhost` or `https://`. Always open the app using the `localhost` URL printed in your terminal.

---

## Run Locally in the Terminal

1. **Install dependencies**

   ```bash
   npm install
   ```

2. **Start the development server**

   ```bash
   npm run dev
   ```

3. **Open the app in your browser**

   Visit [http://localhost:3000](http://localhost:3000), click **Enable Camera**, and allow camera access.

### Other Useful Commands

| Command | Description |
| :--- | :--- |
| `npm run dev` | Start Vite dev server on port `3000` (`http://localhost:3000`) |
| `npm run build` | Build the production bundle into `dist/` |
| `npm run preview` | Preview the production build locally |
| `npm run lint` | Run TypeScript type-checking (`tsc --noEmit`) |
| `npm run clean` | Remove build artifacts (`dist/` and `server.js`) |

> MediaPipe's WebAssembly runtime files are already bundled under `public/mediapipe/wasm/`, so the tracker loads quickly without WASM version mismatches. The hand-landmark `.task` model downloads automatically from Google Storage the first time you start the camera (requires an internet connection).

---

## Put This App on GitHub

### Option 1: Push via the Terminal

1. Create a new **empty** repository on [GitHub](https://github.com/new) (do not initialize it with a README, license, or `.gitignore`).
2. Open your terminal inside this project folder and run:

   ```bash
   git init
   git add .
   git commit -m "Initial commit: Chordline air-string instrument"
   git branch -M main
   git remote add origin https://github.com/<your-username>/<your-repo-name>.git
   git push -u origin main
   ```

3. Replace `<your-username>` and `<your-repo-name>` with your GitHub username and repository name.

> Your `.gitignore` already excludes `node_modules/`, `dist/`, `build/`, and `.env*` files so secrets and build artifacts won't be committed.

### Option 2: Clone and Run on Another Machine

```bash
git clone https://github.com/<your-username>/<your-repo-name>.git
cd <your-repo-name>
npm install
npm run dev
```

---

## Gesture Quick Reference

| Gesture | Default Action |
| :--- | :--- |
| **Two-hand pinch & pull** | Stretch and suspend a new glowing string (shorter = higher pitch) |
| **Flick across a string** | Pluck the string with velocity-sensitive volume & sparks |
| **Left open palm (up/down)** | Sweep the master low-pass filter cutoff |
| **Right open palm (up/down)** | Bloom the master reverb mix |
| **Left fist (hold briefly)** | Trigger Sub Kick or your mapped sample |
| **Right fist (hold briefly)** | Mute all active ringing voices |
| **Peace sign (hold briefly)** | Trigger Crystal Bell chime or your mapped sample |

All gestures can be customized or turned off in the **Mappings** tab.

---

## Project Structure

```text
├── public/mediapipe/wasm/       # Bundled MediaPipe Vision WASM runtime
├── src/
│   ├── audio/
│   │   ├── AudioEngine.ts       # Low-latency Web Audio synth, sampler & FX chain
│   │   └── musicTheory.ts       # Scales, pitch math, color themes & built-in sounds
│   ├── components/
│   │   ├── AirStringStage.tsx   # Webcam canvas, hand skeleton, strings & spark physics
│   │   ├── StudioInspector.tsx  # Side panel (Strings, Mappings, FX, Presets)
│   │   ├── MappingsWorkspace.tsx# Full gesture-to-track routing & sample uploads
│   │   ├── PresetsWorkspace.tsx # Preset library & JSON import/export
│   │   ├── GuideWorkspace.tsx   # Visual gesture guide
│   │   └── WaveformScope.tsx    # Real-time Web Audio oscilloscope
│   ├── data/
│   │   └── presets.ts           # Built-in starter presets & localStorage helpers
│   ├── tracking/
│   │   └── handTracker.ts       # MediaPipe HandLandmarker wrapper & 3D pose detection
│   ├── types/
│   │   └── instrument.ts        # Shared TypeScript interfaces
│   ├── App.tsx                  # Main app shell & state coordination
│   ├── index.css                # Tailwind CSS v4 & studio control styles
│   └── main.tsx                 # React entry point
├── index.html
├── package.json
└── vite.config.ts
```

## License

Apache-2.0
