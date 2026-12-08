/**
 * Provides AABB and axis-separated platform collision detection and resolution.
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

  resolvePlayerPlatforms(player, platforms) {
    player.grounded = false;
    player.groundPlatform = null;
    this.resolveHorizontal(player, platforms);
    this.resolveVertical(player, platforms);
  }

  isSafeStandingSpot(player, platform, hazards = []) {
    if (!player.grounded || !platform) {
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
}
