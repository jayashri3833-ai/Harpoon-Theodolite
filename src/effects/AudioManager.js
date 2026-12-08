/**
 * Web Audio synthesizer for procedural SFX without requiring external audio assets.
 */
export class AudioManager {
  constructor(settings = { soundEnabled: true, masterVolume: 0.7 }) {
    this.settings = settings;
    this.ctx = null;
  }

  updateSettings(settings) {
    this.settings = settings;
  }

  _ensureContext() {
    if (!this.ctx && typeof window !== 'undefined') {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (AudioCtx) {
        this.ctx = new AudioCtx();
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
  }

  playTone(frequency = 440, duration = 0.08, type = 'triangle') {
    if (!this.settings.soundEnabled || this.settings.masterVolume <= 0) {
      return;
    }
    this._ensureContext();
    if (!this.ctx) {
      return;
    }

    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(frequency, now);

    const volume = 0.12 * this.settings.masterVolume;
    gain.gain.setValueAtTime(volume, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);

    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + duration);
  }
}
