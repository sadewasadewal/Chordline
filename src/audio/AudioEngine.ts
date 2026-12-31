import type {
  CustomSampleMeta,
  FXSettings,
  SoundId,
} from '../types/instrument';
import { midiToFrequency, noteNameToMidi } from './musicTheory';

export class AudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private filter: BiquadFilterNode | null = null;
  private dryGain: GainNode | null = null;
  private reverbNode: ConvolverNode | null = null;
  private reverbGain: GainNode | null = null;
  private delayNode: DelayNode | null = null;
  private delayFeedback: GainNode | null = null;
  private delayGain: GainNode | null = null;
  private analyser: AnalyserNode | null = null;
  private limiter: DynamicsCompressorNode | null = null;
  private customBuffers = new Map<string, AudioBuffer>();
  private customMetas = new Map<string, CustomSampleMeta>();
  private activeVoices = new Set<{ stop: (when?: number) => void }>();
  private muted = false;
  private fx: FXSettings = {
    masterVolume: 0.78,
    reverb: 0.38,
    delay: 0.24,
    delayTime: 0.28,
    filterCutoff: 6800,
    release: 1.4,
  };

  public isReady(): boolean {
    return this.ctx !== null && this.ctx.state === 'running';
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public setMuted(muted: boolean): void {
    this.muted = muted;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(
        muted ? 0 : this.fx.masterVolume,
        this.ctx.currentTime,
        0.02
      );
    }
  }

  public async ensureContext(): Promise<AudioContext> {
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext })
          .webkitAudioContext;
      this.ctx = new AudioCtx({ latencyHint: 'interactive' });
      this.setupGraph(this.ctx);
    }
    if (this.ctx.state === 'suspended') {
      await this.ctx.resume();
    }
    return this.ctx;
  }

  private setupGraph(ctx: AudioContext): void {
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = this.fx.filterCutoff;
    filter.Q.value = 0.85;

    const dryGain = ctx.createGain();
    dryGain.gain.value = 1;

    const reverbNode = ctx.createConvolver();
    reverbNode.buffer = this.createImpulseResponse(ctx, 2.4, 2.8);
    const reverbGain = ctx.createGain();
    reverbGain.gain.value = this.fx.reverb * 0.75;

    const delayNode = ctx.createDelay(1.0);
    delayNode.delayTime.value = this.fx.delayTime;
    const delayFeedback = ctx.createGain();
    delayFeedback.gain.value = Math.min(0.62, 0.22 + this.fx.delay * 0.4);
    const delayGain = ctx.createGain();
    delayGain.gain.value = this.fx.delay * 0.55;

    const limiter = ctx.createDynamicsCompressor();
    limiter.threshold.value = -10;
    limiter.knee.value = 12;
    limiter.ratio.value = 6;
    limiter.attack.value = 0.004;
    limiter.release.value = 0.16;

    const masterGain = ctx.createGain();
    masterGain.gain.value = this.muted ? 0 : this.fx.masterVolume;

    const analyser = ctx.createAnalyser();
    analyser.fftSize = 256;
    analyser.smoothingTimeConstant = 0.72;

    filter.connect(dryGain);
    filter.connect(reverbNode);
    filter.connect(delayNode);

    reverbNode.connect(reverbGain);
    delayNode.connect(delayFeedback);
    delayFeedback.connect(delayNode);
    delayNode.connect(delayGain);

    dryGain.connect(limiter);
    reverbGain.connect(limiter);
    delayGain.connect(limiter);
    limiter.connect(masterGain);
    masterGain.connect(analyser);
    analyser.connect(ctx.destination);

    this.filter = filter;
    this.dryGain = dryGain;
    this.reverbNode = reverbNode;
    this.reverbGain = reverbGain;
    this.delayNode = delayNode;
    this.delayFeedback = delayFeedback;
    this.delayGain = delayGain;
    this.limiter = limiter;
    this.masterGain = masterGain;
    this.analyser = analyser;
  }

  private createImpulseResponse(
    ctx: AudioContext,
    duration: number,
    decay: number
  ): AudioBuffer {
    const sampleRate = ctx.sampleRate;
    const length = Math.floor(sampleRate * duration);
    const buffer = ctx.createBuffer(2, length, sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const data = buffer.getChannelData(ch);
      let prev = 0;
      for (let i = 0; i < length; i++) {
        const env = Math.pow(1 - i / length, decay);
        const white = Math.random() * 2 - 1;
        // Soft low-pass smoothing for warm studio reverb tail
        prev = prev * 0.45 + white * 0.55;
        data[i] = prev * env;
      }
    }
    return buffer;
  }

  public updateFX(next: FXSettings): void {
    this.fx = { ...next };
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    this.masterGain?.gain.setTargetAtTime(
      this.muted ? 0 : next.masterVolume,
      now,
      0.025
    );
    this.filter?.frequency.setTargetAtTime(
      Math.max(180, Math.min(16000, next.filterCutoff)),
      now,
      0.03
    );
    this.reverbGain?.gain.setTargetAtTime(next.reverb * 0.78, now, 0.04);
    this.delayNode?.delayTime.setTargetAtTime(
      Math.max(0.06, Math.min(0.85, next.delayTime)),
      now,
      0.05
    );
    this.delayGain?.gain.setTargetAtTime(next.delay * 0.55, now, 0.04);
    this.delayFeedback?.gain.setTargetAtTime(
      Math.min(0.65, 0.2 + next.delay * 0.42),
      now,
      0.04
    );
  }

  public setRealtimeFilter(normalized01: number): void {
    if (!this.ctx || !this.filter) return;
    const clamped = Math.max(0, Math.min(1, normalized01));
    // Logarithmic cutoff sweep from 280 Hz to 11,500 Hz
    const freq = 280 * Math.pow(11500 / 280, clamped);
    this.filter.frequency.setTargetAtTime(freq, this.ctx.currentTime, 0.035);
  }

  public setRealtimeReverb(normalized01: number): void {
    if (!this.ctx || !this.reverbGain) return;
    const clamped = Math.max(0, Math.min(1, normalized01));
    this.reverbGain.gain.setTargetAtTime(clamped * 0.9, this.ctx.currentTime, 0.05);
  }

  public getWaveformData(target: Uint8Array<ArrayBuffer>): boolean {
    if (!this.analyser) return false;
    this.analyser.getByteTimeDomainData(target);
    return true;
  }

  public async loadCustomSample(file: File): Promise<CustomSampleMeta> {
    const ctx = await this.ensureContext();
    const arr = await file.arrayBuffer();
    const decoded = await ctx.decodeAudioData(arr);
    const id = `smp_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    const cleanName = file.name.replace(/\.[^/.]+$/, '').slice(0, 28);
    const meta: CustomSampleMeta = {
      id,
      name: cleanName,
      duration: Number(decoded.duration.toFixed(2)),
      baseNote: 'C4',
    };
    this.customBuffers.set(id, decoded);
    this.customMetas.set(id, meta);
    return meta;
  }

  public removeCustomSample(id: string): void {
    this.customBuffers.delete(id);
    this.customMetas.delete(id);
  }

  public getCustomSamples(): CustomSampleMeta[] {
    return Array.from(this.customMetas.values());
  }

  public hasCustomSample(id: string): boolean {
    return this.customBuffers.has(id);
  }

  public muteAll(): void {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    this.activeVoices.forEach((v) => {
      try {
        v.stop(now + 0.03);
      } catch {
        // voice already stopped
      }
    });
    this.activeVoices.clear();
  }

  public async triggerSound(
    soundId: SoundId,
    noteOrMidi: string | number,
    velocity = 0.85,
    gainScale = 1.0
  ): Promise<void> {
    const ctx = await this.ensureContext();
    if (!this.filter || this.muted) return;
    const midi =
      typeof noteOrMidi === 'number' ? noteOrMidi : noteNameToMidi(noteOrMidi);
    const freq = midiToFrequency(midi);
    const vel = Math.max(0.15, Math.min(1, velocity)) * Math.max(0.1, Math.min(1.4, gainScale));
    const now = ctx.currentTime;
    const rel = this.fx.release;

    if (soundId.startsWith('custom:')) {
      const sampleId = soundId.slice('custom:'.length);
      const buf = this.customBuffers.get(sampleId);
      if (buf) {
        const src = ctx.createBufferSource();
        src.buffer = buf;
        const baseMidi = noteNameToMidi(this.customMetas.get(sampleId)?.baseNote || 'C4');
        src.playbackRate.value = Math.pow(2, (midi - baseMidi) / 12);
        const g = ctx.createGain();
        g.gain.setValueAtTime(vel * 0.85, now);
        src.connect(g);
        g.connect(this.filter);
        src.start(now);
        const voice = {
          stop: (w = now) => {
            g.gain.setTargetAtTime(0.0001, w, 0.02);
            src.stop(w + 0.08);
          },
        };
        this.activeVoices.add(voice);
        src.onended = () => this.activeVoices.delete(voice);
        return;
      }
    }

    switch (soundId) {
      case 'air_harp':
        this.playAirHarp(ctx, this.filter, freq, vel, now, rel);
        break;
      case 'glass_pad':
        this.playGlassPad(ctx, this.filter, freq, vel, now, rel);
        break;
      case 'warm_bass':
        this.playWarmBass(ctx, this.filter, freq * 0.5, vel, now, rel);
        break;
      case 'crystal_bell':
        this.playCrystalBell(ctx, this.filter, freq, vel, now, rel);
        break;
      case 'lofi_keys':
        this.playLofiKeys(ctx, this.filter, freq, vel, now, rel);
        break;
      case 'perc_kick':
        this.playKick(ctx, this.filter, vel, now);
        break;
      case 'perc_rim':
        this.playRim(ctx, this.filter, vel, now);
        break;
      case 'perc_shaker':
        this.playShaker(ctx, this.filter, vel, now);
        break;
      default:
        this.playAirHarp(ctx, this.filter, freq, vel, now, rel);
        break;
    }
  }

  private trackVoice(
    gain: GainNode,
    stops: Array<AudioScheduledSourceNode>,
    duration: number
  ): void {
    const voice = {
      stop: (when = 0) => {
        if (!this.ctx) return;
        const t = when || this.ctx.currentTime;
        gain.gain.cancelScheduledValues(t);
        gain.gain.setTargetAtTime(0.0001, t, 0.025);
        stops.forEach((s) => {
          try {
            s.stop(t + 0.09);
          } catch {
            // ignore
          }
        });
      },
    };
    this.activeVoices.add(voice);
    window.setTimeout(() => this.activeVoices.delete(voice), duration * 1000 + 250);
  }

  private playAirHarp(
    ctx: AudioContext,
    dest: AudioNode,
    freq: number,
    vel: number,
    now: number,
    rel: number
  ): void {
    const dur = Math.max(0.7, rel * 1.45);
    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, now);
    env.gain.linearRampToValueAtTime(vel * 0.42, now + 0.008);
    env.gain.exponentialRampToValueAtTime(0.0008, now + dur);

    // Body fundamental + 2nd harmonic + gentle detuned shimmer
    const osc1 = ctx.createOscillator();
    osc1.type = 'triangle';
    osc1.frequency.setValueAtTime(freq, now);

    const osc2 = ctx.createOscillator();
    osc2.type = 'sine';
    osc2.frequency.setValueAtTime(freq * 2, now);
    const g2 = ctx.createGain();
    g2.gain.setValueAtTime(0.28, now);
    g2.gain.exponentialRampToValueAtTime(0.02, now + dur * 0.45);

    const osc3 = ctx.createOscillator();
    osc3.type = 'sine';
    osc3.frequency.setValueAtTime(freq * 1.003, now);
    const g3 = ctx.createGain();
    g3.gain.value = 0.22;

    // Short pluck attack transient
    const noiseLen = Math.floor(ctx.sampleRate * 0.022);
    const noiseBuf = ctx.createBuffer(1, noiseLen, ctx.sampleRate);
    const nData = noiseBuf.getChannelData(0);
    for (let i = 0; i < noiseLen; i++) {
      nData[i] = (Math.random() * 2 - 1) * (1 - i / noiseLen);
    }
    const noise = ctx.createBufferSource();
    noise.buffer = noiseBuf;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = Math.min(4800, freq * 3.5);
    bp.Q.value = 2.2;
    const ng = ctx.createGain();
    ng.gain.value = vel * 0.35;

    const pluckFilter = ctx.createBiquadFilter();
    pluckFilter.type = 'lowpass';
    pluckFilter.frequency.setValueAtTime(Math.min(8200, freq * 9), now);
    pluckFilter.frequency.exponentialRampToValueAtTime(
      Math.max(420, freq * 2.1),
      now + Math.min(0.6, dur * 0.5)
    );

    osc1.connect(pluckFilter);
    osc2.connect(g2).connect(pluckFilter);
    osc3.connect(g3).connect(pluckFilter);
    noise.connect(bp).connect(ng).connect(pluckFilter);
    pluckFilter.connect(env).connect(dest);

    osc1.start(now);
    osc2.start(now);
    osc3.start(now);
    noise.start(now);
    osc1.stop(now + dur + 0.05);
    osc2.stop(now + dur + 0.05);
    osc3.stop(now + dur + 0.05);

    this.trackVoice(env, [osc1, osc2, osc3, noise], dur);
  }

  private playGlassPad(
    ctx: AudioContext,
    dest: AudioNode,
    freq: number,
    vel: number,
    now: number,
    rel: number
  ): void {
    const dur = Math.max(1.5, rel * 2.0);
    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, now);
    env.gain.linearRampToValueAtTime(vel * 0.24, now + 0.14);
    env.gain.exponentialRampToValueAtTime(0.0008, now + dur);

    const osc1 = ctx.createOscillator();
    osc1.type = 'sine';
    osc1.frequency.setValueAtTime(freq, now);

    const osc2 = ctx.createOscillator();
    osc2.type = 'triangle';
    osc2.frequency.setValueAtTime(freq * 1.005, now);

    const osc3 = ctx.createOscillator();
    osc3.type = 'sine';
    osc3.frequency.setValueAtTime(freq * 2.002, now);

    const g2 = ctx.createGain();
    g2.gain.value = 0.22;
    const g3 = ctx.createGain();
    g3.gain.value = 0.14;

    osc1.connect(env);
    osc2.connect(g2).connect(env);
    osc3.connect(g3).connect(env);
    env.connect(dest);

    osc1.start(now);
    osc2.start(now);
    osc3.start(now);
    osc1.stop(now + dur + 0.05);
    osc2.stop(now + dur + 0.05);
    osc3.stop(now + dur + 0.05);

    this.trackVoice(env, [osc1, osc2, osc3], dur);
  }

  private playWarmBass(
    ctx: AudioContext,
    dest: AudioNode,
    freq: number,
    vel: number,
    now: number,
    rel: number
  ): void {
    const dur = Math.max(0.42, rel * 0.72);
    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, now);
    env.gain.linearRampToValueAtTime(vel * 0.48, now + 0.009);
    env.gain.exponentialRampToValueAtTime(0.001, now + dur);

    const filt = ctx.createBiquadFilter();
    filt.type = 'lowpass';
    filt.frequency.setValueAtTime(freq * 6, now);
    filt.frequency.exponentialRampToValueAtTime(Math.max(120, freq * 1.5), now + dur * 0.65);
    filt.Q.value = 2.0;

    const osc1 = ctx.createOscillator();
    osc1.type = 'sawtooth';
    osc1.frequency.setValueAtTime(freq, now);

    const sub = ctx.createOscillator();
    sub.type = 'sine';
    sub.frequency.setValueAtTime(freq, now);

    const subG = ctx.createGain();
    subG.gain.value = 0.55;

    osc1.connect(filt);
    sub.connect(subG).connect(env);
    filt.connect(env).connect(dest);

    osc1.start(now);
    sub.start(now);
    osc1.stop(now + dur + 0.05);
    sub.stop(now + dur + 0.05);
    this.trackVoice(env, [osc1, sub], dur);
  }

  private playCrystalBell(
    ctx: AudioContext,
    dest: AudioNode,
    freq: number,
    vel: number,
    now: number,
    rel: number
  ): void {
    const dur = Math.max(0.9, rel * 1.65);
    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, now);
    env.gain.linearRampToValueAtTime(vel * 0.34, now + 0.005);
    env.gain.exponentialRampToValueAtTime(0.0006, now + dur);

    const carrier = ctx.createOscillator();
    carrier.type = 'sine';
    carrier.frequency.setValueAtTime(freq, now);

    const mod = ctx.createOscillator();
    mod.type = 'sine';
    mod.frequency.setValueAtTime(freq * 2.756, now);
    const modGain = ctx.createGain();
    modGain.gain.setValueAtTime(freq * 1.6 * vel, now);
    modGain.gain.exponentialRampToValueAtTime(1, now + dur * 0.38);

    mod.connect(modGain).connect(carrier.frequency);
    carrier.connect(env).connect(dest);

    carrier.start(now);
    mod.start(now);
    carrier.stop(now + dur + 0.05);
    mod.stop(now + dur + 0.05);
    this.trackVoice(env, [carrier, mod], dur);
  }

  private playLofiKeys(
    ctx: AudioContext,
    dest: AudioNode,
    freq: number,
    vel: number,
    now: number,
    rel: number
  ): void {
    const dur = Math.max(0.75, rel * 1.2);
    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, now);
    env.gain.linearRampToValueAtTime(vel * 0.35, now + 0.012);
    env.gain.exponentialRampToValueAtTime(0.0008, now + dur);

    const osc1 = ctx.createOscillator();
    osc1.type = 'sine';
    osc1.frequency.setValueAtTime(freq, now);

    const tine = ctx.createOscillator();
    tine.type = 'triangle';
    tine.frequency.setValueAtTime(freq * 3, now);
    const tineG = ctx.createGain();
    tineG.gain.setValueAtTime(0.22 * vel, now);
    tineG.gain.exponentialRampToValueAtTime(0.002, now + 0.16);

    // Slight gentle tape pitch drift
    const lfo = ctx.createOscillator();
    lfo.frequency.value = 3.2;
    const lfoG = ctx.createGain();
    lfoG.gain.value = 1.6;
    lfo.connect(lfoG).connect(osc1.frequency);

    osc1.connect(env);
    tine.connect(tineG).connect(env);
    env.connect(dest);

    osc1.start(now);
    tine.start(now);
    lfo.start(now);
    osc1.stop(now + dur + 0.05);
    tine.stop(now + dur + 0.05);
    lfo.stop(now + dur + 0.05);
    this.trackVoice(env, [osc1, tine, lfo], dur);
  }

  private playKick(
    ctx: AudioContext,
    dest: AudioNode,
    vel: number,
    now: number
  ): void {
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(145, now);
    osc.frequency.exponentialRampToValueAtTime(42, now + 0.11);

    const env = ctx.createGain();
    env.gain.setValueAtTime(vel * 0.78, now);
    env.gain.exponentialRampToValueAtTime(0.001, now + 0.28);

    osc.connect(env).connect(dest);
    osc.start(now);
    osc.stop(now + 0.3);
    this.trackVoice(env, [osc], 0.32);
  }

  private playRim(
    ctx: AudioContext,
    dest: AudioNode,
    vel: number,
    now: number
  ): void {
    const osc = ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(840, now);
    osc.frequency.exponentialRampToValueAtTime(320, now + 0.032);

    const env = ctx.createGain();
    env.gain.setValueAtTime(vel * 0.45, now);
    env.gain.exponentialRampToValueAtTime(0.001, now + 0.065);

    const noiseLen = Math.floor(ctx.sampleRate * 0.04);
    const buf = ctx.createBuffer(1, noiseLen, ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < noiseLen; i++) d[i] = Math.random() * 2 - 1;
    const noise = ctx.createBufferSource();
    noise.buffer = buf;
    const hp = ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = 1800;
    const ng = ctx.createGain();
    ng.gain.setValueAtTime(vel * 0.28, now);
    ng.gain.exponentialRampToValueAtTime(0.001, now + 0.045);

    osc.connect(env).connect(dest);
    noise.connect(hp).connect(ng).connect(dest);
    osc.start(now);
    noise.start(now);
    osc.stop(now + 0.08);
    noise.stop(now + 0.06);
    this.trackVoice(env, [osc, noise], 0.1);
  }

  private playShaker(
    ctx: AudioContext,
    dest: AudioNode,
    vel: number,
    now: number
  ): void {
    const noiseLen = Math.floor(ctx.sampleRate * 0.11);
    const buf = ctx.createBuffer(1, noiseLen, ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < noiseLen; i++) d[i] = Math.random() * 2 - 1;
    const noise = ctx.createBufferSource();
    noise.buffer = buf;

    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 5400;
    bp.Q.value = 1.6;

    const env = ctx.createGain();
    env.gain.setValueAtTime(0.001, now);
    env.gain.linearRampToValueAtTime(vel * 0.3, now + 0.014);
    env.gain.exponentialRampToValueAtTime(0.001, now + 0.105);

    noise.connect(bp).connect(env).connect(dest);
    noise.start(now);
    noise.stop(now + 0.12);
    this.trackVoice(env, [noise], 0.14);
  }
}

export const audioEngine = new AudioEngine();
