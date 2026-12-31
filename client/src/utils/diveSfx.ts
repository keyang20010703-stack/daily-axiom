// Subtle underwater Web Audio SFX for Math Krillion (sonar ping, bubbly plunge, golden discovery)

class DiveSoundEngine {
  private ctx: AudioContext | null = null;
  private muted: boolean = false;

  constructor() {
    try {
      this.muted = localStorage.getItem('daily_axiom_dive_muted') === 'true';
    } catch {
      this.muted = false;
    }
  }

  private getCtx(): AudioContext | null {
    if (this.muted || typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (AC) this.ctx = new AC();
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  public isMuted() {
    return this.muted;
  }

  public toggleMute(): boolean {
    this.muted = !this.muted;
    try {
      localStorage.setItem('daily_axiom_dive_muted', String(this.muted));
    } catch {}
    return this.muted;
  }

  private playTone(freq: number, dur: number, type: OscillatorType, vol: number, delay = 0, endFreq?: number) {
    const ctx = this.getCtx();
    if (!ctx) return;
    const now = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (endFreq !== undefined) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(30, endFreq), now + dur);
    }
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(vol, now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + dur);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + dur + 0.03);
  }

  // Gentle submarine sonar ping + bubble rush on valid dive
  public plunge(isRare: boolean) {
    // Bubble bloop cascade
    const freqs = [280, 360, 440, 560, 680];
    freqs.forEach((f, idx) => {
      this.playTone(f, 0.09, 'sine', 0.055, idx * 0.055, f * 1.45);
    });
    // Deep sonar ping
    this.playTone(isRare ? 987.77 : 783.99, 0.55, 'sine', 0.08, 0.06);
    if (isRare) {
      // Golden harmonic chord for Rare / Unique Discovery
      this.playTone(1174.66, 0.6, 'triangle', 0.075, 0.16);
      this.playTone(1479.98, 0.7, 'sine', 0.07, 0.28);
    }
  }

  public surfaceBounce() {
    this.playTone(230, 0.16, 'triangle', 0.07, 0, 150);
  }

  public completeFanfare() {
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((n, i) => this.playTone(n, 0.35, 'sine', 0.08, i * 0.11));
  }
}

export const diveSfx = new DiveSoundEngine();
