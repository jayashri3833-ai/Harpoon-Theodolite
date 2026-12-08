import { PALETTE, drawGear, drawGlow } from '../effects/Theme.js';

/**
 * Copper-and-brass mechanical surveying instrument mounted on the player.
 */
export class Theodolite {
  constructor() {
    this.angle = 0;
    this.range = 420;
    this.lockedAnchor = null;
  }

  aimAt(player, worldPointer, anchors = []) {
    this.angle = Math.atan2(worldPointer.y - player.y, worldPointer.x - player.x);
    this.lockedAnchor = this._findBestAnchor(player, this.angle, anchors);
  }

  _findBestAnchor(player, angle, anchors) {
    let best = null;
    let bestScore = Infinity;
    const dirX = Math.cos(angle);
    const dirY = Math.sin(angle);

    for (const anchor of anchors) {
      const dx = anchor.x - player.x;
      const dy = anchor.y - player.y;
      const dist = Math.hypot(dx, dy);
      if (dist > this.range || dist < 16) {
        continue;
      }
      const dot = (dx / dist) * dirX + (dy / dist) * dirY;
      if (dot > 0.85) {
        const score = dist + (1 - dot) * 400;
        if (score < bestScore) {
          bestScore = score;
          best = anchor;
        }
      }
    }
    return best;
  }

  render(ctx, player) {
    const originX = player.x;
    const originY = player.y - 4;

    ctx.save();

    // Target lock reticle around candidate anchor
    if (this.lockedAnchor) {
      const a = this.lockedAnchor;
      const spin = performance.now() * 0.002;
      drawGlow(ctx, a.x, a.y, 26, PALETTE.crystalCyan, 0.32);
      ctx.save();
      ctx.translate(a.x, a.y);
      ctx.rotate(spin);
      ctx.strokeStyle = PALETTE.crystalCyan;
      ctx.lineWidth = 1.6;
      ctx.setLineDash([5, 5]);
      ctx.beginPath();
      ctx.arc(0, 0, 18, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    ctx.translate(originX, originY);

    // Graduated brass degree arc
    ctx.strokeStyle = 'rgba(216, 166, 74, 0.45)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.arc(0, 0, 17, this.angle - 0.65, this.angle + 0.65);
    ctx.stroke();

    ctx.rotate(this.angle);

    // Optical sightline laser guide
    const sightGrad = ctx.createLinearGradient(16, 0, this.range, 0);
    sightGrad.addColorStop(0, 'rgba(98, 232, 255, 0.55)');
    sightGrad.addColorStop(1, 'rgba(98, 232, 255, 0)');
    ctx.strokeStyle = sightGrad;
    ctx.setLineDash([6, 6]);
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(18, 0);
    ctx.lineTo(this.range, 0);
    ctx.stroke();
    ctx.setLineDash([]);

    // Small rotating brass cog on instrument mount
    ctx.fillStyle = PALETTE.brassGold;
    drawGear(ctx, 2, 0, 7, 4.5, 6, this.angle * 2);
    ctx.fill();

    // Copper & brass telescope barrel
    const barrelGrad = ctx.createLinearGradient(0, -4, 0, 4);
    barrelGrad.addColorStop(0, PALETTE.brassBright);
    barrelGrad.addColorStop(0.5, PALETTE.copper);
    barrelGrad.addColorStop(1, PALETTE.copperDark);
    ctx.fillStyle = barrelGrad;
    ctx.fillRect(2, -3.5, 19, 7);

    // Glowing cyan objective lens
    ctx.fillStyle = PALETTE.crystalCyan;
    ctx.fillRect(20, -2.5, 3, 5);

    ctx.restore();
  }
}
