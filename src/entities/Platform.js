import { PALETTE, drawRivetRow, drawGear } from '../effects/Theme.js';

/**
 * Floating sky island platform with stone underside, copper trim, suspended chains,
 * optional horizontal/vertical motion, and configurable surface friction.
 */
export class Platform {
  constructor({
    x,
    y,
    width,
    height,
    dx = 0,
    dy = 0,
    speed = 1.2,
    phase = 0,
    friction = 1.0,
    style = 'island',
    dormant = false,
    id = null,
  }) {
    this.id = id;
    this.baseX = x;
    this.baseY = y;
    this.x = x;
    this.y = y;
    this.prevX = x;
    this.prevY = y;
    this.deltaX = 0;
    this.deltaY = 0;
    this.width = width;
    this.height = height;

    this.dx = dx;
    this.dy = dy;
    this.speed = speed;
    this.phase = phase;
    this.friction = friction;
    this.style = style;
    this.dormant = Boolean(dormant);
    this.activated = !this.dormant;
    this.isMoving = dx !== 0 || dy !== 0;
    this.motionTime = 0;
  }

  isSolid() {
    return !this.dormant || this.activated;
  }

  activate() {
    this.activated = true;
  }

  update(dt) {
    this.prevX = this.x;
    this.prevY = this.y;

    if (!this.isMoving) {
      this.deltaX = 0;
      this.deltaY = 0;
      return;
    }

    this.motionTime += dt;
    const offset = Math.sin(this.motionTime * this.speed + this.phase);
    this.x = this.baseX + this.dx * offset;
    this.y = this.baseY + this.dy * offset;
    this.deltaX = this.x - this.prevX;
    this.deltaY = this.y - this.prevY;
  }

  resetMotion() {
    this.motionTime = 0;
    this.x = this.baseX;
    this.y = this.baseY;
    this.prevX = this.baseX;
    this.prevY = this.baseY;
    this.deltaX = 0;
    this.deltaY = 0;
  }

  render(ctx) {
    const { x, y, width, height } = this;
    ctx.save();

    if (!this.isSolid()) {
      ctx.strokeStyle = 'rgba(98, 232, 255, 0.35)';
      ctx.fillStyle = 'rgba(98, 232, 255, 0.06)';
      ctx.lineWidth = 1.5;
      ctx.setLineDash([7, 6]);
      ctx.fillRect(x, y, width, height);
      ctx.strokeRect(x, y, width, height);
      ctx.setLineDash([]);
      ctx.font = '700 10px Consolas, monospace';
      ctx.fillStyle = 'rgba(98, 232, 255, 0.55)';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('DORMANT CRYSTAL BRIDGE', x + width / 2, y + height / 2);
      ctx.restore();
      return;
    }

    // Guide rail for moving sky platforms
    if (this.style === 'cloud-dock') {
      ctx.fillStyle = 'rgba(234, 245, 255, 0.28)';
      ctx.beginPath();
      ctx.arc(x + width * 0.18, y + height + 8, 28, 0, Math.PI * 2);
      ctx.arc(x + width * 0.42, y + height + 14, 34, 0, Math.PI * 2);
      ctx.arc(x + width * 0.68, y + height + 10, 30, 0, Math.PI * 2);
      ctx.arc(x + width * 0.86, y + height + 6, 22, 0, Math.PI * 2);
      ctx.fill();

      // Dock lanterns at edges
      ctx.fillStyle = PALETTE.brassBright;
      ctx.fillRect(x + 12, y - 10, 6, 10);
      ctx.fillRect(x + width - 18, y - 10, 6, 10);
    } else if (this.style === 'crystal-ruin') {
      // Glowing blue crystal outcrops & ancient ruin pillars
      ctx.fillStyle = PALETTE.crystalCyan;
      ctx.beginPath();
      ctx.moveTo(x + 22, y);
      ctx.lineTo(x + 30, y - 22);
      ctx.lineTo(x + 38, y);
      ctx.moveTo(x + width - 38, y);
      ctx.lineTo(x + width - 29, y - 26);
      ctx.lineTo(x + width - 20, y);
      ctx.fill();
    } else if (this.style === 'crystal-bridge') {
      ctx.fillStyle = 'rgba(98, 232, 255, 0.32)';
      ctx.fillRect(x, y - 2, width, 6);
    }

    if (this.isMoving) {
      const cx = this.baseX + width / 2;
      const cy = this.baseY + height / 2;
      ctx.save();
      ctx.strokeStyle = 'rgba(86, 185, 232, 0.28)';
      ctx.lineWidth = 2;
      ctx.setLineDash([6, 5]);
      ctx.beginPath();
      ctx.moveTo(cx - this.dx, cy - this.dy);
      ctx.lineTo(cx + this.dx, cy + this.dy);
      ctx.stroke();
      ctx.restore();
    }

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
    deckGrad.addColorStop(0, this.isMoving ? '#305B8F' : '#284A7A');
    deckGrad.addColorStop(0.32, PALETTE.navyMid);
    deckGrad.addColorStop(1, PALETTE.deepNavy);
    ctx.fillStyle = deckGrad;
    ctx.fillRect(x, y, width, height);

    // Top copper & brass catwalk plating
    const trimGrad = ctx.createLinearGradient(x, y, x + width, y);
    trimGrad.addColorStop(0, this.isMoving ? PALETTE.skyBlue : PALETTE.copper);
    trimGrad.addColorStop(0.5, PALETTE.brassGold);
    trimGrad.addColorStop(1, this.isMoving ? PALETTE.skyBlue : PALETTE.copper);
    ctx.fillStyle = trimGrad;
    ctx.fillRect(x, y, width, 8);

    // Sky-lit rim highlight
    ctx.fillStyle = 'rgba(234, 245, 255, 0.35)';
    ctx.fillRect(x, y, width, 2);

    // Riveted brass border
    ctx.strokeStyle = this.isMoving ? PALETTE.crystalCyan : PALETTE.brassGold;
    ctx.lineWidth = 1.5;
    ctx.strokeRect(x, y, width, height);
    drawRivetRow(ctx, x + 14, x + width - 14, y + 14, 28, PALETTE.brassGold);

    if (this.style === 'cloud-dock') {
      ctx.fillStyle = 'rgba(234, 245, 255, 0.28)';
      ctx.beginPath();
      ctx.arc(x + width * 0.18, y + height + 8, 28, 0, Math.PI * 2);
      ctx.arc(x + width * 0.42, y + height + 14, 34, 0, Math.PI * 2);
      ctx.arc(x + width * 0.68, y + height + 10, 30, 0, Math.PI * 2);
      ctx.arc(x + width * 0.86, y + height + 6, 22, 0, Math.PI * 2);
      ctx.fill();

      // Dock lanterns at edges
      ctx.fillStyle = PALETTE.brassBright;
      ctx.fillRect(x + 12, y - 10, 6, 10);
      ctx.fillRect(x + width - 18, y - 10, 6, 10);
    } else if (this.style === 'crystal-ruin') {
      // Glowing blue crystal outcrops & ancient ruin pillars
      ctx.fillStyle = PALETTE.crystalCyan;
      ctx.beginPath();
      ctx.moveTo(x + 22, y);
      ctx.lineTo(x + 30, y - 22);
      ctx.lineTo(x + 38, y);
      ctx.moveTo(x + width - 38, y);
      ctx.lineTo(x + width - 29, y - 26);
      ctx.lineTo(x + width - 20, y);
      ctx.fill();
    } else if (this.style === 'crystal-bridge') {
      ctx.fillStyle = 'rgba(98, 232, 255, 0.32)';
      ctx.fillRect(x, y - 2, width, 6);
    }

    if (this.isMoving) {
      ctx.fillStyle = PALETTE.brassGold;
      drawGear(ctx, x + 14, y + height - 10, 6, 3.8, 6, this.motionTime * 2);
      ctx.fill();
      drawGear(ctx, x + width - 14, y + height - 10, 6, 3.8, 6, -this.motionTime * 2);
      ctx.fill();
    }

    ctx.restore();
  }
}
