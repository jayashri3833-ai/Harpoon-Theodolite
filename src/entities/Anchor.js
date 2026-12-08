import { PALETTE, drawGear, drawGlow } from '../effects/Theme.js';

/**
 * Mechanical sky-anchor mooring with rotating brass cog and crystal beacon core.
 */
export class Anchor {
  constructor({ x, y, radius = 11 }) {
    this.x = x;
    this.y = y;
    this.radius = radius;
  }

  render(ctx) {
    const t = performance.now() * 0.0012;
    const pulse = 0.25 + Math.sin(t * 2.5 + this.x * 0.01) * 0.1;

    ctx.save();
    drawGlow(ctx, this.x, this.y, 28, PALETTE.brassGold, pulse);

    // Outer rotating brass gear
    ctx.fillStyle = PALETTE.brassGold;
    ctx.strokeStyle = PALETTE.copperDark;
    ctx.lineWidth = 1.2;
    drawGear(ctx, this.x, this.y, this.radius + 4, this.radius, 8, t);
    ctx.fill();
    ctx.stroke();

    // Deep navy housing ring
    ctx.fillStyle = PALETTE.deepNavy;
    ctx.beginPath();
    ctx.arc(this.x, this.y, this.radius - 2, 0, Math.PI * 2);
    ctx.fill();

    // Glowing crystal cyan core
    ctx.fillStyle = PALETTE.crystalCyan;
    ctx.beginPath();
    ctx.arc(this.x, this.y, 4.5, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = PALETTE.cloudWhite;
    ctx.beginPath();
    ctx.arc(this.x - 1.2, this.y - 1.2, 1.5, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  }
}
