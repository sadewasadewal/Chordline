import { useRef, useState } from 'react';
import {
  Copy,
  Download,
  Play,
  Plus,
  Save,
  Trash2,
  Upload,
} from 'lucide-react';
import type { InstrumentPreset } from '../types/instrument';
import { STRING_COLOR_THEMES } from '../audio/musicTheory';

interface PresetsWorkspaceProps {
  presets: InstrumentPreset[];
  activePresetId: string;
  onLoadPreset: (id: string) => void;
  onSaveNewPreset: (name: string, description: string) => void;
  onOverwritePreset: (id: string) => void;
  onDuplicatePreset: (id: string) => void;
  onDeletePreset: (id: string) => void;
  onExportPresets: () => void;
  onImportPresets: (file: File) => void;
}

export function PresetsWorkspace({
  presets,
  activePresetId,
  onLoadPreset,
  onSaveNewPreset,
  onOverwritePreset,
  onDuplicatePreset,
  onDeletePreset,
  onExportPresets,
  onImportPresets,
}: PresetsWorkspaceProps) {
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const fileRef = useRef<HTMLInputElement | null>(null);

  const handleSave = () => {
    const clean = name.trim();
    if (!clean) return;
    onSaveNewPreset(clean, description.trim() || 'Custom air-string performance rig.');
    setName('');
    setDescription('');
  };

  return (
    <div className="mx-auto w-full max-w-[1200px] space-y-8 py-2">
      <input
        ref={fileRef}
        type="file"
        accept="application/json,.json"
        onChange={(e) => {
          const f = e.target.files?.[0];
          e.target.value = '';
          if (f) onImportPresets(f);
        }}
        className="hidden"
      />

      {/* Header */}
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[#1E2532] pb-5">
        <div className="space-y-1">
          <h1 className="font-display text-2xl font-semibold tracking-tight text-white">
            Sound presets
          </h1>
          <p className="text-sm text-slate-400">
            Save complete string layouts, musical keys, gesture routes, and effects directly in your browser or export as JSON.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onExportPresets}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#242C3D] bg-[#121723] px-3.5 py-2 text-xs font-medium text-slate-200 hover:bg-[#192133] transition-colors whitespace-nowrap cursor-pointer"
          >
            <Download className="h-3.5 w-3.5" />
            <span>Export JSON</span>
          </button>
          <button
            type="button"
            onClick={() => fileRef.current?.click()}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#242C3D] bg-[#121723] px-3.5 py-2 text-xs font-medium text-slate-200 hover:bg-[#192133] transition-colors whitespace-nowrap cursor-pointer"
          >
            <Upload className="h-3.5 w-3.5" />
            <span>Import JSON</span>
          </button>
        </div>
      </div>

      {/* Save Current Configuration Form */}
      <div className="rounded-xl border border-[#1E2532] bg-[#0D1119] p-5">
        <div className="grid grid-cols-1 md:grid-cols-[240px_1fr_auto] gap-3 items-end">
          <div className="space-y-1.5">
            <label className="block text-xs font-medium text-slate-300">
              Preset name
            </label>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') handleSave();
              }}
              placeholder="e.g. Late Night Harp"
              className="w-full rounded-lg border border-[#232B3C] bg-[#080B12] px-3 py-2 text-xs text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-[#84FF4D]/60"
            />
          </div>
          <div className="space-y-1.5">
            <label className="block text-xs font-medium text-slate-300">
              Notes
            </label>
            <input
              type="text"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') handleSave();
              }}
              placeholder="Optional description of key, vibe, or mapped samples"
              className="w-full rounded-lg border border-[#232B3C] bg-[#080B12] px-3 py-2 text-xs text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-[#84FF4D]/60"
            />
          </div>
          <button
            type="button"
            onClick={handleSave}
            disabled={!name.trim()}
            className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#84FF4D] px-4 py-2 text-xs font-semibold text-[#080A0F] hover:bg-[#9EFF70] disabled:opacity-40 whitespace-nowrap transition-colors cursor-pointer"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>Save current</span>
          </button>
        </div>
      </div>

      {/* Preset Cards Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {presets.map((preset) => {
          const isActive = preset.id === activePresetId;
          return (
            <div
              key={preset.id}
              className={`flex flex-col justify-between rounded-xl border p-5 transition-colors ${
                isActive
                  ? 'border-[#84FF4D]/55 bg-[#101815]'
                  : 'border-[#1E2532] bg-[#0D1119] hover:border-[#2F3A50]'
              }`}
            >
              <div className="space-y-3">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <h2 className="text-base font-semibold text-white">
                      {preset.name}
                    </h2>
                    <div className="mt-1 text-xs text-slate-400">
                      {preset.rootNote} {preset.scale} · {preset.strings.length} strings ·{' '}
                      {preset.isBuiltIn ? 'Built-in' : 'Saved'}
                    </div>
                  </div>
                  {isActive && (
                    <span className="text-xs font-medium text-[#84FF4D]">
                      Loaded
                    </span>
                  )}
                </div>

                <p className="text-xs text-slate-300 leading-relaxed">
                  {preset.description}
                </p>

                {/* String Mini Preview */}
                <div className="flex items-center gap-3 pt-1">
                  {preset.strings.map((s) => {
                    const theme =
                      STRING_COLOR_THEMES[s.color] || STRING_COLOR_THEMES.lavender;
                    return (
                      <div key={s.id} className="flex items-center gap-1.5 text-xs font-mono text-slate-300">
                        <span
                          className="h-1.5 w-6 rounded-full"
                          style={{
                            backgroundColor: theme.swatch,
                            boxShadow: `0 0 8px ${theme.glow}`,
                          }}
                        />
                        <span>{s.note}</span>
                      </div>
                    );
                  })}
                </div>
              </div>

              <div className="mt-5 flex items-center justify-between gap-2 pt-3 border-t border-[#1E2532]">
                <button
                  type="button"
                  onClick={() => onLoadPreset(preset.id)}
                  className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                    isActive
                      ? 'bg-[#84FF4D] text-[#080A0F] font-semibold'
                      : 'bg-[#171D2B] text-slate-100 hover:bg-[#222B3F]'
                  }`}
                >
                  <Play className="h-3.5 w-3.5" />
                  <span>{isActive ? 'Open on stage' : 'Load preset'}</span>
                </button>

                <div className="flex items-center gap-1">
                  {isActive && (
                    <button
                      type="button"
                      onClick={() => onOverwritePreset(preset.id)}
                      className="rounded-lg p-2 text-slate-300 hover:bg-white/10 hover:text-white transition-colors cursor-pointer"
                      title="Save changes into this preset"
                    >
                      <Save className="h-3.5 w-3.5" />
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => onDuplicatePreset(preset.id)}
                    className="rounded-lg p-2 text-slate-300 hover:bg-white/10 hover:text-white transition-colors cursor-pointer"
                    title="Duplicate preset"
                  >
                    <Copy className="h-3.5 w-3.5" />
                  </button>
                  {!preset.isBuiltIn && (
                    <button
                      type="button"
                      onClick={() => onDeletePreset(preset.id)}
                      className="rounded-lg p-2 text-slate-400 hover:bg-rose-500/15 hover:text-rose-300 transition-colors cursor-pointer"
                      title="Delete preset"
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
  );
}
