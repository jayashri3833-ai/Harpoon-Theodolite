/**
 * Optical aiming instrument mounted on the player for targeting anchor points.
 */
export class Theodolite {
  constructor() {
    this.angle = 0;
    this.range = 420;
  }

  aimAt(player, worldPointer) {
    this.angle = Math.atan2(worldPointer.y - player.y, worldPointer.x - player.x);
  }

  render(ctx, player) {
    ctx.save();
    ctx.translate(player.x, player.y - 4);
    ctx.rotate(this.angle);

    // Sightline laser guide
    ctx.strokeStyle = 'rgba(244, 185, 66, 0.35)';
    ctx.setLineDash([6, 6]);
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(14, 0);
    ctx.lineTo(this.range, 0);
    ctx.stroke();

    // Brass optical barrel
    ctx.setLineDash([]);
    ctx.fillStyle = '#f4b942';
    ctx.fillRect(0, -3, 20, 6);
    ctx.restore();
  }
}
