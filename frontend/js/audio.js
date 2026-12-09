(function (global) {
  class SoundEngine {
    constructor() {
      this.ctx = null;
      this.muted = false;
      this._lastPlayed = {};
      this._noiseBuffer = null;
    }

    init() {
      if (!this.ctx) {
        const AudioCtx = global.AudioContext || global.webkitAudioContext;
        if (AudioCtx) {
          this.ctx = new AudioCtx();
          const len = Math.max(1, Math.floor(this.ctx.sampleRate * 0.45));
          const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
          const data = buf.getChannelData(0);
          for (let i = 0; i < len; i++) {
            data[i] = Math.random() * 2 - 1;
          }
          this._noiseBuffer = buf;
        }
      }
      if (this.ctx && this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
      }
    }

    toggleMute() {
      this.muted = !this.muted;
      return this.muted;
    }

    _canPlay(key, minGapMs) {
      const now = performance.now();
      const prev = this._lastPlayed[key] || 0;
      if (now - prev < minGapMs) return false;
      this._lastPlayed[key] = now;
      return true;
    }

    _tone(type, freqStart, freqEnd, duration, gainPeak = 0.1, delay = 0, highpass = 0) {
      if (this.muted) return;
      this.init();
      if (!this.ctx) return;

      const now = this.ctx.currentTime + delay;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(Math.max(30, freqStart), now);
      osc.frequency.exponentialRampToValueAtTime(Math.max(30, freqEnd), now + duration);

      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(gainPeak, now + Math.min(0.012, duration * 0.2));
      gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

      if (highpass > 0) {
        const hp = this.ctx.createBiquadFilter();
        hp.type = 'highpass';
        hp.frequency.setValueAtTime(highpass, now);
        osc.connect(hp);
        hp.connect(gain);
      } else {
        osc.connect(gain);
      }

      gain.connect(this.ctx.destination);
      osc.start(now);
      osc.stop(now + duration + 0.02);
    }

    _filteredNoise(duration, gainPeak = 0.08, filterType = 'bandpass', freq = 2400, q = 1.2, delay = 0) {
      if (this.muted) return;
      this.init();
      if (!this.ctx || !this._noiseBuffer) return;

      const now = this.ctx.currentTime + delay;
      const src = this.ctx.createBufferSource();
      src.buffer = this._noiseBuffer;

      const filter = this.ctx.createBiquadFilter();
      filter.type = filterType;
      filter.frequency.setValueAtTime(freq, now);
      filter.Q.setValueAtTime(q, now);

      const gain = this.ctx.createGain();
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(gainPeak, now + 0.008);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

      src.connect(filter);
      filter.connect(gain);
      gain.connect(this.ctx.destination);
      src.start(now);
      src.stop(now + duration + 0.02);
    }

    // Crisp airy crystal chime + delicate petal flutter (NO low buzz!)
    lotusShot() {
      if (!this._canPlay('lotusShot', 70)) return;
      const pitchJitter = 0.94 + Math.random() * 0.14;
      this._tone('sine', 1240 * pitchJitter, 1720 * pitchJitter, 0.065, 0.07, 0, 500);
      this._filteredNoise(0.055, 0.045, 'highpass', 3600, 1.0);
    }

    // Luminous mystic pentatonic chord sweep + silky whoosh for Right-Click Fan Lotus!
    lotusFan() {
      if (!this._canPlay('lotusFan', 110)) return;
      this._filteredNoise(0.14, 0.07, 'bandpass', 3200, 1.1);
      this._tone('sine', 987.77, 1174.66, 0.11, 0.065, 0, 450);
      this._tone('sine', 1318.51, 1567.98, 0.13, 0.06, 0.025, 450);
      this._tone('triangle', 1760, 2093, 0.14, 0.045, 0.05, 600);
    }

    slash() {
      if (!this._canPlay('slash', 80)) return;
      this._filteredNoise(0.11, 0.075, 'bandpass', 3000, 1.4);
      this._tone('sine', 920, 420, 0.08, 0.06, 0, 350);
    }

    jump() {
      if (!this._canPlay('jump', 90)) return;
      this._tone('sine', 340, 680, 0.1, 0.075);
    }

    land() {
      if (!this._canPlay('land', 90)) return;
      this._filteredNoise(0.045, 0.045, 'bandpass', 650, 1.2);
    }

    blink() {
      if (!this._canPlay('blink', 100)) return;
      this._tone('sine', 520, 1480, 0.11, 0.08, 0, 300);
      this._filteredNoise(0.09, 0.055, 'highpass', 3400, 1.0, 0.02);
    }

    haste() {
      this._tone('sine', 587.33, 880, 0.12, 0.075, 0);
      this._tone('sine', 880, 1318.51, 0.15, 0.075, 0.06);
      this._tone('sine', 1174.66, 1760, 0.18, 0.065, 0.12);
    }

    nova() {
      this._filteredNoise(0.26, 0.13, 'bandpass', 950, 0.8);
      this._tone('sine', 240, 68, 0.24, 0.11);
    }

    lance() {
      this._filteredNoise(0.11, 0.08, 'highpass', 3200, 1.5);
      this._tone('triangle', 1320, 560, 0.12, 0.075, 0, 400);
    }

    meteor() {
      if (!this._canPlay('meteor', 110)) return;
      this._filteredNoise(0.32, 0.15, 'lowpass', 720, 0.9);
      this._tone('sine', 150, 44, 0.3, 0.13);
    }

    // Crisp percussive tap/pop on enemy hit (throttled & zero buzzy square waves!)
    hit() {
      if (!this._canPlay('hit', 58)) return;
      const pitch = 0.9 + Math.random() * 0.24;
      this._tone('sine', 640 * pitch, 280 * pitch, 0.036, 0.05, 0, 260);
      this._filteredNoise(0.028, 0.038, 'bandpass', 2800 * pitch, 1.6);
    }

    playerHit() {
      if (!this._canPlay('playerHit', 140)) return;
      this._tone('triangle', 220, 82, 0.14, 0.11);
      this._filteredNoise(0.1, 0.08, 'bandpass', 900, 1.0);
    }

    pickup() {
      if (!this._canPlay('pickup', 55)) return;
      this._tone('sine', 880, 1320, 0.07, 0.055, 0, 500);
    }

    levelUp() {
      const notes = [587.33, 739.99, 880, 1174.66];
      notes.forEach((n, i) => {
        this._tone('sine', n, n * 1.01, 0.22, 0.085, i * 0.065);
      });
    }

    portal() {
      this._tone('sine', 420, 1080, 0.3, 0.09);
      this._tone('sine', 640, 1520, 0.32, 0.065, 0.07);
    }

    battleshipWarp() {
      if (!this._canPlay('warp', 180)) return;
      // Clean deep sine bass drop + ethereal sci-fi harmonic shimmer (no harsh sawtooth buzz)
      this._tone('sine', 140, 46, 0.55, 0.14, 0);
      this._tone('triangle', 440, 880, 0.32, 0.07, 0.06, 300);
      this._filteredNoise(0.36, 0.09, 'bandpass', 1600, 0.9, 0.02);
    }

    orbitalLaser() {
      if (!this._canPlay('orbitalLaser', 175)) return;
      // Crisp high-tech plasma shimmer instead of buzzy sawtooth
      this._filteredNoise(0.1, 0.06, 'bandpass', 2600, 2.2);
      this._tone('sine', 1050, 620, 0.085, 0.045, 0, 500);
    }
  }

  global.SFX = new SoundEngine();
})(window);
