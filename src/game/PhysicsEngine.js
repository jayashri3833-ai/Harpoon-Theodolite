/**
 * Handles 2D kinematics, gravity integration, sub-stepped movement,
 * and tether tension constraints.
 */
export class PhysicsEngine {
  constructor({ gravity = 980, maxFallSpeed = 900 } = {}) {
    this.gravity = gravity;
    this.maxFallSpeed = maxFallSpeed;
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
   * and optional tether tension constraint so fast movement never tunnels.
   */
  stepPlayer(player, dt, platforms, collisions, tetherAnchor = null, maxTetherLength = 0) {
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

    for (let i = 0; i < subSteps; i += 1) {
      player.x += player.vx * stepDt;
      collisions.resolveHorizontal(player, platforms);

      player.y += player.vy * stepDt;
      collisions.resolveVertical(player, platforms);

      if (tetherAnchor) {
        const constrained = this.applyTetherConstraint(player, tetherAnchor, maxTetherLength);
        if (constrained) {
          collisions.resolveHorizontal(player, platforms);
          collisions.resolveVertical(player, platforms);
        }
      }
    }

    const justLanded = !wasGrounded && player.grounded;
    return {
      justLanded,
      impactSpeed: justLanded ? Math.max(0, preVy) : 0,
    };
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
