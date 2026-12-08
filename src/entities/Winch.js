/**
 * Harpoon winch mechanism for latching onto nearby anchor points and reeling.
 */
export class Winch {
  constructor({ maxRange = 420, reelSpeed = 180 } = {}) {
    this.maxRange = maxRange;
    this.reelSpeed = reelSpeed;
    this.attachedAnchor = null;
    this.ropeLength = 0;
  }

  fire(player, angle, anchors) {
    let bestAnchor = null;
    let bestScore = Infinity;

    const dirX = Math.cos(angle);
    const dirY = Math.sin(angle);

    for (const anchor of anchors) {
      const dx = anchor.x - player.x;
      const dy = anchor.y - player.y;
      const dist = Math.hypot(dx, dy);
      if (dist > this.maxRange || dist < 16) {
        continue;
      }
      const dot = (dx / dist) * dirX + (dy / dist) * dirY;
      if (dot > 0.85) {
        const anglePenalty = (1 - dot) * 400;
        const score = dist + anglePenalty;
        if (score < bestScore) {
          bestScore = score;
          bestAnchor = anchor;
        }
      }
    }

    if (bestAnchor) {
      this.attachedAnchor = bestAnchor;
      this.ropeLength = Math.hypot(bestAnchor.x - player.x, bestAnchor.y - player.y);
      return true;
    }
    return false;
  }

  update(player, input, dt) {
    if (!this.attachedAnchor) {
      return;
    }
    if (input.isDown('KeyW') || input.isDown('ArrowUp')) {
      this.ropeLength = Math.max(48, this.ropeLength - this.reelSpeed * dt);
    } else if (input.isDown('KeyS') || input.isDown('ArrowDown')) {
      this.ropeLength = Math.min(this.maxRange, this.ropeLength + this.reelSpeed * dt);
    }
  }

  release() {
    this.attachedAnchor = null;
    this.ropeLength = 0;
  }
}
