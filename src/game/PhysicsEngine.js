/**
 * Handles 2D kinematics, gravity integration, and tether tension constraints.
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
