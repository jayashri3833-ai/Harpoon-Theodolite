import { PALETTE, drawGear, drawGlow } from '../effects/Theme.js';

/**
 * Mechanical Winch-Tether Theodolite surveying instrument.
 * Features rotating telescope, graduated degree dial, brass adjustment wheels,
 * targeting reticle, projected swing trajectory, and live angle/distance telemetry.
 */
export class Theodolite {
  constructor({ range = 420 } = {}) {
    this.angle = -Math.PI / 4;
    this.effectiveAngle = -Math.PI / 4;
    this.angleDegrees = 315;
    this.range = range;
    this.targetDistance = 220;
    this.reticle = { x: 0, y: 0 };
    this.wind = { x: 0, y: 0 };
    this.windActive = false;
    this.lockedAnchor = null;
    this.lockedCrystal = null;
    this.hoveredExpiredAnchor = null;
    this.alignment = 0;
    this.newlyLocked = false;
    this.recoil = 0;
    this.pulseTime = 0;
  }

  getOrigin(player) {
    return {
      x: player.x,
      y: player.y - 4,
    };
  }

  triggerRecoil() {
    this.recoil = 5;
  }

  update(dt) {
    this.pulseTime += dt;
    this.recoil = Math.max(0, this.recoil - 26 * dt);
  }

  aimAt(player, worldTarget, anchors = [], wind = null, reflectiveCrystals = []) {
    const origin = this.getOrigin(player);
    const dx = worldTarget.x - origin.x;
    const dy = worldTarget.y - origin.y;
    const rawDist = Math.hypot(dx, dy);

    if (rawDist > 2) {
      this.angle = Math.atan2(dy, dx);
    }
    this.targetDistance = Math.min(rawDist, this.range);
    this.wind = wind || { x: 0, y: 0 };
    this._syncTelemetry(origin, anchors, reflectiveCrystals);
  }

  adjustAngle(
    deltaRadians,
    player,
    anchors = [],
    distance = null,
    wind = null,
    reflectiveCrystals = []
  ) {
    const origin = this.getOrigin(player);
    this.angle = Math.atan2(
      Math.sin(this.angle + deltaRadians),
      Math.cos(this.angle + deltaRadians)
    );
    if (distance !== null) {
      this.targetDistance = Math.max(48, Math.min(distance, this.range));
    }
    if (wind !== null) {
      this.wind = wind;
    }
    this._syncTelemetry(origin, anchors, reflectiveCrystals);
  }

  _syncTelemetry(origin, anchors, reflectiveCrystals = []) {
    this.angleDegrees = ((this.angle * 180) / Math.PI + 360) % 360;

    const windMag = Math.hypot(this.wind.x || 0, this.wind.y || 0);
    this.windActive = windMag > 8;
    const rawDist = Math.max(48, Math.min(this.targetDistance, this.range));
    const driftScale = (rawDist / 300) * 0.24;
    const driftX = (this.wind.x || 0) * driftScale;
    const driftY = (this.wind.y || 0) * driftScale;
    const rawEndX = origin.x + Math.cos(this.angle) * rawDist;
    const rawEndY = origin.y + Math.sin(this.angle) * rawDist;

    this.effectiveAngle = this.windActive
      ? Math.atan2(rawEndY + driftY - origin.y, rawEndX + driftX - origin.x)
      : this.angle;

    const prevLock = this.lockedAnchor;
    const { anchor, expiredAnchor, alignment } = this._evaluateAnchors(
      origin,
      this.effectiveAngle,
      anchors
    );
    this.lockedAnchor = anchor;
    this.hoveredExpiredAnchor = expiredAnchor;
    this.alignment = alignment;
    this.newlyLocked = Boolean(anchor && anchor !== prevLock);

    this.lockedCrystal = this._evaluateCrystals(origin, this.angle, reflectiveCrystals);

    if (anchor) {
      this.reticle.x = anchor.x;
      this.reticle.y = anchor.y;
      this.targetDistance = Math.hypot(anchor.x - origin.x, anchor.y - origin.y);
    } else if (this.lockedCrystal) {
      this.reticle.x = this.lockedCrystal.x;
      this.reticle.y = this.lockedCrystal.y;
      this.targetDistance = Math.hypot(
        this.lockedCrystal.x - origin.x,
        this.lockedCrystal.y - origin.y
      );
    } else if (this.windActive) {
      this.reticle.x = rawEndX + driftX;
      this.reticle.y = rawEndY + driftY;
    } else {
      this.reticle.x = rawEndX;
      this.reticle.y = rawEndY;
    }
  }

  _evaluateCrystals(origin, angle, crystals = []) {
    let best = null;
    let bestScore = Infinity;
    const dirX = Math.cos(angle);
    const dirY = Math.sin(angle);

    for (const c of crystals) {
      if (c.role === 'receptor') {
        continue;
      }
      const dx = c.x - origin.x;
      const dy = c.y - origin.y;
      const dist = Math.hypot(dx, dy);
      if (dist > this.range || dist < 16) {
        continue;
      }
      const dot = (dx / dist) * dirX + (dy / dist) * dirY;
      if (dot > 0.9) {
        const score = dist + (1 - dot) * 400;
        if (score < bestScore) {
          bestScore = score;
          best = c;
        }
      }
    }
    return best;
  }

  _evaluateAnchors(origin, angle, anchors) {
    let best = null;
    let bestScore = Infinity;
    let bestAlignment = 0;
    let expiredCandidate = null;

    const dirX = Math.cos(angle);
    const dirY = Math.sin(angle);

    for (const anchor of anchors) {
      const dx = anchor.x - origin.x;
      const dy = anchor.y - origin.y;
      const dist = Math.hypot(dx, dy);
      if (dist > this.range || dist < 16) {
        continue;
      }
      const dot = (dx / dist) * dirX + (dy / dist) * dirY;
      if (dot > bestAlignment) {
        bestAlignment = dot;
      }
      if (dot > 0.86) {
        if (anchor.isAvailable && !anchor.isAvailable()) {
          expiredCandidate = anchor;
          continue;
        }
        const score = dist + (1 - dot) * 450;
        if (score < bestScore) {
          bestScore = score;
          best = anchor;
        }
      }
    }

    return {
      anchor: best,
      expiredAnchor: expiredCandidate,
      alignment: Math.max(0, bestAlignment),
    };
  }

  findAnchorNearPoint(worldPoint, anchors = [], maxRadius = 42) {
    let best = null;
    let bestDist = maxRadius;
    for (const anchor of anchors) {
      const dist = Math.hypot(anchor.x - worldPoint.x, anchor.y - worldPoint.y);
      if (dist <= bestDist) {
        bestDist = dist;
        best = anchor;
      }
    }
    return best;
  }

  render(ctx, player) {
    const origin = this.getOrigin(player);
    const isLocked = Boolean(this.lockedAnchor || this.lockedCrystal);
    const distMeters = Math.round(this.targetDistance);
    const degText = `${Math.round(this.angleDegrees)}°`;

    ctx.save();

    // 1. Projected sightline and swing trajectory preview
    this._renderSightlineAndTrajectory(ctx, origin, isLocked);

    // 2. Targeting reticle & world telemetry pill
    this._renderReticle(ctx, isLocked, degText, `${distMeters}m`);

    // 3. Mechanical base, angular dial, adjustment wheels & rotating telescope
    this._renderInstrument(ctx, origin, isLocked);

    ctx.restore();
  }

  _renderSightlineAndTrajectory(ctx, origin, isLocked) {
    const endX = this.reticle.x;
    const endY = this.reticle.y;

    // Predicted swing arc when locked onto an anchor
    if (isLocked && this.lockedAnchor) {
      const anchor = this.lockedAnchor;
      const radius = Math.hypot(origin.x - anchor.x, origin.y - anchor.y);
      const baseAngle = Math.atan2(origin.y - anchor.y, origin.x - anchor.x);

      ctx.save();
      ctx.strokeStyle = 'rgba(216, 166, 74, 0.28)';
      ctx.lineWidth = 1.5;
      ctx.setLineDash([4, 6]);
      ctx.beginPath();
      ctx.arc(anchor.x, anchor.y, radius, baseAngle - 0.55, baseAngle + 0.55);
      ctx.stroke();
      ctx.restore();
    }

    const startX = origin.x + Math.cos(this.angle) * 20;
    const startY = origin.y + Math.sin(this.angle) * 20;

    // Show straight raw scope aim line when wind bends the harpoon arc
    if (this.windActive) {
      const dist = Math.max(48, Math.min(this.targetDistance, this.range));
      const rawEndX = origin.x + Math.cos(this.angle) * dist;
      const rawEndY = origin.y + Math.sin(this.angle) * dist;
      ctx.save();
      ctx.strokeStyle = 'rgba(216, 166, 74, 0.28)';
      ctx.lineWidth = 1.2;
      ctx.setLineDash([4, 5]);
      ctx.beginPath();
      ctx.moveTo(startX, startY);
      ctx.lineTo(rawEndX, rawEndY);
      ctx.stroke();
      ctx.restore();
    }

    // Optical sightline / wind-deflected trajectory curve
    const sightGrad = ctx.createLinearGradient(origin.x, origin.y, endX, endY);
    if (isLocked) {
      sightGrad.addColorStop(0, PALETTE.crystalCyan);
      sightGrad.addColorStop(0.6, PALETTE.brassBright);
      sightGrad.addColorStop(1, PALETTE.crystalCyan);
    } else {
      sightGrad.addColorStop(0, 'rgba(98, 232, 255, 0.6)');
      sightGrad.addColorStop(1, 'rgba(216, 166, 74, 0.22)');
    }

    ctx.save();
    ctx.strokeStyle = sightGrad;
    ctx.lineWidth = isLocked ? 2.2 : 1.5;
    ctx.setLineDash(isLocked ? [10, 4] : [6, 6]);
    ctx.lineDashOffset = -this.pulseTime * (isLocked ? 48 : 20);
    ctx.beginPath();
    ctx.moveTo(startX, startY);
    if (this.windActive) {
      const dist = Math.hypot(endX - origin.x, endY - origin.y);
      const ctrlX = origin.x + Math.cos(this.angle) * dist * 0.55;
      const ctrlY = origin.y + Math.sin(this.angle) * dist * 0.55;
      ctx.quadraticCurveTo(ctrlX, ctrlY, endX, endY);
    } else {
      ctx.lineTo(endX, endY);
    }
    ctx.stroke();
    ctx.restore();
  }

  _renderReticle(ctx, isLocked, degText, distText) {
    const rx = this.reticle.x;
    const ry = this.reticle.y;
    const spin = this.pulseTime * (isLocked ? 2.2 : 0.7);
    const radius = isLocked ? 19 + Math.sin(this.pulseTime * 7) * 1.5 : 13;

    ctx.save();
    if (isLocked) {
      drawGlow(ctx, rx, ry, 30, PALETTE.crystalCyan, 0.42);
    }

    ctx.translate(rx, ry);
    ctx.save();
    ctx.rotate(spin);
    ctx.strokeStyle = isLocked ? PALETTE.crystalCyan : PALETTE.brassGold;
    ctx.lineWidth = isLocked ? 2 : 1.4;
    ctx.setLineDash(isLocked ? [6, 4] : [4, 4]);
    ctx.beginPath();
    ctx.arc(0, 0, radius, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();

    // Cardinal aim ticks
    ctx.strokeStyle = isLocked ? PALETTE.brassBright : PALETTE.cloudWhite;
    ctx.lineWidth = 1.4;
    const tickIn = isLocked ? 9 : 5;
    const tickOut = isLocked ? 15 : 10;
    ctx.beginPath();
    ctx.moveTo(-tickOut, 0);
    ctx.lineTo(-tickIn, 0);
    ctx.moveTo(tickIn, 0);
    ctx.lineTo(tickOut, 0);
    ctx.moveTo(0, -tickOut);
    ctx.lineTo(0, -tickIn);
    ctx.moveTo(0, tickIn);
    ctx.lineTo(0, tickOut);
    ctx.stroke();

    // Compact angle & distance indicator near reticle
    const lockPrefix = this.lockedCrystal
      ? 'CRYSTAL LOCK'
      : this.windActive
        ? 'WIND LOCK'
        : 'LOCK';
    const label = isLocked ? `${lockPrefix} ${degText} • ${distText}` : `${degText} • ${distText}`;
    ctx.font = '600 11px Consolas, monospace';
    const boxW = ctx.measureText(label).width + 12;
    const boxX = -boxW / 2;
    const boxY = -radius - 24;

    ctx.fillStyle = 'rgba(16, 28, 53, 0.85)';
    ctx.strokeStyle = isLocked ? PALETTE.crystalCyan : 'rgba(216, 166, 74, 0.7)';
    ctx.lineWidth = 1;
    ctx.fillRect(boxX, boxY, boxW, 17);
    ctx.strokeRect(boxX, boxY, boxW, 17);

    ctx.fillStyle = isLocked ? PALETTE.crystalCyan : PALETTE.cloudWhite;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, 0, boxY + 9);

    ctx.restore();
  }

  _renderInstrument(ctx, origin, isLocked) {
    ctx.save();
    ctx.translate(origin.x, origin.y);

    // Mechanical tripod/yoke base plate
    ctx.fillStyle = PALETTE.copperDark;
    ctx.strokeStyle = PALETTE.brassGold;
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.moveTo(-7, 6);
    ctx.lineTo(7, 6);
    ctx.lineTo(4, -2);
    ctx.lineTo(-4, -2);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Graduated angular measurement dial
    const dialRadius = 21;
    ctx.strokeStyle = isLocked ? PALETTE.crystalCyan : 'rgba(216, 166, 74, 0.65)';
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.arc(0, 0, dialRadius, this.angle - 0.85, this.angle + 0.85);
    ctx.stroke();

    // Degree tick marks along dial
    for (let step = -3; step <= 3; step += 1) {
      const a = this.angle + step * 0.25;
      const r0 = step === 0 ? dialRadius - 5 : dialRadius - 3;
      const r1 = dialRadius + (step === 0 ? 3 : 1);
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * r0, Math.sin(a) * r0);
      ctx.lineTo(Math.cos(a) * r1, Math.sin(a) * r1);
      ctx.stroke();
    }

    // Secondary brass adjustment wheel (rotates with aim angle)
    ctx.fillStyle = PALETTE.copper;
    ctx.strokeStyle = PALETTE.brassBright;
    ctx.lineWidth = 1;
    drawGear(ctx, -4, 3, 5.5, 3.6, 6, -this.angle * 4);
    ctx.fill();
    ctx.stroke();

    // Rotate to sightline angle for barrel + primary vernier wheel
    ctx.rotate(this.angle);
    const kick = -this.recoil;

    // Primary brass elevation adjustment wheel
    ctx.fillStyle = PALETTE.brassGold;
    ctx.strokeStyle = PALETTE.copperDark;
    ctx.lineWidth = 1.1;
    drawGear(ctx, 2, 0, 7.5, 4.8, 8, this.angle * 3);
    ctx.fill();
    ctx.stroke();

    // Copper & brass sighting telescope barrel
    const barrelGrad = ctx.createLinearGradient(0, -4, 0, 4);
    barrelGrad.addColorStop(0, PALETTE.brassBright);
    barrelGrad.addColorStop(0.5, PALETTE.copper);
    barrelGrad.addColorStop(1, PALETTE.copperDark);
    ctx.fillStyle = barrelGrad;
    ctx.strokeStyle = PALETTE.brassGold;
    ctx.lineWidth = 1;
    ctx.fillRect(2 + kick, -3.6, 20, 7.2);
    ctx.strokeRect(2 + kick, -3.6, 20, 7.2);

    // Focusing collar & eyepiece
    ctx.fillStyle = PALETTE.brassGold;
    ctx.fillRect(-3 + kick, -2.5, 5, 5);
    ctx.fillRect(13 + kick, -4.3, 3.5, 8.6);

    // Objective lens glow
    if (isLocked) {
      drawGlow(ctx, 22 + kick, 0, 11, PALETTE.crystalCyan, 0.55);
    }
    ctx.fillStyle = isLocked ? PALETTE.cloudWhite : PALETTE.crystalCyan;
    ctx.fillRect(21 + kick, -2.6, 3, 5.2);

    ctx.restore();
  }
}
