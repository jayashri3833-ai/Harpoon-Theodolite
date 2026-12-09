import { PALETTE, drawGlow } from '../effects/Theme.js';

/**
 * Floating faceted cyan crystal prism structure mounted with subtle brass filigree.
 */
export class Crystal {
  constructor({ x, y, size = 18 }) {
    this.x = x;
    this.y = y;
    this.size = size;
    this.collected = false;
  }

  collect() {
    this.collected = true;
  }

  getBounds() {
    return {
      x: this.x - this.size / 2,
      y: this.y - this.size / 2,
      width: this.size,
      height: this.size,
    };
  }

  render(ctx) {
    if (this.collected) {
      return;
    }

    const t = performance.now() * 0.003;
    const bobY = this.y + Math.sin(t + this.x * 0.02) * 4;
    const pulsePhase = ((t * 0.55 + this.x * 0.01) % 1 + 1) % 1;
    const h = this.size * 0.72;
    const w = this.size * 0.46;

    ctx.save();
    drawGlow(ctx, this.x, bobY, this.size * (1.55 + pulsePhase * 0.45), PALETTE.crystalCyan, 0.38);

    // Expanding crystal pulse ring
    ctx.save();
    ctx.strokeStyle = PALETTE.crystalCyan;
    ctx.globalAlpha = (1 - pulsePhase) * 0.55;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(this.x, bobY, this.size * (0.65 + pulsePhase * 1.15), 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();

    ctx.translate(this.x, bobY);

    // Outer crystal diamond facets
    const grad = ctx.createLinearGradient(-w, -h, w, h);
    grad.addColorStop(0, PALETTE.cloudWhite);
    grad.addColorStop(0.45, PALETTE.crystalCyan);
    grad.addColorStop(1, PALETTE.skyBlue);
    ctx.fillStyle = grad;
    ctx.strokeStyle = PALETTE.cloudWhite;
    ctx.lineWidth = 1.4;

    ctx.beginPath();
    ctx.moveTo(0, -h);
    ctx.lineTo(w, 0);
    ctx.lineTo(0, h);
    ctx.lineTo(-w, 0);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Inner specular prism highlight
    ctx.fillStyle = 'rgba(234, 245, 255, 0.55)';
    ctx.beginPath();
    ctx.moveTo(0, -h * 0.72);
    ctx.lineTo(w * 0.42, 0);
    ctx.lineTo(0, h * 0.32);
    ctx.closePath();
    ctx.fill();

    // Small brass collar band
    ctx.fillStyle = PALETTE.brassGold;
    ctx.fillRect(-w * 0.55, -2, w * 1.1, 4);

    ctx.restore();
  }
}
