import { PALETTE, drawGlow } from '../effects/Theme.js';

export const PlayerAnimStates = Object.freeze({
  IDLE: 'idle',
  WALK: 'walk',
  JUMP: 'jump',
  LAND: 'land',
  INTERACT: 'interact',
  FALL: 'fall',
  VICTORY: 'victory',
});

/**
 * Playable sky-surveying engineer who operates the Harpoon Theodolite.
 * Implements 7 animation states and responsive platforming with coyote time & jump buffering.
 */
export class Player {
  constructor({ x = 120, y = 420 } = {}) {
    this.x = x;
    this.y = y;
    this.vx = 0;
    this.vy = 0;
    this.width = 28;
    this.height = 42;
    this.moveSpeed = 275;
    this.jumpSpeed = 470;
    this.grounded = false;
    this.groundPlatform = null;
    this.facing = 1;

    this.coyoteTimer = 0;
    this.jumpBufferTimer = 0;
    this.justJumped = false;

    this.animState = PlayerAnimStates.IDLE;
    this.animTime = 0;
    this.walkCycle = 0;
    this.landingTimer = 0;
    this.interactTimer = 0;
    this.victoryActive = false;
    this.victoryTimer = 0;
    this.aimAngle = 0;
  }

  handleInput(input, dt = 1 / 60, isTethered = false) {
    this.justJumped = false;
    if (this.victoryActive) {
      this.vx *= 0.85;
      return;
    }

    const left = input.isDown('KeyA') || input.isDown('ArrowLeft');
    const right = input.isDown('KeyD') || input.isDown('ArrowRight');
    const jumpPressed =
      input.wasPressed('Space') ||
      (!isTethered && (input.wasPressed('KeyW') || input.wasPressed('ArrowUp')));

    if (jumpPressed) {
      this.jumpBufferTimer = 0.11;
    } else {
      this.jumpBufferTimer = Math.max(0, this.jumpBufferTimer - dt);
    }

    if (this.grounded) {
      this.coyoteTimer = 0.1;
    } else {
      this.coyoteTimer = Math.max(0, this.coyoteTimer - dt);
    }

    const dir = (right ? 1 : 0) - (left ? 1 : 0);
    if (dir !== 0) {
      this.facing = dir;
    }

    if (this.grounded) {
      const targetVx = dir * this.moveSpeed;
      const accel = dir !== 0 ? 18 : 22;
      this.vx += (targetVx - this.vx) * Math.min(1, accel * dt);
      if (dir === 0 && Math.abs(this.vx) < 8) {
        this.vx = 0;
      }
    } else if (dir !== 0) {
      this.vx += dir * 920 * dt;
      this.vx = Math.max(-360, Math.min(360, this.vx));
    }

    if (this.jumpBufferTimer > 0 && this.coyoteTimer > 0) {
      this.vy = -this.jumpSpeed;
      this.grounded = false;
      this.coyoteTimer = 0;
      this.jumpBufferTimer = 0;
      this.justJumped = true;
    }
  }

  triggerInteractPulse(duration = 0.22) {
    this.interactTimer = Math.max(this.interactTimer, duration);
  }

  triggerVictory() {
    this.victoryActive = true;
    this.victoryTimer = 0;
    this.vx = 0;
    this.vy = 0;
    this.animState = PlayerAnimStates.VICTORY;
  }

  updateAnimation(dt, { isInteracting = false, aimAngle = 0, justLanded = false, impactSpeed = 0 } = {}) {
    this.animTime += dt;
    this.aimAngle = aimAngle;

    if (this.victoryActive) {
      this.victoryTimer += dt;
      this.animState = PlayerAnimStates.VICTORY;
      return;
    }

    if (justLanded && impactSpeed > 110) {
      this.landingTimer = 0.16;
    } else {
      this.landingTimer = Math.max(0, this.landingTimer - dt);
    }

    if (isInteracting) {
      this.interactTimer = Math.max(this.interactTimer, 0.08);
      if (Math.cos(aimAngle) !== 0) {
        this.facing = Math.cos(aimAngle) >= 0 ? 1 : -1;
      }
    } else {
      this.interactTimer = Math.max(0, this.interactTimer - dt);
    }

    if (this.landingTimer > 0 && this.grounded) {
      this.animState = PlayerAnimStates.LAND;
    } else if (this.interactTimer > 0) {
      this.animState = PlayerAnimStates.INTERACT;
    } else if (!this.grounded) {
      this.animState = this.vy < -25 ? PlayerAnimStates.JUMP : PlayerAnimStates.FALL;
    } else if (Math.abs(this.vx) > 22) {
      this.animState = PlayerAnimStates.WALK;
      this.walkCycle += (Math.abs(this.vx) / this.moveSpeed) * dt * 13;
    } else {
      this.animState = PlayerAnimStates.IDLE;
    }
  }

  getBounds() {
    return {
      x: this.x - this.width / 2,
      y: this.y - this.height / 2,
      width: this.width,
      height: this.height,
    };
  }

  render(ctx) {
    const b = this.getBounds();
    const state = this.animState;
    const t = this.animTime;

    let scaleX = 1;
    let scaleY = 1;
    let bodyBobY = 0;
    let bodyTilt = 0;
    let legSwing = 0;
    let armAngle = 0;

    switch (state) {
      case PlayerAnimStates.IDLE:
        bodyBobY = Math.sin(t * 3.2) * 1.4;
        armAngle = Math.sin(t * 2.2) * 0.08;
        break;
      case PlayerAnimStates.WALK:
        bodyBobY = Math.abs(Math.sin(this.walkCycle)) * -2.6;
        bodyTilt = this.facing * 0.06;
        legSwing = Math.sin(this.walkCycle) * 7.5;
        armAngle = -Math.sin(this.walkCycle) * 0.45;
        break;
      case PlayerAnimStates.JUMP:
        scaleX = 0.89;
        scaleY = 1.13;
        bodyTilt = this.facing * -0.05;
        legSwing = 4.5;
        armAngle = -0.65 * this.facing;
        break;
      case PlayerAnimStates.LAND: {
        const k = this.landingTimer / 0.16;
        scaleX = 1 + 0.2 * k;
        scaleY = 1 - 0.18 * k;
        legSwing = 3.5;
        armAngle = 0.35 * this.facing;
        break;
      }
      case PlayerAnimStates.INTERACT:
        bodyTilt = this.facing * 0.08;
        armAngle = this.aimAngle;
        break;
      case PlayerAnimStates.FALL:
        scaleX = 0.92;
        scaleY = 1.09;
        legSwing = Math.sin(t * 16) * 3.5;
        armAngle = -1.1 * this.facing + Math.sin(t * 14) * 0.15;
        break;
      case PlayerAnimStates.VICTORY: {
        const bounce = Math.abs(Math.sin(this.victoryTimer * 8)) * 5;
        bodyBobY = -bounce;
        scaleX = 1.03;
        scaleY = 1.05;
        armAngle = -2.2 * this.facing;
        break;
      }
      default:
        break;
    }

    const footY = b.y + b.height;
    const flutter = Math.sin(t * 9 + this.x * 0.05) * (state === PlayerAnimStates.FALL ? 5.5 : 3);

    ctx.save();

    // Ground contact shadow
    if (this.grounded) {
      ctx.fillStyle = 'rgba(8, 14, 28, 0.42)';
      ctx.beginPath();
      ctx.ellipse(this.x, footY + 1, 14 * scaleX, 4, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    // Victory beacon aura
    if (state === PlayerAnimStates.VICTORY) {
      drawGlow(ctx, this.x, this.y, 38, PALETTE.crystalCyan, 0.48);
    }

    // Anchor squash/stretch transform at the surveyor's feet
    ctx.translate(this.x, footY);
    ctx.rotate(bodyTilt);
    ctx.scale(scaleX, scaleY);
    ctx.translate(0, -this.height + bodyBobY);

    // Articulated boots / legs
    const legTop = this.height - 11;
    ctx.fillStyle = PALETTE.copperDark;
    ctx.strokeStyle = PALETTE.brassGold;
    ctx.lineWidth = 1.2;
    const leftLegX = -8 + legSwing * 0.65;
    const rightLegX = 2 - legSwing * 0.65;
    const jumpTuck = state === PlayerAnimStates.JUMP ? -3 : 0;
    ctx.fillRect(leftLegX, legTop + jumpTuck, 6, 11 - jumpTuck * 0.4);
    ctx.strokeRect(leftLegX, legTop + jumpTuck, 6, 11 - jumpTuck * 0.4);
    ctx.fillRect(rightLegX, legTop, 6, 11);
    ctx.strokeRect(rightLegX, legTop, 6, 11);

    // Wind-fluttering surveyor scarf
    const scarfLift = state === PlayerAnimStates.FALL ? -7 : 0;
    ctx.fillStyle = PALETTE.copper;
    ctx.beginPath();
    ctx.moveTo(-this.facing * 4, 13);
    ctx.lineTo(-this.facing * 21, 10 + flutter + scarfLift);
    ctx.lineTo(-this.facing * 18, 18 + flutter + scarfLift);
    ctx.closePath();
    ctx.fill();

    // Copper winch backpack cylinder
    const packX = this.facing > 0 ? -this.width / 2 - 5 : this.width / 2 - 3;
    ctx.fillStyle = PALETTE.copper;
    ctx.strokeStyle = PALETTE.brassGold;
    ctx.lineWidth = 1.4;
    ctx.fillRect(packX, 13, 8, 18);
    ctx.strokeRect(packX, 13, 8, 18);

    // Surveyor coat & harness body
    const coatGrad = ctx.createLinearGradient(0, 0, 0, this.height - 9);
    coatGrad.addColorStop(0, PALETTE.cloudWhite);
    coatGrad.addColorStop(0.35, '#2E4C7D');
    coatGrad.addColorStop(1, PALETTE.deepNavy);
    ctx.fillStyle = coatGrad;
    ctx.strokeStyle = PALETTE.brassGold;
    ctx.lineWidth = 1.8;
    ctx.fillRect(-this.width / 2, 0, this.width, this.height - 9);
    ctx.strokeRect(-this.width / 2, 0, this.width, this.height - 9);

    // Brass surveyor belt
    ctx.fillStyle = PALETTE.brassGold;
    ctx.fillRect(-this.width / 2 + 1, 22, this.width - 2, 4);

    // Glowing cyan optical visor goggles
    drawGlow(ctx, this.facing * 3, 10, 12, PALETTE.crystalCyan, 0.34);
    ctx.fillStyle = PALETTE.brassGold;
    ctx.fillRect(-this.width / 2 + 4, 5, this.width - 8, 9);
    ctx.fillStyle = PALETTE.crystalCyan;
    ctx.fillRect(-this.width / 2 + 6, 7, this.width - 12, 5);

    // Articulated operating / bracing arm
    ctx.save();
    ctx.translate(this.facing * 4, 17);
    if (state === PlayerAnimStates.INTERACT) {
      ctx.rotate(armAngle - bodyTilt);
    } else {
      ctx.rotate(armAngle);
    }
    ctx.fillStyle = PALETTE.brassBright;
    ctx.strokeStyle = PALETTE.copperDark;
    ctx.lineWidth = 1.1;
    ctx.fillRect(0, -2.5, 13, 5);
    ctx.strokeRect(0, -2.5, 13, 5);
    ctx.restore();

    ctx.restore();
  }
}
