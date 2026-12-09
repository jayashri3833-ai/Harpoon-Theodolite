/**
 * Handles 2D kinematics, gravity integration, surface friction, air drag,
 * moving platform carrying, sub-stepped movement, and elastic tether tension forces.
 */
export class PhysicsEngine {
  constructor({
    gravity = 980,
    maxFallSpeed = 900,
    maxTetherStretch = 68,
    groundFriction = 14,
    airDrag = 0.45,
  } = {}) {
    this.gravity = gravity;
    this.maxFallSpeed = maxFallSpeed;
    this.maxTetherStretch = maxTetherStretch;
    this.groundFriction = groundFriction;
    this.airDrag = airDrag;
  }

  integrateBody(body, dt) {
    if (body.affectedByGravity !== false) {
      body.vy = Math.min(body.vy + this.gravity * dt, this.maxFallSpeed);
    }
    body.x += body.vx * dt;
    body.y += body.vy * dt;
  }

  /**
   * Applies ground surface friction when grounded with no horizontal acceleration,
   * or subtle air drag when airborne.
   */
  applyFrictionAndDrag(player, dt, isMovingInput = false) {
    if (player.grounded && !isMovingInput) {
      const surfaceFactor = player.groundPlatform?.friction ?? 1.0;
      const damping = Math.exp(-this.groundFriction * surfaceFactor * dt);
      player.vx *= damping;
      if (Math.abs(player.vx) < 4) {
        player.vx = 0;
      }
    } else if (!player.grounded) {
      const drag = Math.exp(-this.airDrag * dt);
      player.vx *= drag;
    }
  }

  /**
   * Moves the player with moving-platform carrying, sub-stepped axis-separated
   * platform/bridge collision resolution, and elastic spring-tension tether forces.
   */
  stepPlayer(
    player,
    dt,
    platforms,
    collisions,
    winch = null,
    viaducts = [],
    worldWidth = Infinity,
    wind = null
  ) {
    const wasGrounded = player.grounded;
    const prevGround = player.groundPlatform;
    const preVy = player.vy;

    // Carry player smoothly with moving platform before integrating step
    if (wasGrounded && prevGround && (prevGround.deltaX || prevGround.deltaY)) {
      player.x += prevGround.deltaX || 0;
      player.y += prevGround.deltaY || 0;
    }

    if (player.affectedByGravity !== false) {
      player.vy = Math.min(player.vy + this.gravity * dt, this.maxFallSpeed);
    }

    if (!player.grounded && wind && (wind.x || wind.y)) {
      player.vx += (wind.x || 0) * 0.42 * dt;
      player.vy += (wind.y || 0) * 0.22 * dt;
    }

    const totalDx = player.vx * dt;
    const totalDy = player.vy * dt;
    const maxMove = Math.max(Math.abs(totalDx), Math.abs(totalDy));
    const subSteps = Math.max(1, Math.ceil(maxMove / 10));
    const stepDt = dt / subSteps;

    player.grounded = false;
    player.groundPlatform = null;

    const anchor = winch?.attachedAnchor || null;
    const restLength = winch?.restLength || 0;
    const stiffness = winch?.stiffness || 45;

    for (let i = 0; i < subSteps; i += 1) {
      if (anchor) {
        this.applyElasticTetherForce(player, anchor, restLength, stiffness, stepDt);
      }

      player.x += player.vx * stepDt;
      collisions.resolveHorizontal(player, platforms);

      if (Number.isFinite(worldWidth)) {
        const minX = player.width / 2;
        const maxX = worldWidth - player.width / 2;
        if (player.x < minX) {
          player.x = minX;
          player.vx = Math.max(0, player.vx);
        } else if (player.x > maxX) {
          player.x = maxX;
          player.vx = Math.min(0, player.vx);
        }
      }

      const prevFootY = player.y + player.height / 2;
      player.y += player.vy * stepDt;
      collisions.resolveVertical(player, platforms);
      collisions.resolveLaserBridges(player, prevFootY, viaducts);

      if (anchor) {
        const clamped = this.applyTetherConstraint(
          player,
          anchor,
          restLength + this.maxTetherStretch
        );
        if (clamped) {
          collisions.resolveHorizontal(player, platforms);
          const clampedFootY = player.y + player.height / 2;
          collisions.resolveVertical(player, platforms);
          collisions.resolveLaserBridges(player, clampedFootY, viaducts);
        }
      }
    }

    if (winch && anchor) {
      winch.recomputeTension(player);
    }

    // Clamp extreme velocities and guard against non-finite integration spikes
    const maxSpeed = 1050;
    if (!Number.isFinite(player.vx)) {
      player.vx = 0;
    } else if (Math.abs(player.vx) > maxSpeed) {
      player.vx = Math.sign(player.vx) * maxSpeed;
    }
    if (!Number.isFinite(player.vy)) {
      player.vy = 0;
    } else if (Math.abs(player.vy) > maxSpeed) {
      player.vy = Math.sign(player.vy) * maxSpeed;
    }

    const justLanded = !wasGrounded && player.grounded;
    return {
      justLanded,
      impactSpeed: justLanded ? Math.max(0, preVy) : 0,
    };
  }

  /**
   * Applies Hooke's law tension T = k * max(0, currentLength - restLength)
   * along the cable axis with radial damping so swings stay crisp.
   */
  applyElasticTetherForce(body, anchor, restLength, stiffness, dt) {
    const dx = body.x - anchor.x;
    const dy = body.y - anchor.y;
    const dist = Math.hypot(dx, dy);

    if (dist <= restLength || dist === 0) {
      return 0;
    }

    const nx = dx / dist;
    const ny = dy / dist;
    const extension = dist - restLength;
    const tension = stiffness * extension;

    const springAccel = tension * 1.15;
    body.vx -= nx * springAccel * dt;
    body.vy -= ny * springAccel * dt;

    const radialVel = body.vx * nx + body.vy * ny;
    if (radialVel > 0) {
      const damp = Math.min(1, 16 * dt);
      body.vx -= radialVel * damp * nx;
      body.vy -= radialVel * damp * ny;
    }

    return tension;
  }

  applyTetherConstraint(body, anchor, maxLength) {
    const dx = body.x - anchor.x;
    const dy = body.y - anchor.y;
    const dist = Math.hypot(dx, dy);

    if (dist <= maxLength || dist === 0) {
      return false;
    }

    const nx = dx / dist;
    const ny = dy / dist;
    body.x = anchor.x + nx * maxLength;
    body.y = anchor.y + ny * maxLength;

    const radialVel = body.vx * nx + body.vy * ny;
    if (radialVel > 0) {
      body.vx -= radialVel * nx;
      body.vy -= radialVel * ny;
    }
    return true;
  }
}
