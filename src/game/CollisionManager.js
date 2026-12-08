/**
 * Provides AABB and segment collision detection and resolution utilities.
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

  resolvePlayerPlatforms(player, platforms) {
    player.grounded = false;
    const box = player.getBounds();

    for (const platform of platforms) {
      if (!this.intersectsAABB(box, platform)) {
        continue;
      }

      const overlapLeft = box.x + box.width - platform.x;
      const overlapRight = platform.x + platform.width - box.x;
      const overlapTop = box.y + box.height - platform.y;
      const overlapBottom = platform.y + platform.height - box.y;

      const minOverlap = Math.min(overlapLeft, overlapRight, overlapTop, overlapBottom);

      if (minOverlap === overlapTop && player.vy >= 0) {
        player.y = platform.y - player.height / 2;
        player.vy = 0;
        player.grounded = true;
      } else if (minOverlap === overlapBottom && player.vy < 0) {
        player.y = platform.y + platform.height + player.height / 2;
        player.vy = 0;
      } else if (minOverlap === overlapLeft) {
        player.x = platform.x - player.width / 2;
        player.vx = 0;
      } else if (minOverlap === overlapRight) {
        player.x = platform.x + platform.width + player.width / 2;
        player.vx = 0;
      }

      box.x = player.x - player.width / 2;
      box.y = player.y - player.height / 2;
    }
  }
}
