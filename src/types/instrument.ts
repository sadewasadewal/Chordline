export type BuiltInSoundId =
  | 'air_harp'
  | 'glass_pad'
  | 'warm_bass'
  | 'crystal_bell'
  | 'lofi_keys'
  | 'perc_rim'
  | 'perc_kick'
  | 'perc_shaker';

export type SoundId = BuiltInSoundId | `custom:${string}`;

export interface CustomSampleMeta {
  id: string;
  name: string;
  duration: number;
  baseNote: string;
}

export type ScaleName =
  | 'Pentatonic Minor'
  | 'Pentatonic Major'
  | 'Major'
  | 'Natural Minor'
  | 'Dorian'
  | 'Lydian'
  | 'Chromatic';

export type StringColorId =
  | 'lavender'
  | 'glacier'
  | 'amber'
  | 'coral'
  | 'aurora'
  | 'pearl';

export interface StringColorTheme {
  id: StringColorId;
  label: string;
  core: string;
  glow: string;
  mid: string;
  spark: string;
  swatch: string;
}

export interface Point2D {
  x: number; // normalized 0..1 in canvas space
  y: number; // normalized 0..1 in canvas space
}

export interface AirString {
  id: string;
  p1: Point2D;
  p2: Point2D;
  note: string;
  midi: number;
  soundId: SoundId;
  color: StringColorId;
  gain: number;
  label?: string;
}

export type GestureTrigger =
  | 'two_hand_pinch'
  | 'string_flick'
  | 'left_open_palm'
  | 'right_open_palm'
  | 'left_fist'
  | 'right_fist'
  | 'peace_sign'
  | 'single_pinch_hold';

export type GestureActionType =
  | 'create_string'
  | 'pluck_string'
  | 'trigger_sound'
  | 'sweep_filter'
  | 'sweep_reverb'
  | 'mute_all';

export interface GestureMapping {
  id: string;
  name: string;
  gesture: GestureTrigger;
  action: GestureActionType;
  soundId: SoundId;
  note: string;
  sensitivity: number; // 0.2 .. 1.0
  color: StringColorId;
  enabled: boolean;
  volume: number; // 0 .. 1
}

export interface FXSettings {
  masterVolume: number; // 0 .. 1
  reverb: number; // 0 .. 1
  delay: number; // 0 .. 1
  delayTime: number; // 0.08 .. 0.65 s
  filterCutoff: number; // 200 .. 12000 Hz
  release: number; // 0.2 .. 3.0 s
}

export interface TrackingSettings {
  smoothing: number; // 0.05 .. 0.85 (lower = smoother, higher = snappier)
  pinchThreshold: number; // 0.03 .. 0.12 normalized distance
  flickSensitivity: number; // 0.2 .. 1.0
  mirrorVideo: boolean;
  showSkeleton: boolean;
  showTrackingHud: boolean;
  showNoteLabels: boolean;
}

export interface InstrumentPreset {
  id: string;
  name: string;
  description: string;
  isBuiltIn?: boolean;
  updatedAt: number;
  rootNote: string;
  scale: ScaleName;
  strings: AirString[];
  mappings: GestureMapping[];
  fx: FXSettings;
  tracking: TrackingSettings;
}

export interface Landmark3D {
  x: number;
  y: number;
  z: number;
}

export type HandPose =
  | 'open_palm'
  | 'fist'
  | 'pinch'
  | 'peace'
  | 'point'
  | 'neutral';

export interface TrackedHand {
  id: number;
  handedness: 'Left' | 'Right';
  landmarks: Landmark3D[]; // 21 smoothed landmarks in canvas space (mirrored if enabled)
  pinchDistance: number;
  isPinching: boolean;
  pinchPoint: Point2D;
  indexTip: Point2D;
  indexVelocity: Point2D; // normalized units per second
  indexSpeedPx: number;
  pose: HandPose;
  palmCenter: Point2D;
}

export interface LiveLogEntry {
  id: number;
  left: string;
  right: string;
  tone: 'default' | 'pinch' | 'flick' | 'string' | 'gesture';
}

export type AppView = 'perform' | 'mappings' | 'presets' | 'guide';
export type InspectorTab = 'strings' | 'mappings' | 'fx' | 'presets';
