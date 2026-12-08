/**
 * Viewport camera with smooth tracking, world bounds clamping, and screen shake.
 */
export class Camera {
  constructor({ viewportWidth = 1280, viewportHeight = 720 } = {}) {
    this.viewportWidth = viewportWidth;
    this.viewportHeight = viewportHeight;
    this.x = 0;
    this.y = 0;
    this.bounds = { width: viewportWidth, height: viewportHeight };
    this.shakeTimer = 0;
    this.shakeIntensity = 0;
  }

  setBounds(width, height) {
    this.bounds.width = Math.max(width, this.viewportWidth);
    this.bounds.height = Math.max(height, this.viewportHeight);
  }

  shake(intensity = 6, duration = 0.2) {
    this.shakeIntensity = intensity;
    this.shakeTimer = duration;
  }

  follow(target, dt) {
    const desiredX = target.x - this.viewportWidth / 2;
    const desiredY = target.y - this.viewportHeight / 2;
    const smoothing = 1 - Math.exp(-8 * dt);

    this.x += (desiredX - this.x) * smoothing;
    this.y += (desiredY - this.y) * smoothing;

    this.x = Math.max(0, Math.min(this.x, this.bounds.width - this.viewportWidth));
    this.y = Math.max(0, Math.min(this.y, this.bounds.height - this.viewportHeight));

    if (this.shakeTimer > 0) {
      this.shakeTimer = Math.max(0, this.shakeTimer - dt);
    }
  }

  screenToWorld(screenX, screenY) {
    return {
      x: screenX + this.x,
      y: screenY + this.y,
    };
  }

  applyTransform(ctx) {
    let offsetX = 0;
    let offsetY = 0;
    if (this.shakeTimer > 0) {
      offsetX = (Math.random() * 2 - 1) * this.shakeIntensity;
      offsetY = (Math.random() * 2 - 1) * this.shakeIntensity;
    }
    ctx.translate(-Math.round(this.x - offsetX), -Math.round(this.y - offsetY));
  }
}
