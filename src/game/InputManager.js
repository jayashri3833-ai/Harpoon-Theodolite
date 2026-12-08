/**
 * Tracks keyboard and pointer state relative to the game canvas.
 */
export class InputManager {
  constructor(canvas) {
    this.canvas = canvas;
    this.keysDown = new Set();
    this.keysJustPressed = new Set();
    this.pointer = {
      x: canvas.width / 2,
      y: canvas.height / 2,
      down: false,
      justPressed: false,
      justReleased: false,
    };

    this._onKeyDown = this._onKeyDown.bind(this);
    this._onKeyUp = this._onKeyUp.bind(this);
    this._onPointerMove = this._onPointerMove.bind(this);
    this._onPointerDown = this._onPointerDown.bind(this);
    this._onPointerUp = this._onPointerUp.bind(this);
    this._onBlur = this._onBlur.bind(this);
  }

  attach() {
    window.addEventListener('keydown', this._onKeyDown);
    window.addEventListener('keyup', this._onKeyUp);
    window.addEventListener('blur', this._onBlur);
    this.canvas.addEventListener('pointermove', this._onPointerMove);
    this.canvas.addEventListener('pointerdown', this._onPointerDown);
    window.addEventListener('pointerup', this._onPointerUp);
  }

  detach() {
    window.removeEventListener('keydown', this._onKeyDown);
    window.removeEventListener('keyup', this._onKeyUp);
    window.removeEventListener('blur', this._onBlur);
    this.canvas.removeEventListener('pointermove', this._onPointerMove);
    this.canvas.removeEventListener('pointerdown', this._onPointerDown);
    window.removeEventListener('pointerup', this._onPointerUp);
  }

  isDown(code) {
    return this.keysDown.has(code);
  }

  wasPressed(code) {
    return this.keysJustPressed.has(code);
  }

  endFrame() {
    this.keysJustPressed.clear();
    this.pointer.justPressed = false;
    this.pointer.justReleased = false;
  }

  _updatePointerCoords(event) {
    const rect = this.canvas.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) {
      return;
    }
    this.pointer.x = ((event.clientX - rect.left) / rect.width) * this.canvas.width;
    this.pointer.y = ((event.clientY - rect.top) / rect.height) * this.canvas.height;
  }

  _onKeyDown(event) {
    if (!this.keysDown.has(event.code)) {
      this.keysJustPressed.add(event.code);
    }
    this.keysDown.add(event.code);
  }

  _onKeyUp(event) {
    this.keysDown.delete(event.code);
  }

  _onPointerMove(event) {
    this._updatePointerCoords(event);
  }

  _onPointerDown(event) {
    this._updatePointerCoords(event);
    this.pointer.down = true;
    this.pointer.justPressed = true;
  }

  _onPointerUp(event) {
    this._updatePointerCoords(event);
    this.pointer.down = false;
    this.pointer.justReleased = true;
  }

  _onBlur() {
    this.keysDown.clear();
    this.keysJustPressed.clear();
    this.pointer.down = false;
  }
}
