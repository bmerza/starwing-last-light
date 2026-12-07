// Tiny synthesized sound engine. No audio files, just WebAudio.
export class AudioManager {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.engineGain = null;
    this.engineOscA = null;
    this.engineOscB = null;
    this.enabled = true;
    this.engineRunning = false;
  }

  init() {
    if (!this.ctx) {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      if (!Ctx) return;
      this.ctx = new Ctx();
      this.master = this.ctx.createGain();
      this.master.gain.value = 0.55;
      this.master.connect(this.ctx.destination);
    }
    if (this.ctx.state === "suspended") this.ctx.resume();
  }

  setMuted(muted) {
    this.enabled = !muted;
    if (this.master && this.ctx) {
      this.master.gain.setTargetAtTime(muted ? 0 : 0.55, this.ctx.currentTime, 0.03);
    }
  }

  tone({ freq = 440, endFreq = freq, dur = 0.12, type = "square", gain = 0.04, delay = 0, filter = 0 }) {
    if (!this.enabled || !this.ctx) return;
    const t0 = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    const env = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(Math.max(20, freq), t0);
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), t0 + dur);
    env.gain.setValueAtTime(0.0001, t0);
    env.gain.exponentialRampToValueAtTime(Math.max(0.0002, gain), t0 + 0.008);
    env.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    if (filter) {
      const f = this.ctx.createBiquadFilter();
      f.type = "lowpass";
      f.frequency.value = filter;
      osc.connect(f);
      f.connect(env);
    } else {
      osc.connect(env);
    }
    env.connect(this.master);
    osc.start(t0);
    osc.stop(t0 + dur + 0.02);
  }

  noise({ dur = 0.25, gain = 0.08, cutoff = 900, delay = 0, q = 0.8 }) {
    if (!this.enabled || !this.ctx) return;
    const t0 = this.ctx.currentTime + delay;
    const len = Math.max(1, Math.floor(this.ctx.sampleRate * dur));
    const buffer = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < len; i++) {
      data[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 1.6);
    }
    const src = this.ctx.createBufferSource();
    src.buffer = buffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.value = cutoff;
    filter.Q.value = q;
    const env = this.ctx.createGain();
    env.gain.setValueAtTime(gain, t0);
    env.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    src.connect(filter);
    filter.connect(env);
    env.connect(this.master);
    src.start(t0);
  }

  shoot() {
    this.tone({ freq: 1250, endFreq: 420, dur: 0.075, type: "square", gain: 0.022 });
    this.tone({ freq: 620, endFreq: 220, dur: 0.09, type: "sawtooth", gain: 0.012 });
  }

  enemyShoot() {
    this.tone({ freq: 220, endFreq: 90, dur: 0.14, type: "sawtooth", gain: 0.018, filter: 900 });
  }

  hit() {
    this.noise({ dur: 0.16, gain: 0.09, cutoff: 1500 });
    this.tone({ freq: 170, endFreq: 60, dur: 0.18, type: "square", gain: 0.035 });
  }

  explosion(size = 1) {
    this.noise({ dur: 0.38 + size * 0.2, gain: 0.11 + size * 0.035, cutoff: 520 + size * 100 });
    this.tone({ freq: 90, endFreq: 32, dur: 0.35 + size * 0.15, type: "sine", gain: 0.08 });
  }

  spark() {
    this.noise({ dur: 0.055, gain: 0.022, cutoff: 4200 });
  }

  lock() {
    this.tone({ freq: 900, endFreq: 900, dur: 0.055, type: "square", gain: 0.018 });
    this.tone({ freq: 1300, endFreq: 1300, dur: 0.055, type: "square", gain: 0.018, delay: 0.08 });
  }

  missile() {
    this.noise({ dur: 0.5, gain: 0.065, cutoff: 1800 });
    this.tone({ freq: 150, endFreq: 500, dur: 0.4, type: "sawtooth", gain: 0.03 });
  }

  powerup() {
    [440, 660, 880, 1320].forEach((f, i) =>
      this.tone({ freq: f, endFreq: f, dur: 0.09, type: "triangle", gain: 0.04, delay: i * 0.065 }),
    );
  }

  roll() {
    this.noise({ dur: 0.45, gain: 0.05, cutoff: 2400 });
    this.tone({ freq: 420, endFreq: 1200, dur: 0.38, type: "sine", gain: 0.025 });
  }

  alarm() {
    this.tone({ freq: 660, endFreq: 440, dur: 0.22, type: "square", gain: 0.04 });
    this.tone({ freq: 660, endFreq: 440, dur: 0.22, type: "square", gain: 0.04, delay: 0.34 });
    this.tone({ freq: 660, endFreq: 440, dur: 0.22, type: "square", gain: 0.04, delay: 0.68 });
  }

  levelClear() {
    [523, 659, 784, 1047].forEach((f, i) =>
      this.tone({ freq: f, endFreq: f, dur: 0.28, type: "triangle", gain: 0.05, delay: i * 0.14 }),
    );
  }

  gameOver() {
    [330, 294, 247, 165].forEach((f, i) =>
      this.tone({ freq: f, endFreq: f * 0.92, dur: 0.32, type: "sawtooth", gain: 0.035, delay: i * 0.2, filter: 1200 }),
    );
  }

  startEngine() {
    if (!this.ctx || this.engineRunning) return;
    this.engineRunning = true;
    const now = this.ctx.currentTime;
    this.engineGain = this.ctx.createGain();
    this.engineGain.gain.setValueAtTime(0.0001, now);
    this.engineGain.gain.exponentialRampToValueAtTime(0.022, now + 0.5);
    const filter = this.ctx.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.value = 260;
    this.engineOscA = this.ctx.createOscillator();
    this.engineOscB = this.ctx.createOscillator();
    this.engineOscA.type = "sawtooth";
    this.engineOscB.type = "triangle";
    this.engineOscA.frequency.value = 48;
    this.engineOscB.frequency.value = 73;
    this.engineOscA.connect(filter);
    this.engineOscB.connect(filter);
    filter.connect(this.engineGain);
    this.engineGain.connect(this.master);
    this.engineOscA.start(now);
    this.engineOscB.start(now);
  }

  setEngineSpeed(amount = 1) {
    if (!this.ctx || !this.engineRunning) return;
    const t = this.ctx.currentTime;
    const base = 44 + amount * 16;
    this.engineOscA.frequency.setTargetAtTime(base, t, 0.12);
    this.engineOscB.frequency.setTargetAtTime(base * 1.51, t, 0.12);
    if (this.engineGain) this.engineGain.gain.setTargetAtTime(0.018 + amount * 0.008, t, 0.15);
  }

  stopEngine() {
    if (!this.ctx || !this.engineRunning) return;
    this.engineRunning = false;
    const t = this.ctx.currentTime;
    if (this.engineGain) this.engineGain.gain.setTargetAtTime(0.0001, t, 0.08);
    try {
      this.engineOscA.stop(t + 0.4);
      this.engineOscB.stop(t + 0.4);
    } catch {
      // Already stopped.
    }
    this.engineOscA = null;
    this.engineOscB = null;
    this.engineGain = null;
  }
}
