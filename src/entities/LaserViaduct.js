/**
 * Periodic optical laser viaduct hazard that toggles on a timed cycle.
 */
export class LaserViaduct {
  constructor({ x, y, width, height, period = 3, dutyCycle = 0.5, phase = 0 }) {
    this.x = x;
    this.y = y;
    this.width = width;
    this.height = height;
    this.period = period;
    this.dutyCycle = dutyCycle;
    this.timer = phase;
    this.active = true;
  }

  update(dt) {
    this.timer = (this.timer + dt) % this.period;
    this.active = this.timer < this.period * this.dutyCycle;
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
    if (this.active) {
      ctx.fillStyle = 'rgba(239, 71, 111, 0.78)';
      ctx.fillRect(this.x, this.y, this.width, this.height);
    } else {
      ctx.strokeStyle = 'rgba(239, 71, 111, 0.35)';
      ctx.setLineDash([4, 4]);
      ctx.strokeRect(this.x, this.y, this.width, this.height);
    }
    ctx.restore();
  }
}
