/**
 * Playable surveyor character with horizontal movement and jumping.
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
  }

  handleInput(input) {
    const left = input.isDown('KeyA') || input.isDown('ArrowLeft');
    const right = input.isDown('KeyD') || input.isDown('ArrowRight');
    const jump =
      input.wasPressed('Space') ||
      input.wasPressed('KeyW') ||
      input.wasPressed('ArrowUp');

    const dir = (right ? 1 : 0) - (left ? 1 : 0);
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
    ctx.save();
    ctx.fillStyle = '#e0e1dd';
    ctx.strokeStyle = '#f4b942';
    ctx.lineWidth = 2;
    ctx.fillRect(b.x, b.y, b.width, b.height);
    ctx.strokeRect(b.x, b.y, b.width, b.height);

    // Visor
    ctx.fillStyle = '#4cc9f0';
    ctx.fillRect(b.x + 6, b.y + 8, b.width - 12, 8);
    ctx.restore();
  }
}
