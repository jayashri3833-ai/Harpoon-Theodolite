/**
 * Fixed-timestep animation loop driven by requestAnimationFrame.
 * Prevents gameplay speed from depending on monitor refresh rate or frame spikes.
 */
export class GameLoop {
  constructor({ fixedDelta = 1 / 60, maxFrameDelta = 0.1, maxSubSteps = 5, onUpdate, onRender }) {
    this.fixedDelta = fixedDelta;
    this.maxFrameDelta = maxFrameDelta;
    this.maxSubSteps = maxSubSteps;
    this.onUpdate = onUpdate;
    this.onRender = onRender;

    this.rafId = null;
    this.running = false;
    this.lastTime = 0;
    this.accumulator = 0;
    this.tickCount = 0;
    this.fps = 60;
    this._fpsFrames = 0;
    this._fpsTimer = 0;
    this._tick = this._tick.bind(this);
  }

  start() {
    if (this.running) {
      return;
    }
    this.running = true;
    this.resetClock();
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

  resetClock() {
    this.lastTime = performance.now();
    this.accumulator = 0;
  }

  _tick(now) {
    if (!this.running) {
      return;
    }

    const rawDelta = Math.max(0, (now - this.lastTime) / 1000);
    const frameSeconds = Math.min(rawDelta, this.maxFrameDelta);
    this.lastTime = now;
    this.accumulator += frameSeconds;

    this._fpsFrames += 1;
    this._fpsTimer += rawDelta;
    if (this._fpsTimer >= 0.5) {
      this.fps = Math.round(this._fpsFrames / this._fpsTimer);
      this._fpsFrames = 0;
      this._fpsTimer = 0;
    }

    let steps = 0;
    while (this.accumulator >= this.fixedDelta && steps < this.maxSubSteps) {
      this.onUpdate(this.fixedDelta);
      this.accumulator -= this.fixedDelta;
      this.tickCount += 1;
      steps += 1;
    }

    // Discard excess backlog if CPU cannot keep up to prevent spiral-of-death.
    if (steps >= this.maxSubSteps) {
      this.accumulator = 0;
    }

    const alpha = this.accumulator / this.fixedDelta;
    this.onRender(alpha);

    this.rafId = requestAnimationFrame(this._tick);
  }
}
