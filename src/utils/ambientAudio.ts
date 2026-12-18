export type AmbientSoundId = "off" | "rain" | "waves" | "fire" | "cafe" | "white";

export const AMBIENT_SOUNDS: ReadonlyArray<{ id: AmbientSoundId; label: string }> = [
  { id: "off", label: "Mati" },
  { id: "rain", label: "Hujan" },
  { id: "waves", label: "Ombak" },
  { id: "fire", label: "Perapian" },
  { id: "cafe", label: "Kafe" },
  { id: "white", label: "White" },
];

class AmbientAudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private stopFns: Array<() => void> = [];
  private activeSound: AmbientSoundId = "off";
  private volume = 0.45;

  private createNoiseBuffer(ctx: AudioContext, seconds: number, kind: "white" | "pink" | "brown"): AudioBuffer {
    const len = Math.floor(ctx.sampleRate * seconds);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);

    if (kind === "white") {
      for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    } else if (kind === "pink") {
      let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
      for (let i = 0; i < len; i++) {
        const w = Math.random() * 2 - 1;
        b0 = 0.99886 * b0 + w * 0.0555179;
        b1 = 0.99332 * b1 + w * 0.0750759;
        b2 = 0.96900 * b2 + w * 0.1538520;
        b3 = 0.86650 * b3 + w * 0.3104856;
        b4 = 0.55000 * b4 + w * 0.5329522;
        b5 = -0.7616 * b5 - w * 0.0168980;
        data[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + w * 0.5362) * 0.06;
        b6 = w * 0.115926;
      }
    } else {
      let last = 0;
      for (let i = 0; i < len; i++) {
        const w = Math.random() * 2 - 1;
        last = (last + 0.02 * w) / 1.02;
        data[i] = last * 3.2;
      }
    }
    return buf;
  }

  private addLoop(ctx: AudioContext, kind: "white" | "pink" | "brown", dest: AudioNode) {
    const src = ctx.createBufferSource();
    src.buffer = this.createNoiseBuffer(ctx, 4, kind);
    src.loop = true;
    src.connect(dest);
    src.start();
    this.stopFns.push(() => {
      try { src.stop(); src.disconnect(); } catch { /* ignore */ }
    });
  }

  public stop(): void {
    this.activeSound = "off";
    for (const fn of this.stopFns) fn();
    this.stopFns = [];
    if (this.ctx) {
      const old = this.ctx;
      this.ctx = null;
      this.masterGain = null;
      void old.close().catch(() => {});
    }
  }

  public setVolume(vol: number): void {
    this.volume = Math.max(0, Math.min(1, vol));
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(this.volume, this.ctx.currentTime, 0.05);
    }
  }

  public play(sound: AmbientSoundId, volume?: number): void {
    if (typeof volume === "number") this.volume = Math.max(0, Math.min(1, volume));
    if (sound === "off") { this.stop(); return; }
    if (this.activeSound === sound && this.ctx) { this.setVolume(this.volume); return; }

    this.stop();
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;

    const ctx = new AudioCtx();
    const master = ctx.createGain();
    master.gain.value = this.volume;
    master.connect(ctx.destination);
    this.ctx = ctx;
    this.masterGain = master;
    this.activeSound = sound;

    if (sound === "rain") {
      const lp = ctx.createBiquadFilter(); lp.type = "lowpass"; lp.frequency.value = 3200;
      const hp = ctx.createBiquadFilter(); hp.type = "highpass"; hp.frequency.value = 380;
      lp.connect(hp); hp.connect(master);
      this.addLoop(ctx, "pink", lp);
      const lfo = ctx.createOscillator(); const g = ctx.createGain();
      lfo.frequency.value = 0.22; g.gain.value = 280;
      lfo.connect(g); g.connect(lp.frequency); lfo.start();
      this.stopFns.push(() => { try { lfo.stop(); } catch { /* ignore */ } });
    } else if (sound === "waves") {
      const lp = ctx.createBiquadFilter(); lp.type = "lowpass"; lp.frequency.value = 620;
      const wg = ctx.createGain(); wg.gain.value = 0.65;
      lp.connect(wg); wg.connect(master);
      this.addLoop(ctx, "brown", lp);
      const lfo = ctx.createOscillator(); const ga = ctx.createGain(); const gf = ctx.createGain();
      lfo.type = "sine"; lfo.frequency.value = 0.11; ga.gain.value = 0.34; gf.gain.value = 340;
      lfo.connect(ga); ga.connect(wg.gain); lfo.connect(gf); gf.connect(lp.frequency); lfo.start();
      this.stopFns.push(() => { try { lfo.stop(); } catch { /* ignore */ } });
    } else if (sound === "fire") {
      const rumble = ctx.createBiquadFilter(); rumble.type = "lowpass"; rumble.frequency.value = 210;
      const rg = ctx.createGain(); rg.gain.value = 1.1;
      rumble.connect(rg); rg.connect(master);
      this.addLoop(ctx, "brown", rumble);
      const tid = window.setInterval(() => {
        if (!this.ctx || this.activeSound !== "fire" || Math.random() > 0.45) return;
        const now = this.ctx.currentTime;
        const len = Math.floor(this.ctx.sampleRate * 0.018);
        const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
        const ch = buf.getChannelData(0);
        for (let i = 0; i < len; i++) ch[i] = (Math.random() * 2 - 1) * Math.exp(-i / (len * 0.25));
        const src = this.ctx.createBufferSource(); src.buffer = buf;
        const bp = this.ctx.createBiquadFilter(); bp.type = "bandpass"; bp.frequency.value = 1800 + Math.random() * 2600; bp.Q.value = 2;
        const g = this.ctx.createGain(); g.gain.value = 0.12 + Math.random() * 0.22;
        src.connect(bp); bp.connect(g); g.connect(master); src.start(now);
      }, 170);
      this.stopFns.push(() => window.clearInterval(tid));
    } else if (sound === "cafe") {
      const warm = ctx.createBiquadFilter(); warm.type = "bandpass"; warm.frequency.value = 460; warm.Q.value = 0.7;
      const g1 = ctx.createGain(); g1.gain.value = 0.85;
      warm.connect(g1); g1.connect(master); this.addLoop(ctx, "brown", warm);
      const mid = ctx.createBiquadFilter(); mid.type = "bandpass"; mid.frequency.value = 1050; mid.Q.value = 1.4;
      const g2 = ctx.createGain(); g2.gain.value = 0.32;
      mid.connect(g2); g2.connect(master); this.addLoop(ctx, "pink", mid);
      const lfo = ctx.createOscillator(); const lg = ctx.createGain();
      lfo.frequency.value = 0.35; lg.gain.value = 180;
      lfo.connect(lg); lg.connect(mid.frequency); lfo.start();
      this.stopFns.push(() => { try { lfo.stop(); } catch { /* ignore */ } });
    } else if (sound === "white") {
      const lp = ctx.createBiquadFilter(); lp.type = "lowpass"; lp.frequency.value = 5500;
      const g = ctx.createGain(); g.gain.value = 0.38;
      lp.connect(g); g.connect(master); this.addLoop(ctx, "white", lp);
    }
  }
}

export const ambientAudio = new AmbientAudioEngine();

export function playFocusChime(): void {
  try {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    [528, 792].forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      const t0 = ctx.currentTime + i * 0.16;
      osc.type = "sine"; osc.frequency.setValueAtTime(freq, t0);
      gain.gain.setValueAtTime(0.001, t0);
      gain.gain.exponentialRampToValueAtTime(0.22, t0 + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0008, t0 + 0.65);
      osc.connect(gain); gain.connect(ctx.destination);
      osc.start(t0); osc.stop(t0 + 0.68);
    });
    window.setTimeout(() => { void ctx.close().catch(() => {}); }, 1200);
  } catch { /* ignore */ }
}