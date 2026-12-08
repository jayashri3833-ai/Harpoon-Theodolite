/**
 * Static environmental hazard zone (e.g., abyssal spikes or thermal vents).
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
    ctx.save();
    ctx.fillStyle = '#ef476f';
    ctx.fillRect(this.x, this.y, this.width, this.height);
    ctx.restore();
  }
}
