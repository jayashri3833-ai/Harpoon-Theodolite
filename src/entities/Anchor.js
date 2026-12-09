import { PALETTE, drawGear, drawGlow } from '../effects/Theme.js';

export const AnchorTypes = Object.freeze({
  FIXED: 'fixed',
  MOVING: 'moving',
  TEMPORARY: 'temporary',
  CRYSTAL: 'crystal',
  REINFORCED: 'reinforced',
});

/**
 * Mechanical sky-anchor mooring supporting five distinct behavioral types:
 * fixed, moving, temporary, crystal, and reinforced.
 */
export class Anchor {
  constructor({
    x,
    y,
    radius = 11,
    type = AnchorTypes.FIXED,
    id = null,
    label = '',
    pairGroup = null,
    sequenceOrder = 0,
    dx = 0,
    dy = 0,
    speed = 1.4,
    phase = 0,
    duration = 2.6,
    respawnDelay = 3.2,
    tensionBonus = 1.65,
  } = {}) {
    this.id = id;
    this.label = label;
    this.baseX = x;
    this.baseY = y;
    this.x = x;
    this.y = y;
    this.radius = type === AnchorTypes.REINFORCED ? radius + 2 : radius;
    this.type = type;
    this.pairGroup = pairGroup;
    this.sequenceOrder = sequenceOrder;

    // Moving anchor parameters
    this.dx = dx;
    this.dy = dy;
    this.speed = speed;
    this.phase = phase;
    this.motionTime = 0;

    // Temporary anchor lifecycle
    this.duration = duration;
    this.respawnDelay = respawnDelay;
    this.activeTimer = duration;
    this.respawnTimer = 0;
    this.triggered = false;
    this.expired = false;

    // Reinforced anchor capacity multiplier
    this.tensionBonus = type === AnchorTypes.REINFORCED ? tensionBonus : 1;

    // Visual selection / pairing / contact state
    this.selected = false;
    this.paired = false;
    this.invalidFlashTimer = 0;
    this.contactPulseTimer = 0;
    this._playerTouching = false;
  }

  getCollisionCircle() {
    return {
      x: this.x,
      y: this.y,
      radius: this.radius,
    };
  }

  triggerContactPulse() {
    this.contactPulseTimer = 0.45;
  }

  isAvailable() {
    return !this.expired;
  }

  onLatched() {
    if (this.type === AnchorTypes.TEMPORARY && !this.expired) {
      this.triggered = true;
    }
  }

  triggerInvalidFlash() {
    this.invalidFlashTimer = 0.55;
  }

  update(dt) {
    if (this.invalidFlashTimer > 0) {
      this.invalidFlashTimer = Math.max(0, this.invalidFlashTimer - dt);
    }
    if (this.contactPulseTimer > 0) {
      this.contactPulseTimer = Math.max(0, this.contactPulseTimer - dt);
    }

    if (this.type === AnchorTypes.MOVING) {
      this.motionTime += dt;
      const offset = Math.sin(this.motionTime * this.speed + this.phase);
      this.x = this.baseX + this.dx * offset;
      this.y = this.baseY + this.dy * offset;
    }

    if (this.type === AnchorTypes.TEMPORARY) {
      if (this.expired) {
        this.respawnTimer -= dt;
        if (this.respawnTimer <= 0) {
          this.expired = false;
          this.triggered = false;
          this.activeTimer = this.duration;
        }
      } else if (this.triggered) {
        this.activeTimer -= dt;
        if (this.activeTimer <= 0) {
          this.expired = true;
          this.triggered = false;
          this.respawnTimer = this.respawnDelay;
        }
      }
    }
  }

  render(ctx) {
    const t = performance.now() * 0.0014;

    ctx.save();

    // Moving anchor track guide
    if (this.type === AnchorTypes.MOVING && (this.dx !== 0 || this.dy !== 0)) {
      ctx.save();
      ctx.strokeStyle = 'rgba(86, 185, 232, 0.32)';
      ctx.lineWidth = 2;
      ctx.setLineDash([5, 5]);
      ctx.beginPath();
      ctx.moveTo(this.baseX - this.dx, this.baseY - this.dy);
      ctx.lineTo(this.baseX + this.dx, this.baseY + this.dy);
      ctx.stroke();
      ctx.restore();
    }

    // Expired temporary anchor ghost outline
    if (this.expired) {
      ctx.strokeStyle = 'rgba(255, 92, 104, 0.45)';
      ctx.lineWidth = 1.6;
      ctx.setLineDash([4, 4]);
      ctx.beginPath();
      ctx.arc(this.x, this.y, this.radius, 0, Math.PI * 2);
      ctx.stroke();

      const progress = 1 - Math.max(0, this.respawnTimer / this.respawnDelay);
      ctx.setLineDash([]);
      ctx.strokeStyle = PALETTE.skyBlue;
      ctx.beginPath();
      ctx.arc(this.x, this.y, this.radius + 4, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * progress);
      ctx.stroke();
      ctx.restore();
      return;
    }

    const palette = this._getTypeStyle();
    const pulse = 0.28 + Math.sin(t * 2.5 + this.x * 0.01) * 0.1;
    drawGlow(ctx, this.x, this.y, 28, palette.glow, pulse);

    // Selection or paired halo
    if (this.selected) {
      ctx.strokeStyle = PALETTE.crystalCyan;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(this.x, this.y, this.radius + 8, 0, Math.PI * 2);
      ctx.stroke();
    } else if (this.paired) {
      ctx.strokeStyle = PALETTE.skyBlue;
      ctx.lineWidth = 1.5;
      ctx.setLineDash([4, 3]);
      ctx.beginPath();
      ctx.arc(this.x, this.y, this.radius + 6, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
    }

    if (this.invalidFlashTimer > 0) {
      ctx.strokeStyle = PALETTE.dangerRed;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(this.x, this.y, this.radius + 10, 0, Math.PI * 2);
      ctx.stroke();
    }

    if (this.contactPulseTimer > 0) {
      const k = 1 - this.contactPulseTimer / 0.45;
      ctx.save();
      ctx.globalAlpha = 1 - k;
      ctx.strokeStyle = PALETTE.crystalCyan;
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.arc(this.x, this.y, this.radius + 6 + k * 14, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // Outer mechanical housing per anchor type
    if (this.type === AnchorTypes.CRYSTAL) {
      this._renderCrystalBody(ctx, t);
    } else if (this.type === AnchorTypes.REINFORCED) {
      this._renderReinforcedBody(ctx, t);
    } else {
      ctx.fillStyle = palette.ring;
      ctx.strokeStyle = palette.stroke;
      ctx.lineWidth = 1.3;
      const spin = this.type === AnchorTypes.MOVING ? t * 1.8 : t;
      drawGear(ctx, this.x, this.y, this.radius + 4, this.radius, 8, spin);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = PALETTE.deepNavy;
      ctx.beginPath();
      ctx.arc(this.x, this.y, this.radius - 2.2, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = palette.core;
      ctx.beginPath();
      ctx.arc(this.x, this.y, 4.6, 0, Math.PI * 2);
      ctx.fill();
    }

    // Temporary anchor countdown ring & visible timer readout
    if (this.type === AnchorTypes.TEMPORARY) {
      const ratio = Math.max(0, this.activeTimer / this.duration);
      ctx.strokeStyle =
        !this.triggered
          ? 'rgba(242, 202, 116, 0.5)'
          : ratio < 0.35
            ? PALETTE.dangerRed
            : PALETTE.brassBright;
      ctx.lineWidth = this.triggered ? 2.6 : 1.5;
      ctx.beginPath();
      ctx.arc(this.x, this.y, this.radius + 6, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * ratio);
      ctx.stroke();

      if (this.triggered) {
        ctx.font = '700 10px Consolas, monospace';
        ctx.textAlign = 'center';
        ctx.fillStyle = ratio < 0.35 ? PALETTE.dangerRed : PALETTE.brassBright;
        ctx.fillText(`${this.activeTimer.toFixed(1)}s`, this.x, this.y + this.radius + 16);
      }
    }

    ctx.restore();
  }

  _renderCrystalBody(ctx, t) {
    const r = this.radius + 3;
    ctx.save();
    ctx.translate(this.x, this.y);
    ctx.rotate(t * 0.8);

    ctx.strokeStyle = PALETTE.brassGold;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.arc(0, 0, r, -0.7, 0.7);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(0, 0, r, Math.PI - 0.7, Math.PI + 0.7);
    ctx.stroke();

    ctx.fillStyle = PALETTE.crystalCyan;
    ctx.strokeStyle = PALETTE.cloudWhite;
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.moveTo(0, -r + 1);
    ctx.lineTo(r - 3, 0);
    ctx.lineTo(0, r - 1);
    ctx.lineTo(-r + 3, 0);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  _renderReinforcedBody(ctx, t) {
    ctx.fillStyle = PALETTE.copper;
    ctx.strokeStyle = PALETTE.brassBright;
    ctx.lineWidth = 1.8;
    drawGear(ctx, this.x, this.y, this.radius + 5, this.radius, 10, t * 0.5);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = PALETTE.deepNavy;
    ctx.strokeStyle = PALETTE.brassGold;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(this.x, this.y, this.radius - 1.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = PALETTE.brassBright;
    ctx.beginPath();
    ctx.arc(this.x, this.y, 4.5, 0, Math.PI * 2);
    ctx.fill();
  }

  _getTypeStyle() {
    switch (this.type) {
      case AnchorTypes.MOVING:
        return {
          glow: PALETTE.skyBlue,
          ring: PALETTE.skyBlue,
          stroke: PALETTE.deepNavy,
          core: PALETTE.cloudWhite,
        };
      case AnchorTypes.TEMPORARY:
        return {
          glow: PALETTE.copper,
          ring: PALETTE.copper,
          stroke: PALETTE.brassBright,
          core: PALETTE.dangerRed,
        };
      case AnchorTypes.CRYSTAL:
        return {
          glow: PALETTE.crystalCyan,
          ring: PALETTE.brassGold,
          stroke: PALETTE.cloudWhite,
          core: PALETTE.crystalCyan,
        };
      case AnchorTypes.REINFORCED:
        return {
          glow: PALETTE.brassBright,
          ring: PALETTE.copper,
          stroke: PALETTE.brassBright,
          core: PALETTE.brassBright,
        };
      case AnchorTypes.FIXED:
      default:
        return {
          glow: PALETTE.brassGold,
          ring: PALETTE.brassGold,
          stroke: PALETTE.copperDark,
          core: PALETTE.crystalCyan,
        };
    }
  }
}
