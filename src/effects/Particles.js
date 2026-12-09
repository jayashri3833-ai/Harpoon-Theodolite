import { PALETTE } from './Theme.js';

/**
 * Lightweight 2D particle emitter for brass sparks, crystal motes, and atmospheric bursts.
 */
export class Particles {
  constructor() {
    this.items = [];
  }

  emitBurst(x, y, color = PALETTE.brassGold, count = 12) {
    for (let i = 0; i < count; i += 1) {
      const angle = (Math.PI * 2 * i) / count + Math.random() * 0.4;
      const speed = 65 + Math.random() * 145;
      const life = 0.45 + Math.random() * 0.3;
      this.items.push({
        x,
        y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        life,
        maxLife: life,
        size: 2.5 + Math.random() * 3,
        color,
      });
    }
  }

  update(dt) {
    for (let i = this.items.length - 1; i >= 0; i -= 1) {
      const p = this.items[i];
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vy += 90 * dt;
      p.life -= dt;
      if (p.life <= 0) {
        this.items.splice(i, 1);
      }
    }
  }

  clear() {
    this.items.length = 0;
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
