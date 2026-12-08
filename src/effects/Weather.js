import { PALETTE } from './Theme.js';

/**
 * Ambient atmospheric particles (mist motes, high-altitude wind, or storm rain).
 */
export class Weather {
  constructor() {
    this.mode = 'clear';
    this.flakes = Array.from({ length: 48 }, () => ({
      x: Math.random() * 1280,
      y: Math.random() * 720,
      speed: 24 + Math.random() * 52,
      size: 1.5 + Math.random() * 2.2,
      alpha: 0.18 + Math.random() * 0.25,
    }));
  }

  setMode(mode = 'clear') {
    this.mode = mode;
  }

  update(dt, width, height) {
    const speedMultiplier = this.mode === 'storm' ? 3.2 : 1;
    const windX = this.mode === 'storm' ? -55 : -18;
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
  }

  render(ctx) {
    if (this.mode === 'clear') {
      return;
    }
    ctx.save();
    for (const flake of this.flakes) {
      ctx.globalAlpha = flake.alpha;
      if (this.mode === 'storm') {
        ctx.strokeStyle = PALETTE.skyBlue;
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.moveTo(flake.x, flake.y);
        ctx.lineTo(flake.x - 5, flake.y + 12);
        ctx.stroke();
      } else {
        ctx.fillStyle = PALETTE.cloudWhite;
        ctx.beginPath();
        ctx.arc(flake.x, flake.y, flake.size * 0.75, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.restore();
  }
}
