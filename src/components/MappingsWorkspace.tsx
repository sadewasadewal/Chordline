import { useRef, type ChangeEvent } from 'react';
import { Play, Trash2, Upload } from 'lucide-react';
import type {
  CustomSampleMeta,
  GestureMapping,
  SoundId,
} from '../types/instrument';
import {
  BUILT_IN_SOUNDS,
  STRING_COLOR_LIST,
} from '../audio/musicTheory';

interface MappingsWorkspaceProps {
  mappings: GestureMapping[];
  customSamples: CustomSampleMeta[];
  onUpdateMapping: (id: string, patch: Partial<GestureMapping>) => void;
  onAuditionSound: (soundId: SoundId, note: string, volume?: number) => void;
  onUploadSample: (file: File) => Promise<void>;
  onDeleteSample: (id: string) => void;
}

const GESTURE_DESCRIPTIONS: Record<string, string> = {
  two_hand_pinch: 'Pinch thumb + index on both hands simultaneously to stretch a new glowing string.',
  string_flick: 'Swipe index or middle finger across any suspended string to pluck it.',
  left_open_palm: 'Move open left palm up or down to sweep master low-pass filter cutoff.',
  right_open_palm: 'Move open right palm up or down to bloom hall reverb mix.',
  left_fist: 'Close left hand into a fist to trigger a mapped percussion or bass hit.',
  right_fist: 'Close right hand into a fist to damp and mute all active ringing voices.',
  peace_sign: 'Hold up index and middle finger to trigger your assigned melodic chime or sample.',
  single_pinch_hold: 'Pinch with a single hand to tap a rhythmic transient or sample.',
};

const NOTE_LIST = [
  'C3', 'D3', 'Eb3', 'E3', 'F3', 'G3', 'Ab3', 'A3', 'Bb3',
  'C4', 'Db4', 'D4', 'Eb4', 'E4', 'F4', 'Gb4', 'G4', 'Ab4', 'A4', 'Bb4', 'B4',
  'C5', 'Db5', 'Eb5', 'F5', 'G5', 'Ab5',
];

export function MappingsWorkspace({
  mappings,
  customSamples,
  onUpdateMapping,
  onAuditionSound,
  onUploadSample,
  onDeleteSample,
}: MappingsWorkspaceProps) {
  const fileRef = useRef<HTMLInputElement | null>(null);

  const handleFile = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (file) await onUploadSample(file);
  };

  return (
    <div className="mx-auto w-full max-w-[1200px] space-y-8 py-2">
      <input
        ref={fileRef}
        type="file"
        accept="audio/*"
        onChange={handleFile}
        className="hidden"
      />

      {/* Page Heading */}
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[#1E2532] pb-5">
        <div className="space-y-1">
          <h1 className="font-display text-2xl font-semibold tracking-tight text-white">
            Gesture mappings
          </h1>
          <p className="text-sm text-slate-400">
            Route real-time hand poses and flick speeds to built-in instruments or your own uploaded audio samples.
          </p>
        </div>
        <button
          type="button"
          onClick={() => fileRef.current?.click()}
          className="inline-flex items-center gap-2 rounded-lg bg-[#84FF4D] px-4 py-2 text-xs font-semibold text-[#080A0F] hover:bg-[#9EFF70] transition-colors whitespace-nowrap cursor-pointer"
        >
          <Upload className="h-3.5 w-3.5" />
          <span>Upload audio sample</span>
        </button>
      </div>

      {/* Mapping Matrix */}
      <div className="overflow-x-auto rounded-xl border border-[#1E2532] bg-[#0D1119]">
        <table className="w-full text-left border-collapse min-w-[780px]">
          <thead>
            <tr className="border-b border-[#1E2532] text-xs font-medium text-slate-400">
              <th className="py-3 px-4 w-[52px]">On</th>
              <th className="py-3 px-4">Gesture trigger</th>
              <th className="py-3 px-4">Assigned track</th>
              <th className="py-3 px-4 w-[96px]">Note</th>
              <th className="py-3 px-4 w-[136px]">Volume</th>
              <th className="py-3 px-4 w-[124px]">Glow</th>
              <th className="py-3 px-4 w-[72px] text-right">Test</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#1A202D]">
            {mappings.map((m) => {
              const isContinuous =
                m.action === 'sweep_filter' ||
                m.action === 'sweep_reverb' ||
                m.action === 'mute_all';
              return (
                <tr key={m.id} className="hover:bg-[#121723]/60 transition-colors">
                  <td className="py-3.5 px-4 align-top">
                    <input
                      type="checkbox"
                      checked={m.enabled}
                      onChange={(e) =>
                        onUpdateMapping(m.id, { enabled: e.target.checked })
                      }
                      className="mt-1 accent-[#84FF4D] h-4 w-4 rounded cursor-pointer"
                    />
                  </td>
                  <td className="py-3.5 px-4 align-top">
                    <div className="text-sm font-medium text-slate-100">
                      {m.name}
                    </div>
                    <p className="mt-0.5 text-xs text-slate-400 max-w-sm">
                      {GESTURE_DESCRIPTIONS[m.gesture] || 'Custom hand gesture route.'}
                    </p>
                  </td>
                  <td className="py-3.5 px-4 align-top">
                    {isContinuous ? (
                      <span className="text-xs text-slate-400">
                        {m.action === 'sweep_filter'
                          ? 'Master filter cutoff'
                          : m.action === 'sweep_reverb'
                            ? 'Master reverb mix'
                            : 'Mute ringing voices'}
                      </span>
                    ) : (
                      <select
                        value={m.soundId}
                        onChange={(e) =>
                          onUpdateMapping(m.id, {
                            soundId: e.target.value as SoundId,
                          })
                        }
                        className="w-full rounded-lg border border-[#232B3C] bg-[#080B12] px-2.5 py-1.5 text-xs text-slate-100 focus:outline-none focus:border-[#84FF4D]/50"
                      >
                        <optgroup label="Built-in instruments">
                          {BUILT_IN_SOUNDS.map((s) => (
                            <option key={s.id} value={s.id}>
                              {s.name}
                            </option>
                          ))}
                        </optgroup>
                        {customSamples.length > 0 && (
                          <optgroup label="Uploaded samples">
                            {customSamples.map((cs) => (
                              <option key={cs.id} value={`custom:${cs.id}`}>
                                {cs.name} ({cs.duration}s)
                              </option>
                            ))}
                          </optgroup>
                        )}
                      </select>
                    )}
                  </td>
                  <td className="py-3.5 px-4 align-top">
                    {isContinuous ? (
                      <span className="text-xs text-slate-500">—</span>
                    ) : (
                      <select
                        value={m.note}
                        onChange={(e) =>
                          onUpdateMapping(m.id, { note: e.target.value })
                        }
                        className="w-full rounded-lg border border-[#232B3C] bg-[#080B12] px-2 py-1.5 text-xs font-mono text-slate-100 focus:outline-none focus:border-[#84FF4D]/50"
                      >
                        {NOTE_LIST.map((n) => (
                          <option key={n} value={n}>
                            {n}
                          </option>
                        ))}
                      </select>
                    )}
                  </td>
                  <td className="py-3.5 px-4 align-top">
                    <div className="space-y-1">
                      <input
                        type="range"
                        min={0.1}
                        max={1}
                        step={0.02}
                        value={m.volume}
                        onChange={(e) =>
                          onUpdateMapping(m.id, {
                            volume: parseFloat(e.target.value),
                          })
                        }
                        className="studio-slider w-full"
                      />
                      <div className="text-[11px] font-mono tabular-nums text-slate-400">
                        {Math.round(m.volume * 100)}%
                      </div>
                    </div>
                  </td>
                  <td className="py-3.5 px-4 align-top">
                    <div className="flex items-center gap-1.5 pt-1">
                      {STRING_COLOR_LIST.map((c) => (
                        <button
                          key={c.id}
                          type="button"
                          onClick={() => onUpdateMapping(m.id, { color: c.id })}
                          title={c.label}
                          className={`h-4 w-4 rounded-full cursor-pointer transition-transform ${
                            m.color === c.id
                              ? 'ring-2 ring-white ring-offset-1 ring-offset-[#0D1119] scale-110'
                              : 'opacity-65 hover:opacity-100'
                          }`}
                          style={{ backgroundColor: c.swatch }}
                        />
                      ))}
                    </div>
                  </td>
                  <td className="py-3.5 px-4 align-top text-right">
                    <button
                      type="button"
                      onClick={() => onAuditionSound(m.soundId, m.note, m.volume)}
                      disabled={isContinuous}
                      className="inline-flex items-center justify-center rounded-lg border border-[#232B3C] bg-[#141A28] p-2 text-slate-200 hover:bg-[#1E273B] disabled:opacity-35 transition-colors cursor-pointer"
                      title="Audition track"
                    >
                      <Play className="h-3.5 w-3.5" />
                    </button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {/* Uploaded Custom Samples Library */}
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-base font-semibold text-white">
            Your audio samples ({customSamples.length})
          </h2>
          <span className="text-xs text-slate-400">
            Supports WAV, MP3, OGG, and M4A decoded in-memory for low latency
          </span>
        </div>

        {customSamples.length === 0 ? (
          <div className="rounded-xl border border-dashed border-[#263044] bg-[#0B0F17] p-8 text-center space-y-2">
            <p className="text-sm text-slate-300">
              No custom audio samples uploaded yet.
            </p>
            <p className="text-xs text-slate-400">
              Upload any loop, vocal chop, guitar pluck, or drum hit to map it directly to strings or hand gestures.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {customSamples.map((cs) => (
              <div
                key={cs.id}
                className="flex items-center justify-between gap-3 rounded-xl border border-[#1E2532] bg-[#0D1119] p-4"
              >
                <div className="min-w-0">
                  <div className="text-sm font-medium text-slate-100 truncate">
                    {cs.name}
                  </div>
                  <div className="text-xs text-slate-400 font-mono tabular-nums">
                    {cs.duration}s · root {cs.baseNote}
                  </div>
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    onClick={() => onAuditionSound(`custom:${cs.id}`, 'C4', 0.9)}
                    className="rounded-lg p-2 text-slate-200 hover:bg-[#1A2233] transition-colors cursor-pointer"
                    title="Preview sample"
                  >
                    <Play className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onDeleteSample(cs.id)}
                    className="rounded-lg p-2 text-slate-400 hover:bg-rose-500/15 hover:text-rose-300 transition-colors cursor-pointer"
                    title="Remove sample"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
