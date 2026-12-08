/**
 * Handles 2D kinematics, gravity integration, sub-stepped movement,
 * and elastic spring-tension tether constraints.
 */
export class PhysicsEngine {
  constructor({ gravity = 980, maxFallSpeed = 900, maxTetherStretch = 68 } = {}) {
    this.gravity = gravity;
    this.maxFallSpeed = maxFallSpeed;
    this.maxTetherStretch = maxTetherStretch;
  }

  integrateBody(body, dt) {
    if (body.affectedByGravity !== false) {
      body.vy = Math.min(body.vy + this.gravity * dt, this.maxFallSpeed);
    }
    body.x += body.vx * dt;
    body.y += body.vy * dt;
  }

  /**
   * Moves the player with sub-stepped axis-separated platform collision resolution
   * and elastic spring-tension tether forces so fast swings remain smooth and accurate.
   */
  stepPlayer(player, dt, platforms, collisions, winch = null, viaducts = []) {
    const wasGrounded = player.grounded;
    const preVy = player.vy;

    if (player.affectedByGravity !== false) {
      player.vy = Math.min(player.vy + this.gravity * dt, this.maxFallSpeed);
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

    // Pull inward toward anchor proportional to cable tension
    const springAccel = tension * 1.15;
    body.vx -= nx * springAccel * dt;
    body.vy -= ny * springAccel * dt;

    // Damp outward radial velocity to prevent elastic bouncing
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
