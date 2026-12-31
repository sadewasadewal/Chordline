import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
} from 'react';
import {
  Camera,
  CameraOff,
  Eye,
  EyeOff,
  FlipHorizontal2,
  Plus,
  Terminal,
  Trash2,
  Volume2,
  VolumeX,
} from 'lucide-react';
import type {
  AirString,
  GestureMapping,
  LiveLogEntry,
  Point2D,
  ScaleName,
  StringColorId,
  TrackedHand,
  TrackingSettings,
} from '../types/instrument';
import {
  STRING_COLOR_THEMES,
  midiToNoteName,
  noteNameToMidi,
  spanLengthToMidi,
} from '../audio/musicTheory';
import { audioEngine } from '../audio/AudioEngine';
import {
  HAND_CONNECTIONS,
  HandTracker,
  pointToSegmentDistance,
  segmentCrossParam,
} from '../tracking/handTracker';

interface SparkParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  size: number;
  color: string;
}

interface StringVibration {
  amplitude: number; // px
  phase: number;
  frequency: number;
  pluckParam: number; // 0..1 along string
  decay: number;
  lastPluckAt: number;
}

export interface PluckSignal {
  stringId: string;
  token: number;
  velocity?: number;
}

interface AirStringStageProps {
  strings: AirString[];
  mappings: GestureMapping[];
  rootNote: string;
  scale: ScaleName;
  tracking: TrackingSettings;
  cameraEnabled: boolean;
  cameraLoading: boolean;
  cameraError: string | null;
  muted: boolean;
  pluckSignal: PluckSignal | null;
  onToggleCamera: () => void;
  onToggleMute: () => void;
  onAddString: (str: AirString) => void;
  onClearStrings: () => void;
  onAddDemoString: () => void;
  onUpdateTracking: (patch: Partial<TrackingSettings>) => void;
  onActiveNoteChange?: (note: string | null) => void;
}

const STRING_COLORS_CYCLE: StringColorId[] = [
  'lavender',
  'amber',
  'glacier',
  'coral',
  'aurora',
  'pearl',
];

export function AirStringStage({
  strings,
  mappings,
  rootNote,
  scale,
  tracking,
  cameraEnabled,
  cameraLoading,
  cameraError,
  muted,
  pluckSignal,
  onToggleCamera,
  onToggleMute,
  onAddString,
  onClearStrings,
  onAddDemoString,
  onUpdateTracking,
  onActiveNoteChange,
}: AirStringStageProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const trackerRef = useRef<HandTracker | null>(null);
  const streamRef = useRef<MediaStream | null>(null);

  // Live animation refs (zero React re-render overhead inside 60fps loop)
  const stringsRef = useRef<AirString[]>(strings);
  const mappingsRef = useRef<GestureMapping[]>(mappings);
  const trackingRef = useRef<TrackingSettings>(tracking);
  const rootNoteRef = useRef<string>(rootNote);
  const scaleRef = useRef<ScaleName>(scale);
  const cameraEnabledRef = useRef<boolean>(cameraEnabled);
  const onAddStringRef = useRef(onAddString);
  const onActiveNoteRef = useRef(onActiveNoteChange);

  stringsRef.current = strings;
  mappingsRef.current = mappings;
  trackingRef.current = tracking;
  rootNoteRef.current = rootNote;
  scaleRef.current = scale;
  cameraEnabledRef.current = cameraEnabled;
  onAddStringRef.current = onAddString;
  onActiveNoteRef.current = onActiveNoteChange;

  const vibrationsRef = useRef(new Map<string, StringVibration>());
  const sparksRef = useRef<SparkParticle[]>([]);
  const prevHandsRef = useRef<Map<string, { index: Point2D; middle: Point2D }>>(
    new Map()
  );
  const bothPinchRef = useRef<{
    active: boolean;
    p1: Point2D;
    p2: Point2D;
    midi: number;
    note: string;
    color: StringColorId;
  }>({
    active: false,
    p1: { x: 0.25, y: 0.4 },
    p2: { x: 0.75, y: 0.4 },
    midi: 68,
    note: 'Ab4',
    color: 'lavender',
  });
  const gestureCooldownRef = useRef(new Map<string, number>());
  const poseHoldRef = useRef(
    new Map<string, { pose: string; sinceMs: number; fired: boolean }>()
  );
  const stableHandCountRef = useRef(0);
  const lastHandDropMsRef = useRef(0);
  const pointerStateRef = useRef<{
    down: boolean;
    mode: 'draw' | 'strum' | null;
    start: Point2D;
    last: Point2D;
    lastTime: number;
    previewNote: string;
    previewMidi: number;
  }>({
    down: false,
    mode: null,
    start: { x: 0, y: 0 },
    last: { x: 0, y: 0 },
    lastTime: 0,
    previewNote: 'Ab4',
    previewMidi: 68,
  });

  // Low-frequency HUD display state (~6Hz throttled)
  const [hudFps, setHudFps] = useState(0);
  const [hudHands, setHudHands] = useState(0);
  const [hudLogs, setHudLogs] = useState<LiveLogEntry[]>([
    { id: 1, left: 'stage ready, drag to stretch', right: 'or enable cam', tone: 'default' },
    { id: 2, left: 'swipe across any string', right: 'flick to play', tone: 'string' },
  ]);
  const [modelStatus, setModelStatus] = useState<'idle' | 'loading' | 'ready' | 'error'>('idle');
  const [stageHint, setStageHint] = useState<string | null>(null);

  const logIdRef = useRef(3);
  const pendingLogsRef = useRef<LiveLogEntry[]>([]);
  const lastHudFlushRef = useRef(0);
  const frameCountRef = useRef(0);
  const fpsTimerRef = useRef(performance.now());
  const latestHandsRef = useRef<TrackedHand[]>([]);
  const stringCountColorRef = useRef(0);

  const pushLog = useCallback(
    (left: string, right: string, tone: LiveLogEntry['tone'] = 'default') => {
      pendingLogsRef.current.push({
        id: logIdRef.current++,
        left,
        right,
        tone,
      });
      if (pendingLogsRef.current.length > 24) {
        pendingLogsRef.current.splice(0, pendingLogsRef.current.length - 24);
      }
    },
    []
  );

  const exciteString = useCallback(
    (
      str: AirString,
      velocityPx: number,
      pluckParam = 0.5,
      canvasW = 1280,
      canvasH = 720,
      fromAuto = false
    ) => {
      const now = performance.now();
      const vib = vibrationsRef.current.get(str.id);
      if (!fromAuto && vib && now - vib.lastPluckAt < 95) return;

      const velNorm = Math.max(0.28, Math.min(1.0, velocityPx / 2200));
      const amp = 10 + velNorm * 24;

      vibrationsRef.current.set(str.id, {
        amplitude: amp,
        phase: 0,
        frequency: 26 + (str.midi - 48) * 0.55,
        pluckParam,
        decay: 0.915,
        lastPluckAt: now,
      });

      // Emit glowing spark droplets from the exact pluck coordinate
      const px = (str.p1.x + (str.p2.x - str.p1.x) * pluckParam) * canvasW;
      const py = (str.p1.y + (str.p2.y - str.p1.y) * pluckParam) * canvasH;
      const dx = (str.p2.x - str.p1.x) * canvasW;
      const dy = (str.p2.y - str.p1.y) * canvasH;
      const len = Math.max(1, Math.hypot(dx, dy));
      const nx = -dy / len;
      const ny = dx / len;
      const theme = STRING_COLOR_THEMES[str.color] || STRING_COLOR_THEMES.lavender;
      const sparkCount = Math.round(10 + velNorm * 16);

      for (let i = 0; i < sparkCount; i++) {
        const along = (Math.random() - 0.5) * 0.34;
        const ox = (str.p2.x - str.p1.x) * canvasW * along;
        const oy = (str.p2.y - str.p1.y) * canvasH * along;
        const side = Math.random() > 0.5 ? 1 : -1;
        const spd = 45 + Math.random() * (140 + velNorm * 200);
        sparksRef.current.push({
          x: px + ox,
          y: py + oy,
          vx: nx * side * spd * 0.65 + (Math.random() - 0.5) * 110,
          vy: ny * side * spd + (Math.random() - 0.3) * 120,
          life: 1,
          maxLife: 0.42 + Math.random() * 0.48,
          size: 1.2 + Math.random() * 2.2,
          color: theme.spark,
        });
      }
      if (sparksRef.current.length > 260) {
        sparksRef.current.splice(0, sparksRef.current.length - 260);
      }

      void audioEngine.triggerSound(str.soundId, str.midi, velNorm, str.gain);
      onActiveNoteRef.current?.(str.note);
      pushLog(
        `flick ${Math.round(velocityPx)} px/s`,
        `play ${str.note}`,
        'flick'
      );
    },
    [pushLog]
  );

  // Allow external "Audition / Pluck" buttons in StudioInspector to excite string visually + audibly
  useEffect(() => {
    if (!pluckSignal) return;
    const str = stringsRef.current.find((s) => s.id === pluckSignal.stringId);
    if (!str) return;
    const canvas = canvasRef.current;
    exciteString(
      str,
      (pluckSignal.velocity ?? 0.78) * 1900,
      0.5,
      canvas?.width ?? 1280,
      canvas?.height ?? 720,
      true
    );
  }, [pluckSignal, exciteString]);

  // Manage webcam lifecycle and MediaPipe initialization
  useEffect(() => {
    let cancelled = false;

    const stopStream = () => {
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((t) => t.stop());
        streamRef.current = null;
      }
      if (videoRef.current) {
        videoRef.current.srcObject = null;
      }
      latestHandsRef.current = [];
      prevHandsRef.current.clear();
      trackerRef.current?.resetSmoothing();
    };

    if (!cameraEnabled) {
      stopStream();
      setModelStatus('idle');
      return;
    }

    const startCameraAndModel = async () => {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: {
            width: { ideal: 1280 },
            height: { ideal: 720 },
            facingMode: 'user',
          },
          audio: false,
        });
        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play();
        }
        pushLog('camera connected', 'initializing ML', 'default');

        setModelStatus('loading');
        if (!trackerRef.current) {
          trackerRef.current = new HandTracker();
        }
        await trackerRef.current.init();
        if (!cancelled) {
          setModelStatus('ready');
          pushLog('hand tracker ready', '21 pts / hand', 'string');
        }
      } catch (err) {
        if (!cancelled) {
          setModelStatus('error');
          const msg =
            err instanceof Error ? err.message : 'Unable to start hand tracking';
          setStageHint(msg);
          pushLog('tracker unavailable', 'use mouse mode', 'gesture');
        }
      }
    };

    void startCameraAndModel();

    return () => {
      cancelled = true;
      stopStream();
    };
  }, [cameraEnabled, pushLog]);

  // Dispose tracker on unmount
  useEffect(() => {
    return () => {
      trackerRef.current?.dispose();
      trackerRef.current = null;
    };
  }, []);

  // Main 60fps canvas rendering & ML gesture loop
  useEffect(() => {
    const canvas = canvasRef.current;
    const container = containerRef.current;
    if (!canvas || !container) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let rafId = 0;
    let resizeRafId = 0;
    let lastFrameTime = performance.now();

    const syncSize = () => {
      const rect = container.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const targetW = Math.max(320, Math.round(rect.width * dpr));
      const targetH = Math.max(240, Math.round(rect.height * dpr));
      if (canvas.width !== targetW || canvas.height !== targetH) {
        canvas.width = targetW;
        canvas.height = targetH;
      }
    };

    syncSize();
    const resizeObs = new ResizeObserver(() => {
      if (resizeRafId) cancelAnimationFrame(resizeRafId);
      resizeRafId = requestAnimationFrame(() => {
        resizeRafId = 0;
        syncSize();
      });
    });
    resizeObs.observe(container);

    const drawGlowingString = (
      x1: number,
      y1: number,
      x2: number,
      y2: number,
      colorId: StringColorId,
      note: string,
      vib: StringVibration | undefined,
      isPreview = false,
      showLabel = true
    ) => {
      const theme = STRING_COLOR_THEMES[colorId] || STRING_COLOR_THEMES.lavender;
      const dx = x2 - x1;
      const dy = y2 - y1;
      const len = Math.max(1, Math.hypot(dx, dy));
      const nx = -dy / len;
      const ny = dx / len;
      const segments = 36;
      const amp = vib ? vib.amplitude : 0;

      ctx.save();
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';

      // When vibrating, draw luminous harmonic ghost filaments (matches reference screenshots!)
      if (amp > 0.6) {
        const ghostStrands = 3;
        for (let s = 0; s < ghostStrands; s++) {
          const mult = (s + 1) * 0.42;
          const phaseShift = s * 1.45;
          ctx.beginPath();
          for (let i = 0; i <= segments; i++) {
            const t = i / segments;
            const env = Math.sin(Math.PI * t);
            const harmonic =
              Math.sin(t * Math.PI * (s + 1) + vib!.phase + phaseShift) *
              amp *
              mult *
              env;
            const px = x1 + dx * t + nx * harmonic;
            const py = y1 + dy * t + ny * harmonic;
            if (i === 0) ctx.moveTo(px, py);
            else ctx.lineTo(px, py);
          }
          ctx.strokeStyle = theme.mid;
          ctx.globalAlpha = Math.min(0.55, amp / 26) * (1 - s * 0.22);
          ctx.lineWidth = 1.4;
          ctx.shadowColor = theme.glow;
          ctx.shadowBlur = 12;
          ctx.stroke();
        }
      }

      // Main glowing outer bloom pass
      const buildMainWave = () => {
        ctx.beginPath();
        for (let i = 0; i <= segments; i++) {
          const t = i / segments;
          const env = Math.sin(Math.PI * t);
          const disp =
            amp > 0.25
              ? Math.sin(Math.PI * t + vib!.phase * 0.85) * amp * 0.72 * env +
                Math.sin(Math.PI * 2 * t - vib!.phase * 1.3) * amp * 0.22 * env
              : 0;
          const px = x1 + dx * t + nx * disp;
          const py = y1 + dy * t + ny * disp;
          if (i === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
      };

      // Wide outer glow
      ctx.globalAlpha = isPreview ? 0.58 : 0.72;
      buildMainWave();
      ctx.strokeStyle = theme.glow;
      ctx.lineWidth = isPreview ? 8 : 11 + amp * 0.16;
      ctx.shadowColor = theme.glow;
      ctx.shadowBlur = isPreview ? 22 : 28;
      ctx.stroke();

      // Secondary tinted beam
      ctx.globalAlpha = 0.9;
      buildMainWave();
      ctx.strokeStyle = theme.mid;
      ctx.lineWidth = isPreview ? 3.5 : 5;
      ctx.shadowBlur = 14;
      ctx.stroke();

      // Crisp incandescent white core
      ctx.globalAlpha = 1;
      buildMainWave();
      ctx.strokeStyle = theme.core;
      ctx.lineWidth = isPreview ? 1.8 : 2.5;
      ctx.shadowBlur = 8;
      ctx.stroke();

      // Bright luminous endpoint nodes
      ctx.shadowBlur = 16;
      ctx.shadowColor = theme.glow;
      ctx.fillStyle = '#FFFFFF';
      for (const [ex, ey] of [
        [x1, y1],
        [x2, y2],
      ]) {
        ctx.beginPath();
        ctx.arc(ex, ey, isPreview ? 4.5 : 5.2, 0, Math.PI * 2);
        ctx.fill();
      }

      // Floating pitch note label centered above the string (Ab4, Eb4...)
      if (showLabel) {
        const mx = (x1 + x2) * 0.5;
        const my = (y1 + y2) * 0.5;
        const offset = Math.max(20, Math.min(34, 24 + amp * 0.35));
        const lx = mx - Math.abs(nx) * 0;
        const ly = my - offset;
        ctx.font = '700 20px "JetBrains Mono", monospace';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.shadowColor = 'rgba(0,0,0,0.85)';
        ctx.shadowBlur = 10;
        ctx.fillStyle = 'rgba(8,10,15,0.68)';
        ctx.fillText(note, lx + 1, ly + 1.5);
        ctx.shadowColor = theme.glow;
        ctx.shadowBlur = 14;
        ctx.fillStyle = '#FFFFFF';
        ctx.fillText(note, lx, ly);
      }

      ctx.restore();
    };

    const drawHandSkeleton = (hand: TrackedHand, w: number, h: number) => {
      const lms = hand.landmarks;
      if (lms.length < 21) return;

      ctx.save();
      // Crisp bright red skeleton lines matching reference screenshots
      ctx.strokeStyle = '#FF1F1F';
      ctx.lineWidth = Math.max(2, w / 460);
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.shadowColor = 'rgba(255, 25, 25, 0.45)';
      ctx.shadowBlur = 4;

      ctx.beginPath();
      for (const [a, b] of HAND_CONNECTIONS) {
        const p1 = lms[a];
        const p2 = lms[b];
        ctx.moveTo(p1.x * w, p1.y * h);
        ctx.lineTo(p2.x * w, p2.y * h);
      }
      ctx.stroke();

      // Bright lime-green 21 landmark dots
      ctx.shadowBlur = 6;
      const dotR = Math.max(3.6, w / 220);
      for (let i = 0; i < lms.length; i++) {
        const p = lms[i];
        const isPinchFinger = i === 4 || i === 8;
        ctx.shadowColor =
          hand.isPinching && isPinchFinger
            ? 'rgba(255,255,255,0.95)'
            : 'rgba(120, 255, 54, 0.75)';
        ctx.fillStyle =
          hand.isPinching && isPinchFinger ? '#FFFFFF' : '#78FF36';
        ctx.beginPath();
        ctx.arc(
          p.x * w,
          p.y * h,
          hand.isPinching && isPinchFinger ? dotR * 1.32 : dotR,
          0,
          Math.PI * 2
        );
        ctx.fill();
      }

      // Highlight pinch contact halo
      if (hand.isPinching) {
        ctx.shadowColor = 'rgba(216, 208, 255, 0.9)';
        ctx.shadowBlur = 16;
        ctx.strokeStyle = 'rgba(255,255,255,0.9)';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.arc(
          hand.pinchPoint.x * w,
          hand.pinchPoint.y * h,
          dotR * 2.8,
          0,
          Math.PI * 2
        );
        ctx.stroke();
      }

      ctx.restore();
    };

    const processGestures = (hands: TrackedHand[], nowMs: number, w: number, h: number) => {
      const currentMappings = mappingsRef.current;
      const currentStrings = stringsRef.current;
      const trackCfg = trackingRef.current;
      const flickThresholdPx = Math.max(260, 1100 - trackCfg.flickSensitivity * 760);

      // 1. Two-hand pinch pull creates a live glowing air string
      const pinchMapping = currentMappings.find(
        (m) => m.gesture === 'two_hand_pinch' && m.enabled
      );
      if (pinchMapping && hands.length >= 2 && hands[0].isPinching && hands[1].isPinching) {
        const p1 = hands[0].pinchPoint;
        const p2 = hands[1].pinchPoint;
        const normLen = Math.hypot(p1.x - p2.x, p1.y - p2.y);
        const midi = spanLengthToMidi(normLen, rootNoteRef.current, scaleRef.current);
        const note = midiToNoteName(midi);

        if (!bothPinchRef.current.active) {
          pushLog('both hands pinch', 'pull string', 'pinch');
          const nextColor =
            STRING_COLORS_CYCLE[stringCountColorRef.current % STRING_COLORS_CYCLE.length];
          stringCountColorRef.current += 1;
          bothPinchRef.current = {
            active: true,
            p1,
            p2,
            midi,
            note,
            color: nextColor,
          };
        } else {
          bothPinchRef.current.p1 = p1;
          bothPinchRef.current.p2 = p2;
          bothPinchRef.current.midi = midi;
          bothPinchRef.current.note = note;
        }
      } else if (bothPinchRef.current.active) {
        const { p1, p2, midi, note, color } = bothPinchRef.current;
        const pxLen = Math.round(Math.hypot((p2.x - p1.x) * w, (p2.y - p1.y) * h));
        bothPinchRef.current.active = false;
        if (pxLen > 56) {
          const newStr: AirString = {
            id: `str_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
            p1: { ...p1 },
            p2: { ...p2 },
            note,
            midi,
            soundId: pinchMapping?.soundId || 'air_harp',
            color,
            gain: pinchMapping?.volume ?? 0.9,
          };
          onAddStringRef.current(newStr);
          exciteString(newStr, 950, 0.5, w, h, true);
          pushLog(
            `let go, ${pxLen} px`,
            `string ${currentStrings.length + 1} is ${note}`,
            'string'
          );
        }
      }

      // 2. Flick/swipe fingertip crossing any suspended air string
      const flickEnabled = currentMappings.some(
        (m) => m.gesture === 'string_flick' && m.enabled
      );
      hands.forEach((hand) => {
        const key = `${hand.handedness}_${hand.id}`;
        const prev = prevHandsRef.current.get(key);
        const curIndex = hand.indexTip;
        const curMiddle: Point2D = {
          x: hand.landmarks[12].x,
          y: hand.landmarks[12].y,
        };

        if (flickEnabled && prev && !bothPinchRef.current.active) {
          currentStrings.forEach((str) => {
            const crossIdx = segmentCrossParam(prev.index, curIndex, str.p1, str.p2);
            const crossMid =
              crossIdx === null
                ? segmentCrossParam(prev.middle, curMiddle, str.p1, str.p2)
                : null;
            const param = crossIdx ?? crossMid;
            if (param !== null) {
              const speedPx = Math.max(
                hand.indexSpeedPx,
                Math.hypot(
                  (curIndex.x - prev.index.x) * w,
                  (curIndex.y - prev.index.y) * h
                ) * 35
              );
              if (speedPx >= flickThresholdPx * 0.55) {
                exciteString(str, Math.max(speedPx, 520), param, w, h);
              }
            }
          });
        }

        prevHandsRef.current.set(key, { index: curIndex, middle: curMiddle });

        // 3. Continuous & discrete mapped pose gestures (with 180ms dwell stability)
        const poseSlotKey = `${hand.handedness}_${hand.id}`;
        const prevHold = poseHoldRef.current.get(poseSlotKey);
        if (!prevHold || prevHold.pose !== hand.pose) {
          poseHoldRef.current.set(poseSlotKey, {
            pose: hand.pose,
            sinceMs: nowMs,
            fired: false,
          });
        }
        const activeHold = poseHoldRef.current.get(poseSlotKey)!;
        const holdDurationMs = nowMs - activeHold.sinceMs;

        currentMappings.forEach((map) => {
          if (!map.enabled) return;

          if (
            (map.gesture === 'left_open_palm' &&
              hand.handedness === 'Left' &&
              hand.pose === 'open_palm') ||
            (map.gesture === 'right_open_palm' &&
              hand.handedness === 'Right' &&
              hand.pose === 'open_palm')
          ) {
            const height01 = Math.max(0, Math.min(1, 1 - hand.palmCenter.y));
            if (map.action === 'sweep_filter') {
              audioEngine.setRealtimeFilter(height01);
            } else if (map.action === 'sweep_reverb') {
              audioEngine.setRealtimeReverb(height01);
            }
            return;
          }

          const matchesDiscrete =
            (map.gesture === 'left_fist' &&
              hand.handedness === 'Left' &&
              hand.pose === 'fist') ||
            (map.gesture === 'right_fist' &&
              hand.handedness === 'Right' &&
              hand.pose === 'fist') ||
            (map.gesture === 'peace_sign' && hand.pose === 'peace') ||
            (map.gesture === 'single_pinch_hold' &&
              hand.isPinching &&
              hands.length === 1);

          // Require pose held stably for >= 180ms before firing discrete action
          if (matchesDiscrete && holdDurationMs >= 180 && !activeHold.fired) {
            const cdKey = `${map.id}_${hand.handedness}`;
            const lastAt = gestureCooldownRef.current.get(cdKey) ?? 0;
            if (nowMs - lastAt > 650) {
              gestureCooldownRef.current.set(cdKey, nowMs);
              activeHold.fired = true;
              if (map.action === 'mute_all') {
                audioEngine.muteAll();
                vibrationsRef.current.clear();
                pushLog(`${hand.handedness.toLowerCase()} fist`, 'mute all', 'gesture');
              } else {
                void audioEngine.triggerSound(
                  map.soundId,
                  noteNameToMidi(map.note),
                  0.82,
                  map.volume
                );
                onActiveNoteRef.current?.(map.note);
                pushLog(`${map.name.toLowerCase()}`, `play ${map.note}`, 'gesture');
              }
            }
          }
        });
      });

      // Clean departed hands from previous frame & pose hold maps
      const activeKeys = new Set(hands.map((hd) => `${hd.handedness}_${hd.id}`));
      for (const k of Array.from(prevHandsRef.current.keys())) {
        if (!activeKeys.has(k)) prevHandsRef.current.delete(k);
      }
      for (const k of Array.from(poseHoldRef.current.keys())) {
        if (!activeKeys.has(k)) poseHoldRef.current.delete(k);
      }
    };

    const render = (nowMs: number) => {
      const dt = Math.min(0.05, Math.max(0.001, (nowMs - lastFrameTime) / 1000));
      lastFrameTime = nowMs;

      const w = canvas.width;
      const h = canvas.height;
      const video = videoRef.current;
      const trackCfg = trackingRef.current;

      ctx.clearRect(0, 0, w, h);

      // Draw video background (cover crop) or sleek studio dark stage
      if (cameraEnabledRef.current && video && video.readyState >= 2) {
        const vw = video.videoWidth || 1280;
        const vh = video.videoHeight || 720;
        const scaleFactor = Math.max(w / vw, h / vh);
        const dw = vw * scaleFactor;
        const dh = vh * scaleFactor;
        const dx = (w - dw) * 0.5;
        const dy = (h - dh) * 0.5;

        ctx.save();
        if (trackCfg.mirrorVideo) {
          ctx.translate(w, 0);
          ctx.scale(-1, 1);
        }
        ctx.drawImage(video, dx, dy, dw, dh);
        ctx.restore();

        // Subtle vignette to keep white pitch labels & glowing strings crisp
        const vig = ctx.createRadialGradient(
          w * 0.5,
          h * 0.5,
          w * 0.25,
          w * 0.5,
          h * 0.5,
          w * 0.72
        );
        vig.addColorStop(0, 'rgba(0,0,0,0)');
        vig.addColorStop(1, 'rgba(6,8,14,0.34)');
        ctx.fillStyle = vig;
        ctx.fillRect(0, 0, w, h);

        // Run MediaPipe ML hand detection with exact cover-crop projection
        if (trackerRef.current?.isLoaded()) {
          const detected = trackerRef.current.detect(video, nowMs, trackCfg, {
            dx,
            dy,
            dw,
            dh,
            canvasW: w,
            canvasH: h,
          });
          if (detected !== null) {
            latestHandsRef.current = detected;
            const curCount = detected.length;
            if (curCount > stableHandCountRef.current) {
              if (nowMs - lastHandDropMsRef.current > 350) {
                pushLog('new hand, 21 points', 'follow it', 'default');
              }
              stableHandCountRef.current = curCount;
            } else if (curCount < stableHandCountRef.current) {
              if (lastHandDropMsRef.current === 0) {
                lastHandDropMsRef.current = nowMs;
              } else if (nowMs - lastHandDropMsRef.current > 350) {
                pushLog('hand left frame', 'let it go', 'default');
                stableHandCountRef.current = curCount;
                lastHandDropMsRef.current = 0;
              }
            } else {
              lastHandDropMsRef.current = 0;
            }
            processGestures(detected, nowMs, w, h);
          }
        }
      } else {
        // Sleek dark obsidian studio canvas with subtle acoustic reference grid
        const bg = ctx.createRadialGradient(
          w * 0.5,
          h * 0.44,
          40,
          w * 0.5,
          h * 0.5,
          Math.max(w, h) * 0.72
        );
        bg.addColorStop(0, '#141925');
        bg.addColorStop(0.55, '#0D1018');
        bg.addColorStop(1, '#07090E');
        ctx.fillStyle = bg;
        ctx.fillRect(0, 0, w, h);

        // Delicate calibration grid hairlines
        ctx.strokeStyle = 'rgba(148, 163, 184, 0.055)';
        ctx.lineWidth = 1;
        const step = Math.round(Math.max(48, w / 20));
        ctx.beginPath();
        for (let gx = step; gx < w; gx += step) {
          ctx.moveTo(gx, 0);
          ctx.lineTo(gx, h);
        }
        for (let gy = step; gy < h; gy += step) {
          ctx.moveTo(0, gy);
          ctx.lineTo(w, gy);
        }
        ctx.stroke();
      }

      // Advance string vibrations
      vibrationsRef.current.forEach((vib, id) => {
        vib.phase += dt * vib.frequency;
        vib.amplitude *= Math.pow(vib.decay, dt * 60);
        if (vib.amplitude < 0.18) {
          vibrationsRef.current.delete(id);
        }
      });

      // Render all suspended glowing air strings
      stringsRef.current.forEach((str) => {
        drawGlowingString(
          str.p1.x * w,
          str.p1.y * h,
          str.p2.x * w,
          str.p2.y * h,
          str.color,
          str.note,
          vibrationsRef.current.get(str.id),
          false,
          trackCfg.showNoteLabels
        );
      });

      // Render active two-hand pinch string preview
      if (bothPinchRef.current.active) {
        const bp = bothPinchRef.current;
        drawGlowingString(
          bp.p1.x * w,
          bp.p1.y * h,
          bp.p2.x * w,
          bp.p2.y * h,
          bp.color,
          bp.note,
          undefined,
          true,
          true
        );
      }

      // Render mouse/pointer drag string preview
      if (pointerStateRef.current.down && pointerStateRef.current.mode === 'draw') {
        const ps = pointerStateRef.current;
        drawGlowingString(
          ps.start.x * w,
          ps.start.y * h,
          ps.last.x * w,
          ps.last.y * h,
          STRING_COLORS_CYCLE[stringCountColorRef.current % STRING_COLORS_CYCLE.length],
          ps.previewNote,
          undefined,
          true,
          true
        );
      }

      // Render spark particles
      if (sparksRef.current.length > 0) {
        ctx.save();
        for (let i = sparksRef.current.length - 1; i >= 0; i--) {
          const sp = sparksRef.current[i];
          sp.x += sp.vx * dt;
          sp.y += sp.vy * dt;
          sp.vy += 170 * dt; // subtle gravity drift
          sp.life -= dt / sp.maxLife;
          if (sp.life <= 0) {
            sparksRef.current.splice(i, 1);
            continue;
          }
          ctx.globalAlpha = Math.max(0, sp.life);
          ctx.fillStyle = sp.color;
          ctx.shadowColor = sp.color;
          ctx.shadowBlur = 8;
          ctx.beginPath();
          ctx.arc(sp.x, sp.y, sp.size * (0.4 + sp.life * 0.6), 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      }

      // Render ML tracked hand skeletons on top of strings for crisp depth
      if (trackCfg.showSkeleton && latestHandsRef.current.length > 0) {
        latestHandsRef.current.forEach((hand) => {
          drawHandSkeleton(hand, w, h);
        });
      }

      // FPS & throttled HUD sync (~6 Hz so React never slows down 60fps canvas)
      frameCountRef.current += 1;
      if (nowMs - fpsTimerRef.current >= 500) {
        const fps = Math.round(
          (frameCountRef.current * 1000) / (nowMs - fpsTimerRef.current)
        );
        frameCountRef.current = 0;
        fpsTimerRef.current = nowMs;
        setHudFps(fps);
      }

      if (nowMs - lastHudFlushRef.current >= 160) {
        lastHudFlushRef.current = nowMs;
        setHudHands(latestHandsRef.current.length);
        if (pendingLogsRef.current.length > 0) {
          const batch = pendingLogsRef.current.splice(0);
          setHudLogs((prev) => [...prev, ...batch].slice(-7));
        }
      }

      rafId = requestAnimationFrame(render);
    };

    rafId = requestAnimationFrame(render);
    return () => {
      cancelAnimationFrame(rafId);
      if (resizeRafId) cancelAnimationFrame(resizeRafId);
      resizeObs.disconnect();
    };
  }, [exciteString, pushLog]);

  // Interactive Pointer / Touch Play (swipe to pluck existing strings, drag in open space to create new glowing strings!)
  const getNormPoint = (e: ReactPointerEvent<HTMLCanvasElement>): Point2D => {
    const rect = e.currentTarget.getBoundingClientRect();
    return {
      x: Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width)),
      y: Math.max(0, Math.min(1, (e.clientY - rect.top) / rect.height)),
    };
  };

  const handlePointerDown = (e: ReactPointerEvent<HTMLCanvasElement>) => {
    void audioEngine.ensureContext();
    const p = getNormPoint(e);
    e.currentTarget.setPointerCapture(e.pointerId);

    // If clicking near an existing string, pluck it directly & enter strum mode
    let hit: { str: AirString; u: number; dist: number } | null = null;
    for (const s of stringsRef.current) {
      const res = pointToSegmentDistance(p, s.p1, s.p2);
      if (res.dist < 0.032 && (!hit || res.dist < hit.dist)) {
        hit = { str: s, u: res.u, dist: res.dist };
      }
    }

    if (hit) {
      const canvas = canvasRef.current;
      exciteString(hit.str, 1300, hit.u, canvas?.width ?? 1280, canvas?.height ?? 720, true);
      pointerStateRef.current = {
        down: true,
        mode: 'strum',
        start: p,
        last: p,
        lastTime: performance.now(),
        previewNote: '',
        previewMidi: 60,
      };
      return;
    }

    // Shift+drag or dragging in empty space creates a new glowing air string
    pointerStateRef.current = {
      down: true,
      mode: 'draw',
      start: p,
      last: p,
      lastTime: performance.now(),
      previewNote: 'Ab4',
      previewMidi: 68,
    };
  };

  const handlePointerMove = (e: ReactPointerEvent<HTMLCanvasElement>) => {
    const p = getNormPoint(e);
    const ps = pointerStateRef.current;
    const now = performance.now();
    const canvas = canvasRef.current;
    const cw = canvas?.width ?? 1280;
    const ch = canvas?.height ?? 720;

    if (!ps.down) {
      // Hover-flick across strings with mouse movement feels super natural!
      if (ps.lastTime > 0) {
        const dt = Math.max(0.008, (now - ps.lastTime) / 1000);
        const speedPx = Math.hypot((p.x - ps.last.x) * cw, (p.y - ps.last.y) * ch) / dt;
        if (speedPx > 540) {
          stringsRef.current.forEach((str) => {
            const param = segmentCrossParam(ps.last, p, str.p1, str.p2);
            if (param !== null) {
              exciteString(str, speedPx * 0.72, param, cw, ch);
            }
          });
        }
      }
      ps.last = p;
      ps.lastTime = now;
      return;
    }

    if (ps.mode === 'strum') {
      const dt = Math.max(0.008, (now - ps.lastTime) / 1000);
      const speedPx = Math.hypot((p.x - ps.last.x) * cw, (p.y - ps.last.y) * ch) / dt;
      stringsRef.current.forEach((str) => {
        const param = segmentCrossParam(ps.last, p, str.p1, str.p2);
        if (param !== null) {
          exciteString(str, Math.max(680, speedPx), param, cw, ch);
        }
      });
    } else if (ps.mode === 'draw') {
      const len = Math.hypot(p.x - ps.start.x, p.y - ps.start.y);
      const midi = spanLengthToMidi(len, rootNoteRef.current, scaleRef.current);
      ps.previewMidi = midi;
      ps.previewNote = midiToNoteName(midi);
    }

    ps.last = p;
    ps.lastTime = now;
  };

  const handlePointerUp = () => {
    const ps = pointerStateRef.current;
    if (ps.down && ps.mode === 'draw') {
      const canvas = canvasRef.current;
      const cw = canvas?.width ?? 1280;
      const ch = canvas?.height ?? 720;
      const pxLen = Math.round(
        Math.hypot((ps.last.x - ps.start.x) * cw, (ps.last.y - ps.start.y) * ch)
      );
      if (pxLen > 52) {
        const color =
          STRING_COLORS_CYCLE[stringCountColorRef.current % STRING_COLORS_CYCLE.length];
        stringCountColorRef.current += 1;
        const pinchMap = mappingsRef.current.find((m) => m.gesture === 'two_hand_pinch');
        const newStr: AirString = {
          id: `str_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
          p1: { ...ps.start },
          p2: { ...ps.last },
          note: ps.previewNote,
          midi: ps.previewMidi,
          soundId: pinchMap?.soundId || 'air_harp',
          color,
          gain: 0.9,
        };
        onAddString(newStr);
        exciteString(newStr, 1080, 0.5, cw, ch, true);
        pushLog(`let go, ${pxLen} px`, `string is ${ps.previewNote}`, 'string');
      }
    }
    ps.down = false;
    ps.mode = null;
  };

  const displayedError = cameraError || stageHint;

  return (
    <div className="flex flex-col gap-3 h-full min-h-[460px]">
      {/* Main Interactive Camera / Air-String Canvas Stage */}
      <div
        ref={containerRef}
        className="relative flex-1 min-h-[380px] w-full overflow-hidden rounded-xl border border-[#1E2532] bg-[#07090E]"
      >
        <video
          ref={videoRef}
          playsInline
          muted
          autoPlay
          className="hidden"
        />

        <canvas
          ref={canvasRef}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerUp}
          className="absolute inset-0 block h-full w-full cursor-crosshair touch-none"
        />

        {/* Subtle empty-stage prompt when camera is off */}
        {!cameraEnabled && (
          <div className="pointer-events-none absolute top-4 left-4 right-4 flex items-center justify-between gap-4">
            <div className="text-xs text-slate-300/90 bg-[#080A0F]/75 backdrop-blur-sm border border-white/10 rounded-lg px-3 py-1.5">
              Drag anywhere to stretch a string · Swipe across to pluck
            </div>
            {displayedError && (
              <div className="text-xs text-amber-200 bg-amber-950/80 border border-amber-500/30 rounded-lg px-3 py-1.5">
                {displayedError}
              </div>
            )}
          </div>
        )}

        {/* Loading indicator strictly while downloading ML model */}
        {cameraEnabled && (cameraLoading || modelStatus === 'loading') && (
          <div className="pointer-events-none absolute top-4 left-4 text-xs text-slate-200 bg-[#080A0F]/80 backdrop-blur-sm border border-white/15 rounded-lg px-3 py-1.5">
            Loading hand tracking model...
          </div>
        )}

        {/* Crisp Live Tracking Console Overlay (matches reference screenshots) */}
        {tracking.showTrackingHud && (
          <div className="pointer-events-none absolute bottom-3 right-3 w-[284px] sm:w-[310px] rounded-md border border-white/25 bg-[#05060A]/88 backdrop-blur-sm font-mono text-[11px] leading-[1.42] text-slate-200 shadow-2xl">
            <div className="flex items-center justify-between border-b border-white/20 px-2.5 py-1 text-[11px] text-slate-100">
              <span>live tracking</span>
              <span className="tabular-nums text-slate-300">{hudFps} fps</span>
            </div>
            <div className="flex items-center gap-3 border-b border-white/12 px-2.5 py-1 text-[10.5px] tabular-nums text-slate-300">
              <span>hands <strong className="text-white">{hudHands}</strong></span>
              <span>points <strong className="text-white">{hudHands * 21}</strong></span>
              <span>strings <strong className="text-white">{strings.length}</strong></span>
            </div>
            <div className="px-2.5 py-1.5 space-y-0.5 max-h-[124px] overflow-hidden">
              {hudLogs.map((entry) => {
                const leftColor =
                  entry.tone === 'flick'
                    ? 'text-[#E9D5FF]'
                    : entry.tone === 'pinch'
                      ? 'text-[#C4B5FD]'
                      : entry.tone === 'string'
                        ? 'text-[#D9F99D]'
                        : entry.tone === 'gesture'
                          ? 'text-[#FDE68A]'
                          : 'text-slate-300';
                return (
                  <div
                    key={entry.id}
                    className="flex items-center justify-between gap-2 whitespace-nowrap overflow-hidden"
                  >
                    <span className={`truncate ${leftColor}`}>&gt; {entry.left}</span>
                    <span className="shrink-0 text-slate-400">→ {entry.right}</span>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>

      {/* Compact Stage Toolbar below canvas */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#1E2532] bg-[#0D1119] px-3 py-2">
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={onToggleCamera}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
              cameraEnabled
                ? 'bg-[#84FF4D]/15 text-[#84FF4D] border border-[#84FF4D]/35 hover:bg-[#84FF4D]/25'
                : 'bg-[#171D2B] text-slate-200 border border-[#252D3F] hover:bg-[#1E2638]'
            }`}
          >
            {cameraEnabled ? <CameraOff className="h-3.5 w-3.5" /> : <Camera className="h-3.5 w-3.5" />}
            <span>{cameraEnabled ? 'Camera On' : 'Start Camera'}</span>
          </button>

          <button
            type="button"
            onClick={onToggleMute}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer border ${
              muted
                ? 'bg-rose-500/15 text-rose-300 border-rose-500/35 hover:bg-rose-500/25'
                : 'bg-[#171D2B] text-slate-200 border-[#252D3F] hover:bg-[#1E2638]'
            }`}
          >
            {muted ? <VolumeX className="h-3.5 w-3.5" /> : <Volume2 className="h-3.5 w-3.5" />}
            <span>{muted ? 'Muted' : 'Audio On'}</span>
          </button>

          <button
            type="button"
            onClick={onAddDemoString}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#171D2B] border border-[#252D3F] px-3 py-1.5 text-xs font-medium text-slate-200 hover:bg-[#1E2638] whitespace-nowrap shrink-0 transition-colors cursor-pointer"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>Add String</span>
          </button>

          <button
            type="button"
            onClick={onClearStrings}
            disabled={strings.length === 0}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#171D2B] border border-[#252D3F] px-3 py-1.5 text-xs font-medium text-slate-300 hover:text-white hover:bg-[#1E2638] disabled:opacity-40 whitespace-nowrap shrink-0 transition-colors cursor-pointer"
          >
            <Trash2 className="h-3.5 w-3.5" />
            <span>Clear</span>
          </button>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => onUpdateTracking({ showSkeleton: !tracking.showSkeleton })}
            className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer border ${
              tracking.showSkeleton
                ? 'bg-[#1C2434] text-slate-100 border-[#2E384D]'
                : 'bg-transparent text-slate-400 border-transparent hover:text-slate-200'
            }`}
            title="Toggle hand skeleton overlay"
          >
            {tracking.showSkeleton ? <Eye className="h-3.5 w-3.5" /> : <EyeOff className="h-3.5 w-3.5" />}
            <span>Skeleton</span>
          </button>

          <button
            type="button"
            onClick={() => onUpdateTracking({ showTrackingHud: !tracking.showTrackingHud })}
            className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer border ${
              tracking.showTrackingHud
                ? 'bg-[#1C2434] text-slate-100 border-[#2E384D]'
                : 'bg-transparent text-slate-400 border-transparent hover:text-slate-200'
            }`}
            title="Toggle live gesture console"
          >
            <Terminal className="h-3.5 w-3.5" />
            <span>Readout</span>
          </button>

          <button
            type="button"
            onClick={() => onUpdateTracking({ mirrorVideo: !tracking.mirrorVideo })}
            className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer border ${
              tracking.mirrorVideo
                ? 'bg-[#1C2434] text-slate-100 border-[#2E384D]'
                : 'bg-transparent text-slate-400 border-transparent hover:text-slate-200'
            }`}
            title="Mirror webcam horizontally"
          >
            <FlipHorizontal2 className="h-3.5 w-3.5" />
            <span>Mirror</span>
          </button>
        </div>
      </div>
    </div>
  );
}
