import { useRef, useState, type ChangeEvent } from 'react';
import {
  Download,
  Play,
  Plus,
  Save,
  Trash2,
  Upload,
} from 'lucide-react';
import type {
  AirString,
  CustomSampleMeta,
  FXSettings,
  GestureMapping,
  InspectorTab,
  InstrumentPreset,
  ScaleName,
  SoundId,
  StringColorId,
  TrackingSettings,
} from '../types/instrument';
import {
  BUILT_IN_SOUNDS,
  CHORD_TEMPLATES,
  ROOT_NOTES,
  SCALE_NAMES,
  STRING_COLOR_LIST,
  STRING_COLOR_THEMES,
  noteNameToMidi,
} from '../audio/musicTheory';
import { WaveformScope } from './WaveformScope';

interface StudioInspectorProps {
  activeTab: InspectorTab;
  onTabChange: (tab: InspectorTab) => void;
  rootNote: string;
  scale: ScaleName;
  strings: AirString[];
  mappings: GestureMapping[];
  customSamples: CustomSampleMeta[];
  fx: FXSettings;
  tracking: TrackingSettings;
  presets: InstrumentPreset[];
  activePresetId: string;
  onRootNoteChange: (note: string) => void;
  onScaleChange: (scale: ScaleName) => void;
  onSpawnChord: (notes: string[], colors: StringColorId[]) => void;
  onUpdateString: (id: string, patch: Partial<AirString>) => void;
  onDeleteString: (id: string) => void;
  onPluckString: (id: string) => void;
  onUpdateMapping: (id: string, patch: Partial<GestureMapping>) => void;
  onAuditionSound: (soundId: SoundId, note: string, volume?: number) => void;
  onUploadSample: (file: File, assignToStringId?: string) => Promise<void>;
  onUpdateFX: (patch: Partial<FXSettings>) => void;
  onUpdateTracking: (patch: Partial<TrackingSettings>) => void;
  onSaveNewPreset: (name: string, description: string) => void;
  onOverwritePreset: (id: string) => void;
  onLoadPreset: (id: string) => void;
  onDeletePreset: (id: string) => void;
  onExportPresets: () => void;
  onImportPresets: (file: File) => void;
}

const NOTE_CHOICES = [
  'C3', 'D3', 'Eb3', 'E3', 'F3', 'G3', 'Ab3', 'A3', 'Bb3', 'B3',
  'C4', 'Db4', 'D4', 'Eb4', 'E4', 'F4', 'Gb4', 'G4', 'Ab4', 'A4', 'Bb4', 'B4',
  'C5', 'Db5', 'D5', 'Eb5', 'E5', 'F5', 'G5', 'Ab5',
];

function getSoundLabel(soundId: SoundId, customSamples: CustomSampleMeta[]): string {
  if (soundId.startsWith('custom:')) {
    const id = soundId.slice(7);
    return customSamples.find((s) => s.id === id)?.name || 'Custom Sample';
  }
  return BUILT_IN_SOUNDS.find((s) => s.id === soundId)?.name || 'Air Harp';
}

export function StudioInspector({
  activeTab,
  onTabChange,
  rootNote,
  scale,
  strings,
  mappings,
  customSamples,
  fx,
  tracking,
  presets,
  activePresetId,
  onRootNoteChange,
  onScaleChange,
  onSpawnChord,
  onUpdateString,
  onDeleteString,
  onPluckString,
  onUpdateMapping,
  onAuditionSound,
  onUploadSample,
  onUpdateFX,
  onUpdateTracking,
  onSaveNewPreset,
  onOverwritePreset,
  onLoadPreset,
  onDeletePreset,
  onExportPresets,
  onImportPresets,
}: StudioInspectorProps) {
  const [presetName, setPresetName] = useState('');
  const [uploadingFor, setUploadingFor] = useState<string | null>(null);
  const importInputRef = useRef<HTMLInputElement | null>(null);
  const sampleInputRef = useRef<HTMLInputElement | null>(null);
  const pendingAssignRef = useRef<string | undefined>(undefined);

  const handleTriggerUpload = (stringId?: string) => {
    pendingAssignRef.current = stringId;
    sampleInputRef.current?.click();
  };

  const handleSampleFile = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setUploadingFor(pendingAssignRef.current ?? 'global');
    try {
      await onUploadSample(file, pendingAssignRef.current);
    } finally {
      setUploadingFor(null);
    }
  };

  const handleSavePresetSubmit = () => {
    const trimmed = presetName.trim();
    if (!trimmed) return;
    onSaveNewPreset(trimmed, `${rootNote} ${scale} · ${strings.length} strings`);
    setPresetName('');
  };

  const tabs: { id: InspectorTab; label: string }[] = [
    { id: 'strings', label: 'Strings' },
    { id: 'mappings', label: 'Mappings' },
    { id: 'fx', label: 'FX' },
    { id: 'presets', label: 'Presets' },
  ];

  return (
    <aside className="flex flex-col w-full lg:w-[348px] shrink-0 rounded-xl border border-[#1E2532] bg-[#0D1119] overflow-hidden">
      {/* Hidden global file inputs */}
      <input
        ref={sampleInputRef}
        type="file"
        accept="audio/*"
        onChange={handleSampleFile}
        className="hidden"
      />
      <input
        ref={importInputRef}
        type="file"
        accept="application/json,.json"
        onChange={(e) => {
          const f = e.target.files?.[0];
          e.target.value = '';
          if (f) onImportPresets(f);
        }}
        className="hidden"
      />

      {/* Segmented Inspector Navigation */}
      <div className="p-2 border-b border-[#1E2532] bg-[#0A0E15]">
        <div className="grid grid-cols-4 gap-1 p-1 rounded-lg bg-[#121723]">
          {tabs.map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => onTabChange(tab.id)}
              className={`rounded-md py-1.5 text-xs font-medium whitespace-nowrap transition-colors cursor-pointer ${
                activeTab === tab.id
                  ? 'bg-[#20283A] text-white'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* Scrollable Inspector Body */}
      <div className="studio-scroll flex-1 overflow-y-auto p-4 space-y-5 max-h-[620px] lg:max-h-none">
        {activeTab === 'strings' && (
          <>
            {/* Scale & Key Tuning */}
            <div className="space-y-2.5">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-semibold text-slate-200">Tuning</h3>
                <span className="text-[11px] text-slate-400 font-mono">
                  {rootNote} {scale}
                </span>
              </div>
              <div className="grid grid-cols-[88px_1fr] gap-2">
                <select
                  value={rootNote}
                  onChange={(e) => onRootNoteChange(e.target.value)}
                  className="rounded-lg border border-[#232B3C] bg-[#080B12] px-2.5 py-2 text-xs font-mono text-slate-100 focus:outline-none focus:border-[#84FF4D]/60"
                >
                  {ROOT_NOTES.map((rn) => (
                    <option key={rn} value={rn}>
                      {rn}
                    </option>
                  ))}
                </select>
                <select
                  value={scale}
                  onChange={(e) => onScaleChange(e.target.value as ScaleName)}
                  className="rounded-lg border border-[#232B3C] bg-[#080B12] px-2.5 py-2 text-xs text-slate-100 focus:outline-none focus:border-[#84FF4D]/60"
                >
                  {SCALE_NAMES.map((sc) => (
                    <option key={sc} value={sc}>
                      {sc}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* Quick Chord Spawners */}
            <div className="space-y-2">
              <h3 className="text-xs font-semibold text-slate-200">Quick chords</h3>
              <div className="grid grid-cols-2 gap-1.5">
                {CHORD_TEMPLATES.map((tpl) => (
                  <button
                    key={tpl.label}
                    type="button"
                    onClick={() => onSpawnChord(tpl.notes, tpl.colors)}
                    className="rounded-lg border border-[#222A3B] bg-[#121723] px-2.5 py-1.5 text-xs font-medium text-slate-200 hover:border-[#3A4661] hover:bg-[#182032] transition-colors whitespace-nowrap cursor-pointer text-left flex items-center justify-between"
                  >
                    <span>{tpl.label}</span>
                    <span className="text-[10.5px] font-mono text-slate-400">
                      {tpl.notes.length}
                    </span>
                  </button>
                ))}
              </div>
            </div>

            <div className="h-px bg-[#1E2532]" />

            {/* Active Suspended Strings */}
            <div className="space-y-2.5">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-semibold text-slate-200">
                  Active strings ({strings.length})
                </h3>
                <button
                  type="button"
                  onClick={() => handleTriggerUpload(undefined)}
                  className="inline-flex items-center gap-1 text-[11px] text-[#84FF4D] hover:text-[#A5FF7A] transition-colors cursor-pointer"
                >
                  <Upload className="h-3 w-3" />
                  <span>{uploadingFor === 'global' ? 'Loading...' : 'Add sample'}</span>
                </button>
              </div>

              {strings.length === 0 ? (
                <div className="rounded-lg border border-dashed border-[#273044] p-4 text-center text-xs text-slate-400 leading-relaxed">
                  Pinch both hands in front of the camera or drag across the stage to suspend a glowing string.
                </div>
              ) : (
                <div className="space-y-2.5">
                  {strings.map((str, idx) => {
                    const theme =
                      STRING_COLOR_THEMES[str.color] || STRING_COLOR_THEMES.lavender;
                    return (
                      <div
                        key={str.id}
                        className="rounded-lg border border-[#1E2636] bg-[#111622] p-3 space-y-2.5"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-2 min-w-0">
                            <span
                              className="h-2.5 w-2.5 rounded-full shrink-0"
                              style={{ backgroundColor: theme.swatch }}
                            />
                            <span className="text-xs font-medium text-slate-200 truncate">
                              String {idx + 1}
                            </span>
                            <span className="text-xs font-mono font-semibold text-white">
                              {str.note}
                            </span>
                          </div>
                          <div className="flex items-center gap-1 shrink-0">
                            <button
                              type="button"
                              onClick={() => onPluckString(str.id)}
                              className="rounded-md p-1.5 text-slate-300 hover:bg-[#1E273A] hover:text-white transition-colors cursor-pointer"
                              title="Pluck string"
                            >
                              <Play className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => onDeleteString(str.id)}
                              className="rounded-md p-1.5 text-slate-400 hover:bg-rose-500/15 hover:text-rose-300 transition-colors cursor-pointer"
                              title="Remove string"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </div>

                        <div className="grid grid-cols-[78px_1fr] gap-2">
                          <select
                            value={str.note}
                            onChange={(e) => {
                              const nextNote = e.target.value;
                              onUpdateString(str.id, {
                                note: nextNote,
                                midi: noteNameToMidi(nextNote),
                              });
                            }}
                            className="rounded-md border border-[#232B3C] bg-[#080B12] px-2 py-1.5 text-xs font-mono text-slate-100 focus:outline-none focus:border-[#84FF4D]/50"
                          >
                            {NOTE_CHOICES.map((n) => (
                              <option key={n} value={n}>
                                {n}
                              </option>
                            ))}
                          </select>

                          <select
                            value={str.soundId}
                            onChange={(e) =>
                              onUpdateString(str.id, {
                                soundId: e.target.value as SoundId,
                              })
                            }
                            className="rounded-md border border-[#232B3C] bg-[#080B12] px-2 py-1.5 text-xs text-slate-100 focus:outline-none focus:border-[#84FF4D]/50"
                          >
                            <optgroup label="Built-in instruments">
                              {BUILT_IN_SOUNDS.map((s) => (
                                <option key={s.id} value={s.id}>
                                  {s.name}
                                </option>
                              ))}
                            </optgroup>
                            {customSamples.length > 0 && (
                              <optgroup label="Your samples">
                                {customSamples.map((cs) => (
                                  <option key={cs.id} value={`custom:${cs.id}`}>
                                    {cs.name}
                                  </option>
                                ))}
                              </optgroup>
                            )}
                          </select>
                        </div>

                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-1.5">
                            {STRING_COLOR_LIST.map((c) => (
                              <button
                                key={c.id}
                                type="button"
                                onClick={() =>
                                  onUpdateString(str.id, { color: c.id })
                                }
                                title={c.label}
                                className={`h-4 w-4 rounded-full transition-transform cursor-pointer ${
                                  str.color === c.id
                                    ? 'ring-2 ring-white ring-offset-1 ring-offset-[#111622] scale-110'
                                    : 'opacity-70 hover:opacity-100'
                                }`}
                                style={{ backgroundColor: c.swatch }}
                              />
                            ))}
                          </div>
                          <button
                            type="button"
                            onClick={() => handleTriggerUpload(str.id)}
                            className="text-[11px] text-slate-400 hover:text-slate-100 transition-colors cursor-pointer"
                          >
                            {uploadingFor === str.id ? 'Loading...' : 'Load WAV/MP3'}
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </>
        )}

        {activeTab === 'mappings' && (
          <div className="space-y-2.5">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-semibold text-slate-200">
                Gesture routes
              </h3>
              <button
                type="button"
                onClick={() => handleTriggerUpload(undefined)}
                className="inline-flex items-center gap-1 text-[11px] text-[#84FF4D] hover:text-[#A5FF7A] transition-colors cursor-pointer"
              >
                <Upload className="h-3 w-3" />
                <span>Upload sample</span>
              </button>
            </div>

            {mappings.map((m) => (
              <div
                key={m.id}
                className="rounded-lg border border-[#1E2636] bg-[#111622] p-3 space-y-2"
              >
                <div className="flex items-center justify-between gap-2">
                  <label className="flex items-center gap-2 min-w-0 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={m.enabled}
                      onChange={(e) =>
                        onUpdateMapping(m.id, { enabled: e.target.checked })
                      }
                      className="accent-[#84FF4D] h-3.5 w-3.5 rounded"
                    />
                    <span className="text-xs font-medium text-slate-100 truncate">
                      {m.name}
                    </span>
                  </label>
                  <button
                    type="button"
                    onClick={() => onAuditionSound(m.soundId, m.note, m.volume)}
                    className="rounded-md p-1 text-slate-400 hover:text-white hover:bg-[#1E273A] transition-colors cursor-pointer"
                    title={`Audition ${getSoundLabel(m.soundId, customSamples)}`}
                  >
                    <Play className="h-3 w-3" />
                  </button>
                </div>

                {m.action !== 'mute_all' &&
                  m.action !== 'sweep_filter' &&
                  m.action !== 'sweep_reverb' && (
                    <div className="grid grid-cols-[1fr_72px] gap-2">
                      <select
                        value={m.soundId}
                        onChange={(e) =>
                          onUpdateMapping(m.id, {
                            soundId: e.target.value as SoundId,
                          })
                        }
                        className="rounded-md border border-[#232B3C] bg-[#080B12] px-2 py-1 text-xs text-slate-200 focus:outline-none focus:border-[#84FF4D]/50"
                      >
                        <optgroup label="Built-in">
                          {BUILT_IN_SOUNDS.map((s) => (
                            <option key={s.id} value={s.id}>
                              {s.name}
                            </option>
                          ))}
                        </optgroup>
                        {customSamples.length > 0 && (
                          <optgroup label="Your samples">
                            {customSamples.map((cs) => (
                              <option key={cs.id} value={`custom:${cs.id}`}>
                                {cs.name}
                              </option>
                            ))}
                          </optgroup>
                        )}
                      </select>

                      <select
                        value={m.note}
                        onChange={(e) =>
                          onUpdateMapping(m.id, { note: e.target.value })
                        }
                        className="rounded-md border border-[#232B3C] bg-[#080B12] px-2 py-1 text-xs font-mono text-slate-200 focus:outline-none focus:border-[#84FF4D]/50"
                      >
                        {NOTE_CHOICES.map((n) => (
                          <option key={n} value={n}>
                            {n}
                          </option>
                        ))}
                      </select>
                    </div>
                  )}

                {(m.action === 'sweep_filter' || m.action === 'sweep_reverb') && (
                  <p className="text-[11px] text-slate-400">
                    Raise or lower your open palm to sweep{' '}
                    {m.action === 'sweep_filter' ? 'low-pass cutoff' : 'reverb mix'}.
                  </p>
                )}

                {m.action === 'mute_all' && (
                  <p className="text-[11px] text-slate-400">
                    Closes active voices and damps vibrating strings immediately.
                  </p>
                )}
              </div>
            ))}
          </div>
        )}

        {activeTab === 'fx' && (
          <div className="space-y-4">
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-semibold text-slate-200">Output wave</h3>
                <span className="text-[11px] font-mono text-slate-400 tabular-nums">
                  {Math.round(fx.filterCutoff)} Hz
                </span>
              </div>
              <WaveformScope />
            </div>

            <div className="space-y-3">
              <h3 className="text-xs font-semibold text-slate-200">Audio mix</h3>
              <SliderRow
                label="Master volume"
                value={fx.masterVolume}
                min={0}
                max={1}
                step={0.01}
                display={`${Math.round(fx.masterVolume * 100)}%`}
                onChange={(v) => onUpdateFX({ masterVolume: v })}
              />
              <SliderRow
                label="Reverb space"
                value={fx.reverb}
                min={0}
                max={1}
                step={0.01}
                display={`${Math.round(fx.reverb * 100)}%`}
                onChange={(v) => onUpdateFX({ reverb: v })}
              />
              <SliderRow
                label="Stereo delay"
                value={fx.delay}
                min={0}
                max={1}
                step={0.01}
                display={`${Math.round(fx.delay * 100)}%`}
                onChange={(v) => onUpdateFX({ delay: v })}
              />
              <SliderRow
                label="Delay time"
                value={fx.delayTime}
                min={0.08}
                max={0.65}
                step={0.01}
                display={`${Math.round(fx.delayTime * 1000)} ms`}
                onChange={(v) => onUpdateFX({ delayTime: v })}
              />
              <SliderRow
                label="Filter cutoff"
                value={fx.filterCutoff}
                min={280}
                max={12000}
                step={50}
                display={`${Math.round(fx.filterCutoff)} Hz`}
                onChange={(v) => onUpdateFX({ filterCutoff: v })}
              />
              <SliderRow
                label="String decay"
                value={fx.release}
                min={0.25}
                max={3}
                step={0.05}
                display={`${fx.release.toFixed(2)} s`}
                onChange={(v) => onUpdateFX({ release: v })}
              />
            </div>

            <div className="h-px bg-[#1E2532]" />

            <div className="space-y-3">
              <h3 className="text-xs font-semibold text-slate-200">Hand tracking</h3>
              <SliderRow
                label="Response speed"
                value={tracking.smoothing}
                min={0.14}
                max={0.82}
                step={0.02}
                display={`${Math.round(tracking.smoothing * 100)}%`}
                onChange={(v) => onUpdateTracking({ smoothing: v })}
              />
              <SliderRow
                label="Pinch gap"
                value={tracking.pinchThreshold}
                min={0.035}
                max={0.11}
                step={0.005}
                display={tracking.pinchThreshold.toFixed(3)}
                onChange={(v) => onUpdateTracking({ pinchThreshold: v })}
              />
              <SliderRow
                label="Flick sensitivity"
                value={tracking.flickSensitivity}
                min={0.2}
                max={1}
                step={0.02}
                display={`${Math.round(tracking.flickSensitivity * 100)}%`}
                onChange={(v) => onUpdateTracking({ flickSensitivity: v })}
              />
            </div>
          </div>
        )}

        {activeTab === 'presets' && (
          <div className="space-y-4">
            {/* Save New Preset */}
            <div className="space-y-2">
              <h3 className="text-xs font-semibold text-slate-200">Save current rig</h3>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={presetName}
                  onChange={(e) => setPresetName(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') handleSavePresetSubmit();
                  }}
                  placeholder="Preset name..."
                  className="flex-1 min-w-0 rounded-lg border border-[#232B3C] bg-[#080B12] px-2.5 py-1.5 text-xs text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-[#84FF4D]/60"
                />
                <button
                  type="button"
                  onClick={handleSavePresetSubmit}
                  disabled={!presetName.trim()}
                  className="inline-flex items-center gap-1 rounded-lg bg-[#84FF4D] px-3 py-1.5 text-xs font-semibold text-[#080A0F] hover:bg-[#9EFF70] disabled:opacity-40 whitespace-nowrap cursor-pointer transition-colors"
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>Save</span>
                </button>
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  onClick={onExportPresets}
                  className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-[#232B3C] bg-[#121723] py-1.5 text-xs text-slate-200 hover:bg-[#192132] transition-colors cursor-pointer"
                >
                  <Download className="h-3.5 w-3.5" />
                  <span>Export JSON</span>
                </button>
                <button
                  type="button"
                  onClick={() => importInputRef.current?.click()}
                  className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-[#232B3C] bg-[#121723] py-1.5 text-xs text-slate-200 hover:bg-[#192132] transition-colors cursor-pointer"
                >
                  <Upload className="h-3.5 w-3.5" />
                  <span>Import JSON</span>
                </button>
              </div>
            </div>

            <div className="h-px bg-[#1E2532]" />

            <div className="space-y-2">
              <h3 className="text-xs font-semibold text-slate-200">
                Library ({presets.length})
              </h3>
              <div className="space-y-2">
                {presets.map((p) => {
                  const isActive = p.id === activePresetId;
                  return (
                    <div
                      key={p.id}
                      className={`rounded-lg border p-3 transition-colors ${
                        isActive
                          ? 'border-[#84FF4D]/55 bg-[#121B17]'
                          : 'border-[#1E2636] bg-[#111622] hover:border-[#2E384D]'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <button
                          type="button"
                          onClick={() => onLoadPreset(p.id)}
                          className="text-left min-w-0 flex-1 cursor-pointer"
                        >
                          <div className="text-xs font-semibold text-slate-100 truncate">
                            {p.name}
                          </div>
                          <div className="mt-0.5 text-[11px] text-slate-400">
                            {p.rootNote} {p.scale} · {p.strings.length} strings
                          </div>
                        </button>
                        <div className="flex items-center gap-1 shrink-0">
                          {isActive && (
                            <button
                              type="button"
                              onClick={() => onOverwritePreset(p.id)}
                              title="Update preset with current settings"
                              className="rounded-md p-1.5 text-slate-300 hover:bg-white/10 hover:text-white cursor-pointer"
                            >
                              <Save className="h-3.5 w-3.5" />
                            </button>
                          )}
                          {!p.isBuiltIn && (
                            <button
                              type="button"
                              onClick={() => onDeletePreset(p.id)}
                              title="Delete preset"
                              className="rounded-md p-1.5 text-slate-400 hover:bg-rose-500/15 hover:text-rose-300 cursor-pointer"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        )}
      </div>
    </aside>
  );
}

interface SliderRowProps {
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  display: string;
  onChange: (value: number) => void;
}

function SliderRow({
  label,
  value,
  min,
  max,
  step,
  display,
  onChange,
}: SliderRowProps) {
  return (
    <div className="space-y-1">
      <div className="flex items-center justify-between text-xs">
        <span className="text-slate-300">{label}</span>
        <span className="font-mono text-[11px] text-slate-400 tabular-nums">
          {display}
        </span>
      </div>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => onChange(parseFloat(e.target.value))}
        className="studio-slider w-full"
      />
    </div>
  );
}
