import { PALETTE, drawGlow } from '../effects/Theme.js';

/**
 * Playable steampunk sky-surveyor with copper pressure pack and cyan optical goggles.
 */
export class Player {
  constructor({ x = 120, y = 420 } = {}) {
    this.x = x;
    this.y = y;
    this.vx = 0;
    this.vy = 0;
    this.width = 28;
    this.height = 42;
    this.moveSpeed = 270;
    this.jumpSpeed = 460;
    this.grounded = false;
    this.facing = 1;
  }

  handleInput(input) {
    const left = input.isDown('KeyA') || input.isDown('ArrowLeft');
    const right = input.isDown('KeyD') || input.isDown('ArrowRight');
    const jump =
      input.wasPressed('Space') ||
      input.wasPressed('KeyW') ||
      input.wasPressed('ArrowUp');

    const dir = (right ? 1 : 0) - (left ? 1 : 0);
    if (dir !== 0) {
      this.facing = dir;
    }

    if (this.grounded) {
      this.vx = dir * this.moveSpeed;
    } else if (dir !== 0) {
      this.vx += dir * 18;
      this.vx = Math.max(-360, Math.min(360, this.vx));
    }

    if (jump && this.grounded) {
      this.vy = -this.jumpSpeed;
      this.grounded = false;
    }
  }

  getBounds() {
    return {
      x: this.x - this.width / 2,
      y: this.y - this.height / 2,
      width: this.width,
      height: this.height,
    };
  }

  render(ctx) {
    const b = this.getBounds();
    const t = performance.now() * 0.005;
    const flutter = Math.sin(t + this.x * 0.05) * 3;

    ctx.save();

    // Subtle ground contact shadow
    if (this.grounded) {
      ctx.fillStyle = 'rgba(8, 14, 28, 0.4)';
      ctx.beginPath();
      ctx.ellipse(this.x, b.y + b.height + 1, 14, 4, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    // Wind-fluttering surveyor scarf
    ctx.fillStyle = PALETTE.copper;
    ctx.beginPath();
    ctx.moveTo(this.x - this.facing * 4, b.y + 13);
    ctx.lineTo(this.x - this.facing * 20, b.y + 10 + flutter);
    ctx.lineTo(this.x - this.facing * 17, b.y + 18 + flutter);
    ctx.closePath();
    ctx.fill();

    // Copper winch backpack cylinder
    const packX = this.facing > 0 ? b.x - 5 : b.x + b.width - 3;
    ctx.fillStyle = PALETTE.copper;
    ctx.strokeStyle = PALETTE.brassGold;
    ctx.lineWidth = 1.4;
    ctx.fillRect(packX, b.y + 14, 8, 18);
    ctx.strokeRect(packX, b.y + 14, 8, 18);

    // Coat & harness body
    const coatGrad = ctx.createLinearGradient(b.x, b.y, b.x, b.y + b.height);
    coatGrad.addColorStop(0, PALETTE.cloudWhite);
    coatGrad.addColorStop(0.35, '#2E4C7D');
    coatGrad.addColorStop(1, PALETTE.deepNavy);
    ctx.fillStyle = coatGrad;
    ctx.strokeStyle = PALETTE.brassGold;
    ctx.lineWidth = 1.8;
    ctx.fillRect(b.x, b.y, b.width, b.height);
    ctx.strokeRect(b.x, b.y, b.width, b.height);

    // Brass surveyor belt
    ctx.fillStyle = PALETTE.brassGold;
    ctx.fillRect(b.x + 1, b.y + 24, b.width - 2, 4);

    // Glowing cyan optical visor goggles
    drawGlow(ctx, this.x + this.facing * 3, b.y + 10, 12, PALETTE.crystalCyan, 0.32);
    ctx.fillStyle = PALETTE.brassGold;
    ctx.fillRect(b.x + 4, b.y + 6, b.width - 8, 9);
    ctx.fillStyle = PALETTE.crystalCyan;
    ctx.fillRect(b.x + 6, b.y + 8, b.width - 12, 5);

    ctx.restore();
  }
}
