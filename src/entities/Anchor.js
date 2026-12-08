/**
 * Fixed grapple anchor point that the harpoon winch can latch onto.
 */
export class Anchor {
  constructor({ x, y, radius = 10 }) {
    this.x = x;
    this.y = y;
    this.radius = radius;
  }

  render(ctx) {
    ctx.save();
    ctx.fillStyle = '#0d1b2a';
    ctx.strokeStyle = '#f4b942';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(this.x, this.y, this.radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#4cc9f0';
    ctx.beginPath();
    ctx.arc(this.x, this.y, 4, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
}
