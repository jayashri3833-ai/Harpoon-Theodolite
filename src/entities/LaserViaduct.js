import { PALETTE, drawGlow } from '../effects/Theme.js';

export const ViaductModes = Object.freeze({
  HAZARD: 'hazard',
  BRIDGE: 'bridge',
});

/**
 * Optical laser viaduct supporting both:
 * 1. 'hazard': Pulsed optical barrier gates (active = lethal red surge, dormant = safe blue guide)
 * 2. 'bridge': Straight glowing blue walkable laser viaduct connecting paired anchors
 */
export class LaserViaduct {
  constructor({
    x = 0,
    y = 0,
    width = 18,
    height = 180,
    period = 3,
    dutyCycle = 0.5,
    phase = 0,
    mode = ViaductModes.HAZARD,
    anchorA = null,
    anchorB = null,
    thickness = 12,
  } = {}) {
    this.mode = mode;
    this.anchorA = anchorA;
    this.anchorB = anchorB;
    this.thickness = thickness;

    this.x = x;
    this.y = y;
    this.width = width;
    this.height = height;
    this.period = period;
    this.dutyCycle = dutyCycle;
    this.timer = phase;
    this.active = true;
    this.animTime = 0;

    if (this.mode === ViaductModes.BRIDGE) {
      this._syncEndpoints();
    }
  }

  _syncEndpoints() {
    if (!this.anchorA || !this.anchorB) {
      return;
    }
    this.x = Math.min(this.anchorA.x, this.anchorB.x);
    this.y = Math.min(this.anchorA.y, this.anchorB.y) - this.thickness / 2;
    this.width = Math.max(12, Math.abs(this.anchorB.x - this.anchorA.x));
    this.height = Math.max(this.thickness, Math.abs(this.anchorB.y - this.anchorA.y) + this.thickness);
  }

  getBridgeSegment() {
    if (!this.anchorA || !this.anchorB) {
      return {
        x1: this.x,
        y1: this.y + this.height / 2,
        x2: this.x + this.width,
        y2: this.y + this.height / 2,
      };
    }
    if (this.anchorA.x <= this.anchorB.x) {
      return {
        x1: this.anchorA.x,
        y1: this.anchorA.y,
        x2: this.anchorB.x,
        y2: this.anchorB.y,
      };
    }
    return {
      x1: this.anchorB.x,
      y1: this.anchorB.y,
      x2: this.anchorA.x,
      y2: this.anchorA.y,
    };
  }

  isWalkableBridge() {
    if (this.mode !== ViaductModes.BRIDGE || !this.active) {
      return false;
    }
    if (this.anchorA && this.anchorB && (this.anchorA.expired || this.anchorB.expired)) {
      return false;
    }
    const seg = this.getBridgeSegment();
    const dx = Math.abs(seg.x2 - seg.x1);
    const dy = Math.abs(seg.y2 - seg.y1);
    return dx > 16 && dy / dx <= 0.85;
  }

  getSurfaceYAt(worldX) {
    const seg = this.getBridgeSegment();
    const span = seg.x2 - seg.x1;
    if (span <= 1) {
      return null;
    }
    if (worldX < seg.x1 - 6 || worldX > seg.x2 + 6) {
      return null;
    }
    const t = Math.max(0, Math.min(1, (worldX - seg.x1) / span));
    return seg.y1 + (seg.y2 - seg.y1) * t - this.thickness * 0.45;
  }

  update(dt) {
    this.animTime += dt;
    if (this.mode === ViaductModes.BRIDGE) {
      this._syncEndpoints();
      this.active = Boolean(
        !this.anchorA?.expired && !this.anchorB?.expired
      );
      return;
    }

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
    if (this.mode === ViaductModes.BRIDGE) {
      this._renderBridge(ctx);
      return;
    }
    this._renderHazardBeam(ctx);
  }

  _renderBridge(ctx) {
    const seg = this.getBridgeSegment();
    const dx = seg.x2 - seg.x1;
    const dy = seg.y2 - seg.y1;
    const len = Math.hypot(dx, dy);
    if (len < 4) {
      return;
    }
    const angle = Math.atan2(dy, dx);

    ctx.save();
    ctx.translate(seg.x1, seg.y1);
    ctx.rotate(angle);

    // Multi-layer laser bloom halo around bridge
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = 0.16 + Math.sin(this.animTime * 4) * 0.05;
    ctx.fillStyle = PALETTE.skyBlue;
    ctx.fillRect(-4, -this.thickness * 1.65, len + 8, this.thickness * 3.3);

    ctx.globalAlpha = 0.26 + Math.sin(this.animTime * 4) * 0.06;
    ctx.fillStyle = PALETTE.crystalCyan;
    ctx.fillRect(0, -this.thickness, len, this.thickness * 2);
    ctx.restore();

    // Core solid optical bridge ribbon
    ctx.globalAlpha = 0.92;
    const bridgeGrad = ctx.createLinearGradient(0, -this.thickness / 2, 0, this.thickness / 2);
    bridgeGrad.addColorStop(0, PALETTE.cloudWhite);
    bridgeGrad.addColorStop(0.4, PALETTE.crystalCyan);
    bridgeGrad.addColorStop(1, PALETTE.skyBlue);
    ctx.fillStyle = bridgeGrad;
    ctx.fillRect(0, -this.thickness * 0.45, len, this.thickness * 0.9);

    // Animated lattice chevrons along bridge deck
    ctx.strokeStyle = PALETTE.cloudWhite;
    ctx.lineWidth = 1.4;
    ctx.setLineDash([12, 10]);
    ctx.lineDashOffset = -this.animTime * 42;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(len, 0);
    ctx.stroke();
    ctx.setLineDash([]);

    // Brass emitter collars near anchor endpoints
    this._drawEmitterCap(ctx, 8, -this.thickness * 0.65, 8, this.thickness * 1.3, false);
    this._drawEmitterCap(ctx, len - 16, -this.thickness * 0.65, 8, this.thickness * 1.3, false);

    ctx.restore();
  }

  _renderHazardBeam(ctx) {
    const { x, y, width, height } = this;
    const t = performance.now() * 0.008;
    const cx = x + width / 2;

    ctx.save();

    if (this.active) {
      drawGlow(ctx, cx, y + height / 2, Math.max(width, height) * 0.65, PALETTE.dangerRed, 0.3);

      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.fillStyle = PALETTE.dangerRed;
      ctx.globalAlpha = 0.22 + Math.sin(t * 1.4) * 0.06;
      ctx.fillRect(x - 6, y, width + 12, height);
      ctx.restore();

      const beamGrad = ctx.createLinearGradient(x, y, x + width, y);
      beamGrad.addColorStop(0, 'rgba(86, 185, 232, 0.35)');
      beamGrad.addColorStop(0.5, PALETTE.dangerRed);
      beamGrad.addColorStop(1, 'rgba(86, 185, 232, 0.35)');
      ctx.fillStyle = beamGrad;
      ctx.fillRect(x, y, width, height);

      const pulseW = Math.max(3, width * (0.28 + Math.sin(t) * 0.08));
      ctx.fillStyle = PALETTE.cloudWhite;
      ctx.fillRect(cx - pulseW / 2, y, pulseW, height);
    } else {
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

    this._drawEmitterCap(ctx, x - 4, y - 6, width + 8, 10, this.active);
    this._drawEmitterCap(ctx, x - 4, y + height - 4, width + 8, 10, this.active);

    ctx.restore();
  }

  _drawEmitterCap(ctx, x, y, w, h, isDanger) {
    ctx.fillStyle = PALETTE.copper;
    ctx.strokeStyle = PALETTE.brassGold;
    ctx.lineWidth = 1.5;
    ctx.fillRect(x, y, w, h);
    ctx.strokeRect(x, y, w, h);

    ctx.fillStyle = isDanger ? PALETTE.dangerRed : PALETTE.crystalCyan;
    ctx.fillRect(x + w * 0.35, y + 3, w * 0.3, Math.max(2, h - 6));
  }
}
