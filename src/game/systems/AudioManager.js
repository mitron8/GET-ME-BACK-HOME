/**
 * Multi-layer Web Audio API Environmental & SFX AudioManager for LOST: Beyond the Shore.
 * Crossfades ocean waves, wind through trees, rain patter, morning birds, night crickets,
 * campfire crackling, thunder rumbles, and surface footsteps smoothly.
 */
class GameAudioManager {
  constructor() {
    this.enabled = false;
    this.ctx = null;
    this.masterGain = null;
    this.layers = {};
    this._birdTimer = 2.0;
    this._cricketTimer = 0.5;
    this._crackleTimer = 0.2;
    this._stepTimer = 0;
  }

  _createNoiseBuffer(seconds = 2) {
    const buf = this.ctx.createBuffer(1, Math.floor(this.ctx.sampleRate * seconds), this.ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    return buf;
  }

  _createNoiseLayer(filterType, freq, initialGain = 0) {
    const src = this.ctx.createBufferSource();
    src.buffer = this._createNoiseBuffer(2.5);
    src.loop = true;

    const filter = this.ctx.createBiquadFilter();
    filter.type = filterType;
    filter.frequency.value = freq;

    const gain = this.ctx.createGain();
    gain.gain.value = initialGain;

    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.masterGain);
    src.start();
    return { src, filter, gain };
  }

  async toggle() {
    if (typeof window === "undefined") return false;
    if (!this.enabled) {
      const AudioContext = window.AudioContext || window.webkitAudioContext;
      if (!AudioContext) return false;
      if (!this.ctx) {
        this.ctx = new AudioContext();
        this.masterGain = this.ctx.createGain();
        this.masterGain.gain.value = 0.85;
        this.masterGain.connect(this.ctx.destination);

        this.layers.ocean = this._createNoiseLayer("lowpass", 310, 0.022);
        this.layers.wind = this._createNoiseLayer("bandpass", 520, 0.005);
        this.layers.rain = this._createNoiseLayer("bandpass", 1850, 0.0);
      } else if (this.ctx.state === "suspended") {
        await this.ctx.resume();
      }
      if (this.masterGain) {
        this.masterGain.gain.setTargetAtTime(0.85, this.ctx.currentTime, 0.2);
      }
      this.enabled = true;
      this.play("chime");
    } else {
      if (this.ctx && this.masterGain) {
        this.masterGain.gain.setTargetAtTime(0.0, this.ctx.currentTime, 0.15);
      }
      this.enabled = false;
    }
    return this.enabled;
  }

  updateEnvironment(dt, dayState, weatherState, nearestCampfireDist = 99) {
    if (!this.enabled || !this.ctx || !this.layers.ocean) return;
    const now = this.ctx.currentTime;

    // Crossfade Ocean, Wind, and Rain smoothly
    const surfGain = 0.018 + weatherState.windStrength * 0.008;
    const windGain = Math.min(0.045, weatherState.windStrength * 0.022);
    const rainGain = weatherState.rainAmount * 0.065;

    this.layers.ocean.gain.gain.setTargetAtTime(surfGain, now, 0.4);
    this.layers.wind.gain.gain.setTargetAtTime(windGain, now, 0.4);
    this.layers.rain.gain.gain.setTargetAtTime(rainGain, now, 0.35);

    // Morning & Daytime Birds (quiet during storms/night)
    if (!dayState.isNight && weatherState.rainAmount < 0.4) {
      this._birdTimer -= dt;
      if (this._birdTimer <= 0) {
        this._birdTimer = (dayState.isMorning ? 2.2 : 4.8) + Math.random() * 4;
        this._playBirdChirp();
      }
    }

    // Night Insects / Crickets
    if (dayState.isNight && weatherState.rainAmount < 0.5) {
      this._cricketTimer -= dt;
      if (this._cricketTimer <= 0) {
        this._cricketTimer = 0.9 + Math.random() * 1.4;
        this._playCricket();
      }
    }

    // Campfire Crackling (proximity-based)
    if (nearestCampfireDist < 11) {
      this._crackleTimer -= dt;
      if (this._crackleTimer <= 0) {
        this._crackleTimer = 0.12 + Math.random() * 0.28;
        const vol = Math.max(0, 1 - nearestCampfireDist / 11) * 0.04;
        this._playCrackle(vol);
      }
    }
  }

  updateFootstep(dt, speed, grounded, surface = "grass") {
    if (!this.enabled || !this.ctx || !grounded || speed < 1.1) {
      this._stepTimer = 0.08;
      return;
    }
    this._stepTimer -= dt;
    if (this._stepTimer <= 0) {
      this._stepTimer = speed > 6.5 ? 0.24 : 0.35;
      this.playFootstep(surface);
    }
  }

  playFootstep(surface = "grass") {
    if (!this.enabled || !this.ctx) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    const cfg = {
      grass: { freq: 145, end: 80, type: "triangle", vol: 0.025 },
      sand: { freq: 210, end: 110, type: "sine", vol: 0.022 },
      wood: { freq: 195, end: 95, type: "square", vol: 0.02 },
      stone: { freq: 280, end: 140, type: "triangle", vol: 0.028 },
    }[surface] || { freq: 145, end: 80, type: "triangle", vol: 0.025 };

    osc.type = cfg.type;
    osc.frequency.setValueAtTime(cfg.freq, t);
    osc.frequency.exponentialRampToValueAtTime(cfg.end, t + 0.055);
    g.gain.setValueAtTime(cfg.vol, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.06);
    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(t);
    osc.stop(t + 0.065);
  }

  playThunder() {
    if (!this.enabled || !this.ctx) return;
    const t = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this._createNoiseBuffer(2.4);
    const lp = this.ctx.createBiquadFilter();
    lp.type = "lowpass";
    lp.frequency.setValueAtTime(175, t);
    lp.frequency.exponentialRampToValueAtTime(55, t + 2.1);

    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.001, t);
    g.gain.linearRampToValueAtTime(0.18, t + 0.14);
    g.gain.exponentialRampToValueAtTime(0.001, t + 2.2);

    src.connect(lp);
    lp.connect(g);
    g.connect(this.masterGain);
    src.start(t);
    src.stop(t + 2.3);
  }

  _playBirdChirp() {
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    const base = 1900 + Math.random() * 700;
    osc.type = "sine";
    osc.frequency.setValueAtTime(base, t);
    osc.frequency.exponentialRampToValueAtTime(base * 1.35, t + 0.07);
    osc.frequency.exponentialRampToValueAtTime(base * 0.95, t + 0.14);
    g.gain.setValueAtTime(0.015, t);
    g.gain.exponentialRampToValueAtTime(0.0008, t + 0.16);
    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(t);
    osc.stop(t + 0.17);
  }

  _playCricket() {
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(3850, t);
    g.gain.setValueAtTime(0.008, t);
    g.gain.exponentialRampToValueAtTime(0.0005, t + 0.09);
    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(t);
    osc.stop(t + 0.1);
  }

  _playCrackle(vol) {
    if (vol <= 0.002) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = "square";
    osc.frequency.setValueAtTime(500 + Math.random() * 1400, t);
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.0005, t + 0.03);
    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(t);
    osc.stop(t + 0.035);
  }

  play(type) {
    if (!this.enabled || !this.ctx) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();

    if (type === "chop") {
      osc.type = "triangle";
      osc.frequency.setValueAtTime(160, t);
      osc.frequency.exponentialRampToValueAtTime(68, t + 0.09);
      g.gain.setValueAtTime(0.09, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.1);
      osc.connect(g);
      g.connect(this.masterGain);
      osc.start(t);
      osc.stop(t + 0.11);
    } else if (type === "mine") {
      osc.type = "sine";
      osc.frequency.setValueAtTime(680, t);
      osc.frequency.exponentialRampToValueAtTime(420, t + 0.12);
      g.gain.setValueAtTime(0.06, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.13);
      osc.connect(g);
      g.connect(this.masterGain);
      osc.start(t);
      osc.stop(t + 0.14);
    } else if (type === "door") {
      osc.type = "triangle";
      osc.frequency.setValueAtTime(220, t);
      osc.frequency.exponentialRampToValueAtTime(140, t + 0.12);
      g.gain.setValueAtTime(0.055, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.14);
      osc.connect(g);
      g.connect(this.masterGain);
      osc.start(t);
      osc.stop(t + 0.15);
    } else if (type === "pickup") {
      osc.type = "sine";
      osc.frequency.setValueAtTime(587.33, t);
      osc.frequency.exponentialRampToValueAtTime(880, t + 0.08);
      g.gain.setValueAtTime(0.05, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.1);
      osc.connect(g);
      g.connect(this.masterGain);
      osc.start(t);
      osc.stop(t + 0.11);
    } else if (type === "splash") {
      osc.type = "sine";
      osc.frequency.setValueAtTime(320, t);
      osc.frequency.exponentialRampToValueAtTime(520, t + 0.14);
      g.gain.setValueAtTime(0.05, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.16);
      osc.connect(g);
      g.connect(this.masterGain);
      osc.start(t);
      osc.stop(t + 0.17);
    } else {
      osc.type = "sine";
      osc.frequency.setValueAtTime(523.25, t);
      osc.frequency.setValueAtTime(659.25, t + 0.08);
      osc.frequency.setValueAtTime(783.99, t + 0.16);
      g.gain.setValueAtTime(0.055, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.45);
      osc.connect(g);
      g.connect(this.masterGain);
      osc.start(t);
      osc.stop(t + 0.48);
    }
  }
}

export const audioManager = new GameAudioManager();
