import { PALETTE, drawRivetRow } from '../effects/Theme.js';

/**
 * Floating sky island platform with stone underside, copper trim, and suspended chains.
 */
export class Platform {
  constructor({ x, y, width, height }) {
    this.x = x;
    this.y = y;
    this.width = width;
    this.height = height;
  }

  render(ctx) {
    const { x, y, width, height } = this;
    ctx.save();

    // Suspended mooring chains below the sky island
    ctx.strokeStyle = 'rgba(216, 166, 74, 0.45)';
    ctx.lineWidth = 2;
    ctx.setLineDash([4, 3]);
    ctx.beginPath();
    ctx.moveTo(x + 26, y + height);
    ctx.lineTo(x + 26, y + height + 36);
    ctx.moveTo(x + width - 26, y + height);
    ctx.lineTo(x + width - 26, y + height + 28);
    ctx.stroke();
    ctx.setLineDash([]);

    // Tapered floating rock underside
    const underGrad = ctx.createLinearGradient(x, y + 10, x, y + height + 32);
    underGrad.addColorStop(0, PALETTE.navyLight);
    underGrad.addColorStop(1, PALETTE.deepNavy);
    ctx.fillStyle = underGrad;
    ctx.beginPath();
    ctx.moveTo(x + 8, y + height - 2);
    ctx.lineTo(x + width - 8, y + height - 2);
    ctx.lineTo(x + width * 0.78, y + height + 22);
    ctx.lineTo(x + width * 0.48, y + height + 34);
    ctx.lineTo(x + width * 0.2, y + height + 20);
    ctx.closePath();
    ctx.fill();

    // Main copper-and-navy deck slab
    const deckGrad = ctx.createLinearGradient(x, y, x, y + height);
    deckGrad.addColorStop(0, '#284A7A');
    deckGrad.addColorStop(0.32, PALETTE.navyMid);
    deckGrad.addColorStop(1, PALETTE.deepNavy);
    ctx.fillStyle = deckGrad;
    ctx.fillRect(x, y, width, height);

    // Top copper & brass catwalk plating
    const trimGrad = ctx.createLinearGradient(x, y, x + width, y);
    trimGrad.addColorStop(0, PALETTE.copper);
    trimGrad.addColorStop(0.5, PALETTE.brassGold);
    trimGrad.addColorStop(1, PALETTE.copper);
    ctx.fillStyle = trimGrad;
    ctx.fillRect(x, y, width, 8);

    // Sky-lit rim highlight
    ctx.fillStyle = 'rgba(234, 245, 255, 0.35)';
    ctx.fillRect(x, y, width, 2);

    // Riveted brass border
    ctx.strokeStyle = PALETTE.brassGold;
    ctx.lineWidth = 1.5;
    ctx.strokeRect(x, y, width, height);
    drawRivetRow(ctx, x + 14, x + width - 14, y + 14, 28, PALETTE.brassGold);

    ctx.restore();
  }
}
