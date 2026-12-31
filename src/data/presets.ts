import type {
  GestureMapping,
  InstrumentPreset,
  TrackingSettings,
} from '../types/instrument';
import { noteNameToMidi } from '../audio/musicTheory';

export const PRESETS_STORAGE_KEY = 'chordline_presets_v1';
export const ACTIVE_PRESET_STORAGE_KEY = 'chordline_active_preset_v1';

export const DEFAULT_TRACKING: TrackingSettings = {
  smoothing: 0.36,
  pinchThreshold: 0.068,
  flickSensitivity: 0.65,
  mirrorVideo: true,
  showSkeleton: true,
  showTrackingHud: true,
  showNoteLabels: true,
};

export const DEFAULT_MAPPINGS: GestureMapping[] = [
  {
    id: 'map_pinch_pull',
    name: 'Two-hand pinch pull',
    gesture: 'two_hand_pinch',
    action: 'create_string',
    soundId: 'air_harp',
    note: 'Ab4',
    sensitivity: 0.72,
    color: 'lavender',
    enabled: true,
    volume: 0.88,
  },
  {
    id: 'map_string_flick',
    name: 'Flick across string',
    gesture: 'string_flick',
    action: 'pluck_string',
    soundId: 'air_harp',
    note: 'Eb4',
    sensitivity: 0.75,
    color: 'amber',
    enabled: true,
    volume: 0.92,
  },
  {
    id: 'map_left_palm',
    name: 'Left palm filter sweep',
    gesture: 'left_open_palm',
    action: 'sweep_filter',
    soundId: 'glass_pad',
    note: 'Ab3',
    sensitivity: 0.6,
    color: 'glacier',
    enabled: true,
    volume: 0.75,
  },
  {
    id: 'map_right_palm',
    name: 'Right palm reverb bloom',
    gesture: 'right_open_palm',
    action: 'sweep_reverb',
    soundId: 'crystal_bell',
    note: 'Eb5',
    sensitivity: 0.6,
    color: 'pearl',
    enabled: true,
    volume: 0.75,
  },
  {
    id: 'map_left_fist',
    name: 'Left fist sub kick',
    gesture: 'left_fist',
    action: 'trigger_sound',
    soundId: 'perc_kick',
    note: 'C3',
    sensitivity: 0.7,
    color: 'coral',
    enabled: true,
    volume: 0.86,
  },
  {
    id: 'map_right_fist',
    name: 'Right fist mute strings',
    gesture: 'right_fist',
    action: 'mute_all',
    soundId: 'perc_rim',
    note: 'C4',
    sensitivity: 0.7,
    color: 'coral',
    enabled: true,
    volume: 0.72,
  },
  {
    id: 'map_peace_sign',
    name: 'Peace sign chime',
    gesture: 'peace_sign',
    action: 'trigger_sound',
    soundId: 'crystal_bell',
    note: 'C5',
    sensitivity: 0.68,
    color: 'aurora',
    enabled: true,
    volume: 0.78,
  },
  {
    id: 'map_single_pinch',
    name: 'Single pinch rim tap',
    gesture: 'single_pinch_hold',
    action: 'trigger_sound',
    soundId: 'perc_rim',
    note: 'G4',
    sensitivity: 0.55,
    color: 'amber',
    enabled: false,
    volume: 0.65,
  },
];

export const BUILT_IN_PRESETS: InstrumentPreset[] = [
  {
    id: 'preset_train_harp',
    name: 'Ambient Strings',
    description: 'Glowing violet Ab4 and warm gold Eb4 harp strings with airy hall reverb.',
    isBuiltIn: true,
    updatedAt: 1735600000000,
    rootNote: 'Ab',
    scale: 'Major',
    strings: [
      {
        id: 'str_ab4',
        p1: { x: 0.22, y: 0.36 },
        p2: { x: 0.74, y: 0.26 },
        note: 'Ab4',
        midi: noteNameToMidi('Ab4'),
        soundId: 'air_harp',
        color: 'lavender',
        gain: 0.9,
      },
      {
        id: 'str_eb4',
        p1: { x: 0.24, y: 0.56 },
        p2: { x: 0.77, y: 0.42 },
        note: 'Eb4',
        midi: noteNameToMidi('Eb4'),
        soundId: 'air_harp',
        color: 'amber',
        gain: 0.88,
      },
    ],
    mappings: DEFAULT_MAPPINGS,
    fx: {
      masterVolume: 0.82,
      reverb: 0.44,
      delay: 0.22,
      delayTime: 0.28,
      filterCutoff: 7600,
      release: 1.55,
    },
    tracking: DEFAULT_TRACKING,
  },
  {
    id: 'preset_midnight_lofi',
    name: 'Midnight Lo-Fi',
    description: 'Warm electric keys, deep sub pluck, and crisp rimshot finger gestures.',
    isBuiltIn: true,
    updatedAt: 1735600001000,
    rootNote: 'C',
    scale: 'Pentatonic Minor',
    strings: [
      {
        id: 'str_lofi_1',
        p1: { x: 0.18, y: 0.3 },
        p2: { x: 0.78, y: 0.28 },
        note: 'Bb4',
        midi: noteNameToMidi('Bb4'),
        soundId: 'lofi_keys',
        color: 'glacier',
        gain: 0.85,
      },
      {
        id: 'str_lofi_2',
        p1: { x: 0.2, y: 0.48 },
        p2: { x: 0.79, y: 0.46 },
        note: 'Eb4',
        midi: noteNameToMidi('Eb4'),
        soundId: 'lofi_keys',
        color: 'amber',
        gain: 0.85,
      },
      {
        id: 'str_lofi_3',
        p1: { x: 0.17, y: 0.66 },
        p2: { x: 0.82, y: 0.64 },
        note: 'C4',
        midi: noteNameToMidi('C4'),
        soundId: 'warm_bass',
        color: 'coral',
        gain: 0.92,
      },
    ],
    mappings: DEFAULT_MAPPINGS.map((m) =>
      m.gesture === 'two_hand_pinch'
        ? { ...m, soundId: 'lofi_keys', color: 'glacier' }
        : m.gesture === 'single_pinch_hold'
          ? { ...m, enabled: true }
          : m
    ),
    fx: {
      masterVolume: 0.8,
      reverb: 0.32,
      delay: 0.36,
      delayTime: 0.34,
      filterCutoff: 3400,
      release: 1.15,
    },
    tracking: DEFAULT_TRACKING,
  },
  {
    id: 'preset_crystal_ambient',
    name: 'Crystal Ambient',
    description: 'Long shimmering FM bells and glassy chord pads tuned to Lydian mode.',
    isBuiltIn: true,
    updatedAt: 1735600002000,
    rootNote: 'F',
    scale: 'Lydian',
    strings: [
      {
        id: 'str_cry_1',
        p1: { x: 0.2, y: 0.25 },
        p2: { x: 0.76, y: 0.22 },
        note: 'C5',
        midi: noteNameToMidi('C5'),
        soundId: 'crystal_bell',
        color: 'pearl',
        gain: 0.78,
      },
      {
        id: 'str_cry_2',
        p1: { x: 0.22, y: 0.43 },
        p2: { x: 0.8, y: 0.39 },
        note: 'B4',
        midi: noteNameToMidi('B4'),
        soundId: 'glass_pad',
        color: 'glacier',
        gain: 0.82,
      },
      {
        id: 'str_cry_3',
        p1: { x: 0.19, y: 0.62 },
        p2: { x: 0.78, y: 0.58 },
        note: 'F4',
        midi: noteNameToMidi('F4'),
        soundId: 'air_harp',
        color: 'aurora',
        gain: 0.85,
      },
    ],
    mappings: DEFAULT_MAPPINGS.map((m) =>
      m.gesture === 'two_hand_pinch'
        ? { ...m, soundId: 'crystal_bell', color: 'pearl' }
        : m
    ),
    fx: {
      masterVolume: 0.78,
      reverb: 0.76,
      delay: 0.44,
      delayTime: 0.42,
      filterCutoff: 9200,
      release: 2.3,
    },
    tracking: DEFAULT_TRACKING,
  },
  {
    id: 'preset_beat_grid',
    name: 'Percussion Grid',
    description: 'Fast kick, wood rim, and air shaker strings built for rhythmic flicks.',
    isBuiltIn: true,
    updatedAt: 1735600003000,
    rootNote: 'D',
    scale: 'Dorian',
    strings: [
      {
        id: 'str_beat_1',
        p1: { x: 0.2, y: 0.28 },
        p2: { x: 0.8, y: 0.28 },
        note: 'A4',
        midi: noteNameToMidi('A4'),
        soundId: 'perc_shaker',
        color: 'pearl',
        gain: 0.9,
      },
      {
        id: 'str_beat_2',
        p1: { x: 0.2, y: 0.48 },
        p2: { x: 0.8, y: 0.48 },
        note: 'D4',
        midi: noteNameToMidi('D4'),
        soundId: 'perc_rim',
        color: 'amber',
        gain: 0.95,
      },
      {
        id: 'str_beat_3',
        p1: { x: 0.2, y: 0.68 },
        p2: { x: 0.8, y: 0.68 },
        note: 'D3',
        midi: noteNameToMidi('D3'),
        soundId: 'perc_kick',
        color: 'coral',
        gain: 1.0,
      },
    ],
    mappings: DEFAULT_MAPPINGS.map((m) =>
      m.gesture === 'two_hand_pinch'
        ? { ...m, soundId: 'warm_bass', color: 'coral' }
        : m
    ),
    fx: {
      masterVolume: 0.86,
      reverb: 0.14,
      delay: 0.16,
      delayTime: 0.18,
      filterCutoff: 10500,
      release: 0.6,
    },
    tracking: {
      ...DEFAULT_TRACKING,
      flickSensitivity: 0.82,
    },
  },
];

export function loadSavedPresets(): InstrumentPreset[] {
  try {
    const raw = window.localStorage.getItem(PRESETS_STORAGE_KEY);
    if (!raw) return BUILT_IN_PRESETS;
    const parsed = JSON.parse(raw) as InstrumentPreset[];
    if (!Array.isArray(parsed) || parsed.length === 0) return BUILT_IN_PRESETS;
    return parsed;
  } catch {
    return BUILT_IN_PRESETS;
  }
}

export function savePresets(presets: InstrumentPreset[]): void {
  try {
    window.localStorage.setItem(PRESETS_STORAGE_KEY, JSON.stringify(presets));
  } catch {
    // ignore storage quota errors
  }
}

export function loadActivePresetId(): string {
  try {
    return (
      window.localStorage.getItem(ACTIVE_PRESET_STORAGE_KEY) ||
      BUILT_IN_PRESETS[0].id
    );
  } catch {
    return BUILT_IN_PRESETS[0].id;
  }
}

export function saveActivePresetId(id: string): void {
  try {
    window.localStorage.setItem(ACTIVE_PRESET_STORAGE_KEY, id);
  } catch {
    // ignore
  }
}

export function parseImportedPresets(jsonText: string): InstrumentPreset[] {
  const data = JSON.parse(jsonText) as unknown;
  const list = Array.isArray(data) ? data : [data];
  const valid: InstrumentPreset[] = [];
  for (const item of list) {
    if (
      item &&
      typeof item === 'object' &&
      'name' in item &&
      'strings' in item &&
      'mappings' in item &&
      'fx' in item
    ) {
      const p = item as InstrumentPreset;
      valid.push({
        ...p,
        id: `preset_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        isBuiltIn: false,
        updatedAt: Date.now(),
        tracking: { ...DEFAULT_TRACKING, ...(p.tracking || {}) },
      });
    }
  }
  return valid;
}
