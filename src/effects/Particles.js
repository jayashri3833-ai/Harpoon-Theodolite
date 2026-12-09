import { PALETTE } from './Theme.js';

const MAX_PARTICLES = 180;

/**
 * Lightweight 2D particle emitter using swap-and-pop removal and object pooling
 * to minimize per-frame GC allocations.
 */
export class Particles {
  constructor() {
    this.items = [];
    this.pool = [];
  }

  emitBurst(x, y, color = PALETTE.brassGold, count = 12) {
    for (let i = 0; i < count; i += 1) {
      if (this.items.length >= MAX_PARTICLES) {
        const recycled = this.items.shift();
        this.pool.push(recycled);
      }
      const angle = (Math.PI * 2 * i) / count + Math.random() * 0.4;
      const speed = 65 + Math.random() * 145;
      const life = 0.45 + Math.random() * 0.3;
      const p = this.pool.pop() || {};
      p.x = x;
      p.y = y;
      p.vx = Math.cos(angle) * speed;
      p.vy = Math.sin(angle) * speed;
      p.life = life;
      p.maxLife = life;
      p.size = 2.5 + Math.random() * 3;
      p.color = color;
      this.items.push(p);
    }
  }

  update(dt) {
    let i = this.items.length - 1;
    while (i >= 0) {
      const p = this.items[i];
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vy += 90 * dt;
      p.life -= dt;
      if (p.life <= 0) {
        const lastIdx = this.items.length - 1;
        this.pool.push(p);
        if (i !== lastIdx) {
          this.items[i] = this.items[lastIdx];
        }
        this.items.pop();
      }
      i -= 1;
    }
  }

  clear() {
    while (this.items.length > 0) {
      this.pool.push(this.items.pop());
    }
  }

  render(ctx) {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (const p of this.items) {
      const alpha = Math.max(0, p.life / p.maxLife);
      ctx.globalAlpha = alpha * 0.24;
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size * 2.5, 0, Math.PI * 2);
      ctx.fill();

      ctx.globalAlpha = alpha * 0.45;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size * 1.45, 0, Math.PI * 2);
      ctx.fill();

      ctx.globalAlpha = alpha;
      ctx.fillStyle = PALETTE.cloudWhite;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size * 0.6, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }
}
