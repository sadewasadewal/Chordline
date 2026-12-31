import { useCallback, useEffect, useRef, useState } from 'react';
import type {
  AirString,
  AppView,
  CustomSampleMeta,
  FXSettings,
  GestureMapping,
  InspectorTab,
  InstrumentPreset,
  ScaleName,
  SoundId,
  StringColorId,
  TrackingSettings,
} from './types/instrument';
import {
  BUILT_IN_PRESETS,
  loadActivePresetId,
  loadSavedPresets,
  parseImportedPresets,
  saveActivePresetId,
  savePresets,
} from './data/presets';
import { getScaleMidis, midiToNoteName, noteNameToMidi } from './audio/musicTheory';
import { audioEngine } from './audio/AudioEngine';
import { AirStringStage, type PluckSignal } from './components/AirStringStage';
import { StudioInspector } from './components/StudioInspector';
import { MappingsWorkspace } from './components/MappingsWorkspace';
import { PresetsWorkspace } from './components/PresetsWorkspace';
import { GuideWorkspace } from './components/GuideWorkspace';

const COLOR_ROTATION: StringColorId[] = [
  'lavender',
  'amber',
  'glacier',
  'coral',
  'aurora',
  'pearl',
];

export default function App() {
  const [presets, setPresets] = useState<InstrumentPreset[]>(() => loadSavedPresets());
  const [activePresetId, setActivePresetId] = useState<string>(() => {
    const saved = loadActivePresetId();
    const list = loadSavedPresets();
    return list.some((p) => p.id === saved) ? saved : BUILT_IN_PRESETS[0].id;
  });

  const initialPreset =
    presets.find((p) => p.id === activePresetId) || BUILT_IN_PRESETS[0];

  const [view, setView] = useState<AppView>('perform');
  const [inspectorTab, setInspectorTab] = useState<InspectorTab>('strings');

  const [rootNote, setRootNote] = useState<string>(initialPreset.rootNote);
  const [scale, setScale] = useState<ScaleName>(initialPreset.scale);
  const [strings, setStrings] = useState<AirString[]>(initialPreset.strings);
  const [mappings, setMappings] = useState<GestureMapping[]>(initialPreset.mappings);
  const [fx, setFX] = useState<FXSettings>(initialPreset.fx);
  const [tracking, setTracking] = useState<TrackingSettings>(initialPreset.tracking);
  const [customSamples, setCustomSamples] = useState<CustomSampleMeta[]>([]);

  const [cameraEnabled, setCameraEnabled] = useState(false);
  const [cameraLoading] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [muted, setMuted] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [pluckSignal, setPluckSignal] = useState<PluckSignal | null>(null);
  const pluckTokenRef = useRef(1);
  const toastTimerRef = useRef<number | null>(null);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToast(null), 2600);
  }, []);

  // Sync FX to low-latency Web Audio graph
  useEffect(() => {
    audioEngine.updateFX(fx);
  }, [fx]);

  // Persist presets & active selection to localStorage
  useEffect(() => {
    savePresets(presets);
  }, [presets]);

  useEffect(() => {
    saveActivePresetId(activePresetId);
  }, [activePresetId]);

  const handleToggleCamera = useCallback(async () => {
    await audioEngine.ensureContext();
    setCameraError(null);
    if (!cameraEnabled) {
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        setCameraError('Webcam access is not available in this browser.');
        return;
      }
      setView('perform');
      setCameraEnabled(true);
    } else {
      setCameraEnabled(false);
    }
  }, [cameraEnabled]);

  const handleToggleMute = useCallback(async () => {
    await audioEngine.ensureContext();
    const next = !muted;
    setMuted(next);
    audioEngine.setMuted(next);
  }, [muted]);

  const handleAddString = useCallback((str: AirString) => {
    setStrings((prev) => [...prev, str]);
  }, []);

  const handleAddDemoString = useCallback(() => {
    void audioEngine.ensureContext();
    const scaleMidis = getScaleMidis(rootNote, scale, 55, 76);
    const midi = scaleMidis[strings.length % scaleMidis.length] ?? 68;
    const note = midiToNoteName(midi);
    const rowY = 0.24 + ((strings.length % 5) * 0.13);
    const newStr: AirString = {
      id: `str_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      p1: { x: 0.2, y: rowY + 0.04 },
      p2: { x: 0.78, y: rowY - 0.04 },
      note,
      midi,
      soundId: mappings.find((m) => m.gesture === 'two_hand_pinch')?.soundId || 'air_harp',
      color: COLOR_ROTATION[strings.length % COLOR_ROTATION.length],
      gain: 0.88,
    };
    setStrings((prev) => [...prev, newStr]);
    window.setTimeout(() => {
      setPluckSignal({ stringId: newStr.id, token: pluckTokenRef.current++, velocity: 0.78 });
    }, 30);
  }, [rootNote, scale, strings.length, mappings]);

  const handleSpawnChord = useCallback(
    (notes: string[], colors: StringColorId[]) => {
      void audioEngine.ensureContext();
      const baseSound =
        mappings.find((m) => m.gesture === 'two_hand_pinch')?.soundId || 'air_harp';
      const count = notes.length;
      const spawned: AirString[] = notes.map((n, i) => {
        const yCenter = 0.24 + (i / Math.max(1, count - 1)) * 0.42;
        return {
          id: `str_${Date.now()}_${i}_${Math.random().toString(36).slice(2, 5)}`,
          p1: { x: 0.18 + i * 0.015, y: yCenter + 0.035 },
          p2: { x: 0.8 - i * 0.015, y: yCenter - 0.035 },
          note: n,
          midi: noteNameToMidi(n),
          soundId: baseSound,
          color: colors[i % colors.length],
          gain: 0.86,
        };
      });
      setStrings(spawned);
      spawned.forEach((s, idx) => {
        window.setTimeout(() => {
          setPluckSignal({ stringId: s.id, token: pluckTokenRef.current++, velocity: 0.7 });
        }, idx * 85 + 30);
      });
    },
    [mappings]
  );

  const handleUpdateString = useCallback((id: string, patch: Partial<AirString>) => {
    setStrings((prev) => prev.map((s) => (s.id === id ? { ...s, ...patch } : s)));
  }, []);

  const handleDeleteString = useCallback((id: string) => {
    setStrings((prev) => prev.filter((s) => s.id !== id));
  }, []);

  const handlePluckString = useCallback((id: string) => {
    void audioEngine.ensureContext();
    setPluckSignal({ stringId: id, token: pluckTokenRef.current++, velocity: 0.85 });
  }, []);

  const handleUpdateMapping = useCallback(
    (id: string, patch: Partial<GestureMapping>) => {
      setMappings((prev) => prev.map((m) => (m.id === id ? { ...m, ...patch } : m)));
    },
    []
  );

  const handleAuditionSound = useCallback(
    (soundId: SoundId, note: string, volume = 0.85) => {
      void audioEngine.triggerSound(soundId, noteNameToMidi(note), 0.82, volume);
    },
    []
  );

  const handleUploadSample = useCallback(
    async (file: File, assignToStringId?: string) => {
      try {
        const meta = await audioEngine.loadCustomSample(file);
        setCustomSamples(audioEngine.getCustomSamples());
        if (assignToStringId) {
          setStrings((prev) =>
            prev.map((s) =>
              s.id === assignToStringId
                ? { ...s, soundId: `custom:${meta.id}` }
                : s
            )
          );
        }
        showToast(`Loaded sample "${meta.name}"`);
      } catch {
        showToast('Could not decode that audio file.');
      }
    },
    [showToast]
  );

  const handleDeleteSample = useCallback(
    (id: string) => {
      audioEngine.removeCustomSample(id);
      setCustomSamples(audioEngine.getCustomSamples());
      setStrings((prev) =>
        prev.map((s) => (s.soundId === `custom:${id}` ? { ...s, soundId: 'air_harp' } : s))
      );
      setMappings((prev) =>
        prev.map((m) => (m.soundId === `custom:${id}` ? { ...m, soundId: 'air_harp' } : m))
      );
    },
    []
  );

  const handleUpdateFX = useCallback((patch: Partial<FXSettings>) => {
    setFX((prev) => ({ ...prev, ...patch }));
  }, []);

  const handleUpdateTracking = useCallback((patch: Partial<TrackingSettings>) => {
    setTracking((prev) => ({ ...prev, ...patch }));
  }, []);

  const handleLoadPreset = useCallback(
    (id: string) => {
      const target = presets.find((p) => p.id === id);
      if (!target) return;
      setActivePresetId(target.id);
      setRootNote(target.rootNote);
      setScale(target.scale);
      setStrings(target.strings.map((s) => ({ ...s })));
      setMappings(target.mappings.map((m) => ({ ...m })));
      setFX({ ...target.fx });
      setTracking({ ...target.tracking });
      setView('perform');
      showToast(`Loaded "${target.name}"`);
    },
    [presets, showToast]
  );

  const handleSaveNewPreset = useCallback(
    (name: string, description: string) => {
      const next: InstrumentPreset = {
        id: `preset_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        name,
        description,
        isBuiltIn: false,
        updatedAt: Date.now(),
        rootNote,
        scale,
        strings: strings.map((s) => ({ ...s })),
        mappings: mappings.map((m) => ({ ...m })),
        fx: { ...fx },
        tracking: { ...tracking },
      };
      setPresets((prev) => [next, ...prev]);
      setActivePresetId(next.id);
      showToast(`Saved "${name}"`);
    },
    [rootNote, scale, strings, mappings, fx, tracking, showToast]
  );

  const handleOverwritePreset = useCallback(
    (id: string) => {
      setPresets((prev) =>
        prev.map((p) =>
          p.id === id
            ? {
                ...p,
                updatedAt: Date.now(),
                rootNote,
                scale,
                strings: strings.map((s) => ({ ...s })),
                mappings: mappings.map((m) => ({ ...m })),
                fx: { ...fx },
                tracking: { ...tracking },
              }
            : p
        )
      );
      showToast('Updated preset');
    },
    [rootNote, scale, strings, mappings, fx, tracking, showToast]
  );

  const handleDuplicatePreset = useCallback(
    (id: string) => {
      const src = presets.find((p) => p.id === id);
      if (!src) return;
      const copy: InstrumentPreset = {
        ...src,
        id: `preset_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        name: `${src.name} Copy`,
        isBuiltIn: false,
        updatedAt: Date.now(),
      };
      setPresets((prev) => [copy, ...prev]);
      setActivePresetId(copy.id);
      showToast(`Duplicated "${src.name}"`);
    },
    [presets, showToast]
  );

  const handleDeletePreset = useCallback(
    (id: string) => {
      setPresets((prev) => {
        const next = prev.filter((p) => p.id !== id);
        if (activePresetId === id && next[0]) {
          setActivePresetId(next[0].id);
        }
        return next;
      });
      showToast('Deleted preset');
    },
    [activePresetId, showToast]
  );

  const handleExportPresets = useCallback(() => {
    const blob = new Blob([JSON.stringify(presets, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'chordline-presets.json';
    a.click();
    URL.revokeObjectURL(url);
    showToast('Exported presets JSON');
  }, [presets, showToast]);

  const handleImportPresets = useCallback(
    async (file: File) => {
      try {
        const text = await file.text();
        const imported = parseImportedPresets(text);
        if (imported.length === 0) {
          showToast('No valid presets found in file.');
          return;
        }
        setPresets((prev) => [...imported, ...prev]);
        showToast(`Imported ${imported.length} preset${imported.length > 1 ? 's' : ''}`);
      } catch {
        showToast('Invalid JSON preset file.');
      }
    },
    [showToast]
  );

  const navItems: { id: AppView; label: string }[] = [
    { id: 'perform', label: 'Perform' },
    { id: 'mappings', label: 'Mappings' },
    { id: 'presets', label: 'Presets' },
    { id: 'guide', label: 'Guide' },
  ];

  return (
    <div className="min-h-screen flex flex-col bg-[#080A0F] text-[#F1F5F9]">
      {/* Strict 3-Zone Top Bar */}
      <header className="sticky top-0 z-30 flex items-center justify-between gap-8 h-[56px] px-5 lg:px-6 border-b border-[#1A202D] bg-[#080A0F]/95 backdrop-blur-md">
        <a
          href="#perform"
          onClick={(e) => {
            e.preventDefault();
            setView('perform');
          }}
          className="font-display text-lg font-semibold tracking-tight text-white whitespace-nowrap shrink-0"
        >
          Chordline
        </a>

        <nav className="flex items-center gap-5 sm:gap-7">
          {navItems.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setView(item.id)}
              className={`text-sm font-medium whitespace-nowrap shrink-0 py-1 border-b-2 transition-colors cursor-pointer ${
                view === item.id
                  ? 'border-[#84FF4D] text-white'
                  : 'border-transparent text-slate-400 hover:text-slate-100'
              }`}
            >
              {item.label}
            </button>
          ))}
        </nav>

        <button
          type="button"
          onClick={handleToggleCamera}
          className={`rounded-lg px-4 py-2 text-xs font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
            cameraEnabled
              ? 'bg-[#17221B] text-[#84FF4D] border border-[#84FF4D]/40 hover:bg-[#1E2E24]'
              : 'bg-[#84FF4D] text-[#080A0F] hover:bg-[#9EFF70]'
          }`}
        >
          {cameraEnabled ? 'Stop Camera' : 'Enable Camera'}
        </button>
      </header>

      {/* Main Content Area */}
      <main className="flex-1 flex flex-col p-4 lg:p-5 min-h-0">
        {view === 'perform' && (
          <div className="flex-1 flex flex-col lg:flex-row gap-4 min-h-[calc(100vh-98px)]">
            <div className="flex-1 min-w-0 flex flex-col">
              <AirStringStage
                strings={strings}
                mappings={mappings}
                rootNote={rootNote}
                scale={scale}
                tracking={tracking}
                cameraEnabled={cameraEnabled}
                cameraLoading={cameraLoading}
                cameraError={cameraError}
                muted={muted}
                pluckSignal={pluckSignal}
                onToggleCamera={handleToggleCamera}
                onToggleMute={handleToggleMute}
                onAddString={handleAddString}
                onClearStrings={() => setStrings([])}
                onAddDemoString={handleAddDemoString}
                onUpdateTracking={handleUpdateTracking}
              />
            </div>

            <StudioInspector
              activeTab={inspectorTab}
              onTabChange={setInspectorTab}
              rootNote={rootNote}
              scale={scale}
              strings={strings}
              mappings={mappings}
              customSamples={customSamples}
              fx={fx}
              tracking={tracking}
              presets={presets}
              activePresetId={activePresetId}
              onRootNoteChange={setRootNote}
              onScaleChange={setScale}
              onSpawnChord={handleSpawnChord}
              onUpdateString={handleUpdateString}
              onDeleteString={handleDeleteString}
              onPluckString={handlePluckString}
              onUpdateMapping={handleUpdateMapping}
              onAuditionSound={handleAuditionSound}
              onUploadSample={handleUploadSample}
              onUpdateFX={handleUpdateFX}
              onUpdateTracking={handleUpdateTracking}
              onSaveNewPreset={handleSaveNewPreset}
              onOverwritePreset={handleOverwritePreset}
              onLoadPreset={handleLoadPreset}
              onDeletePreset={handleDeletePreset}
              onExportPresets={handleExportPresets}
              onImportPresets={handleImportPresets}
            />
          </div>
        )}

        {view === 'mappings' && (
          <MappingsWorkspace
            mappings={mappings}
            customSamples={customSamples}
            onUpdateMapping={handleUpdateMapping}
            onAuditionSound={handleAuditionSound}
            onUploadSample={(f) => handleUploadSample(f)}
            onDeleteSample={handleDeleteSample}
          />
        )}

        {view === 'presets' && (
          <PresetsWorkspace
            presets={presets}
            activePresetId={activePresetId}
            onLoadPreset={handleLoadPreset}
            onSaveNewPreset={handleSaveNewPreset}
            onOverwritePreset={handleOverwritePreset}
            onDuplicatePreset={handleDuplicatePreset}
            onDeletePreset={handleDeletePreset}
            onExportPresets={handleExportPresets}
            onImportPresets={handleImportPresets}
          />
        )}

        {view === 'guide' && (
          <GuideWorkspace onGoPerform={() => setView('perform')} />
        )}
      </main>

      {/* Subtle transient feedback toast */}
      {toast && (
        <div className="fixed bottom-5 left-1/2 -translate-x-1/2 z-50 rounded-lg border border-[#2B3548] bg-[#111622]/95 px-4 py-2 text-xs font-medium text-white shadow-xl">
          {toast}
        </div>
      )}
    </div>
  );
}
