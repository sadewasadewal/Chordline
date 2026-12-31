interface GuideWorkspaceProps {
  onGoPerform: () => void;
}

const GESTURE_CARDS = [
  {
    step: '01',
    title: 'Two-hand pinch to suspend a string',
    description:
      'Bring your thumb and index fingertips together on both hands. Pull apart to stretch a glowing air string — shorter strings tune higher, wider strings tune lower in your selected scale. Release either pinch to lock it in mid-air.',
    svg: (
      <svg viewBox="0 0 240 120" className="w-full h-[120px] rounded-lg bg-[#080B12] border border-[#1E2532]">
        <line x1="60" y1="60" x2="180" y2="60" stroke="#C4B5FD" strokeWidth="7" strokeOpacity="0.45" />
        <line x1="60" y1="60" x2="180" y2="60" stroke="#FFFFFF" strokeWidth="2.2" />
        <text x="120" y="42" textAnchor="middle" fill="#FFFFFF" fontSize="14" fontWeight="700" fontFamily="JetBrains Mono, monospace">Ab4</text>
        <polyline points="26,95 42,68 60,60 44,54 34,36" fill="none" stroke="#FF2525" strokeWidth="2" />
        <polyline points="214,95 198,68 180,60 196,54 206,36" fill="none" stroke="#FF2525" strokeWidth="2" />
        <circle cx="60" cy="60" r="6" fill="#FFFFFF" />
        <circle cx="180" cy="60" r="6" fill="#FFFFFF" />
        <circle cx="42" cy="68" r="3.5" fill="#78FF36" />
        <circle cx="26" cy="95" r="3.5" fill="#78FF36" />
        <circle cx="198" cy="68" r="3.5" fill="#78FF36" />
        <circle cx="214" cy="95" r="3.5" fill="#78FF36" />
      </svg>
    ),
  },
  {
    step: '02',
    title: 'Flick across strings to play',
    description:
      'Swipe your index or middle finger cleanly through any suspended string. Faster flicks trigger louder audio transients, bigger harmonic wave vibrations, and brighter spark particles.',
    svg: (
      <svg viewBox="0 0 240 120" className="w-full h-[120px] rounded-lg bg-[#080B12] border border-[#1E2532]">
        <path d="M 38 64 Q 120 34 202 64" fill="none" stroke="#FDE047" strokeWidth="6" strokeOpacity="0.4" />
        <path d="M 38 64 Q 120 84 202 64" fill="none" stroke="#FEF08A" strokeWidth="1.5" strokeOpacity="0.7" />
        <path d="M 38 64 Q 120 42 202 64" fill="none" stroke="#FFFFFF" strokeWidth="2.2" />
        <text x="120" y="30" textAnchor="middle" fill="#FFFFFF" fontSize="14" fontWeight="700" fontFamily="JetBrains Mono, monospace">Eb4</text>
        <circle cx="112" cy="48" r="2" fill="#FFF9DB" />
        <circle cx="128" cy="78" r="1.8" fill="#FFF9DB" />
        <circle cx="136" cy="46" r="1.5" fill="#FFF9DB" />
        <circle cx="104" cy="74" r="1.5" fill="#FFF9DB" />
        <line x1="120" y1="22" x2="120" y2="96" stroke="#78FF36" strokeWidth="1.5" strokeDasharray="3 4" />
        <polyline points="113,89 120,97 127,89" fill="none" stroke="#78FF36" strokeWidth="1.8" />
      </svg>
    ),
  },
  {
    step: '03',
    title: 'Open palm for real-time tone shaping',
    description:
      'Raise or lower your open left hand to sweep the low-pass filter cutoff from dark underwater warmth to crisp sparkle. Open your right palm to bloom the hall reverb space live.',
    svg: (
      <svg viewBox="0 0 240 120" className="w-full h-[120px] rounded-lg bg-[#080B12] border border-[#1E2532]">
        <path d="M 30 88 C 70 88, 95 40, 150 40 L 210 40" fill="none" stroke="#7DD3FC" strokeWidth="2.5" />
        <line x1="30" y1="92" x2="210" y2="92" stroke="#1E293B" strokeWidth="1.5" />
        <polyline points="90,82 90,56 76,34" fill="none" stroke="#FF2525" strokeWidth="1.8" />
        <polyline points="90,56 90,26" fill="none" stroke="#FF2525" strokeWidth="1.8" />
        <polyline points="90,56 104,32" fill="none" stroke="#FF2525" strokeWidth="1.8" />
        <circle cx="76" cy="34" r="3" fill="#78FF36" />
        <circle cx="90" cy="26" r="3" fill="#78FF36" />
        <circle cx="104" cy="32" r="3" fill="#78FF36" />
        <circle cx="90" cy="56" r="3" fill="#78FF36" />
      </svg>
    ),
  },
  {
    step: '04',
    title: 'Fist & peace sign for instant triggers',
    description:
      'Close your left fist to fire a punchy sub kick or custom drum sample. Close your right fist to mute all ringing voices immediately. Hold a peace sign to chime a mapped bell or uploaded sample.',
    svg: (
      <svg viewBox="0 0 240 120" className="w-full h-[120px] rounded-lg bg-[#080B12] border border-[#1E2532]">
        <circle cx="120" cy="60" r="24" fill="none" stroke="#FDA4AF" strokeWidth="2" strokeOpacity="0.65" />
        <circle cx="120" cy="60" r="38" fill="none" stroke="#FDA4AF" strokeWidth="1.2" strokeOpacity="0.35" />
        <circle cx="120" cy="60" r="10" fill="#FDA4AF" fillOpacity="0.85" />
        <text x="120" y="108" textAnchor="middle" fill="#94A3B8" fontSize="11" fontFamily="JetBrains Mono, monospace">trigger / mute</text>
      </svg>
    ),
  },
];

export function GuideWorkspace({ onGoPerform }: GuideWorkspaceProps) {
  return (
    <div className="mx-auto w-full max-w-[1100px] space-y-8 py-2">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[#1E2532] pb-5">
        <div className="space-y-1">
          <h1 className="font-display text-2xl font-semibold tracking-tight text-white">
            Playing guide
          </h1>
          <p className="text-sm text-slate-400">
            Four hand gestures run the entire instrument locally in your browser with low-latency audio.
          </p>
        </div>
        <button
          type="button"
          onClick={onGoPerform}
          className="rounded-lg bg-[#84FF4D] px-4 py-2 text-xs font-semibold text-[#080A0F] hover:bg-[#9EFF70] transition-colors whitespace-nowrap cursor-pointer"
        >
          Back to stage
        </button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
        {GESTURE_CARDS.map((card) => (
          <div
            key={card.step}
            className="rounded-xl border border-[#1E2532] bg-[#0D1119] p-5 space-y-4"
          >
            {card.svg}
            <div className="space-y-1.5">
              <h2 className="text-base font-semibold text-white">
                {card.step}. {card.title}
              </h2>
              <p className="text-xs text-slate-400 leading-relaxed">
                {card.description}
              </p>
            </div>
          </div>
        ))}
      </div>

      <div className="rounded-xl border border-[#1E2532] bg-[#0D1119] p-5 text-xs text-slate-300 leading-relaxed">
        No webcam handy? Click and drag anywhere on the empty stage to stretch a glowing string, then swipe your mouse or trackpad back and forth across it to flick and play notes immediately.
      </div>
    </div>
  );
}
