import { DEFAULT_SETTINGS } from './config';
import { GameSettings, WeaponId } from './types';

const THEME_SONG_PATH = './assets/aistudio/Zooba__Zoo_Battle_Arena_Theme_844e452d.mp3';
const THEME_SONG_FALLBACK_PATH = '/assets/aistudio/Zooba__Zoo_Battle_Arena_Theme_844e452d.mp3';

class AudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private musicGain: GainNode | null = null;
  private sfxGain: GainNode | null = null;
  private musicTimer: number | null = null;
  private musicStep = 0;
  private musicPlaying = false;
  private musicDucked = false;
  private musicAudio: HTMLAudioElement | null = null;
  private musicFallbackTried = false;
  private musicLoadFailed = false;
  private unlockBound = false;
  private waterfallGain: GainNode | null = null;
  private waterfallSource: AudioBufferSourceNode | null = null;
  private settings: GameSettings = { ...DEFAULT_SETTINGS };

  private ensureContext(): boolean {
    if (typeof window === 'undefined') return false;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return false;
      this.ctx = new AudioCtx();
      this.masterGain = this.ctx.createGain();
      this.musicGain = this.ctx.createGain();
      this.sfxGain = this.ctx.createGain();

      this.musicGain.connect(this.masterGain);
      this.sfxGain.connect(this.masterGain);
      this.masterGain.connect(this.ctx.destination);
      this.applyVolumes();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return true;
  }

  private ensureMusicElement(): HTMLAudioElement | null {
    if (typeof window === 'undefined' || this.musicLoadFailed) return null;
    if (!this.musicAudio) {
      const el = new Audio(THEME_SONG_PATH);
      el.loop = true;
      el.preload = 'auto';
      el.addEventListener('error', () => {
        if (!this.musicFallbackTried) {
          this.musicFallbackTried = true;
          el.src = THEME_SONG_FALLBACK_PATH;
          el.load();
          if (this.musicPlaying) {
            el.play().catch(() => {});
          }
        } else {
          this.musicLoadFailed = true;
          if (this.musicPlaying) {
            this.startProceduralMusic();
          }
        }
      });
      this.musicAudio = el;
      this.applyVolumes();
    }
    return this.musicAudio;
  }

  private bindUnlockHandler(): void {
    if (typeof window === 'undefined' || this.unlockBound) return;
    this.unlockBound = true;
    const unlock = () => {
      this.unlockBound = false;
      window.removeEventListener('pointerdown', unlock);
      window.removeEventListener('keydown', unlock);
      this.ensureContext();
      if (this.musicPlaying) {
        const el = this.ensureMusicElement();
        if (el && el.paused) {
          el.play().catch(() => {});
        }
      }
    };
    window.addEventListener('pointerdown', unlock, { passive: true });
    window.addEventListener('keydown', unlock, { passive: true });
  }

  public updateSettings(settings: GameSettings): void {
    this.settings = settings;
    this.applyVolumes();
  }

  public setMusicDucked(ducked: boolean): void {
    this.musicDucked = ducked;
    this.applyVolumes();
  }

  private applyVolumes(): void {
    const duckMult = this.musicDucked ? 0.35 : 1.0;
    if (this.musicAudio) {
      const vol = Math.max(0, Math.min(1, this.settings.masterVolume * this.settings.musicVolume * 0.72 * duckMult));
      this.musicAudio.volume = vol;
      this.musicAudio.muted = this.settings.masterVolume <= 0.01 || this.settings.musicVolume <= 0.01;
    }
    if (!this.ctx || !this.masterGain || !this.musicGain || !this.sfxGain) return;
    const t = this.ctx.currentTime;
    this.masterGain.gain.setTargetAtTime(this.settings.masterVolume, t, 0.03);
    this.musicGain.gain.setTargetAtTime(this.settings.musicVolume * 0.45 * duckMult, t, 0.03);
    this.sfxGain.gain.setTargetAtTime(this.settings.sfxVolume * 0.65, t, 0.03);
  }

  private startProceduralMusic(): void {
    if (this.musicTimer !== null) return;
    if (!this.ensureContext()) return;
    const pentatonic = [261.63, 293.66, 329.63, 392.0, 440.0, 523.25, 392.0, 329.63];
    const bassLine = [130.81, 130.81, 164.81, 196.0, 146.83, 146.83, 196.0, 164.81];

    const tick = () => {
      if (!this.musicPlaying || !this.ctx || !this.musicGain) return;
      if (this.settings.musicVolume <= 0.01 || this.settings.masterVolume <= 0.01) {
        this.musicStep = (this.musicStep + 1) % 16;
        return;
      }
      const now = this.ctx.currentTime;
      const step = this.musicStep % 16;

      if (step % 2 === 0 || step === 7 || step === 11) {
        const note = pentatonic[(step + Math.floor(this.musicStep / 16)) % pentatonic.length];
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(note, now);
        gain.gain.setValueAtTime(0.001, now);
        gain.gain.exponentialRampToValueAtTime(0.14, now + 0.015);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
        osc.connect(gain);
        gain.connect(this.musicGain);
        osc.start(now);
        osc.stop(now + 0.26);
      }

      if (step % 4 === 0) {
        const bass = bassLine[(step / 2) % bassLine.length];
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(bass, now);
        gain.gain.setValueAtTime(0.001, now);
        gain.gain.exponentialRampToValueAtTime(0.22, now + 0.02);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.36);
        osc.connect(gain);
        gain.connect(this.musicGain);
        osc.start(now);
        osc.stop(now + 0.38);
      }

      this.musicStep = (this.musicStep + 1) % 64;
    };

    this.musicTimer = window.setInterval(tick, 190);
  }

  public startMusic(): void {
    this.musicPlaying = true;
    this.musicDucked = false;
    this.applyVolumes();

    const el = this.ensureMusicElement();
    if (el && !this.musicLoadFailed) {
      if (el.paused) {
        el.play().catch(() => {
          this.bindUnlockHandler();
        });
      }
      return;
    }

    this.startProceduralMusic();
  }

  public stopMusic(): void {
    this.musicPlaying = false;
    this.musicDucked = false;
    if (this.musicAudio && !this.musicAudio.paused) {
      this.musicAudio.pause();
    }
    if (this.musicTimer !== null) {
      clearInterval(this.musicTimer);
      this.musicTimer = null;
    }
  }

  public updateWaterfallAmbience(volumeScale: number): void {
    if (typeof window === 'undefined') return;
    if (volumeScale <= 0.03) {
      if (this.waterfallGain && this.ctx) {
        this.waterfallGain.gain.setTargetAtTime(0, this.ctx.currentTime, 0.12);
      }
      return;
    }
    if (!this.ctx || this.ctx.state !== 'running' || !this.sfxGain) return;

    if (!this.waterfallSource || !this.waterfallGain) {
      const length = Math.floor(this.ctx.sampleRate * 2.0);
      const buffer = this.ctx.createBuffer(1, length, this.ctx.sampleRate);
      const data = buffer.getChannelData(0);
      let b0 = 0;
      let b1 = 0;
      for (let i = 0; i < length; i++) {
        const white = Math.random() * 2 - 1;
        b0 = 0.94 * b0 + white * 0.06;
        b1 = 0.85 * b1 + white * 0.15;
        data[i] = (b0 + b1) * 0.5;
      }
      const src = this.ctx.createBufferSource();
      src.buffer = buffer;
      src.loop = true;

      const filter = this.ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.value = 560;
      filter.Q.value = 0.68;

      const gain = this.ctx.createGain();
      gain.gain.value = 0;

      src.connect(filter);
      filter.connect(gain);
      gain.connect(this.sfxGain);
      src.start();

      this.waterfallSource = src;
      this.waterfallGain = gain;
    }

    const target = Math.min(0.24, Math.max(0, volumeScale * 0.22));
    this.waterfallGain.gain.setTargetAtTime(target, this.ctx.currentTime, 0.14);
  }

  public stopWaterfallAmbience(): void {
    if (this.waterfallGain && this.ctx) {
      this.waterfallGain.gain.setTargetAtTime(0, this.ctx.currentTime, 0.08);
    }
  }

  public playUiClick(): void {
    if (!this.ensureContext() || !this.ctx || !this.sfxGain) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(620, now);
    osc.frequency.exponentialRampToValueAtTime(880, now + 0.05);
    gain.gain.setValueAtTime(0.14, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.07);
    osc.connect(gain);
    gain.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.08);
  }

  public playWeaponSwitch(): void {
    if (!this.ensureContext() || !this.ctx || !this.sfxGain) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(420, now);
    osc.frequency.exponentialRampToValueAtTime(640, now + 0.045);
    gain.gain.setValueAtTime(0.12, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.06);
    osc.connect(gain);
    gain.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.065);
  }

  public playReload(): void {
    if (!this.ensureContext() || !this.ctx || !this.sfxGain) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'square';
    osc.frequency.setValueAtTime(300, now);
    osc.frequency.setValueAtTime(450, now + 0.06);
    gain.gain.setValueAtTime(0.1, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.13);
    osc.connect(gain);
    gain.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.14);
  }

  public playBowCharge(volumeScale = 1): void {
    if (volumeScale <= 0.05) return;
    if (!this.ensureContext() || !this.ctx || !this.sfxGain) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(220, now);
    osc.frequency.exponentialRampToValueAtTime(410, now + 0.12);
    gain.gain.setValueAtTime(0.09 * volumeScale, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.14);
    osc.connect(gain);
    gain.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.15);
  }

  public playBowRelease(chargeRatio: number, volumeScale = 1): void {
    if (volumeScale <= 0.05) return;
    if (!this.ensureContext() || !this.ctx || !this.sfxGain) return;
    const now = this.ctx.currentTime;
    const vol = Math.min(1, volumeScale);
    const pitchBoost = 1 + chargeRatio * 0.45;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(520 * pitchBoost, now);
    osc.frequency.exponentialRampToValueAtTime(190, now + 0.11);
    gain.gain.setValueAtTime((0.18 + chargeRatio * 0.1) * vol, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.13);
    osc.connect(gain);
    gain.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.14);
  }

  public playSpearThrust(volumeScale = 1): void {
    if (volumeScale <= 0.05) return;
    if (!this.ensureContext() || !this.ctx || !this.sfxGain) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(480, now);
    osc.frequency.exponentialRampToValueAtTime(120, now + 0.09);
    gain.gain.setValueAtTime(0.22 * volumeScale, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.11);
    osc.connect(gain);
    gain.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.12);
  }

  public playFuseTick(volumeScale = 1): void {
    if (volumeScale <= 0.05) return;
    if (!this.ensureContext() || !this.ctx || !this.sfxGain) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(880, now);
    gain.gain.setValueAtTime(0.09 * volumeScale, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.045);
    osc.connect(gain);
    gain.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.05);
  }

  public playWeapon(weaponId: WeaponId, volumeScale = 1): void {
    if (volumeScale <= 0.05) return;
    if (!this.ensureContext() || !this.ctx || !this.sfxGain) return;
    const now = this.ctx.currentTime;
    const vol = Math.min(1, volumeScale);

    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();

    switch (weaponId) {
      case 'shotgun':
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(195, now);
        osc.frequency.exponentialRampToValueAtTime(52, now + 0.16);
        gain.gain.setValueAtTime(0.28 * vol, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
        break;
      case 'bow':
        osc.type = 'sine';
        osc.frequency.setValueAtTime(440, now);
        osc.frequency.exponentialRampToValueAtTime(220, now + 0.09);
        gain.gain.setValueAtTime(0.18 * vol, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.11);
        break;
      case 'bomb':
        osc.type = 'square';
        osc.frequency.setValueAtTime(240, now);
        osc.frequency.exponentialRampToValueAtTime(95, now + 0.14);
        gain.gain.setValueAtTime(0.2 * vol, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
        break;
      case 'spear':
      default:
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(520, now);
        osc.frequency.exponentialRampToValueAtTime(160, now + 0.11);
        gain.gain.setValueAtTime(0.2 * vol, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.12);
        break;
    }

    osc.connect(gain);
    gain.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.22);
  }

  public playHit(volumeScale = 1): void {
    if (volumeScale <= 0.05) return;
    if (!this.ensureContext() || !this.ctx || !this.sfxGain) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(240, now);
    osc.frequency.exponentialRampToValueAtTime(90, now + 0.07);
    gain.gain.setValueAtTime(0.18 * volumeScale, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.08);
    osc.connect(gain);
    gain.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.09);
  }

  public playPickup(
    kind: 'health' | 'shield' | 'barrier' | 'medkit' | 'ammo' | 'weapon' | 'unlock',
    volumeScale = 1
  ): void {
    if (volumeScale <= 0.05) return;
    if (!this.ensureContext() || !this.ctx || !this.sfxGain) return;
    const freqs =
      kind === 'health'
        ? [523.25, 659.25]
        : kind === 'medkit'
          ? [523.25, 659.25, 783.99]
          : kind === 'shield'
            ? [440, 659.25, 880]
            : kind === 'ammo'
              ? [392, 523.25]
              : kind === 'weapon'
                ? [349.23, 523.25, 698.46]
                : kind === 'unlock'
                  ? [587.33, 783.99, 1046.5, 1318.5]
                  : [392, 587.33, 987.77];

    freqs.forEach((f, idx) => {
      if (!this.ctx || !this.sfxGain) return;
      const now = this.ctx.currentTime + idx * 0.055;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = kind === 'barrier' || kind === 'unlock' ? 'triangle' : 'sine';
      osc.frequency.setValueAtTime(f, now);
      gain.gain.setValueAtTime(0.16 * volumeScale, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
      osc.connect(gain);
      gain.connect(this.sfxGain);
      osc.start(now);
      osc.stop(now + 0.18);
    });
  }

  public playShieldBreak(volumeScale = 1): void {
    if (volumeScale <= 0.05) return;
    if (!this.ensureContext() || !this.ctx || !this.sfxGain) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(780, now);
    osc.frequency.exponentialRampToValueAtTime(140, now + 0.22);
    gain.gain.setValueAtTime(0.24 * volumeScale, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
    osc.connect(gain);
    gain.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.25);
  }

  public playBarrierBreak(volumeScale = 1): void {
    if (volumeScale <= 0.05) return;
    if (!this.ensureContext() || !this.ctx || !this.sfxGain) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(920, now);
    osc.frequency.exponentialRampToValueAtTime(110, now + 0.28);
    gain.gain.setValueAtTime(0.28 * volumeScale, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.3);
    osc.connect(gain);
    gain.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.32);
  }

  public playExplosion(volumeScale = 1): void {
    if (volumeScale <= 0.05) return;
    if (!this.ensureContext() || !this.ctx || !this.sfxGain) return;
    const now = this.ctx.currentTime;

    const bufferSize = Math.floor(this.ctx.sampleRate * 0.28);
    const buffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (bufferSize * 0.35));
    }

    const noise = this.ctx.createBufferSource();
    noise.buffer = buffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(650, now);
    filter.frequency.exponentialRampToValueAtTime(90, now + 0.26);

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.38 * volumeScale, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.28);

    noise.connect(filter);
    filter.connect(gain);
    gain.connect(this.sfxGain);
    noise.start(now);
  }

  public playAbility(volumeScale = 1): void {
    if (volumeScale <= 0.05) return;
    if (!this.ensureContext() || !this.ctx || !this.sfxGain) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(310, now);
    osc.frequency.exponentialRampToValueAtTime(690, now + 0.16);
    gain.gain.setValueAtTime(0.2 * volumeScale, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
    osc.connect(gain);
    gain.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.24);
  }

  public playDeath(volumeScale = 1): void {
    if (volumeScale <= 0.05) return;
    if (!this.ensureContext() || !this.ctx || !this.sfxGain) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(280, now);
    osc.frequency.exponentialRampToValueAtTime(75, now + 0.3);
    gain.gain.setValueAtTime(0.24 * volumeScale, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.32);
    osc.connect(gain);
    gain.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.34);
  }

  public playVictory(): void {
    if (!this.ensureContext() || !this.ctx || !this.sfxGain) return;
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((freq, idx) => {
      if (!this.ctx || !this.sfxGain) return;
      const now = this.ctx.currentTime + idx * 0.11;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, now);
      gain.gain.setValueAtTime(0.22, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.35);
      osc.connect(gain);
      gain.connect(this.sfxGain);
      osc.start(now);
      osc.stop(now + 0.37);
    });
  }

  public playDefeat(): void {
    if (!this.ensureContext() || !this.ctx || !this.sfxGain) return;
    const notes = [392.0, 349.23, 311.13, 261.63];
    notes.forEach((freq, idx) => {
      if (!this.ctx || !this.sfxGain) return;
      const now = this.ctx.currentTime + idx * 0.14;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(freq, now);
      gain.gain.setValueAtTime(0.16, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.32);
      osc.connect(gain);
      gain.connect(this.sfxGain);
      osc.start(now);
      osc.stop(now + 0.34);
    });
  }
}

export const audio = new AudioEngine();
