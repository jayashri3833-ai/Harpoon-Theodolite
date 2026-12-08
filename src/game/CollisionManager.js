/**
 * Provides AABB, axis-separated platform resolution, walkable laser bridge collision,
 * and segment-vs-AABB occlusion checks.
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

  resolveHorizontal(player, platforms) {
    const box = player.getBounds();
    for (const platform of platforms) {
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
      if (!this.intersectsAABB(box, platform)) {
        continue;
      }
      const overlapTop = box.y + box.height - platform.y;
      const overlapBottom = platform.y + platform.height - box.y;

      if (overlapTop <= overlapBottom && player.vy >= 0) {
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

  resolvePlayerPlatforms(player, platforms) {
    player.grounded = false;
    player.groundPlatform = null;
    this.resolveHorizontal(player, platforms);
    this.resolveVertical(player, platforms);
  }

  isSafeStandingSpot(player, platform, hazards = []) {
    if (!player.grounded || !platform || platform.mode === 'bridge') {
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
