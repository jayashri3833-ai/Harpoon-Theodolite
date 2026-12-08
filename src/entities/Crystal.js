/**
 * Collectible survey prism crystal placed along level routes.
 */
export class Crystal {
  constructor({ x, y, size = 16 }) {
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
    const half = this.size / 2;
    ctx.save();
    ctx.translate(this.x, this.y);
    ctx.rotate(Math.PI / 4);
    ctx.fillStyle = '#4cc9f0';
    ctx.strokeStyle = '#edf2f4';
    ctx.lineWidth = 1.5;
    ctx.fillRect(-half, -half, this.size, this.size);
    ctx.strokeRect(-half, -half, this.size, this.size);
    ctx.restore();
  }
}
