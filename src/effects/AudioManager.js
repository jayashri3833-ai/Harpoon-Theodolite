export const MusicTracks = Object.freeze({
  MENU: 'menu',
  LEVEL1: 'level1',
  LEVEL2: 'level2',
  LEVEL3: 'level3',
  LEVEL4: 'level4',
  LEVEL5: 'level5',
  LEVEL6: 'level6',
});

const TRACK_CONFIGS = Object.freeze({
  menu: {
    stepDuration: 0.9,
    wave: 'triangle',
    filterFreq: 1100,
    notes: [293.66, 369.99, 440.0, 554.37, 440.0, 369.99, 329.63, 440.0],
    bass: [146.83, 146.83, 110.0, 110.0],
  },
  level1: {
    stepDuration: 1.0,
    wave: 'sine',
    filterFreq: 950,
    notes: [261.63, 329.63, 392.0, 493.88, 523.25, 493.88, 392.0, 329.63],
    bass: [130.81, 130.81, 196.0, 196.0],
  },
  level2: {
    stepDuration: 0.85,
    wave: 'triangle',
    filterFreq: 750,
    notes: [293.66, 349.23, 440.0, 392.0, 329.63, 349.23, 293.66, 261.63],
    bass: [146.83, 130.81, 116.54, 130.81],
  },
  level3: {
    stepDuration: 0.55,
    wave: 'sawtooth',
    filterFreq: 680,
    notes: [220.0, 329.63, 261.63, 293.66, 220.0, 392.0, 329.63, 246.94],
    bass: [110.0, 110.0, 98.0, 82.41],
  },
  level4: {
    stepDuration: 0.78,
    wave: 'sine',
    filterFreq: 1600,
    notes: [369.99, 466.16, 554.37, 659.25, 739.99, 659.25, 554.37, 466.16],
    bass: [185.0, 185.0, 146.83, 164.81],
  },
  level5: {
    stepDuration: 0.5,
    wave: 'triangle',
    filterFreq: 820,
    notes: [329.63, 349.23, 493.88, 523.25, 493.88, 392.0, 349.23, 311.13],
    bass: [164.81, 164.81, 146.83, 130.81],
  },
  level6: {
    stepDuration: 0.6,
    wave: 'sawtooth',
    filterFreq: 1250,
    notes: [293.66, 440.0, 587.33, 698.46, 880.0, 698.46, 587.33, 523.25],
    bass: [146.83, 116.54, 130.81, 146.83],
  },
});

/**
 * Web Audio mixer and procedural synthesizer providing all SFX
 * and 7 adaptive background music themes with independent Master, Music,
 * and SFX volume controls plus instant mute.
 */
export class AudioManager {
  constructor(
    settings = {
      soundEnabled: true,
      masterVolume: 0.7,
      musicVolume: 0.55,
      sfxVolume: 0.75,
    }
  ) {
    this.settings = {
      soundEnabled: true,
      masterVolume: 0.7,
      musicVolume: 0.55,
      sfxVolume: 0.75,
      ...settings,
    };
    this.ctx = null;
    this.masterGain = null;
    this.musicGain = null;
    this.sfxGain = null;

    this.currentTrack = MusicTracks.MENU;
    this.musicPlaying = false;
    this.musicStepTimer = 0;
    this.musicStepIndex = 0;
    this.platformHumCooldown = 0;
  }

  updateSettings(settings) {
    this.settings = { ...this.settings, ...settings };
    this._syncGains();
  }

  _ensureContext() {
    if (!this.ctx && typeof window !== 'undefined') {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (AudioCtx) {
        this.ctx = new AudioCtx();
        this.masterGain = this.ctx.createGain();
        this.musicGain = this.ctx.createGain();
        this.sfxGain = this.ctx.createGain();

        this.musicGain.connect(this.masterGain);
        this.sfxGain.connect(this.masterGain);
        this.masterGain.connect(this.ctx.destination);
        this._syncGains();
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  _syncGains() {
    if (!this.ctx || !this.masterGain) {
      return;
    }
    const now = this.ctx.currentTime;
    const muted = !this.settings.soundEnabled;
    const master = muted ? 0 : Math.max(0, Math.min(1, this.settings.masterVolume ?? 0.7));
    const music = Math.max(0, Math.min(1, this.settings.musicVolume ?? 0.55));
    const sfx = Math.max(0, Math.min(1, this.settings.sfxVolume ?? 0.75));

    this.masterGain.gain.setTargetAtTime(master, now, 0.02);
    this.musicGain.gain.setTargetAtTime(music * 0.28, now, 0.04);
    this.sfxGain.gain.setTargetAtTime(sfx, now, 0.02);
  }

  unlockAndStartMusic() {
    this._ensureContext();
    this.musicPlaying = true;
  }

  setMusicTrack(trackId) {
    if (this.currentTrack === trackId) {
      return;
    }
    this.currentTrack = TRACK_CONFIGS[trackId] ? trackId : MusicTracks.MENU;
    this.musicStepIndex = 0;
    this.musicStepTimer = 0;
  }

  update(dt) {
    if (this.platformHumCooldown > 0) {
      this.platformHumCooldown = Math.max(0, this.platformHumCooldown - dt);
    }

    if (!this.musicPlaying || !this.settings.soundEnabled) {
      return;
    }
    if (!this.ctx || this.ctx.state !== 'running') {
      return;
    }

    const cfg = TRACK_CONFIGS[this.currentTrack] || TRACK_CONFIGS.menu;
    this.musicStepTimer -= dt;
    if (this.musicStepTimer <= 0) {
      this.musicStepTimer = cfg.stepDuration;
      this._playMusicStep(cfg);
      this.musicStepIndex += 1;
    }
  }

  _playMusicStep(cfg) {
    if (!this.ctx || !this.musicGain) {
      return;
    }
    const now = this.ctx.currentTime;
    const noteFreq = cfg.notes[this.musicStepIndex % cfg.notes.length];
    const bassFreq = cfg.bass[Math.floor(this.musicStepIndex / 2) % cfg.bass.length];

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(cfg.filterFreq, now);
    filter.connect(this.musicGain);

    // Lead melodic voice
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = cfg.wave;
    osc.frequency.setValueAtTime(noteFreq, now);

    const dur = cfg.stepDuration * 1.15;
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.18, now + 0.06);
    gain.gain.exponentialRampToValueAtTime(0.001, now + dur);

    osc.connect(gain);
    gain.connect(filter);
    osc.start(now);
    osc.stop(now + dur + 0.02);
    osc.onended = () => {
      osc.disconnect();
      gain.disconnect();
      if (this.musicStepIndex % 2 !== 0) {
        filter.disconnect();
      }
    };

    // Warm bass pulse on even steps
    if (this.musicStepIndex % 2 === 0) {
      const bassOsc = this.ctx.createOscillator();
      const bassGain = this.ctx.createGain();
      bassOsc.type = 'sine';
      bassOsc.frequency.setValueAtTime(bassFreq, now);

      const bassDur = cfg.stepDuration * 1.9;
      bassGain.gain.setValueAtTime(0.001, now);
      bassGain.gain.linearRampToValueAtTime(0.22, now + 0.08);
      bassGain.gain.exponentialRampToValueAtTime(0.001, now + bassDur);

      bassOsc.connect(bassGain);
      bassGain.connect(filter);
      bassOsc.start(now);
      bassOsc.stop(now + bassDur + 0.02);
      bassOsc.onended = () => {
        bassOsc.disconnect();
        bassGain.disconnect();
        filter.disconnect();
      };
    }
  }

  playTone(frequency = 440, duration = 0.08, type = 'triangle', peak = 0.14, endFreq = null, delay = 0) {
    if (!this.settings.soundEnabled || (this.settings.masterVolume ?? 0.7) <= 0) {
      return;
    }
    const ctx = this._ensureContext();
    if (!ctx || !this.sfxGain) {
      return;
    }

    const start = ctx.currentTime + Math.max(0, delay);
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(Math.max(20, frequency), start);
    if (endFreq !== null) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(40, endFreq), start + duration);
    }

    gain.gain.setValueAtTime(Math.max(0.001, peak), start);
    gain.gain.exponentialRampToValueAtTime(0.001, start + duration);

    osc.connect(gain);
    gain.connect(this.sfxGain);
    osc.start(start);
    osc.stop(start + duration + 0.01);
    osc.onended = () => {
      osc.disconnect();
      gain.disconnect();
    };
  }

  playButtonClick() {
    this.unlockAndStartMusic();
    this.playTone(620, 0.045, 'triangle', 0.12, 820);
  }

  playTetherLaunch() {
    this.unlockAndStartMusic();
    this.playTone(320, 0.11, 'triangle', 0.16, 760);
  }

  playTetherAttach() {
    this.playTone(740, 0.07, 'triangle', 0.16);
    this.playTone(1110, 0.08, 'sine', 0.13);
  }

  playTensionWarning() {
    this.playTone(880, 0.045, 'square', 0.09, 720);
  }

  playCableSnap() {
    this.playTone(340, 0.16, 'sawtooth', 0.2, 95);
  }

  playLaserActivate() {
    this.playTone(440, 0.12, 'triangle', 0.14, 880);
    this.playTone(990, 0.14, 'sine', 0.12, 1320);
  }

  playCrystalReflection() {
    this.playTone(1046.5, 0.09, 'sine', 0.14);
    this.playTone(1567.98, 0.11, 'sine', 0.1);
  }

  playPlatformMovement() {
    if (this.platformHumCooldown > 0) {
      return;
    }
    this.platformHumCooldown = 0.65;
    this.playTone(135, 0.16, 'sine', 0.05, 160);
  }

  playLevelComplete() {
    const chord = [523.25, 659.25, 783.99, 1046.5];
    chord.forEach((freq, idx) => {
      this.playTone(freq, 0.18, 'triangle', 0.14, null, idx * 0.07);
    });
  }

  playGameOver() {
    const notes = [392.0, 293.66, 196.0];
    notes.forEach((freq, idx) => {
      this.playTone(freq, 0.16, 'sawtooth', 0.13, null, idx * 0.085);
    });
  }

  destroy() {
    this.musicPlaying = false;
    if (this.ctx) {
      const ctx = this.ctx;
      this.ctx = null;
      this.masterGain = null;
      this.musicGain = null;
      this.sfxGain = null;
      if (ctx.state !== 'closed') {
        ctx.close().catch(() => {});
      }
    }
  }
}
