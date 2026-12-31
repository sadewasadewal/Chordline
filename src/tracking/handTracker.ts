import { FilesetResolver, HandLandmarker } from '@mediapipe/tasks-vision';
import type {
  HandPose,
  Landmark3D,
  Point2D,
  TrackedHand,
  TrackingSettings,
} from '../types/instrument';

export const HAND_CONNECTIONS: ReadonlyArray<readonly [number, number]> = [
  // Thumb
  [0, 1], [1, 2], [2, 3], [3, 4],
  // Index
  [0, 5], [5, 6], [6, 7], [7, 8],
  // Middle
  [0, 9], [9, 10], [10, 11], [11, 12],
  // Ring
  [0, 13], [13, 14], [14, 15], [15, 16],
  // Pinky
  [0, 17], [17, 18], [18, 19], [19, 20],
  // Palm arch & thumb base bridge for full-hand coverage
  [1, 5], [5, 9], [9, 13], [13, 17],
];

export interface VideoCropRect {
  dx: number;
  dy: number;
  dw: number;
  dh: number;
  canvasW: number;
  canvasH: number;
}

const MODEL_URL =
  'https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task';

function dist2D(a: Point2D, b: Point2D): number {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

function dist3D(a: Landmark3D, b: Landmark3D): number {
  return Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
}

function vecAngleDeg(a: Landmark3D, b: Landmark3D, c: Landmark3D): number {
  // Angle at vertex b formed by segments b->a and b->c
  const bax = a.x - b.x;
  const bay = a.y - b.y;
  const baz = a.z - b.z;
  const bcx = c.x - b.x;
  const bcy = c.y - b.y;
  const bcz = c.z - b.z;
  const denom = Math.hypot(bax, bay, baz) * Math.hypot(bcx, bcy, bcz);
  if (denom < 1e-6) return 180;
  const cos = Math.max(-1, Math.min(1, (bax * bcx + bay * bcy + baz * bcz) / denom));
  return (Math.acos(cos) * 180) / Math.PI;
}

/**
 * Classifies hand pose using MediaPipe 3D metric world landmarks when available,
 * combining joint curl angles with tip-to-wrist reach ratios so open palms,
 * tilted hands, and partial movements never falsely fire fist or peace gestures.
 */
function classifyPose3D(lms: Landmark3D[], isPinching: boolean): HandPose {
  if (isPinching) return 'pinch';
  const wrist = lms[0];

  const fingerState = (mcp: number, pip: number, dip: number, tip: number) => {
    const pipAngle = vecAngleDeg(lms[mcp], lms[pip], lms[dip]);
    const dipAngle = vecAngleDeg(lms[pip], lms[dip], lms[tip]);
    const tipToWrist = dist3D(lms[tip], wrist);
    const pipToWrist = dist3D(lms[pip], wrist);
    const mcpToWrist = dist3D(lms[mcp], wrist);

    const extended =
      pipAngle > 142 &&
      dipAngle > 140 &&
      tipToWrist > pipToWrist * 1.12;
    const curled =
      pipAngle < 118 &&
      tipToWrist < Math.max(pipToWrist * 1.02, mcpToWrist * 1.15);

    return { extended, curled };
  };

  const index = fingerState(5, 6, 7, 8);
  const middle = fingerState(9, 10, 11, 12);
  const ring = fingerState(13, 14, 15, 16);
  const pinky = fingerState(17, 18, 19, 20);

  // Thumb check: extended away from palm index MCP
  const thumbSpan = dist3D(lms[4], lms[5]);
  const palmWidth = Math.max(0.01, dist3D(lms[5], lms[17]));
  const thumbExtended = thumbSpan / palmWidth > 0.62;

  if (index.extended && middle.extended && ring.extended && pinky.extended) {
    return 'open_palm';
  }
  if (
    index.curled &&
    middle.curled &&
    ring.curled &&
    pinky.curled &&
    !thumbExtended
  ) {
    return 'fist';
  }
  if (index.extended && middle.extended && ring.curled && pinky.curled) {
    return 'peace';
  }
  if (index.extended && middle.curled && ring.curled && pinky.curled) {
    return 'point';
  }
  return 'neutral';
}

interface SmoothedSlot {
  landmarks: Landmark3D[];
  lastIndexTip: Point2D;
  lastTime: number;
  lastSeenMs: number;
  lastPinchState: boolean;
  handedness: 'Left' | 'Right';
}

export class HandTracker {
  private landmarker: HandLandmarker | null = null;
  private initPromise: Promise<void> | null = null;
  private slots = new Map<string, SmoothedSlot>();
  private lastVideoTime = -1;
  private lastDetectTimestampMs = 0;

  public isLoaded(): boolean {
    return this.landmarker !== null;
  }

  public async init(): Promise<void> {
    if (this.landmarker) return;
    if (this.initPromise) return this.initPromise;

    this.initPromise = (async () => {
      const vision = await FilesetResolver.forVisionTasks('/mediapipe/wasm');
      try {
        this.landmarker = await HandLandmarker.createFromOptions(vision, {
          baseOptions: {
            modelAssetPath: MODEL_URL,
            delegate: 'GPU',
          },
          runningMode: 'VIDEO',
          numHands: 2,
          minHandDetectionConfidence: 0.6,
          minHandPresenceConfidence: 0.6,
          minTrackingConfidence: 0.58,
        });
      } catch {
        // Automatic CPU fallback for devices/sandboxes without WebGL2 GPU delegate
        this.landmarker = await HandLandmarker.createFromOptions(vision, {
          baseOptions: {
            modelAssetPath: MODEL_URL,
            delegate: 'CPU',
          },
          runningMode: 'VIDEO',
          numHands: 2,
          minHandDetectionConfidence: 0.6,
          minHandPresenceConfidence: 0.6,
          minTrackingConfidence: 0.58,
        });
      }
    })();

    try {
      await this.initPromise;
    } catch (err) {
      this.initPromise = null;
      throw err;
    }
  }

  public resetSmoothing(): void {
    this.slots.clear();
    this.lastVideoTime = -1;
    this.lastDetectTimestampMs = 0;
  }

  public detect(
    video: HTMLVideoElement,
    nowMs: number,
    settings: TrackingSettings,
    crop: VideoCropRect
  ): TrackedHand[] | null {
    if (!this.landmarker || video.readyState < 2) return null;
    if (video.currentTime === this.lastVideoTime) return null;
    this.lastVideoTime = video.currentTime;

    // Ensure strictly monotonic timestamp for MediaPipe VIDEO mode
    const safeTs =
      nowMs > this.lastDetectTimestampMs
        ? nowMs
        : this.lastDetectTimestampMs + 1;
    this.lastDetectTimestampMs = safeTs;

    const result = this.landmarker.detectForVideo(video, safeTs);
    if (!result.landmarks || result.landmarks.length === 0) {
      // Keep smoothing slots briefly for single-frame dropouts
      for (const [key, slot] of Array.from(this.slots.entries())) {
        if (nowMs - slot.lastSeenMs > 180) {
          this.slots.delete(key);
        }
      }
      return [];
    }

    const usedSlots = new Set<string>();
    const hands: TrackedHand[] = [];
    const baseAlpha = Math.max(0.18, Math.min(0.92, settings.smoothing));

    result.landmarks.forEach((rawLandmarks, idx) => {
      const rawHandedness =
        result.handednesses?.[idx]?.[0]?.categoryName === 'Left'
          ? 'Left'
          : 'Right';
      // Flip handedness label when mirrored like a selfie camera
      const displayHandedness: 'Left' | 'Right' = settings.mirrorVideo
        ? rawHandedness === 'Left'
          ? 'Right'
          : 'Left'
        : rawHandedness;

      // Project raw video landmarks through the EXACT same cover-crop rectangle
      // used by ctx.drawImage(video, dx, dy, dw, dh) so the skeleton covers the
      // full hand accurately from wrist to every fingertip on any aspect ratio!
      const transformed: Landmark3D[] = rawLandmarks.map((lm) => {
        const videoX = settings.mirrorVideo ? 1 - lm.x : lm.x;
        const canvasX = crop.dx + videoX * crop.dw;
        const canvasY = crop.dy + lm.y * crop.dh;
        return {
          x: canvasX / crop.canvasW,
          y: canvasY / crop.canvasH,
          z: lm.z,
        };
      });

      // Match against nearest existing slot so handedness swaps don't jump
      const curWrist = transformed[0];
      let matchedKey: string | null = null;
      let bestDist = 0.22;
      for (const [key, slot] of this.slots.entries()) {
        if (usedSlots.has(key)) continue;
        const d = dist2D(curWrist, slot.landmarks[0]);
        if (d < bestDist) {
          bestDist = d;
          matchedKey = key;
        }
      }
      const slotKey = matchedKey ?? `${displayHandedness}_${idx}_${Math.round(nowMs)}`;
      usedSlots.add(slotKey);

      const prev = matchedKey ? this.slots.get(matchedKey) : undefined;
      let smoothed: Landmark3D[];
      let indexVelocity: Point2D = { x: 0, y: 0 };
      let indexSpeedPx = 0;

      if (prev && prev.landmarks.length === 21) {
        const dt = Math.max(0.008, (nowMs - prev.lastTime) / 1000);
        // Compute max tip displacement for responsive velocity-adaptive smoothing
        const rawTip = transformed[8];
        const moveDist = Math.max(
          dist2D(rawTip, prev.landmarks[8]),
          dist2D(transformed[4], prev.landmarks[4]),
          dist2D(transformed[12], prev.landmarks[12])
        );
        // High precision lock when still, near-zero lag during fast hand motion
        const adaptiveAlpha = Math.min(0.96, baseAlpha + moveDist * 6.5);

        smoothed = transformed.map((lm, i) => {
          const p = prev.landmarks[i];
          return {
            x: p.x + (lm.x - p.x) * adaptiveAlpha,
            y: p.y + (lm.y - p.y) * adaptiveAlpha,
            z: p.z + (lm.z - p.z) * adaptiveAlpha,
          };
        });

        const curTip = smoothed[8];
        indexVelocity = {
          x: (curTip.x - prev.lastIndexTip.x) / dt,
          y: (curTip.y - prev.lastIndexTip.y) / dt,
        };
        indexSpeedPx = Math.hypot(
          indexVelocity.x * crop.canvasW,
          indexVelocity.y * crop.canvasH
        );
      } else {
        smoothed = transformed;
      }

      // Prefer MediaPipe 3D worldLandmarks (metric, rotation & crop invariant)
      // for rock-solid pinch distance and gesture pose classification!
      const worldLms = result.worldLandmarks?.[idx];
      const metricLms: Landmark3D[] =
        worldLms && worldLms.length === 21 ? worldLms : smoothed;

      const palmScale3D = Math.max(
        0.02,
        dist3D(metricLms[0], metricLms[9])
      );
      const pinchDistance =
        dist3D(metricLms[4], metricLms[8]) / palmScale3D;

      const prevPinching = prev?.lastPinchState ?? false;
      const enterThreshold = settings.pinchThreshold * 4.5;
      const exitThreshold = enterThreshold * 1.38;
      const isPinching = prevPinching
        ? pinchDistance < exitThreshold
        : pinchDistance < enterThreshold;

      const pinchPoint: Point2D = {
        x: (smoothed[4].x + smoothed[8].x) * 0.5,
        y: (smoothed[4].y + smoothed[8].y) * 0.5,
      };

      const palmCenter: Point2D = {
        x: (smoothed[0].x + smoothed[5].x + smoothed[17].x) / 3,
        y: (smoothed[0].y + smoothed[5].y + smoothed[17].y) / 3,
      };

      const pose = classifyPose3D(metricLms, isPinching);

      this.slots.set(slotKey, {
        landmarks: smoothed,
        lastIndexTip: { x: smoothed[8].x, y: smoothed[8].y },
        lastTime: nowMs,
        lastSeenMs: nowMs,
        lastPinchState: isPinching,
        handedness: displayHandedness,
      });

      hands.push({
        id: idx,
        handedness: displayHandedness,
        landmarks: smoothed,
        pinchDistance,
        isPinching,
        pinchPoint,
        indexTip: { x: smoothed[8].x, y: smoothed[8].y },
        indexVelocity,
        indexSpeedPx,
        pose,
        palmCenter,
      });
    });

    // Expire departed slots after grace period
    for (const [key, slot] of Array.from(this.slots.entries())) {
      if (!usedSlots.has(key) && nowMs - slot.lastSeenMs > 180) {
        this.slots.delete(key);
      }
    }

    return hands;
  }

  public dispose(): void {
    this.landmarker?.close();
    this.landmarker = null;
    this.initPromise = null;
    this.slots.clear();
  }
}

/**
 * Checks whether segment (a -> b) crosses segment (c -> d).
 * Returns intersection parameter t along (c -> d) in [0..1], or null.
 */
export function segmentCrossParam(
  a: Point2D,
  b: Point2D,
  c: Point2D,
  d: Point2D
): number | null {
  const rx = b.x - a.x;
  const ry = b.y - a.y;
  const sx = d.x - c.x;
  const sy = d.y - c.y;
  const denom = rx * sy - ry * sx;
  if (Math.abs(denom) < 1e-6) return null;

  const qpx = c.x - a.x;
  const qpy = c.y - a.y;
  const t = (qpx * sy - qpy * sx) / denom;
  const u = (qpx * ry - qpy * rx) / denom;

  if (t >= 0 && t <= 1 && u >= -0.02 && u <= 1.02) {
    return Math.max(0, Math.min(1, u));
  }
  return null;
}

export function pointToSegmentDistance(
  p: Point2D,
  a: Point2D,
  b: Point2D
): { dist: number; u: number } {
  const abx = b.x - a.x;
  const aby = b.y - a.y;
  const lenSq = abx * abx + aby * aby;
  if (lenSq < 1e-8) {
    return { dist: dist2D(p, a), u: 0.5 };
  }
  const u = Math.max(
    0,
    Math.min(1, ((p.x - a.x) * abx + (p.y - a.y) * aby) / lenSq)
  );
  const cx = a.x + abx * u;
  const cy = a.y + aby * u;
  return { dist: dist2D(p, { x: cx, y: cy }), u };
}
