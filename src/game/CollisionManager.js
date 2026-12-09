/**
 * Provides AABB, circle-AABB, swept segment, axis-separated platform resolution,
 * moving platform carrying, walkable laser bridge collision, anchor contact detection,
 * and tether obstruction checks.
 */
export class CollisionManager {
  intersectsAABB(a, b) {
    return (
      a.x < b.x + b.width &&
      a.x + a.width > b.x &&
      a.y < b.y + b.height &&
      a.y + a.height > b.y
    );
  }

  intersectsCircleAABB(circle, rect) {
    const closestX = Math.max(rect.x, Math.min(circle.x, rect.x + rect.width));
    const closestY = Math.max(rect.y, Math.min(circle.y, rect.y + rect.height));
    const dx = circle.x - closestX;
    const dy = circle.y - closestY;
    return dx * dx + dy * dy <= circle.radius * circle.radius;
  }

  segmentIntersectsCircle(x1, y1, x2, y2, circle) {
    const dx = x2 - x1;
    const dy = y2 - y1;
    const lenSq = dx * dx + dy * dy;
    if (lenSq === 0) {
      return Math.hypot(circle.x - x1, circle.y - y1) <= circle.radius;
    }
    const t = Math.max(0, Math.min(1, ((circle.x - x1) * dx + (circle.y - y1) * dy) / lenSq));
    const projX = x1 + t * dx;
    const projY = y1 + t * dy;
    return Math.hypot(circle.x - projX, circle.y - projY) <= circle.radius;
  }

  resolveHorizontal(player, platforms) {
    const box = player.getBounds();
    for (const platform of platforms) {
      if (platform.isSolid && !platform.isSolid()) {
        continue;
      }
      if (!this.intersectsAABB(box, platform)) {
        continue;
      }
      const overlapLeft = box.x + box.width - platform.x;
      const overlapRight = platform.x + platform.width - box.x;

      if (overlapLeft < overlapRight) {
        player.x = platform.x - player.width / 2;
      } else {
        player.x = platform.x + platform.width + player.width / 2;
      }
      player.vx = 0;
      box.x = player.x - player.width / 2;
    }
  }

  resolveVertical(player, platforms) {
    const box = player.getBounds();
    for (const platform of platforms) {
      if (platform.isSolid && !platform.isSolid()) {
        continue;
      }
      if (!this.intersectsAABB(box, platform)) {
        continue;
      }
      const overlapTop = box.y + box.height - platform.y;
      const overlapBottom = platform.y + platform.height - box.y;
      const platformRising = (platform.deltaY || 0) < 0;

      if (overlapTop <= overlapBottom && (player.vy >= 0 || platformRising)) {
        player.y = platform.y - player.height / 2;
        player.vy = 0;
        player.grounded = true;
        player.groundPlatform = platform;
      } else if (overlapBottom < overlapTop && player.vy < 0) {
        player.y = platform.y + platform.height + player.height / 2;
        player.vy = 0;
      }
      box.y = player.y - player.height / 2;
    }
  }

  /**
   * Resolves player landing and walking across active glowing blue laser bridges.
   * Inactive bridges are skipped so they never support the player.
   */
  resolveLaserBridges(player, prevFootY, viaducts = []) {
    if (player.vy < 0) {
      return;
    }

    const currFootY = player.y + player.height / 2;
    for (const viaduct of viaducts) {
      if (typeof viaduct.isWalkableBridge !== 'function' || !viaduct.isWalkableBridge()) {
        continue;
      }
      const surfaceY = viaduct.getSurfaceYAt(player.x);
      if (surfaceY === null) {
        continue;
      }
      if (prevFootY <= surfaceY + 12 && currFootY >= surfaceY - 2) {
        player.y = surfaceY - player.height / 2;
        player.vy = 0;
        player.grounded = true;
        player.groundPlatform = viaduct;
        return;
      }
    }
  }

  /**
   * Detects physical overlap between the player and anchors (including Phase 09 crystal anchors).
   */
  checkAnchorCollisions(player, anchors = []) {
    const box = player.getBounds();
    const touched = [];
    const newlyTouched = [];

    for (const anchor of anchors) {
      if (anchor.isAvailable && !anchor.isAvailable()) {
        anchor._playerTouching = false;
        continue;
      }
      const circle = anchor.getCollisionCircle
        ? anchor.getCollisionCircle()
        : { x: anchor.x, y: anchor.y, radius: anchor.radius || 11 };

      const hit = this.intersectsCircleAABB(circle, box);
      if (hit) {
        touched.push(anchor);
        if (!anchor._playerTouching) {
          anchor._playerTouching = true;
          newlyTouched.push(anchor);
        }
      } else {
        anchor._playerTouching = false;
      }
    }

    return { touched, newlyTouched };
  }

  /**
   * Checks whether an active tether segment intersects any solid platform.
   */
  checkTetherPlatformCollision(player, anchor, platforms = []) {
    if (!player || !anchor) {
      return null;
    }
    for (const platform of platforms) {
      if (this.segmentIntersectsRect(player.x, player.y - 4, anchor.x, anchor.y, platform)) {
        return platform;
      }
    }
    return null;
  }

  resolvePlayerPlatforms(player, platforms) {
    player.grounded = false;
    player.groundPlatform = null;
    this.resolveHorizontal(player, platforms);
    this.resolveVertical(player, platforms);
  }

  isSafeStandingSpot(player, platform, hazards = []) {
    if (!player.grounded || !platform || platform.mode === 'bridge' || platform.isMoving) {
      return false;
    }
    const margin = player.width * 0.65;
    if (player.x < platform.x + margin || player.x > platform.x + platform.width - margin) {
      return false;
    }
    const checkBox = {
      x: player.x - player.width * 0.75,
      y: player.y - player.height / 2,
      width: player.width * 1.5,
      height: player.height + 6,
    };
    for (const hazard of hazards) {
      if (this.intersectsAABB(checkBox, hazard.getBounds())) {
        return false;
      }
    }
    return true;
  }

  segmentIntersectsRect(x1, y1, x2, y2, rect) {
    if (rect.isSolid && !rect.isSolid()) {
      return false;
    }
    const steps = Math.max(8, Math.ceil(Math.hypot(x2 - x1, y2 - y1) / 16));
    for (let i = 1; i < steps; i += 1) {
      const t = i / steps;
      const sx = x1 + (x2 - x1) * t;
      const sy = y1 + (y2 - y1) * t;
      if (
        sx >= rect.x &&
        sx <= rect.x + rect.width &&
        sy >= rect.y &&
        sy <= rect.y + rect.height
      ) {
        return true;
      }
    }
    return false;
  }
}
