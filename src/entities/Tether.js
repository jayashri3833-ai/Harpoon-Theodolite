/**
 * Visual harpoon cable connecting the player to an attached anchor.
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
    ctx.strokeStyle = '#f4b942';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(this.startX, this.startY);
    ctx.lineTo(this.endX, this.endY);
    ctx.stroke();
    ctx.restore();
  }
}
