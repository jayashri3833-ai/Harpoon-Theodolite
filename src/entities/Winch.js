export const WinchStates = Object.freeze({
  IDLE: 'idle',
  LAUNCHING: 'launching',
  ATTACHED: 'attached',
  RETRACTING: 'retracting',
  SNAPPED: 'snapped',
});

/**
 * Harpoon winch mechanism handling tether launch, projectile travel,
 * anchor attachment, tension calculation T = k * max(0, L - L0),
 * overload warning, cable snapping, release, and reconnection.
 */
export class Winch {
  constructor({
    maxRange = 420,
    minLength = 48,
    reelSpeed = 190,
    projectileSpeed = 1550,
    stiffness = 45,
    maxTension = 2200,
    warningRatio = 0.72,
    overloadDuration = 0.85,
  } = {}) {
    this.maxRange = maxRange;
    this.minLength = minLength;
    this.reelSpeed = reelSpeed;
    this.projectileSpeed = projectileSpeed;
    this.stiffness = stiffness;
    this.maxTension = maxTension;
    this.warningRatio = warningRatio;
    this.overloadDuration = overloadDuration;

    this.state = WinchStates.IDLE;
    this.attachedAnchor = null;
    this.targetAnchor = null;
    this.restLength = 0;
    this.currentLength = 0;
    this.tension = 0;
    this.tensionRatio = 0;
    this.isWarning = false;
    this.overloadTimer = 0;
    this.snapCooldown = 0;

    this.justConnected = false;
    this.justSnapped = false;
    this.lastSnapPoint = null;

    this.projectile = {
      x: 0,
      y: 0,
      angle: 0,
      traveled: 0,
    };
  }

  get ropeLength() {
    return this.restLength;
  }

  set ropeLength(value) {
    this.restLength = value;
  }

  /**
   * Launches the harpoon tether along the aimed angle toward a candidate anchor.
   */
  fire(player, angle, anchors = [], preferredAnchor = null) {
    this.justConnected = false;
    this.justSnapped = false;

    const target = preferredAnchor || this._findTargetAnchor(player, angle, anchors);
    this.targetAnchor = target;
    this.attachedAnchor = null;
    this.tension = 0;
    this.tensionRatio = 0;
    this.isWarning = false;
    this.overloadTimer = 0;

    const launchAngle = target
      ? Math.atan2(target.y - player.y, target.x - player.x)
      : angle;

    this.projectile.x = player.x;
    this.projectile.y = player.y - 4;
    this.projectile.angle = launchAngle;
    this.projectile.traveled = 0;
    this.state = WinchStates.LAUNCHING;
    return true;
  }

  _findTargetAnchor(player, angle, anchors) {
    let bestAnchor = null;
    let bestScore = Infinity;
    const dirX = Math.cos(angle);
    const dirY = Math.sin(angle);

    for (const anchor of anchors) {
      if (anchor.isAvailable && !anchor.isAvailable()) {
        continue;
      }
      const dx = anchor.x - player.x;
      const dy = anchor.y - (player.y - 4);
      const dist = Math.hypot(dx, dy);
      if (dist > this.maxRange || dist < 16) {
        continue;
      }
      const dot = (dx / dist) * dirX + (dy / dist) * dirY;
      if (dot > 0.85) {
        const score = dist + (1 - dot) * 420;
        if (score < bestScore) {
          bestScore = score;
          bestAnchor = anchor;
        }
      }
    }
    return bestAnchor;
  }

  /**
   * Advances projectile flight, reel input, tension T = k * max(0, L - L0),
   * and overload snapping.
   */
  update(player, input, dt) {
    this.justConnected = false;
    this.justSnapped = false;

    if (this.state === WinchStates.LAUNCHING) {
      this._updateLaunching(player, dt);
      return;
    }

    if (this.state === WinchStates.RETRACTING) {
      this._updateRetracting(player, dt);
      return;
    }

    if (this.state === WinchStates.SNAPPED) {
      this.snapCooldown = Math.max(0, this.snapCooldown - dt);
      if (this.snapCooldown <= 0) {
        this.state = WinchStates.IDLE;
      }
      return;
    }

    if (this.state !== WinchStates.ATTACHED || !this.attachedAnchor) {
      return;
    }

    if (this.attachedAnchor.isAvailable && !this.attachedAnchor.isAvailable()) {
      this.snap(player);
      return;
    }

    if (input.isDown('KeyW') || input.isDown('ArrowUp')) {
      this.restLength = Math.max(this.minLength, this.restLength - this.reelSpeed * dt);
    } else if (input.isDown('KeyS') || input.isDown('ArrowDown')) {
      this.restLength = Math.min(this.maxRange, this.restLength + this.reelSpeed * dt);
    }

    this.recomputeTension(player);

    const effectiveMaxTension = this.maxTension * (this.attachedAnchor.tensionBonus || 1);
    if (this.tension >= effectiveMaxTension) {
      this.overloadTimer += dt;
      if (this.overloadTimer >= this.overloadDuration || this.tension >= effectiveMaxTension * 1.45) {
        this.snap(player);
      }
    } else {
      this.overloadTimer = Math.max(0, this.overloadTimer - dt * 1.6);
    }
  }

  recomputeTension(player) {
    if (!this.attachedAnchor) {
      this.currentLength = 0;
      this.tension = 0;
      this.tensionRatio = 0;
      this.isWarning = false;
      return;
    }

    const dx = player.x - this.attachedAnchor.x;
    const dy = player.y - this.attachedAnchor.y;
    this.currentLength = Math.hypot(dx, dy);

    const extension = Math.max(0, this.currentLength - this.restLength);
    this.tension = this.stiffness * extension;
    const effectiveMaxTension = this.maxTension * (this.attachedAnchor.tensionBonus || 1);
    this.tensionRatio = Math.min(1.4, this.tension / effectiveMaxTension);
    this.isWarning = this.tensionRatio >= this.warningRatio;
  }

  _updateLaunching(player, dt) {
    const step = this.projectileSpeed * dt;
    if (this.targetAnchor) {
      const dx = this.targetAnchor.x - this.projectile.x;
      const dy = this.targetAnchor.y - this.projectile.y;
      const distToTarget = Math.hypot(dx, dy);

      if (distToTarget <= step + 14) {
        if (this.targetAnchor.isAvailable && !this.targetAnchor.isAvailable()) {
          this.targetAnchor = null;
          this.state = WinchStates.RETRACTING;
          return;
        }
        const playerDist = Math.hypot(
          this.targetAnchor.x - player.x,
          this.targetAnchor.y - player.y
        );
        if (playerDist <= this.maxRange + 28) {
          this._attachToAnchor(player, this.targetAnchor, playerDist);
        } else {
          this.targetAnchor = null;
          this.state = WinchStates.RETRACTING;
        }
        return;
      }

      const dirAngle = Math.atan2(dy, dx);
      this.projectile.angle = dirAngle;
      this.projectile.x += Math.cos(dirAngle) * step;
      this.projectile.y += Math.sin(dirAngle) * step;
      this.projectile.traveled += step;
      return;
    }

    this.projectile.x += Math.cos(this.projectile.angle) * step;
    this.projectile.y += Math.sin(this.projectile.angle) * step;
    this.projectile.traveled += step;

    if (this.projectile.traveled >= this.maxRange) {
      this.state = WinchStates.RETRACTING;
    }
  }

  _updateRetracting(player, dt) {
    const dx = player.x - this.projectile.x;
    const dy = player.y - 4 - this.projectile.y;
    const dist = Math.hypot(dx, dy);
    const step = this.projectileSpeed * 1.15 * dt;

    if (dist <= step + 8) {
      this.state = WinchStates.IDLE;
      return;
    }

    this.projectile.x += (dx / dist) * step;
    this.projectile.y += (dy / dist) * step;
  }

  _attachToAnchor(player, anchor, dist) {
    this.attachedAnchor = anchor;
    this.targetAnchor = null;
    this.state = WinchStates.ATTACHED;
    if (anchor.onLatched) {
      anchor.onLatched();
    }
    this.currentLength = dist;
    this.restLength = Math.max(this.minLength, Math.min(this.maxRange, dist * 0.96));
    this.overloadTimer = 0;
    this.recomputeTension(player);
    this.justConnected = true;
  }

  snap(player) {
    if (this.attachedAnchor) {
      this.lastSnapPoint = {
        x: (player.x + this.attachedAnchor.x) * 0.5,
        y: (player.y + this.attachedAnchor.y) * 0.5,
        anchorX: this.attachedAnchor.x,
        anchorY: this.attachedAnchor.y,
      };
    }
    this.attachedAnchor = null;
    this.targetAnchor = null;
    this.restLength = 0;
    this.currentLength = 0;
    this.tension = 0;
    this.tensionRatio = 0;
    this.isWarning = false;
    this.overloadTimer = 0;
    this.snapCooldown = 0.25;
    this.state = WinchStates.SNAPPED;
    this.justSnapped = true;
  }

  release() {
    if (this.state === WinchStates.ATTACHED || this.state === WinchStates.LAUNCHING) {
      if (this.attachedAnchor) {
        this.projectile.x = this.attachedAnchor.x;
        this.projectile.y = this.attachedAnchor.y;
      }
      this.state = WinchStates.RETRACTING;
    } else if (this.state !== WinchStates.RETRACTING) {
      this.state = WinchStates.IDLE;
    }
    this.attachedAnchor = null;
    this.targetAnchor = null;
    this.restLength = 0;
    this.currentLength = 0;
    this.tension = 0;
    this.tensionRatio = 0;
    this.isWarning = false;
    this.overloadTimer = 0;
  }

  reset() {
    this.state = WinchStates.IDLE;
    this.attachedAnchor = null;
    this.targetAnchor = null;
    this.restLength = 0;
    this.currentLength = 0;
    this.tension = 0;
    this.tensionRatio = 0;
    this.isWarning = false;
    this.overloadTimer = 0;
    this.snapCooldown = 0;
    this.justConnected = false;
    this.justSnapped = false;
    this.lastSnapPoint = null;
  }
}
