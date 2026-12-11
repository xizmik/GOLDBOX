type SoundName = "beep" | "coin" | "jump" | "hit" | "click" | "win" | "door" | "step";

const SOUND_PRESETS: Record<SoundName, { freq: number; end: number; duration: number; type: OscillatorType; gain: number }> = {
  beep: { freq: 660, end: 660, duration: 0.12, type: "sine", gain: 0.25 },
  coin: { freq: 880, end: 1320, duration: 0.18, type: "triangle", gain: 0.25 },
  jump: { freq: 330, end: 620, duration: 0.16, type: "sine", gain: 0.22 },
  hit: { freq: 180, end: 70, duration: 0.22, type: "sawtooth", gain: 0.2 },
  click: { freq: 520, end: 420, duration: 0.07, type: "square", gain: 0.12 },
  win: { freq: 523, end: 1046, duration: 0.4, type: "triangle", gain: 0.25 },
  door: { freq: 140, end: 90, duration: 0.35, type: "sawtooth", gain: 0.18 },
  step: { freq: 220, end: 160, duration: 0.05, type: "sine", gain: 0.08 }
};

export const SOUND_OPTIONS: { value: SoundName; label: string }[] = [
  { value: "beep", label: "Сигнал" },
  { value: "coin", label: "Монета" },
  { value: "jump", label: "Прыжок" },
  { value: "hit", label: "Удар" },
  { value: "click", label: "Клик" },
  { value: "win", label: "Победа" },
  { value: "door", label: "Дверь" },
  { value: "step", label: "Шаг" }
];

export const MUSIC_OPTIONS: { value: string; label: string }[] = [
  { value: "calm", label: "Спокойная" },
  { value: "adventure", label: "Приключение" },
  { value: "dark", label: "Тёмная" }
];

const MUSIC_SCALES: Record<string, number[]> = {
  calm: [261.63, 329.63, 392.0, 523.25, 392.0, 329.63],
  adventure: [293.66, 349.23, 440.0, 587.33, 440.0, 349.23],
  dark: [220.0, 261.63, 311.13, 220.0, 207.65, 174.61]
};

export class GameAudio {
  private context: AudioContext | null = null;
  private master: GainNode | null = null;
  private musicTimer: number | null = null;
  private musicGain: GainNode | null = null;
  private musicStep = 0;
  private volume = 0.8;

  private ensure(): AudioContext | null {
    if (typeof window === "undefined") return null;
    const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctor) return null;
    if (!this.context) {
      this.context = new Ctor();
      this.master = this.context.createGain();
      this.master.gain.value = this.volume;
      this.master.connect(this.context.destination);
    }
    if (this.context.state === "suspended") void this.context.resume();
    return this.context;
  }

  setVolume(value: number) {
    this.volume = Math.max(0, Math.min(1, value));
    if (this.master) this.master.gain.value = this.volume;
  }

  play(name: string, volume = 0.8) {
    const ctx = this.ensure();
    if (!ctx || !this.master) return;
    const preset = SOUND_PRESETS[(name as SoundName) in SOUND_PRESETS ? (name as SoundName) : "beep"];
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = preset.type;
    osc.frequency.setValueAtTime(preset.freq, now);
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, preset.end), now + preset.duration);
    gain.gain.setValueAtTime(0, now);
    gain.gain.linearRampToValueAtTime(preset.gain * volume, now + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + preset.duration);
    osc.connect(gain).connect(this.master);
    osc.start(now);
    osc.stop(now + preset.duration + 0.02);
  }

  playMusic(name: string) {
    const ctx = this.ensure();
    if (!ctx || !this.master) return;
    this.stopMusic();
    const scale = MUSIC_SCALES[name] ?? MUSIC_SCALES.calm;
    this.musicGain = ctx.createGain();
    this.musicGain.gain.value = 0.09;
    this.musicGain.connect(this.master);
    this.musicStep = 0;
    const tick = () => {
      const audioCtx = this.context;
      if (!audioCtx || !this.musicGain) return;
      const freq = scale[this.musicStep % scale.length];
      this.musicStep++;
      const now = audioCtx.currentTime;
      const osc = audioCtx.createOscillator();
      const gain = audioCtx.createGain();
      osc.type = "sine";
      osc.frequency.value = freq;
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(0.9, now + 0.05);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.5);
      osc.connect(gain).connect(this.musicGain);
      osc.start(now);
      osc.stop(now + 0.55);
    };
    tick();
    this.musicTimer = window.setInterval(tick, 480);
  }

  stopMusic() {
    if (this.musicTimer !== null) {
      window.clearInterval(this.musicTimer);
      this.musicTimer = null;
    }
    this.musicGain?.disconnect();
    this.musicGain = null;
  }

  stopAll() {
    this.stopMusic();
  }

  dispose() {
    this.stopAll();
    void this.context?.close();
    this.context = null;
    this.master = null;
  }
}
