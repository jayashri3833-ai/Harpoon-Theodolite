import { PALETTE, drawGlow } from '../effects/Theme.js';

/**
 * Optical laser bridge / pulsed viaduct emitter with copper-and-brass pylons.
 * Supports glowing blue harmonic state (inactive/safe) and danger-red surge state (active).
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
    const { x, y, width, height } = this;
    const t = performance.now() * 0.008;
    const cx = x + width / 2;

    ctx.save();

    if (this.active) {
      // Glowing blue outer optical lattice + danger-red high-energy core
      drawGlow(ctx, cx, y + height / 2, Math.max(width, height) * 0.55, PALETTE.dangerRed, 0.25);

      const beamGrad = ctx.createLinearGradient(x, y, x + width, y);
      beamGrad.addColorStop(0, 'rgba(86, 185, 232, 0.35)');
      beamGrad.addColorStop(0.5, PALETTE.dangerRed);
      beamGrad.addColorStop(1, 'rgba(86, 185, 232, 0.35)');
      ctx.fillStyle = beamGrad;
      ctx.fillRect(x, y, width, height);

      // Pulsing white-hot filament
      const pulseW = Math.max(3, width * (0.28 + Math.sin(t) * 0.08));
      ctx.fillStyle = PALETTE.cloudWhite;
      ctx.fillRect(cx - pulseW / 2, y, pulseW, height);
    } else {
      // Safe / dormant glowing blue optical bridge guide beam
      const safeGrad = ctx.createLinearGradient(x, y, x + width, y);
      safeGrad.addColorStop(0, 'rgba(86, 185, 232, 0.08)');
      safeGrad.addColorStop(0.5, 'rgba(98, 232, 255, 0.32)');
      safeGrad.addColorStop(1, 'rgba(86, 185, 232, 0.08)');
      ctx.fillStyle = safeGrad;
      ctx.fillRect(x, y, width, height);

      ctx.strokeStyle = PALETTE.skyBlue;
      ctx.lineWidth = 1.2;
      ctx.setLineDash([6, 6]);
      ctx.beginPath();
      ctx.moveTo(cx, y);
      ctx.lineTo(cx, y + height);
      ctx.stroke();
      ctx.setLineDash([]);
    }

    // Top and bottom copper-and-brass emitter caps
    this._drawEmitterCap(ctx, x - 4, y - 6, width + 8, 10);
    this._drawEmitterCap(ctx, x - 4, y + height - 4, width + 8, 10);

    ctx.restore();
  }

  _drawEmitterCap(ctx, x, y, w, h) {
    ctx.fillStyle = PALETTE.copper;
    ctx.strokeStyle = PALETTE.brassGold;
    ctx.lineWidth = 1.5;
    ctx.fillRect(x, y, w, h);
    ctx.strokeRect(x, y, w, h);

    ctx.fillStyle = this.active ? PALETTE.dangerRed : PALETTE.crystalCyan;
    ctx.fillRect(x + w * 0.35, y + 3, w * 0.3, h - 6);
  }
}
