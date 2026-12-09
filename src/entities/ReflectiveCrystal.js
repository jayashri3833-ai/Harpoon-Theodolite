import { PALETTE, drawGlow } from '../effects/Theme.js';

export const CrystalRoles = Object.freeze({
  ENTRY: 'entry',
  RELAY: 'relay',
  RECEPTOR: 'receptor',
});

/**
 * Pure 2D vector reflection: R = I - 2(I · N)N
 */
export function reflectDirection(incident, normal) {
  const ilen = Math.hypot(incident.x, incident.y) || 1;
  const nlen = Math.hypot(normal.x, normal.y) || 1;
  const ix = incident.x / ilen;
  const iy = incident.y / ilen;
  const nx = normal.x / nlen;
  const ny = normal.y / nlen;

  const dot = ix * nx + iy * ny;
  const rx = ix - 2 * dot * nx;
  const ry = iy - 2 * dot * ny;
  const rlen = Math.hypot(rx, ry) || 1;
  return { x: rx / rlen, y: ry / rlen };
}

/**
 * Optical reflective crystal node or receptor for multi-step laser resonance puzzles.
 */
export class ReflectiveCrystal {
  constructor({
    id,
    x,
    y,
    radius = 20,
    role = CrystalRoles.RELAY,
    normalDeg = 75,
    rotatable = true,
    nextId = null,
    label = '',
  } = {}) {
    this.id = id;
    this.x = x;
    this.y = y;
    this.radius = radius;
    this.role = role;
    this.normalAngle = (normalDeg * Math.PI) / 180;
    this.rotatable = role !== CrystalRoles.RECEPTOR && rotatable;
    this.nextId = nextId;
    this.label = label;

    this.energized = false;
    this.alignedValid = false;
    this.entryPowered = false;
    this.beamOut = null;
    this.pulseTime = 0;
  }

  getNormal() {
    return {
      x: Math.cos(this.normalAngle),
      y: Math.sin(this.normalAngle),
    };
  }

  rotateStep(stepDegrees = 15) {
    if (!this.rotatable) {
      return;
    }
    this.normalAngle = (this.normalAngle + (stepDegrees * Math.PI) / 180) % (Math.PI * 2);
  }

  reflect(incident) {
    return reflectDirection(incident, this.getNormal());
  }

  update(dt) {
    this.pulseTime += dt;
  }

  render(ctx) {
    const t = this.pulseTime;
    const isLit = this.energized;
    const glowColor =
      this.role === CrystalRoles.RECEPTOR
        ? isLit
          ? PALETTE.emeraldBeacon
          : PALETTE.brassGold
        : isLit
          ? PALETTE.crystalCyan
          : PALETTE.skyBlue;

    ctx.save();
    drawGlow(ctx, this.x, this.y, isLit ? 40 : 24, glowColor, isLit ? 0.5 : 0.22);

    // Ancient stone/brass plinth cradle
    ctx.fillStyle = PALETTE.navyMid;
    ctx.strokeStyle = isLit ? PALETTE.crystalCyan : PALETTE.brassGold;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.arc(this.x, this.y, this.radius + 3, 0, Math.PI * 2);
    ctx.stroke();

    if (this.role === CrystalRoles.RECEPTOR) {
      this._renderReceptor(ctx, isLit, t);
    } else {
      this._renderMirrorCrystal(ctx, isLit);
    }

    if (this.label) {
      ctx.font = '700 10px Consolas, monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = isLit ? PALETTE.crystalCyan : PALETTE.cloudWhite;
      ctx.fillText(this.label, this.x, this.y - this.radius - 12);
    }

    ctx.restore();
  }

  _renderMirrorCrystal(ctx, isLit) {
    ctx.save();
    ctx.translate(this.x, this.y);
    ctx.rotate(this.normalAngle);

    // Reflective crystal prism plane perpendicular to surface normal
    const grad = ctx.createLinearGradient(-5, -this.radius, 5, this.radius);
    grad.addColorStop(0, PALETTE.cloudWhite);
    grad.addColorStop(0.5, isLit ? PALETTE.crystalCyan : PALETTE.skyBlue);
    grad.addColorStop(1, PALETTE.navyLight);

    ctx.fillStyle = grad;
    ctx.strokeStyle = isLit ? PALETTE.cloudWhite : PALETTE.brassBright;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(4, -this.radius + 3);
    ctx.lineTo(8, 0);
    ctx.lineTo(4, this.radius - 3);
    ctx.lineTo(-5, this.radius - 5);
    ctx.lineTo(-5, -this.radius + 5);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Subtle normal vector indicator tick on front face
    ctx.strokeStyle = this.alignedValid ? PALETTE.emeraldBeacon : PALETTE.brassGold;
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(8, 0);
    ctx.lineTo(15, 0);
    ctx.stroke();

    ctx.restore();
  }

  _renderReceptor(ctx, isLit, t) {
    ctx.save();
    ctx.translate(this.x, this.y);
    ctx.rotate(t * (isLit ? 2.2 : 0.5));

    ctx.fillStyle = isLit ? PALETTE.emeraldBeacon : PALETTE.deepNavy;
    ctx.strokeStyle = isLit ? PALETTE.cloudWhite : PALETTE.brassGold;
    ctx.lineWidth = 2;
    const r = this.radius - 2;
    ctx.beginPath();
    for (let i = 0; i < 6; i += 1) {
      const a = (i * Math.PI) / 3;
      const px = Math.cos(a) * r;
      const py = Math.sin(a) * r;
      if (i === 0) {
        ctx.moveTo(px, py);
      } else {
        ctx.lineTo(px, py);
      }
    }
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = isLit ? PALETTE.cloudWhite : PALETTE.crystalCyan;
    ctx.beginPath();
    ctx.arc(0, 0, 6, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
}
