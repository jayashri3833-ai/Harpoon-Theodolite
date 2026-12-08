import { PALETTE, drawGlow } from '../effects/Theme.js';

/**
 * Suspended brass-and-energy harpoon cable connecting player to latched anchor.
 */
export class Tether {
  constructor() {
    this.startX = 0;
    this.startY = 0;
    this.endX = 0;
    this.endY = 0;
    this.active = false;
  }

  update(player, anchor) {
    this.startX = player.x;
    this.startY = player.y;
    this.endX = anchor.x;
    this.endY = anchor.y;
    this.active = true;
  }

  reset() {
    this.active = false;
  }

  render(ctx) {
    if (!this.active) {
      return;
    }

    ctx.save();

    // Outer cyan energy shimmer
    ctx.strokeStyle = 'rgba(98, 232, 255, 0.35)';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(this.startX, this.startY);
    ctx.lineTo(this.endX, this.endY);
    ctx.stroke();

    // Braided brass cable core
    ctx.strokeStyle = PALETTE.brassBright;
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(this.startX, this.startY);
    ctx.lineTo(this.endX, this.endY);
    ctx.stroke();

    // Brass harpoon ferrule at anchor point
    drawGlow(ctx, this.endX, this.endY, 16, PALETTE.crystalCyan, 0.45);
    ctx.fillStyle = PALETTE.copper;
    ctx.beginPath();
    ctx.arc(this.endX, this.endY, 4.5, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  }
}
