/**
 * Ambient atmospheric particles (mist, rain, ash, or high-altitude snow).
 */
export class Weather {
  constructor() {
    this.mode = 'clear';
    this.flakes = Array.from({ length: 40 }, () => ({
      x: Math.random() * 1280,
      y: Math.random() * 720,
      speed: 25 + Math.random() * 45,
      size: 1.5 + Math.random() * 2,
    }));
  }

  setMode(mode = 'clear') {
    this.mode = mode;
  }

  update(dt, width, height) {
    const speedMultiplier = this.mode === 'storm' ? 2.5 : 1;
    for (const flake of this.flakes) {
      flake.y += flake.speed * speedMultiplier * dt;
      flake.x -= 12 * dt;
      if (flake.y > height) {
        flake.y = -4;
        flake.x = Math.random() * width;
      }
      if (flake.x < 0) {
        flake.x = width;
      }
    }
  }

  render(ctx) {
    if (this.mode === 'clear') {
      return;
    }
    ctx.save();
    ctx.fillStyle =
      this.mode === 'storm'
        ? 'rgba(157, 178, 199, 0.35)'
        : 'rgba(237, 242, 244, 0.25)';
    for (const flake of this.flakes) {
      ctx.fillRect(flake.x, flake.y, flake.size, flake.size * 2);
    }
    ctx.restore();
  }
}
