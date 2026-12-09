/**
 * Tracks keyboard and pointer state mapped into the logical game viewport.
 */
export class InputManager {
  constructor(canvas, { logicalWidth = 1280, logicalHeight = 720 } = {}) {
    this.canvas = canvas;
    this.logicalWidth = logicalWidth;
    this.logicalHeight = logicalHeight;
    this.keysDown = new Set();
    this.keysJustPressed = new Set();
    this.pointer = {
      x: logicalWidth / 2,
      y: logicalHeight / 2,
      down: false,
      justPressed: false,
      justReleased: false,
      rightJustPressed: false,
      moved: false,
    };

    this._onKeyDown = this._onKeyDown.bind(this);
    this._onKeyUp = this._onKeyUp.bind(this);
    this._onPointerMove = this._onPointerMove.bind(this);
    this._onPointerDown = this._onPointerDown.bind(this);
    this._onPointerUp = this._onPointerUp.bind(this);
    this._onContextMenu = this._onContextMenu.bind(this);
    this._onBlur = this._onBlur.bind(this);
  }

  setLogicalSize(width, height) {
    this.logicalWidth = width;
    this.logicalHeight = height;
  }

  attach() {
    window.addEventListener('keydown', this._onKeyDown);
    window.addEventListener('keyup', this._onKeyUp);
    window.addEventListener('blur', this._onBlur);
    this.canvas.addEventListener('pointermove', this._onPointerMove);
    this.canvas.addEventListener('pointerdown', this._onPointerDown);
    this.canvas.addEventListener('contextmenu', this._onContextMenu);
    window.addEventListener('pointerup', this._onPointerUp);
  }

  detach() {
    window.removeEventListener('keydown', this._onKeyDown);
    window.removeEventListener('keyup', this._onKeyUp);
    window.removeEventListener('blur', this._onBlur);
    this.canvas.removeEventListener('pointermove', this._onPointerMove);
    this.canvas.removeEventListener('pointerdown', this._onPointerDown);
    this.canvas.removeEventListener('contextmenu', this._onContextMenu);
    window.removeEventListener('pointerup', this._onPointerUp);
  }

  isDown(code) {
    return typeof code === 'string' && this.keysDown.has(code);
  }

  wasPressed(code) {
    return typeof code === 'string' && this.keysJustPressed.has(code);
  }

  reset() {
    this.keysDown.clear();
    this.keysJustPressed.clear();
    this.pointer.down = false;
    this.pointer.justPressed = false;
    this.pointer.justReleased = false;
    this.pointer.rightJustPressed = false;
    this.pointer.moved = false;
  }

  endFrame() {
    this.keysJustPressed.clear();
    this.pointer.justPressed = false;
    this.pointer.justReleased = false;
    this.pointer.rightJustPressed = false;
    this.pointer.moved = false;
  }

  _updatePointerCoords(event) {
    if (!event || !Number.isFinite(event.clientX) || !Number.isFinite(event.clientY)) {
      return;
    }
    const rect = this.canvas?.getBoundingClientRect?.();
    const contentWidth = this.canvas?.clientWidth > 0 ? this.canvas.clientWidth : rect?.width || 0;
    const contentHeight = this.canvas?.clientHeight > 0 ? this.canvas.clientHeight : rect?.height || 0;
    if (!rect || contentWidth <= 0 || contentHeight <= 0) {
      return;
    }
    const originX = rect.left + (this.canvas?.clientLeft || 0);
    const originY = rect.top + (this.canvas?.clientTop || 0);
    const nextX = ((event.clientX - originX) / contentWidth) * this.logicalWidth;
    const nextY = ((event.clientY - originY) / contentHeight) * this.logicalHeight;
    if (!Number.isFinite(nextX) || !Number.isFinite(nextY)) {
      return;
    }
    this.pointer.x = Math.max(0, Math.min(this.logicalWidth, nextX));
    this.pointer.y = Math.max(0, Math.min(this.logicalHeight, nextY));
    this.pointer.moved = true;
  }

  _onKeyDown(event) {
    if (!event || typeof event.code !== 'string' || !event.code) {
      return;
    }
    if (!this.keysDown.has(event.code)) {
      this.keysJustPressed.add(event.code);
    }
    this.keysDown.add(event.code);
  }

  _onKeyUp(event) {
    if (!event || typeof event.code !== 'string' || !event.code) {
      return;
    }
    this.keysDown.delete(event.code);
  }

  _onPointerMove(event) {
    this._updatePointerCoords(event);
  }

  _onPointerDown(event) {
    if (!event) {
      return;
    }
    this._updatePointerCoords(event);
    if (event.button === 2) {
      this.pointer.rightJustPressed = true;
      return;
    }
    if (event.button === 0) {
      this.pointer.down = true;
      this.pointer.justPressed = true;
    }
  }

  _onPointerUp(event) {
    if (!event) {
      return;
    }
    this._updatePointerCoords(event);
    if (event.button === 0) {
      this.pointer.down = false;
      this.pointer.justReleased = true;
    }
  }

  _onContextMenu(event) {
    event?.preventDefault?.();
  }

  _onBlur() {
    this.reset();
  }
}
