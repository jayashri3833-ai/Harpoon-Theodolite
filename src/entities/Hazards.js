import { PALETTE, drawGlow } from '../effects/Theme.js';

/**
 * Steampunk thermal / arc hazard strip with copper housing and danger-red spires.
 */
export class Hazards {
  constructor({ x, y, width, height }) {
    this.x = x;
    this.y = y;
    this.width = width;
    this.height = height;
  }

  getBounds() {
    return {
      x: this.x,
      y: this.y,
      width: this.width,
      height: this.height,
    };
  }

  render(ctx) {
    const { x, y, width, height } = this;
    const t = performance.now() * 0.006;
    const glowAlpha = 0.28 + Math.sin(t) * 0.08;

    ctx.save();
    drawGlow(ctx, x + width / 2, y + height / 2, width * 0.7, PALETTE.dangerRed, glowAlpha);

    // Copper base manifold
    ctx.fillStyle = PALETTE.copperDark;
    ctx.strokeStyle = PALETTE.brassGold;
    ctx.lineWidth = 1.2;
    ctx.fillRect(x, y + height - 5, width, 5);
    ctx.strokeRect(x, y + height - 5, width, 5);

    // Danger-red energy teeth
    const spikes = Math.max(3, Math.floor(width / 12));
    const step = width / spikes;
    ctx.fillStyle = PALETTE.dangerRed;
    ctx.beginPath();
    for (let i = 0; i < spikes; i += 1) {
      const sx = x + i * step;
      ctx.moveTo(sx, y + height - 5);
      ctx.lineTo(sx + step * 0.5, y);
      ctx.lineTo(sx + step, y + height - 5);
    }
    ctx.closePath();
    ctx.fill();

    ctx.restore();
  }
}
