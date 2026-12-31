import type { BuiltInSoundId, ScaleName, StringColorId, StringColorTheme } from '../types/instrument';

export const NOTE_NAMES_FLAT = [
  'C', 'Db', 'D', 'Eb', 'E', 'F', 'Gb', 'G', 'Ab', 'A', 'Bb', 'B',
] as const;

export const ROOT_NOTES = [
  'C', 'Db', 'D', 'Eb', 'E', 'F', 'Gb', 'G', 'Ab', 'A', 'Bb', 'B',
] as const;

export const SCALE_INTERVALS: Record<ScaleName, number[]> = {
  'Pentatonic Minor': [0, 3, 5, 7, 10],
  'Pentatonic Major': [0, 2, 4, 7, 9],
  Major: [0, 2, 4, 5, 7, 9, 11],
  'Natural Minor': [0, 2, 3, 5, 7, 8, 10],
  Dorian: [0, 2, 3, 5, 7, 9, 10],
  Lydian: [0, 2, 4, 6, 7, 9, 11],
  Chromatic: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11],
};

export const SCALE_NAMES = Object.keys(SCALE_INTERVALS) as ScaleName[];

export const STRING_COLOR_THEMES: Record<StringColorId, StringColorTheme> = {
  lavender: {
    id: 'lavender',
    label: 'Violet Glow',
    core: '#FFFFFF',
    mid: '#E2D9FF',
    glow: 'rgba(186, 158, 255, 0.92)',
    spark: '#F3EEFF',
    swatch: '#C4B5FD',
  },
  glacier: {
    id: 'glacier',
    label: 'Glacier Blue',
    core: '#FFFFFF',
    mid: '#CCF4FF',
    glow: 'rgba(94, 214, 255, 0.9)',
    spark: '#E0F7FF',
    swatch: '#7DD3FC',
  },
  amber: {
    id: 'amber',
    label: 'Warm Gold',
    core: '#FFFFFF',
    mid: '#FFF3BF',
    glow: 'rgba(255, 224, 115, 0.9)',
    spark: '#FFF9DB',
    swatch: '#FDE047',
  },
  coral: {
    id: 'coral',
    label: 'Rose Coral',
    core: '#FFFFFF',
    mid: '#FFD6DC',
    glow: 'rgba(255, 130, 160, 0.9)',
    spark: '#FFEBF0',
    swatch: '#FDA4AF',
  },
  aurora: {
    id: 'aurora',
    label: 'Lime Aurora',
    core: '#FFFFFF',
    mid: '#D8FFC9',
    glow: 'rgba(124, 255, 92, 0.88)',
    spark: '#ECFFE6',
    swatch: '#84FF4D',
  },
  pearl: {
    id: 'pearl',
    label: 'Pearl White',
    core: '#FFFFFF',
    mid: '#E8EEF5',
    glow: 'rgba(220, 232, 255, 0.82)',
    spark: '#FFFFFF',
    swatch: '#E2E8F0',
  },
};

export const STRING_COLOR_LIST = Object.values(STRING_COLOR_THEMES);

export interface BuiltInSoundInfo {
  id: BuiltInSoundId;
  name: string;
  category: 'String' | 'Keys' | 'Synth' | 'Percussion';
  description: string;
}

export const BUILT_IN_SOUNDS: BuiltInSoundInfo[] = [
  {
    id: 'air_harp',
    name: 'Air Harp',
    category: 'String',
    description: 'Shimmering plucked string with woody resonance',
  },
  {
    id: 'glass_pad',
    name: 'Glass Pad',
    category: 'Synth',
    description: 'Detuned ethereal chord swell',
  },
  {
    id: 'warm_bass',
    name: 'Warm Bass',
    category: 'Synth',
    description: 'Punchy low-end analog string pluck',
  },
  {
    id: 'crystal_bell',
    name: 'Crystal Bell',
    category: 'Keys',
    description: 'Bright FM harmonic chime',
  },
  {
    id: 'lofi_keys',
    name: 'Lo-Fi Keys',
    category: 'Keys',
    description: 'Soft electric piano tine tone',
  },
  {
    id: 'perc_kick',
    name: 'Sub Kick',
    category: 'Percussion',
    description: 'Tight studio drum thump',
  },
  {
    id: 'perc_rim',
    name: 'Wood Rim',
    category: 'Percussion',
    description: 'Crisp rimshot transient click',
  },
  {
    id: 'perc_shaker',
    name: 'Air Shaker',
    category: 'Percussion',
    description: 'Filtered noise percussive brush',
  },
];

export function midiToFrequency(midi: number): number {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

export function midiToNoteName(midi: number): string {
  const clamped = Math.max(24, Math.min(96, Math.round(midi)));
  const note = NOTE_NAMES_FLAT[clamped % 12];
  const octave = Math.floor(clamped / 12) - 1;
  return `${note}${octave}`;
}

export function noteNameToMidi(noteName: string): number {
  const match = /^([A-G])([b#]?)(-?\d)$/.exec(noteName.trim());
  if (!match) return 60;
  const [, letter, accidental, octStr] = match;
  const baseMap: Record<string, number> = {
    C: 0,
    D: 2,
    E: 4,
    F: 5,
    G: 7,
    A: 9,
    B: 11,
  };
  let semitone = baseMap[letter] ?? 0;
  if (accidental === '#') semitone += 1;
  if (accidental === 'b') semitone -= 1;
  const octave = parseInt(octStr, 10);
  return (octave + 1) * 12 + semitone;
}

export function getScaleMidis(
  rootNote: string,
  scale: ScaleName,
  minMidi = 48,
  maxMidi = 84
): number[] {
  const rootSemitone = NOTE_NAMES_FLAT.indexOf(
    rootNote as (typeof NOTE_NAMES_FLAT)[number]
  );
  const effectiveRoot = rootSemitone >= 0 ? rootSemitone : 8; // Ab default
  const intervals = SCALE_INTERVALS[scale];
  const result: number[] = [];
  for (let m = minMidi; m <= maxMidi; m++) {
    const rel = ((m - effectiveRoot) % 12 + 12) % 12;
    if (intervals.includes(rel)) {
      result.push(m);
    }
  }
  return result;
}

/**
 * Longer physical strings sound lower; shorter strings sound higher!
 * Maps normalized length (0.10 .. 0.85) inversely to the selected musical scale.
 */
export function spanLengthToMidi(
  normalizedLength: number,
  rootNote: string,
  scale: ScaleName
): number {
  const notes = getScaleMidis(rootNote, scale, 48, 80); // C3 .. Ab5
  if (notes.length === 0) return 68;
  const clamped = Math.max(0.1, Math.min(0.82, normalizedLength));
  // Invert so short string = high pitch, long string = low pitch
  const t = 1 - (clamped - 0.1) / (0.82 - 0.1);
  const idx = Math.round(t * (notes.length - 1));
  return notes[Math.max(0, Math.min(notes.length - 1, idx))];
}

export const CHORD_TEMPLATES: { label: string; notes: string[]; colors: StringColorId[] }[] = [
  {
    label: 'Ab maj',
    notes: ['Ab4', 'Eb4', 'C4'],
    colors: ['lavender', 'amber', 'glacier'],
  },
  {
    label: 'C min',
    notes: ['G4', 'Eb4', 'C4'],
    colors: ['glacier', 'lavender', 'coral'],
  },
  {
    label: 'F# pent',
    notes: ['Db5', 'Bb4', 'Ab4', 'Gb4'],
    colors: ['aurora', 'amber', 'lavender', 'glacier'],
  },
  {
    label: 'Dream 9',
    notes: ['Bb4', 'F4', 'Db4', 'Ab3'],
    colors: ['lavender', 'pearl', 'glacier', 'amber'],
  },
];
