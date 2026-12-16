import { SCENERY_ZONES } from './Config.js';

export class SoundManager {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.rumbleTimer = 0;
  }

  _ensure() {
    if (this.muted) return false;
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return false;
      this.ctx = new AC();
    }
    if (this.ctx.state === 'suspended') this.ctx.resume();
    return true;
  }

  toggleMute() {
    this.muted = !this.muted;
    return this.muted;
  }

  _tone(freq, endFreq, dur, type = 'sine', vol = 0.14) {
    if (!this._ensure()) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t);
    if (endFreq !== freq) osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), t + dur);
    gain.gain.setValueAtTime(vol, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + dur);
    osc.connect(gain).connect(this.ctx.destination);
    osc.start(t);
    osc.stop(t + dur);
  }

  playDoorChime() {
    this._tone(659, 659, 0.22, 'triangle', 0.14);
    setTimeout(() => this._tone(523, 523, 0.34, 'triangle', 0.14), 210);
  }

  playBrakeScreech() {
    this._tone(1350, 720, 0.55, 'sawtooth', 0.08);
    this._tone(190, 70, 0.5, 'square', 0.09);
  }

  playHit() {
    this._tone(210, 65, 0.11, 'triangle', 0.2);
  }

  playSquash() {
    this._tone(320, 42, 0.32, 'sawtooth', 0.24);
  }

  updateRailSound(dt, speed, zone) {
    if (this.muted || !this.ctx || this.ctx.state !== 'running' || speed < 3) return;
    this.rumbleTimer -= dt * (speed / 14);
    if (this.rumbleTimer <= 0) {
      // Han River steel bridge has rhythmic metallic clack-clack; Tunnel has deep low hum
      if (zone === SCENERY_ZONES.HAN_RIVER) {
        this._tone(420, 140, 0.06, 'square', 0.045);
        setTimeout(() => this._tone(380, 120, 0.06, 'square', 0.04), 95);
        this.rumbleTimer = 0.55;
      } else {
        this._tone(78, 54, 0.28, 'sine', 0.055);
        this.rumbleTimer = 0.42;
      }
    }
  }
}
