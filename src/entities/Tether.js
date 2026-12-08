import { PALETTE, drawGlow } from '../effects/Theme.js';
import { WinchStates } from './Winch.js';

/**
 * Suspended brass-and-energy harpoon cable with flight animation, catenary slack sag,
 * tension-reactive deformation/vibration, connection pulse, and snap recoil visual.
 */
export class Tether {
  constructor() {
    this.startX = 0;
    this.startY = 0;
    this.endX = 0;
    this.endY = 0;
    this.mode = WinchStates.IDLE;
    this.active = false;

    this.restLength = 0;
    this.currentLength = 0;
    this.tensionRatio = 0;
    this.isWarning = false;
    this.time = 0;

    this.connectPulse = null;
    this.snapEffect = null;
  }

  triggerConnectionPulse(anchor) {
    this.connectPulse = {
      x: anchor.x,
      y: anchor.y,
      timer: 0,
      duration: 0.42,
    };
  }

  triggerSnapEffect(startX, startY, endX, endY) {
    this.snapEffect = {
      sx: startX,
      sy: startY,
      ex: endX,
      ey: endY,
      timer: 0,
      duration: 0.35,
    };
  }

  update(player, winch, dt = 1 / 60) {
    this.time += dt;
    this.startX = player.x;
    this.startY = player.y - 4;
    this.mode = winch.state;

    if (this.connectPulse) {
      this.connectPulse.timer += dt;
      if (this.connectPulse.timer >= this.connectPulse.duration) {
        this.connectPulse = null;
      }
    }

    if (this.snapEffect) {
      this.snapEffect.timer += dt;
      if (this.snapEffect.timer >= this.snapEffect.duration) {
        this.snapEffect = null;
      }
    }

    if (winch.state === WinchStates.LAUNCHING || winch.state === WinchStates.RETRACTING) {
      this.endX = winch.projectile.x;
      this.endY = winch.projectile.y;
      this.restLength = Math.hypot(this.endX - this.startX, this.endY - this.startY);
      this.currentLength = this.restLength;
      this.tensionRatio = 0;
      this.isWarning = false;
      this.active = true;
      return;
    }

    if (winch.state === WinchStates.ATTACHED && winch.attachedAnchor) {
      this.endX = winch.attachedAnchor.x;
      this.endY = winch.attachedAnchor.y;
      this.restLength = winch.restLength;
      this.currentLength = winch.currentLength;
      this.tensionRatio = winch.tensionRatio;
      this.isWarning = winch.isWarning;
      this.active = true;
      return;
    }

    this.active = false;
  }

  reset() {
    this.active = false;
    this.mode = WinchStates.IDLE;
    this.tensionRatio = 0;
    this.isWarning = false;
    this.connectPulse = null;
    this.snapEffect = null;
  }

  render(ctx) {
    ctx.save();

    if (this.connectPulse) {
      const k = this.connectPulse.timer / this.connectPulse.duration;
      const radius = 14 + k * 34;
      ctx.save();
      ctx.globalAlpha = 1 - k;
      ctx.strokeStyle = PALETTE.crystalCyan;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(this.connectPulse.x, this.connectPulse.y, radius, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    if (this.snapEffect) {
      this._renderSnapRecoil(ctx, this.snapEffect);
    }

    if (!this.active) {
      ctx.restore();
      return;
    }

    const dx = this.endX - this.startX;
    const dy = this.endY - this.startY;
    const dist = Math.hypot(dx, dy);
    if (dist < 1) {
      ctx.restore();
      return;
    }

    const nx = -dy / dist;
    const ny = dx / dist;
    let midX = (this.startX + this.endX) * 0.5;
    let midY = (this.startY + this.endY) * 0.5;

    if (this.mode === WinchStates.LAUNCHING) {
      // Subtle whip wave while projectile travels
      const wave = Math.sin(this.time * 42) * 8;
      midX += nx * wave;
      midY += ny * wave;
    } else if (this.mode === WinchStates.ATTACHED) {
      const slack = Math.max(0, this.restLength - this.currentLength);
      if (slack > 2) {
        // Gravity catenary sag when cable has slack
        const sag = Math.min(44, slack * 0.65);
        midY += sag;
      } else if (this.isWarning) {
        // High-frequency tension vibration before snapping
        const jitter = Math.sin(this.time * 95) * (2.5 + Math.min(3.5, (this.tensionRatio - 0.7) * 8));
        midX += nx * jitter;
        midY += ny * jitter;
      }
    }

    const coreColor = this._getCableColor();
    const glowColor = this.isWarning ? PALETTE.dangerRed : PALETTE.crystalCyan;
    const glowAlpha = this.isWarning ? 0.55 : 0.25 + Math.min(0.35, this.tensionRatio * 0.35);

    // Outer tension energy aura
    ctx.strokeStyle = glowColor;
    ctx.globalAlpha = glowAlpha;
    ctx.lineWidth = this.isWarning ? 6.5 : 4.8;
    ctx.beginPath();
    ctx.moveTo(this.startX, this.startY);
    ctx.quadraticCurveTo(midX, midY, this.endX, this.endY);
    ctx.stroke();

    // Braided metallic cable core
    ctx.globalAlpha = 1;
    ctx.strokeStyle = coreColor;
    ctx.lineWidth = this.isWarning ? 2.8 : 2.2;
    ctx.beginPath();
    ctx.moveTo(this.startX, this.startY);
    ctx.quadraticCurveTo(midX, midY, this.endX, this.endY);
    ctx.stroke();

    // Harpoon head / anchor ferrule
    const tipAngle = Math.atan2(this.endY - midY, this.endX - midX);
    this._renderHarpoonTip(ctx, this.endX, this.endY, tipAngle, glowColor);

    ctx.restore();
  }

  _getCableColor() {
    if (this.tensionRatio >= 0.92) {
      return Math.sin(this.time * 40) > 0 ? PALETTE.dangerRed : PALETTE.cloudWhite;
    }
    if (this.isWarning) {
      return PALETTE.dangerRed;
    }
    if (this.tensionRatio >= 0.45) {
      return PALETTE.brassBright;
    }
    return PALETTE.skyBlue;
  }

  _renderHarpoonTip(ctx, x, y, angle, glowColor) {
    drawGlow(ctx, x, y, 16, glowColor, 0.48);
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(angle);

    ctx.fillStyle = this.isWarning ? PALETTE.dangerRed : PALETTE.copper;
    ctx.strokeStyle = PALETTE.brassBright;
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(7, 0);
    ctx.lineTo(-5, -4.5);
    ctx.lineTo(-2, 0);
    ctx.lineTo(-5, 4.5);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  _renderSnapRecoil(ctx, eff) {
    const k = eff.timer / eff.duration;
    const midX = (eff.sx + eff.ex) * 0.5;
    const midY = (eff.sy + eff.ey) * 0.5;
    const drop = k * k * 42;

    ctx.save();
    ctx.globalAlpha = 1 - k;
    ctx.strokeStyle = PALETTE.dangerRed;
    ctx.lineWidth = 2.2;

    // Player-side whipping half
    const pEndX = midX + (eff.sx - midX) * (0.3 + k * 0.55);
    const pEndY = midY + (eff.sy - midY) * (0.3 + k * 0.55) + drop;
    ctx.beginPath();
    ctx.moveTo(eff.sx, eff.sy);
    ctx.lineTo(pEndX, pEndY);
    ctx.stroke();

    // Anchor-side whipping half
    const aEndX = midX + (eff.ex - midX) * (0.3 + k * 0.55);
    const aEndY = midY + (eff.ey - midY) * (0.3 + k * 0.55) + drop;
    ctx.beginPath();
    ctx.moveTo(eff.ex, eff.ey);
    ctx.lineTo(aEndX, aEndY);
    ctx.stroke();

    ctx.restore();
  }
}
