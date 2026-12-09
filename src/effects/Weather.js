import { PALETTE } from './Theme.js';

/**
 * Ambient atmospheric weather, wind particle system, and dynamic fog visibility.
 */
export class Weather {
  constructor() {
    this.mode = 'clear';
    this.windSpeed = 1.0;
    this.tint = PALETTE.cloudWhite;
    this.time = 0;

    this.visibility = 1.0;
    this.fogDensity = 0;
    this.fogApproaching = false;

    this.flakes = Array.from({ length: 48 }, () => ({
      x: Math.random() * 1280,
      y: Math.random() * 720,
      speed: 24 + Math.random() * 52,
      size: 1.5 + Math.random() * 2.2,
      alpha: 0.18 + Math.random() * 0.25,
    }));

    this.windStreaks = Array.from({ length: 22 }, (_, idx) => ({
      x: (idx * 173) % 1280,
      y: 45 + (idx * 97) % 640,
      length: 36 + (idx % 4) * 18,
      speed: 95 + (idx % 5) * 35,
      alpha: 0.08 + (idx % 3) * 0.06,
      phase: idx * 0.8,
    }));
  }

  setMode(mode = 'clear', { windSpeed = 1.0, tint = PALETTE.cloudWhite } = {}) {
    this.mode = mode;
    this.windSpeed = windSpeed;
    this.tint = tint;
    this.visibility = mode === 'storm' ? 0.78 : mode === 'mist' ? 0.9 : 1.0;
    this.fogDensity = 1 - this.visibility;
    this.fogApproaching = false;
  }

  update(dt, width, height) {
    this.time += dt;
    const speedMultiplier = this.mode === 'storm' ? 3.2 : 1;
    const windX = (this.mode === 'storm' ? -55 : -18) * this.windSpeed;

    // Gentle rolling fog bank cycle so visibility fluctuates naturally
    if (this.mode === 'clear') {
      this.visibility = 1.0;
      this.fogDensity = 0;
      this.fogApproaching = false;
    } else {
      const baseVis = this.mode === 'storm' ? 0.68 : 0.82;
      const swing = this.mode === 'storm' ? 0.18 : 0.14;
      const wave = Math.sin(this.time * 0.24);
      const waveDerivative = Math.cos(this.time * 0.24);
      this.visibility = Math.max(0.45, Math.min(1, baseVis + wave * swing));
      this.fogDensity = Math.max(0, 1 - this.visibility);
      this.fogApproaching =
        this.visibility < 0.72 || (waveDerivative < -0.45 && this.visibility < 0.82);
    }

    for (const flake of this.flakes) {
      flake.y += flake.speed * speedMultiplier * dt;
      flake.x += windX * dt;
      if (flake.y > height) {
        flake.y = -6;
        flake.x = Math.random() * width;
      }
      if (flake.x < 0) {
        flake.x = width;
      }
    }

    for (const streak of this.windStreaks) {
      streak.x -= streak.speed * this.windSpeed * dt;
      streak.y += Math.sin(this.time * 2.1 + streak.phase) * 9 * dt;
      if (streak.x + streak.length < -20) {
        streak.x = width + 40;
        streak.y = (streak.y + 83) % Math.max(200, height - 40);
      }
    }
  }

  render(ctx) {
    ctx.save();

    // Rolling atmospheric fog veil proportional to fogDensity
    if (this.fogDensity > 0.04) {
      const { width, height } = ctx.canvas;
      const veilAlpha = Math.min(0.28, this.fogDensity * 0.45);
      const grad = ctx.createLinearGradient(0, 0, 0, height);
      grad.addColorStop(0, `rgba(234, 245, 255, ${veilAlpha * 0.45})`);
      grad.addColorStop(1, `rgba(86, 185, 232, ${veilAlpha})`);
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, width, height);
    }

    // Flowing wind streak particles across all sky levels
    for (const streak of this.windStreaks) {
      ctx.globalAlpha = streak.alpha * (this.mode === 'storm' ? 1.5 : 1);
      ctx.strokeStyle = this.tint;
      ctx.lineWidth = 1.3;
      ctx.beginPath();
      ctx.moveTo(streak.x, streak.y);
      ctx.quadraticCurveTo(
        streak.x + streak.length * 0.5,
        streak.y + Math.sin(this.time * 4 + streak.phase) * 4,
        streak.x + streak.length,
        streak.y
      );
      ctx.stroke();
    }

    if (this.mode !== 'clear') {
      for (const flake of this.flakes) {
        ctx.globalAlpha = flake.alpha;
        if (this.mode === 'storm') {
          ctx.strokeStyle = PALETTE.skyBlue;
          ctx.lineWidth = 1.4;
          ctx.beginPath();
          ctx.moveTo(flake.x, flake.y);
          ctx.lineTo(flake.x - 5 * this.windSpeed, flake.y + 12);
          ctx.stroke();
        } else {
          ctx.fillStyle = this.tint;
          ctx.beginPath();
          ctx.arc(flake.x, flake.y, flake.size * 0.75, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }

    ctx.restore();
  }
}
