/**
 * Fixed-timestep animation loop driven by requestAnimationFrame.
 */
export class GameLoop {
  constructor({ fixedDelta = 1 / 60, onUpdate, onRender }) {
    this.fixedDelta = fixedDelta;
    this.onUpdate = onUpdate;
    this.onRender = onRender;

    this.rafId = null;
    this.running = false;
    this.lastTime = 0;
    this.accumulator = 0;
    this._tick = this._tick.bind(this);
  }

  start() {
    if (this.running) {
      return;
    }
    this.running = true;
    this.lastTime = performance.now();
    this.accumulator = 0;
    this.rafId = requestAnimationFrame(this._tick);
  }

  stop() {
    if (!this.running) {
      return;
    }
    this.running = false;
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
  }

  _tick(now) {
    if (!this.running) {
      return;
    }

    const frameSeconds = Math.min((now - this.lastTime) / 1000, 0.1);
    this.lastTime = now;
    this.accumulator += frameSeconds;

    while (this.accumulator >= this.fixedDelta) {
      this.onUpdate(this.fixedDelta);
      this.accumulator -= this.fixedDelta;
    }

    const alpha = this.accumulator / this.fixedDelta;
    this.onRender(alpha);

    this.rafId = requestAnimationFrame(this._tick);
  }
}
