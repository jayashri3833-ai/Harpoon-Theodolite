(() => {
'use strict';
// --- src/game/GameLoop.js ---
/**
 * Fixed-timestep animation loop driven by requestAnimationFrame.
 * Prevents gameplay speed from depending on monitor refresh rate or frame spikes.
 */
class GameLoop {
  constructor({ fixedDelta = 1 / 60, maxFrameDelta = 0.1, maxSubSteps = 5, onUpdate, onRender }) {
    this.fixedDelta = fixedDelta;
    this.maxFrameDelta = maxFrameDelta;
    this.maxSubSteps = maxSubSteps;
    this.onUpdate = onUpdate;
    this.onRender = onRender;

    this.rafId = null;
    this.running = false;
    this.lastTime = 0;
    this.accumulator = 0;
    this.tickCount = 0;
    this.fps = 60;
    this._fpsFrames = 0;
    this._fpsTimer = 0;
    this._tick = this._tick.bind(this);
  }

  start() {
    if (this.running) {
      return;
    }
    this.running = true;
    this.resetClock();
    this.rafId = requestAnimationFrame(this._tick);
  }

  stop() {
    if (!this.running) {
      return;
    }
    this.running = false;
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
  }

  resetClock() {
    this.lastTime = performance.now();
    this.accumulator = 0;
  }

  _tick(now) {
    if (!this.running) {
      return;
    }

    const rawDelta = Math.max(0, (now - this.lastTime) / 1000);
    const frameSeconds = Math.min(rawDelta, this.maxFrameDelta);
    this.lastTime = now;
    this.accumulator += frameSeconds;

    this._fpsFrames += 1;
    this._fpsTimer += rawDelta;
    if (this._fpsTimer >= 0.5) {
      this.fps = Math.round(this._fpsFrames / this._fpsTimer);
      this._fpsFrames = 0;
      this._fpsTimer = 0;
    }

    let steps = 0;
    while (this.accumulator >= this.fixedDelta && steps < this.maxSubSteps) {
      this.onUpdate(this.fixedDelta);
      this.accumulator -= this.fixedDelta;
      this.tickCount += 1;
      steps += 1;
    }

    // Discard excess backlog if CPU cannot keep up to prevent spiral-of-death.
    if (steps >= this.maxSubSteps) {
      this.accumulator = 0;
    }

    const alpha = this.accumulator / this.fixedDelta;
    this.onRender(alpha);

    this.rafId = requestAnimationFrame(this._tick);
  }
}
// --- src/game/GameState.js ---
/**
 * Top-level finite states for Harpoon Theodolite.
 */
const GameStates = Object.freeze({
  LOADING: 'LOADING',
  MENU: 'MENU',
  LEVEL_SELECT: 'LEVEL_SELECT',
  PLAYING: 'PLAYING',
  PAUSED: 'PAUSED',
  VICTORY: 'VICTORY',
  FINAL_VICTORY: 'FINAL_VICTORY',
  GAME_OVER: 'GAME_OVER',
  SETTINGS: 'SETTINGS',
  TUTORIAL: 'TUTORIAL',
  CREDITS: 'CREDITS',
});

const VALID_TRANSITIONS = Object.freeze({
  [GameStates.LOADING]: new Set([GameStates.MENU, GameStates.PLAYING]),
  [GameStates.MENU]: new Set([
    GameStates.LOADING,
    GameStates.LEVEL_SELECT,
    GameStates.PLAYING,
    GameStates.TUTORIAL,
    GameStates.SETTINGS,
    GameStates.CREDITS,
  ]),
  [GameStates.LEVEL_SELECT]: new Set([
    GameStates.MENU,
    GameStates.PLAYING,
    GameStates.LOADING,
  ]),
  [GameStates.PLAYING]: new Set([
    GameStates.PAUSED,
    GameStates.VICTORY,
    GameStates.FINAL_VICTORY,
    GameStates.GAME_OVER,
    GameStates.TUTORIAL,
    GameStates.MENU,
    GameStates.LEVEL_SELECT,
  ]),
  [GameStates.PAUSED]: new Set([
    GameStates.PLAYING,
    GameStates.TUTORIAL,
    GameStates.SETTINGS,
    GameStates.LEVEL_SELECT,
    GameStates.MENU,
  ]),
  [GameStates.VICTORY]: new Set([
    GameStates.PLAYING,
    GameStates.LEVEL_SELECT,
    GameStates.MENU,
  ]),
  [GameStates.FINAL_VICTORY]: new Set([
    GameStates.PLAYING,
    GameStates.LEVEL_SELECT,
    GameStates.CREDITS,
    GameStates.MENU,
  ]),
  [GameStates.GAME_OVER]: new Set([
    GameStates.PLAYING,
    GameStates.LEVEL_SELECT,
    GameStates.MENU,
  ]),
  [GameStates.SETTINGS]: new Set([
    GameStates.MENU,
    GameStates.PAUSED,
    GameStates.PLAYING,
  ]),
  [GameStates.TUTORIAL]: new Set([
    GameStates.MENU,
    GameStates.PLAYING,
    GameStates.PAUSED,
  ]),
  [GameStates.CREDITS]: new Set([
    GameStates.MENU,
    GameStates.FINAL_VICTORY,
  ]),
});

const VALID_STATE_VALUES = new Set(Object.values(GameStates));

/**
 * Manages active game state transitions with strict validation and subscriber notifications.
 */
class GameState {
  constructor(initialState = GameStates.LOADING) {
    this.current = VALID_STATE_VALUES.has(initialState)
      ? initialState
      : GameStates.LOADING;
    this.previous = null;
    this.listeners = new Set();
  }

  isValid(state) {
    return VALID_STATE_VALUES.has(state);
  }

  canTransition(nextState) {
    if (!this.isValid(nextState)) {
      return false;
    }
    if (this.current === nextState) {
      return false;
    }
    const allowed = VALID_TRANSITIONS[this.current];
    return !allowed || allowed.has(nextState);
  }

  set(nextState, { force = false } = {}) {
    if (!this.isValid(nextState)) {
      console.warn(`[GameState] Ignored invalid state: ${String(nextState)}`);
      return false;
    }
    if (this.current === nextState) {
      return false;
    }
    if (!force && !this.canTransition(nextState)) {
      console.warn(
        `[GameState] Blocked disallowed transition: ${this.current} -> ${nextState}`
      );
      return false;
    }

    this.previous = this.current;
    this.current = nextState;
    for (const listener of this.listeners) {
      try {
        listener(this.current, this.previous);
      } catch (err) {
        console.error('[GameState] Listener error:', err);
      }
    }
    return true;
  }

  is(state) {
    return this.current === state;
  }

  onChange(listener) {
    if (typeof listener !== 'function') {
      return () => {};
    }
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }
}
// --- src/game/InputManager.js ---
/**
 * Tracks keyboard and pointer state mapped into the logical game viewport.
 */
class InputManager {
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
// --- src/game/PhysicsEngine.js ---
/**
 * Handles 2D kinematics, gravity integration, surface friction, air drag,
 * moving platform carrying, sub-stepped movement, and elastic tether tension forces.
 */
class PhysicsEngine {
  constructor({
    gravity = 980,
    maxFallSpeed = 900,
    maxTetherStretch = 68,
    groundFriction = 14,
    airDrag = 0.45,
  } = {}) {
    this.gravity = gravity;
    this.maxFallSpeed = maxFallSpeed;
    this.maxTetherStretch = maxTetherStretch;
    this.groundFriction = groundFriction;
    this.airDrag = airDrag;
  }

  integrateBody(body, dt) {
    if (body.affectedByGravity !== false) {
      body.vy = Math.min(body.vy + this.gravity * dt, this.maxFallSpeed);
    }
    body.x += body.vx * dt;
    body.y += body.vy * dt;
  }

  /**
   * Applies ground surface friction when grounded with no horizontal acceleration,
   * or subtle air drag when airborne.
   */
  applyFrictionAndDrag(player, dt, isMovingInput = false) {
    if (player.grounded && !isMovingInput) {
      const surfaceFactor = player.groundPlatform?.friction ?? 1.0;
      const damping = Math.exp(-this.groundFriction * surfaceFactor * dt);
      player.vx *= damping;
      if (Math.abs(player.vx) < 4) {
        player.vx = 0;
      }
    } else if (!player.grounded) {
      const drag = Math.exp(-this.airDrag * dt);
      player.vx *= drag;
    }
  }

  /**
   * Moves the player with moving-platform carrying, sub-stepped axis-separated
   * platform/bridge collision resolution, and elastic spring-tension tether forces.
   */
  stepPlayer(
    player,
    dt,
    platforms,
    collisions,
    winch = null,
    viaducts = [],
    worldWidth = Infinity,
    wind = null
  ) {
    const wasGrounded = player.grounded;
    const prevGround = player.groundPlatform;
    const preVy = player.vy;

    // Carry player smoothly with moving platform before integrating step
    if (wasGrounded && prevGround && (prevGround.deltaX || prevGround.deltaY)) {
      player.x += prevGround.deltaX || 0;
      player.y += prevGround.deltaY || 0;
    }

    if (player.affectedByGravity !== false) {
      player.vy = Math.min(player.vy + this.gravity * dt, this.maxFallSpeed);
    }

    if (!player.grounded && wind && (wind.x || wind.y)) {
      player.vx += (wind.x || 0) * 0.42 * dt;
      player.vy += (wind.y || 0) * 0.22 * dt;
    }

    const totalDx = player.vx * dt;
    const totalDy = player.vy * dt;
    const maxMove = Math.max(Math.abs(totalDx), Math.abs(totalDy));
    const subSteps = Math.max(1, Math.ceil(maxMove / 10));
    const stepDt = dt / subSteps;

    player.grounded = false;
    player.groundPlatform = null;

    const anchor = winch?.attachedAnchor || null;
    const restLength = winch?.restLength || 0;
    const stiffness = winch?.stiffness || 45;

    for (let i = 0; i < subSteps; i += 1) {
      if (anchor) {
        this.applyElasticTetherForce(player, anchor, restLength, stiffness, stepDt);
      }

      player.x += player.vx * stepDt;
      collisions.resolveHorizontal(player, platforms);

      if (Number.isFinite(worldWidth)) {
        const minX = player.width / 2;
        const maxX = worldWidth - player.width / 2;
        if (player.x < minX) {
          player.x = minX;
          player.vx = Math.max(0, player.vx);
        } else if (player.x > maxX) {
          player.x = maxX;
          player.vx = Math.min(0, player.vx);
        }
      }

      const prevFootY = player.y + player.height / 2;
      player.y += player.vy * stepDt;
      collisions.resolveVertical(player, platforms);
      collisions.resolveLaserBridges(player, prevFootY, viaducts);

      if (anchor) {
        const clamped = this.applyTetherConstraint(
          player,
          anchor,
          restLength + this.maxTetherStretch
        );
        if (clamped) {
          collisions.resolveHorizontal(player, platforms);
          const clampedFootY = player.y + player.height / 2;
          collisions.resolveVertical(player, platforms);
          collisions.resolveLaserBridges(player, clampedFootY, viaducts);
        }
      }
    }

    if (winch && anchor) {
      winch.recomputeTension(player);
    }

    // Clamp extreme velocities and guard against non-finite integration spikes
    const maxSpeed = 1050;
    if (!Number.isFinite(player.vx)) {
      player.vx = 0;
    } else if (Math.abs(player.vx) > maxSpeed) {
      player.vx = Math.sign(player.vx) * maxSpeed;
    }
    if (!Number.isFinite(player.vy)) {
      player.vy = 0;
    } else if (Math.abs(player.vy) > maxSpeed) {
      player.vy = Math.sign(player.vy) * maxSpeed;
    }

    const justLanded = !wasGrounded && player.grounded;
    return {
      justLanded,
      impactSpeed: justLanded ? Math.max(0, preVy) : 0,
    };
  }

  /**
   * Applies Hooke's law tension T = k * max(0, currentLength - restLength)
   * along the cable axis with radial damping so swings stay crisp.
   */
  applyElasticTetherForce(body, anchor, restLength, stiffness, dt) {
    const dx = body.x - anchor.x;
    const dy = body.y - anchor.y;
    const dist = Math.hypot(dx, dy);

    if (dist <= restLength || dist === 0) {
      return 0;
    }

    const nx = dx / dist;
    const ny = dy / dist;
    const extension = dist - restLength;
    const tension = stiffness * extension;

    const springAccel = tension * 1.15;
    body.vx -= nx * springAccel * dt;
    body.vy -= ny * springAccel * dt;

    const radialVel = body.vx * nx + body.vy * ny;
    if (radialVel > 0) {
      const damp = Math.min(1, 16 * dt);
      body.vx -= radialVel * damp * nx;
      body.vy -= radialVel * damp * ny;
    }

    return tension;
  }

  applyTetherConstraint(body, anchor, maxLength) {
    const dx = body.x - anchor.x;
    const dy = body.y - anchor.y;
    const dist = Math.hypot(dx, dy);

    if (dist <= maxLength || dist === 0) {
      return false;
    }

    const nx = dx / dist;
    const ny = dy / dist;
    body.x = anchor.x + nx * maxLength;
    body.y = anchor.y + ny * maxLength;

    const radialVel = body.vx * nx + body.vy * ny;
    if (radialVel > 0) {
      body.vx -= radialVel * nx;
      body.vy -= radialVel * ny;
    }
    return true;
  }
}
// --- src/game/CollisionManager.js ---
/**
 * Provides AABB, circle-AABB, swept segment, axis-separated platform resolution,
 * moving platform carrying, walkable laser bridge collision, anchor contact detection,
 * and tether obstruction checks.
 */
class CollisionManager {
  intersectsAABB(a, b) {
    return (
      a.x < b.x + b.width &&
      a.x + a.width > b.x &&
      a.y < b.y + b.height &&
      a.y + a.height > b.y
    );
  }

  intersectsCircleAABB(circle, rect) {
    const closestX = Math.max(rect.x, Math.min(circle.x, rect.x + rect.width));
    const closestY = Math.max(rect.y, Math.min(circle.y, rect.y + rect.height));
    const dx = circle.x - closestX;
    const dy = circle.y - closestY;
    return dx * dx + dy * dy <= circle.radius * circle.radius;
  }

  segmentIntersectsCircle(x1, y1, x2, y2, circle) {
    const dx = x2 - x1;
    const dy = y2 - y1;
    const lenSq = dx * dx + dy * dy;
    if (lenSq === 0) {
      return Math.hypot(circle.x - x1, circle.y - y1) <= circle.radius;
    }
    const t = Math.max(0, Math.min(1, ((circle.x - x1) * dx + (circle.y - y1) * dy) / lenSq));
    const projX = x1 + t * dx;
    const projY = y1 + t * dy;
    return Math.hypot(circle.x - projX, circle.y - projY) <= circle.radius;
  }

  resolveHorizontal(player, platforms) {
    const box = player.getBounds();
    for (const platform of platforms) {
      if (platform.isSolid && !platform.isSolid()) {
        continue;
      }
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
      if (platform.isSolid && !platform.isSolid()) {
        continue;
      }
      if (!this.intersectsAABB(box, platform)) {
        continue;
      }
      const overlapTop = box.y + box.height - platform.y;
      const overlapBottom = platform.y + platform.height - box.y;
      const platformRising = (platform.deltaY || 0) < 0;

      if (overlapTop <= overlapBottom && (player.vy >= 0 || platformRising)) {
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
   * Inactive bridges are skipped so they never support the player.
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

  /**
   * Detects physical overlap between the player and anchors (including Phase 09 crystal anchors).
   */
  checkAnchorCollisions(player, anchors = []) {
    const box = player.getBounds();
    const touched = [];
    const newlyTouched = [];

    for (const anchor of anchors) {
      if (anchor.isAvailable && !anchor.isAvailable()) {
        anchor._playerTouching = false;
        continue;
      }
      const circle = anchor.getCollisionCircle
        ? anchor.getCollisionCircle()
        : { x: anchor.x, y: anchor.y, radius: anchor.radius || 11 };

      const hit = this.intersectsCircleAABB(circle, box);
      if (hit) {
        touched.push(anchor);
        if (!anchor._playerTouching) {
          anchor._playerTouching = true;
          newlyTouched.push(anchor);
        }
      } else {
        anchor._playerTouching = false;
      }
    }

    return { touched, newlyTouched };
  }

  /**
   * Checks whether an active tether segment intersects any solid platform.
   */
  checkTetherPlatformCollision(player, anchor, platforms = []) {
    if (!player || !anchor) {
      return null;
    }
    for (const platform of platforms) {
      if (this.segmentIntersectsRect(player.x, player.y - 4, anchor.x, anchor.y, platform)) {
        return platform;
      }
    }
    return null;
  }

  resolvePlayerPlatforms(player, platforms) {
    player.grounded = false;
    player.groundPlatform = null;
    this.resolveHorizontal(player, platforms);
    this.resolveVertical(player, platforms);
  }

  isSafeStandingSpot(player, platform, hazards = []) {
    if (!player.grounded || !platform || platform.mode === 'bridge' || platform.isMoving) {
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
    if (rect.isSolid && !rect.isSolid()) {
      return false;
    }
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
// --- src/game/Camera.js ---
/**
 * Viewport camera with smooth tracking, world bounds clamping, and screen shake.
 */
class Camera {
  constructor({ viewportWidth = 1280, viewportHeight = 720 } = {}) {
    this.viewportWidth = viewportWidth;
    this.viewportHeight = viewportHeight;
    this.x = 0;
    this.y = 0;
    this.bounds = { width: viewportWidth, height: viewportHeight };
    this.shakeTimer = 0;
    this.shakeIntensity = 0;
  }

  setBounds(width, height) {
    this.bounds.width = Math.max(width, this.viewportWidth);
    this.bounds.height = Math.max(height, this.viewportHeight);
  }

  shake(intensity = 6, duration = 0.2) {
    this.shakeIntensity = intensity;
    this.shakeTimer = duration;
  }

  follow(target, dt) {
    const desiredX = target.x - this.viewportWidth / 2;
    const desiredY = target.y - this.viewportHeight / 2;
    const smoothing = 1 - Math.exp(-8 * dt);

    this.x += (desiredX - this.x) * smoothing;
    this.y += (desiredY - this.y) * smoothing;

    this.x = Math.max(0, Math.min(this.x, this.bounds.width - this.viewportWidth));
    this.y = Math.max(0, Math.min(this.y, this.bounds.height - this.viewportHeight));

    if (this.shakeTimer > 0) {
      this.shakeTimer = Math.max(0, this.shakeTimer - dt);
    }
  }

  screenToWorld(screenX, screenY) {
    return {
      x: screenX + this.x,
      y: screenY + this.y,
    };
  }

  applyTransform(ctx) {
    let offsetX = 0;
    let offsetY = 0;
    if (this.shakeTimer > 0) {
      offsetX = (Math.random() * 2 - 1) * this.shakeIntensity;
      offsetY = (Math.random() * 2 - 1) * this.shakeIntensity;
    }
    ctx.translate(-Math.round(this.x - offsetX), -Math.round(this.y - offsetY));
  }
}
// --- src/levels/Level1.js ---
const Level1 = {
  id: 'level-1',
  name: 'First Flight',
  subtitle: 'A calm section of sky-whale cloud docks.',
  description:
    'Guided starter stage: practice using the winch-tether theodolite to lay out a straight laser viaduct over the chasm.',
  difficulty: 'Easy',
  worldWidth: 1360,
  worldHeight: 720,
  background: {
    skyTop: '#101C35',
    skyMid: '#1E4676',
    skyLow: '#3D88B8',
    skyHorizon: '#56B9E8',
    glowColor: '#D8A64A',
    accent: '#62E8FF',
    hazeColor: 'rgba(86, 185, 232, 0.16)',
    cloudTint: 'rgba(234, 245, 255, 0.5)',
    cloudShadow: 'rgba(86, 185, 232, 0.15)',
    celestial: 'sun',
    stars: false,
    aurora: false,
    lightning: false,
    windSpeed: 0.75,
  },
  platforms: [
    { x: 60, y: 520, width: 380, height: 56, style: 'cloud-dock' },
    { x: 800, y: 520, width: 480, height: 56, style: 'cloud-dock' },
  ],
  spawn: { x: 180, y: 499 },
  destination: { x: 1120, y: 440, width: 56, height: 80 },
  anchors: [
    { id: 'l1-a1', x: 452, y: 520, type: 'fixed', pairGroup: 'first-flight', label: 'Dock Anchor A' },
    { id: 'l1-a2', x: 788, y: 520, type: 'fixed', pairGroup: 'first-flight', label: 'Dock Anchor B' },
  ],
  tetherConfig: {
    maxRange: 420,
    minLength: 48,
    reelSpeed: 190,
    stiffness: 45,
    maxTension: 2200,
    warningRatio: 0.72,
    overloadDuration: 0.85,
    noSnap: true,
    maxTethers: 0,
  },
  bridges: [],
  crystals: [
    { x: 560, y: 482 },
    { x: 620, y: 462 },
    { x: 680, y: 482 },
  ],
  viaducts: [],
  hazards: [],
  weather: {
    mode: 'clear',
    progressiveFog: false,
    returningFog: false,
    fogDuration: 60,
    wind: null,
  },
  objective: {
    summary: 'Connect Dock Anchors into a Laser Viaduct and reach Destination Dock.',
    guidedTutorial: true,
    requiredBridges: 0,
    requiredSequenceOrder: 0,
    requireOpticalChain: false,
    isFinale: false,
  },
  timeTarget: 60,
  starConditions: {
    oneStar: { label: 'Complete the objective' },
    twoStar: { maxTime: 60, label: 'Clear within 60s' },
    threeStar: {
      maxTime: 60,
      maxTethers: 4,
      maxSnaps: 0,
      minCrystals: 2,
      label: '≤60s, ≤4 tethers, 0 snaps, 2+ crystals',
    },
  },
};
// --- src/levels/Level2.js ---
const Level2 = {
  id: 'level-2',
  name: 'The Fog Challenge',
  subtitle: 'Connect multi-node laser viaducts before drifting fog closes in.',
  description:
    'Advanced multi-node sky-dock traverse: link three straight laser viaducts over deep chasms before fog obscures far targets.',
  difficulty: 'Normal',
  worldWidth: 2040,
  worldHeight: 760,
  background: {
    skyTop: '#151936',
    skyMid: '#3C325C',
    skyLow: '#8C5E58',
    skyHorizon: '#D8A64A',
    glowColor: '#F2CA74',
    accent: '#D8A64A',
    hazeColor: 'rgba(216, 166, 74, 0.28)',
    cloudTint: 'rgba(242, 202, 116, 0.44)',
    cloudShadow: 'rgba(140, 94, 88, 0.26)',
    celestial: 'sunset',
    stars: false,
    aurora: false,
    lightning: false,
    windSpeed: 1.2,
  },
  platforms: [
    { x: 50, y: 560, width: 250, height: 48, style: 'cloud-dock' },
    { x: 560, y: 530, width: 150, height: 44, style: 'cloud-dock' },
    { x: 1010, y: 480, width: 145, height: 44, style: 'cloud-dock' },
    { x: 1465, y: 450, width: 140, height: 40, style: 'cloud-dock' },
    { x: 1640, y: 430, width: 115, height: 32, dx: 28, dy: 0, speed: 1.0 },
    { x: 1790, y: 410, width: 210, height: 48, style: 'cloud-dock' },
  ],
  spawn: { x: 140, y: 539 },
  destination: { x: 1895, y: 330, width: 56, height: 80 },
  anchors: [
    { id: 'l2-n1', x: 312, y: 560, type: 'crystal', label: 'N1' },
    { id: 'l2-n2', x: 548, y: 530, type: 'fixed', label: 'N2' },
    { id: 'l2-n3', x: 722, y: 530, type: 'crystal', label: 'N3' },
    { id: 'l2-n4', x: 998, y: 480, type: 'reinforced', label: 'N4' },
    { id: 'l2-n5', x: 1167, y: 480, type: 'crystal', label: 'N5' },
    { id: 'l2-n6', x: 1453, y: 450, type: 'crystal', label: 'N6' },
    { id: 'l2-g1', x: 860, y: 270, type: 'temporary', duration: 2.6, respawnDelay: 2.5, label: 'Relay' },
    { id: 'l2-g2', x: 1310, y: 245, type: 'moving', dx: 45, dy: 0, speed: 1.3, label: 'Pulley' },
  ],
  tetherConfig: {
    maxRange: 420,
    minLength: 48,
    reelSpeed: 190,
    stiffness: 45,
    maxTension: 2200,
    warningRatio: 0.72,
    overloadDuration: 0.85,
    noSnap: false,
    maxTethers: 0,
  },
  bridges: [],
  crystals: [
    { x: 430, y: 505 },
    { x: 860, y: 385 },
    { x: 1310, y: 420 },
  ],
  viaducts: [],
  hazards: [
    { x: 1515, y: 436, width: 40, height: 14 },
  ],
  weather: {
    mode: 'mist',
    progressiveFog: true,
    returningFog: false,
    fogDuration: 68,
    wind: null,
  },
  objective: {
    summary: 'Connect 3 laser viaducts and reach Destination Dock before fog closes in.',
    guidedTutorial: false,
    requiredBridges: 3,
    requiredSequenceOrder: 0,
    requireOpticalChain: false,
    isFinale: false,
  },
  timeTarget: 65,
  starConditions: {
    oneStar: { label: 'Complete the objective' },
    twoStar: { maxTime: 65, label: 'Clear within 65s' },
    threeStar: {
      maxTime: 65,
      maxTethers: 7,
      maxSnaps: 0,
      minCrystals: 2,
      label: '≤65s, ≤7 tethers, 0 snaps, 2+ crystals',
    },
  },
};
// --- src/levels/Level3.js ---
const Level3 = {
  id: 'level-3',
  name: 'Stormwind Crossing',
  subtitle: 'Compensate for predictable storm gusts across moving cloud platforms.',
  description:
    'Directional crosswinds and periodic storm gusts deflect your harpoon trajectory. Aim upwind and cross the storm chasm.',
  difficulty: 'Medium-Hard',
  worldWidth: 2100,
  worldHeight: 760,
  background: {
    skyTop: '#081022',
    skyMid: '#122244',
    skyLow: '#1F3E6A',
    skyHorizon: '#3B6F99',
    glowColor: '#62E8FF',
    accent: '#56B9E8',
    hazeColor: 'rgba(59, 111, 153, 0.34)',
    cloudTint: 'rgba(122, 152, 188, 0.45)',
    cloudShadow: 'rgba(10, 18, 36, 0.56)',
    celestial: 'sun',
    stars: false,
    aurora: false,
    lightning: true,
    windSpeed: 1.65,
  },
  platforms: [
    { x: 50, y: 560, width: 250, height: 48, style: 'cloud-dock' },
    { x: 460, y: 520, width: 170, height: 40, dx: 45, dy: 0, speed: 0.72, style: 'cloud-dock' },
    { x: 880, y: 490, width: 210, height: 44 },
    { x: 1200, y: 460, width: 155, height: 38, dx: 38, dy: 0, speed: 0.75, style: 'cloud-dock' },
    { x: 1460, y: 450, width: 140, height: 44, style: 'cloud-dock' },
    { x: 1830, y: 410, width: 220, height: 48, style: 'cloud-dock' },
  ],
  spawn: { x: 140, y: 539 },
  destination: { x: 1930, y: 330, width: 56, height: 80 },
  anchors: [
    { id: 'l3-a1', x: 375, y: 295, type: 'reinforced', label: 'A1' },
    { id: 'l3-a2', x: 755, y: 265, type: 'moving', dx: 40, dy: 0, speed: 0.7, label: 'A2' },
    { id: 'l3-a3', x: 1410, y: 230, type: 'temporary', duration: 2.8, respawnDelay: 2.6, label: 'A3' },
    { id: 'l3-c1', x: 1612, y: 450, type: 'crystal', label: 'C1' },
    { id: 'l3-c2', x: 1818, y: 410, type: 'crystal', label: 'C2' },
  ],
  tetherConfig: {
    maxRange: 420,
    minLength: 48,
    reelSpeed: 190,
    stiffness: 45,
    maxTension: 2200,
    warningRatio: 0.72,
    overloadDuration: 0.85,
    noSnap: false,
    maxTethers: 0,
  },
  bridges: [],
  crystals: [
    { x: 375, y: 415 },
    { x: 755, y: 385 },
    { x: 1715, y: 390 },
  ],
  viaducts: [
    { x: 970, y: 270, width: 18, height: 220, period: 3.2, dutyCycle: 0.42, phase: 0 },
  ],
  hazards: [],
  weather: {
    mode: 'storm',
    progressiveFog: false,
    returningFog: false,
    fogDuration: 60,
    wind: {
      baseX: -105,
      baseY: 0,
      gustX: -235,
      gustY: -18,
      cycleDuration: 10.0,
      gustDuration: 2.8,
      warningDuration: 1.8,
    },
  },
  objective: {
    summary: 'Compensate for storm gusts, link C1-C2 viaduct, and reach Destination.',
    guidedTutorial: false,
    requiredBridges: 0,
    requiredSequenceOrder: 0,
    requireOpticalChain: false,
    isFinale: false,
  },
  timeTarget: 85,
  starConditions: {
    oneStar: { label: 'Complete the objective' },
    twoStar: { maxTime: 85, label: 'Clear within 85s' },
    threeStar: {
      maxTime: 85,
      maxTethers: 7,
      maxSnaps: 0,
      minCrystals: 2,
      label: '≤85s, ≤7 tethers, 0 snaps, 2+ crystals',
    },
  },
};
// --- src/levels/Level4.js ---
const Level4 = {
  id: 'level-4',
  name: 'Crystal Resonance',
  subtitle: 'Align reflective crystal prisms to awaken dormant sky bridges.',
  description:
    'Ancient crystal islands hold a multi-step optical relay. Redirect the resonance beam through C1 → C2 → C3 → Core to activate dormant bridge platforms.',
  difficulty: 'Hard',
  worldWidth: 2140,
  worldHeight: 820,
  background: {
    skyTop: '#0B1D2E',
    skyMid: '#154258',
    skyLow: '#266E7C',
    skyHorizon: '#4EB0B8',
    glowColor: '#62E8FF',
    accent: '#4CE8B8',
    hazeColor: 'rgba(98, 232, 255, 0.24)',
    cloudTint: 'rgba(234, 245, 255, 0.42)',
    cloudShadow: 'rgba(21, 66, 88, 0.28)',
    celestial: 'sun',
    stars: false,
    aurora: true,
    lightning: false,
    windSpeed: 1.15,
  },
  platforms: [
    { x: 60, y: 620, width: 300, height: 52, style: 'crystal-ruin' },
    { x: 520, y: 560, width: 250, height: 48, style: 'crystal-ruin' },
    { id: 'dormant-1', x: 825, y: 505, width: 235, height: 34, dormant: true, style: 'crystal-bridge' },
    { x: 1120, y: 480, width: 240, height: 48, style: 'crystal-ruin' },
    { id: 'dormant-2', x: 1415, y: 430, width: 285, height: 34, dormant: true, style: 'crystal-bridge' },
    { x: 1760, y: 390, width: 300, height: 52, style: 'crystal-ruin' },
  ],
  spawn: { x: 160, y: 599 },
  destination: { x: 1940, y: 310, width: 56, height: 80 },
  anchors: [
    { id: 'l4-a1', x: 435, y: 360, type: 'fixed', label: 'A1' },
    { id: 'l4-a2', x: 940, y: 290, type: 'reinforced', label: 'A2' },
  ],
  tetherConfig: {
    maxRange: 420,
    minLength: 48,
    reelSpeed: 190,
    stiffness: 45,
    maxTension: 2200,
    warningRatio: 0.72,
    overloadDuration: 0.85,
    noSnap: false,
    maxTethers: 0,
  },
  opticalEmitter: {
    x: 160,
    y: 460,
    dirX: 1,
    dirY: 0,
    targetId: 'c1',
  },
  reflectiveCrystals: [
    { id: 'c1', x: 300, y: 460, role: 'entry', normalDeg: 45, nextId: 'c2', label: 'C1' },
    { id: 'c2', x: 612, y: 280, role: 'relay', normalDeg: 45, nextId: 'c3', label: 'C2' },
    { id: 'c3', x: 1160, y: 280, role: 'relay', normalDeg: 90, nextId: 'core', label: 'C3' },
    { id: 'core', x: 1250, y: 436, role: 'receptor', normalDeg: 0, rotatable: false, label: 'CORE' },
  ],
  crystals: [
    { x: 435, y: 470 },
    { x: 940, y: 410 },
    { x: 1555, y: 380 },
  ],
  viaducts: [],
  hazards: [
    { x: 620, y: 546, width: 52, height: 14 },
  ],
  weather: {
    mode: 'mist',
    progressiveFog: false,
    returningFog: false,
    fogDuration: 60,
    wind: null,
  },
  objective: {
    summary: 'Align optical relay C1 → C2 → C3 → Core to awaken dormant bridges.',
    guidedTutorial: false,
    requiredBridges: 0,
    requiredSequenceOrder: 0,
    requireOpticalChain: true,
    isFinale: false,
  },
  timeTarget: 95,
  starConditions: {
    oneStar: { label: 'Complete the objective' },
    twoStar: { maxTime: 95, label: 'Clear within 95s' },
    threeStar: {
      maxTime: 95,
      maxTethers: 6,
      maxSnaps: 0,
      minCrystals: 2,
      label: '≤95s, ≤6 tethers, 0 snaps, 2+ crystals',
    },
  },
};
// --- src/levels/Level5.js ---
const Level5 = {
  id: 'level-5',
  name: 'The Vanishing Dock',
  subtitle: 'Navigate disappearing platforms and limited tethers under returning fog.',
  description:
    'Unstable sky docks and decaying anchors crumble underfoot. Conserve tether launches, hit the mid-stage checkpoint, and link Stage 1 (1A-1B) before Stage 2 (2A-2B).',
  difficulty: 'Very Hard',
  worldWidth: 2320,
  worldHeight: 800,
  background: {
    skyTop: '#0B0D1E',
    skyMid: '#241B3E',
    skyLow: '#482D57',
    skyHorizon: '#9C5846',
    glowColor: '#FF5C68',
    accent: '#D8A64A',
    hazeColor: 'rgba(156, 88, 70, 0.28)',
    cloudTint: 'rgba(180, 165, 195, 0.36)',
    cloudShadow: 'rgba(11, 13, 30, 0.55)',
    celestial: 'eclipse',
    stars: true,
    aurora: false,
    lightning: false,
    windSpeed: 1.3,
  },
  platforms: [
    { x: 50, y: 600, width: 260, height: 50, style: 'cloud-dock' },
    { x: 430, y: 560, width: 170, height: 36, temporary: true, disappearDelay: 4.5, respawnDelay: 3.0 },
    { x: 700, y: 530, width: 165, height: 36, temporary: true, disappearDelay: 4.5, respawnDelay: 3.0 },
    { x: 1100, y: 500, width: 240, height: 50, style: 'cloud-dock', isCheckpoint: true },
    { x: 1440, y: 465, width: 175, height: 36, temporary: true, disappearDelay: 4.5, respawnDelay: 3.0 },
    { x: 1680, y: 440, width: 150, height: 44, style: 'cloud-dock' },
    { x: 2070, y: 400, width: 210, height: 52, style: 'cloud-dock' },
  ],
  spawn: { x: 140, y: 579 },
  destination: { x: 2170, y: 320, width: 56, height: 80 },
  anchors: [
    { id: 'l5-t1', x: 370, y: 340, type: 'temporary', duration: 4.8, respawnDelay: 2.8, label: 'T1' },
    { id: 'l5-v1', x: 877, y: 530, type: 'crystal', sequenceOrder: 1, label: '1A' },
    { id: 'l5-v2', x: 1088, y: 500, type: 'fixed', sequenceOrder: 1, label: '1B' },
    { id: 'l5-t2', x: 1385, y: 255, type: 'temporary', duration: 4.8, respawnDelay: 2.8, label: 'T2' },
    { id: 'l5-v3', x: 1842, y: 440, type: 'crystal', sequenceOrder: 2, label: '2A' },
    { id: 'l5-v4', x: 2058, y: 400, type: 'reinforced', sequenceOrder: 2, label: '2B' },
  ],
  tetherConfig: {
    maxRange: 420,
    minLength: 48,
    reelSpeed: 195,
    stiffness: 45,
    maxTension: 2200,
    warningRatio: 0.72,
    overloadDuration: 0.85,
    noSnap: false,
    maxTethers: 9,
  },
  bridges: [],
  crystals: [
    { x: 370, y: 445 },
    { x: 980, y: 465 },
    { x: 1950, y: 375 },
  ],
  viaducts: [],
  hazards: [
    { x: 1730, y: 426, width: 42, height: 14 },
  ],
  weather: {
    mode: 'mist',
    progressiveFog: false,
    returningFog: true,
    fogDuration: 60,
    wind: null,
  },
  objective: {
    summary: 'Link Stage 1 (1A-1B) then Stage 2 (2A-2B) and reach Destination.',
    guidedTutorial: false,
    requiredBridges: 0,
    requiredSequenceOrder: 2,
    requireOpticalChain: false,
    isFinale: false,
  },
  timeTarget: 115,
  starConditions: {
    oneStar: { label: 'Complete the objective' },
    twoStar: { maxTime: 115, label: 'Clear within 115s' },
    threeStar: {
      maxTime: 115,
      maxTethers: 8,
      maxSnaps: 0,
      minCrystals: 2,
      label: '≤115s, ≤8 tethers, 0 snaps, 2+ crystals',
    },
  },
};
// --- src/levels/Level6.js ---
const Level6 = {
  id: 'level-6',
  name: 'The Sky Whale Finale',
  subtitle: 'Unite wind, crystals, moving islands, and laser viaducts to awaken the central beacon.',
  description:
    'Ultimate sky-whale dock challenge: connect Stage 1 (1A-1B), solve crystal chain C1→C2→Core, brave drifting fog & moving islands, and link Stage 2 (2A-2B) and Stage 3 (3A-3B) to ignite the central beacon.',
  difficulty: 'Expert',
  worldWidth: 2680,
  worldHeight: 860,
  background: {
    skyTop: '#0B1026',
    skyMid: '#2D1E46',
    skyLow: '#7A3E4E',
    skyHorizon: '#D8844A',
    glowColor: '#F2CA74',
    accent: '#62E8FF',
    hazeColor: 'rgba(216, 132, 74, 0.28)',
    cloudTint: 'rgba(242, 202, 140, 0.44)',
    cloudShadow: 'rgba(28, 22, 54, 0.5)',
    celestial: 'sunset',
    stars: true,
    aurora: true,
    lightning: true,
    windSpeed: 1.45,
    isFinale: true,
  },
  platforms: [
    { x: 50, y: 650, width: 250, height: 52, style: 'cloud-dock' },
    { x: 560, y: 615, width: 220, height: 48, style: 'crystal-ruin' },
    { id: 'l6-dormant', x: 830, y: 555, width: 255, height: 34, dormant: true, style: 'crystal-bridge' },
    { x: 1140, y: 500, width: 220, height: 50, style: 'cloud-dock', isCheckpoint: true },
    { x: 1470, y: 475, width: 155, height: 36, dx: 44, dy: 0, speed: 0.9, style: 'cloud-dock' },
    { x: 1750, y: 440, width: 155, height: 36, dx: 0, dy: 30, speed: 0.95, style: 'cloud-dock' },
    { x: 2160, y: 400, width: 150, height: 48, style: 'crystal-ruin' },
    { x: 2510, y: 350, width: 150, height: 56, style: 'cloud-dock' },
  ],
  spawn: { x: 140, y: 629 },
  destination: { x: 2560, y: 262, width: 64, height: 88 },
  anchors: [
    { id: 'l6-v1a', x: 312, y: 650, type: 'crystal', sequenceOrder: 1, label: '1A' },
    { id: 'l6-v1b', x: 548, y: 615, type: 'reinforced', sequenceOrder: 1, label: '1B' },
    { id: 'l6-w1', x: 430, y: 390, type: 'reinforced', label: 'W1' },
    { id: 'l6-t1', x: 960, y: 320, type: 'temporary', duration: 4.6, respawnDelay: 2.6, label: 'T1' },
    { id: 'l6-t2', x: 1405, y: 265, type: 'temporary', duration: 4.6, respawnDelay: 2.6, label: 'T2' },
    { id: 'l6-v2a', x: 1925, y: 440, type: 'crystal', sequenceOrder: 2, label: '2A' },
    { id: 'l6-v2b', x: 2145, y: 400, type: 'fixed', sequenceOrder: 2, label: '2B' },
    { id: 'l6-v3a', x: 2322, y: 400, type: 'crystal', sequenceOrder: 3, label: '3A' },
    { id: 'l6-v3b', x: 2498, y: 350, type: 'reinforced', sequenceOrder: 3, label: '3B' },
  ],
  tetherConfig: {
    maxRange: 420,
    minLength: 48,
    reelSpeed: 200,
    stiffness: 45,
    maxTension: 2200,
    warningRatio: 0.72,
    overloadDuration: 0.85,
    noSnap: false,
    maxTethers: 0,
  },
  opticalEmitter: {
    x: 600,
    y: 515,
    dirX: 1,
    dirY: 0,
    targetId: 'l6-c1',
  },
  reflectiveCrystals: [
    { id: 'l6-c1', x: 720, y: 515, role: 'entry', normalDeg: 45, nextId: 'l6-c2', label: 'C1' },
    { id: 'l6-c2', x: 1032, y: 335, role: 'relay', normalDeg: 60, nextId: 'l6-core', label: 'C2' },
    { id: 'l6-core', x: 1240, y: 455, role: 'receptor', normalDeg: 0, rotatable: false, label: 'CORE' },
  ],
  bridges: [],
  crystals: [
    { x: 430, y: 520 },
    { x: 960, y: 445 },
    { x: 2410, y: 330 },
  ],
  viaducts: [],
  hazards: [
    { x: 2215, y: 386, width: 38, height: 14 },
  ],
  weather: {
    mode: 'storm',
    progressiveFog: false,
    returningFog: true,
    fogDuration: 60,
    wind: {
      baseX: -92,
      baseY: 0,
      gustX: -195,
      gustY: -14,
      cycleDuration: 11.0,
      gustDuration: 2.6,
      warningDuration: 1.8,
    },
  },
  objective: {
    summary: 'Complete ordered viaducts (1-3) & crystal chain C1→C2→Core to ignite the Beacon.',
    guidedTutorial: false,
    requiredBridges: 0,
    requiredSequenceOrder: 3,
    requireOpticalChain: true,
    isFinale: true,
  },
  timeTarget: 150,
  starConditions: {
    oneStar: { label: 'Complete the objective' },
    twoStar: { maxTime: 150, label: 'Clear within 150s' },
    threeStar: {
      maxTime: 150,
      maxTethers: 12,
      maxSnaps: 0,
      minCrystals: 2,
      label: '≤150s, ≤12 tethers, 0 snaps, 2+ crystals',
    },
  },
};
// --- src/effects/Theme.js ---
/**
 * Shared visual design system tokens and canvas drawing primitives
 * for HARPOON THEODOLITE: A Skybound Physics Adventure.
 */
const PALETTE = Object.freeze({
  deepNavy: '#101C35',
  navyMid: '#182A4D',
  navyLight: '#233D6B',
  skyBlue: '#56B9E8',
  cloudWhite: '#EAF5FF',
  brassGold: '#D8A64A',
  brassBright: '#F2CA74',
  brassDark: '#8C6423',
  copper: '#B66B45',
  copperDark: '#784026',
  crystalCyan: '#62E8FF',
  dangerRed: '#FF5C68',
  emeraldBeacon: '#4CE8B8',
});

/**
 * Draws a steampunk toothed gear centered at (cx, cy).
 */
function drawGear(ctx, cx, cy, outerRadius, innerRadius, teeth = 8, rotation = 0) {
  const step = (Math.PI * 2) / teeth;
  ctx.beginPath();
  for (let i = 0; i < teeth; i += 1) {
    const a0 = rotation + i * step;
    const a1 = a0 + step * 0.22;
    const a2 = a0 + step * 0.5;
    const a3 = a0 + step * 0.72;

    const p0x = cx + Math.cos(a0) * innerRadius;
    const p0y = cy + Math.sin(a0) * innerRadius;
    if (i === 0) {
      ctx.moveTo(p0x, p0y);
    } else {
      ctx.lineTo(p0x, p0y);
    }
    ctx.lineTo(cx + Math.cos(a1) * outerRadius, cy + Math.sin(a1) * outerRadius);
    ctx.lineTo(cx + Math.cos(a2) * outerRadius, cy + Math.sin(a2) * outerRadius);
    ctx.lineTo(cx + Math.cos(a3) * innerRadius, cy + Math.sin(a3) * innerRadius);
  }
  ctx.closePath();
}

/**
 * Draws a soft radial glow halo centered at (x, y).
 */
function drawGlow(ctx, x, y, radius, color, alpha = 0.4) {
  ctx.save();
  ctx.globalAlpha = alpha;
  const grad = ctx.createRadialGradient(x, y, 0, x, y, radius);
  grad.addColorStop(0, color);
  grad.addColorStop(1, 'rgba(16, 28, 53, 0)');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.arc(x, y, radius, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

/**
 * Draws small metallic rivets along a horizontal span.
 */
function drawRivetRow(ctx, startX, endX, y, spacing = 22, color = PALETTE.brassGold) {
  ctx.save();
  ctx.fillStyle = color;
  for (let x = startX; x <= endX; x += spacing) {
    ctx.beginPath();
    ctx.arc(x, y, 1.8, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}
// --- src/entities/Platform.js ---
/**
 * Floating sky island platform with stone underside, copper trim, suspended chains,
 * optional horizontal/vertical motion, and configurable surface friction.
 */
class Platform {
  constructor({
    x,
    y,
    width,
    height,
    dx = 0,
    dy = 0,
    speed = 1.2,
    phase = 0,
    friction = 1.0,
    style = 'island',
    dormant = false,
    temporary = false,
    disappearDelay = 4.2,
    respawnDelay = 3.0,
    isCheckpoint = false,
    id = null,
  }) {
    this.id = id;
    this.baseX = x;
    this.baseY = y;
    this.x = x;
    this.y = y;
    this.prevX = x;
    this.prevY = y;
    this.deltaX = 0;
    this.deltaY = 0;
    this.width = width;
    this.height = height;

    this.dx = dx;
    this.dy = dy;
    this.speed = speed;
    this.phase = phase;
    this.friction = friction;
    this.style = style;
    this.dormant = Boolean(dormant);
    this.activated = !this.dormant;
    this.temporary = Boolean(temporary);
    this.disappearDelay = disappearDelay;
    this.respawnDelay = respawnDelay;
    this.disappearTimer = disappearDelay;
    this.respawnTimer = 0;
    this.triggered = false;
    this.vanished = false;
    this.isCheckpoint = Boolean(isCheckpoint);
    this.checkpointReached = false;
    this.isMoving = dx !== 0 || dy !== 0;
    this.motionTime = 0;
  }

  isSolid() {
    if (this.dormant && !this.activated) {
      return false;
    }
    if (this.temporary && this.vanished) {
      return false;
    }
    return true;
  }

  triggerTemporary() {
    if (this.temporary && !this.vanished) {
      this.triggered = true;
    }
  }

  activate() {
    this.activated = true;
  }

  update(dt) {
    this.prevX = this.x;
    this.prevY = this.y;

    if (this.temporary) {
      if (this.vanished) {
        this.respawnTimer -= dt;
        if (this.respawnTimer <= 0) {
          this.vanished = false;
          this.triggered = false;
          this.disappearTimer = this.disappearDelay;
        }
      } else if (this.triggered) {
        this.disappearTimer -= dt;
        if (this.disappearTimer <= 0) {
          this.vanished = true;
          this.triggered = false;
          this.respawnTimer = this.respawnDelay;
        }
      }
    }

    if (!this.isMoving) {
      this.deltaX = 0;
      this.deltaY = 0;
      return;
    }

    this.motionTime += dt;
    const offset = Math.sin(this.motionTime * this.speed + this.phase);
    this.x = this.baseX + this.dx * offset;
    this.y = this.baseY + this.dy * offset;
    this.deltaX = this.x - this.prevX;
    this.deltaY = this.y - this.prevY;
  }

  resetMotion() {
    this.motionTime = 0;
    this.x = this.baseX;
    this.y = this.baseY;
    this.prevX = this.baseX;
    this.prevY = this.baseY;
    this.deltaX = 0;
    this.deltaY = 0;
  }

  render(ctx) {
    const { x, y, width, height } = this;
    ctx.save();

    if (!this.isSolid()) {
      const label = this.vanished
        ? `REFORMING (${this.respawnTimer.toFixed(1)}s)`
        : 'DORMANT CRYSTAL BRIDGE';
      ctx.strokeStyle = this.vanished ? 'rgba(255, 92, 104, 0.45)' : 'rgba(98, 232, 255, 0.35)';
      ctx.fillStyle = this.vanished ? 'rgba(255, 92, 104, 0.06)' : 'rgba(98, 232, 255, 0.06)';
      ctx.lineWidth = 1.5;
      ctx.setLineDash([7, 6]);
      ctx.fillRect(x, y, width, height);
      ctx.strokeRect(x, y, width, height);
      ctx.setLineDash([]);
      ctx.font = '700 10px Consolas, monospace';
      ctx.fillStyle = this.vanished ? 'rgba(255, 92, 104, 0.8)' : 'rgba(98, 232, 255, 0.55)';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(label, x + width / 2, y + height / 2);
      ctx.restore();
      return;
    }

    const shakeX =
      this.temporary && this.triggered && this.disappearTimer < 1.2
        ? Math.sin(performance.now() * 0.05) * 2.2
        : 0;
    if (shakeX !== 0) {
      ctx.translate(shakeX, 0);
    }

    // Guide rail for moving sky platforms
    if (this.style === 'cloud-dock') {
      ctx.fillStyle = 'rgba(234, 245, 255, 0.28)';
      ctx.beginPath();
      ctx.arc(x + width * 0.18, y + height + 8, 28, 0, Math.PI * 2);
      ctx.arc(x + width * 0.42, y + height + 14, 34, 0, Math.PI * 2);
      ctx.arc(x + width * 0.68, y + height + 10, 30, 0, Math.PI * 2);
      ctx.arc(x + width * 0.86, y + height + 6, 22, 0, Math.PI * 2);
      ctx.fill();

      // Dock lanterns at edges
      ctx.fillStyle = PALETTE.brassBright;
      ctx.fillRect(x + 12, y - 10, 6, 10);
      ctx.fillRect(x + width - 18, y - 10, 6, 10);
    } else if (this.style === 'crystal-ruin') {
      // Glowing blue crystal outcrops & ancient ruin pillars
      ctx.fillStyle = PALETTE.crystalCyan;
      ctx.beginPath();
      ctx.moveTo(x + 22, y);
      ctx.lineTo(x + 30, y - 22);
      ctx.lineTo(x + 38, y);
      ctx.moveTo(x + width - 38, y);
      ctx.lineTo(x + width - 29, y - 26);
      ctx.lineTo(x + width - 20, y);
      ctx.fill();
    } else if (this.style === 'crystal-bridge') {
      ctx.fillStyle = 'rgba(98, 232, 255, 0.32)';
      ctx.fillRect(x, y - 2, width, 6);
    }

    // Disappearing platform timer bar & label
    if (this.temporary) {
      const ratio = Math.max(0, this.disappearTimer / this.disappearDelay);
      ctx.fillStyle = 'rgba(16, 28, 53, 0.85)';
      ctx.fillRect(x + 12, y + height - 10, width - 24, 5);
      ctx.fillStyle = ratio < 0.32 ? PALETTE.dangerRed : PALETTE.brassBright;
      ctx.fillRect(x + 12, y + height - 10, (width - 24) * ratio, 5);

      if (this.triggered) {
        ctx.font = '700 10px Consolas, monospace';
        ctx.fillStyle = ratio < 0.32 ? PALETTE.dangerRed : PALETTE.brassBright;
        ctx.textAlign = 'center';
        ctx.fillText(`${this.disappearTimer.toFixed(1)}s`, x + width / 2, y - 8);
      }
    }

    // Checkpoint lantern post
    if (this.isCheckpoint) {
      const cx = x + width / 2;
      ctx.fillStyle = PALETTE.copper;
      ctx.fillRect(cx - 3, y - 34, 6, 34);
      ctx.fillStyle = this.checkpointReached ? PALETTE.emeraldBeacon : PALETTE.brassBright;
      ctx.beginPath();
      ctx.arc(cx, y - 38, 6, 0, Math.PI * 2);
      ctx.fill();
    }

    if (this.isMoving) {
      const cx = this.baseX + width / 2;
      const cy = this.baseY + height / 2;
      ctx.save();
      ctx.strokeStyle = 'rgba(86, 185, 232, 0.28)';
      ctx.lineWidth = 2;
      ctx.setLineDash([6, 5]);
      ctx.beginPath();
      ctx.moveTo(cx - this.dx, cy - this.dy);
      ctx.lineTo(cx + this.dx, cy + this.dy);
      ctx.stroke();
      ctx.restore();
    }

    // Suspended mooring chains below the sky island
    ctx.strokeStyle = 'rgba(216, 166, 74, 0.45)';
    ctx.lineWidth = 2;
    ctx.setLineDash([4, 3]);
    ctx.beginPath();
    ctx.moveTo(x + 26, y + height);
    ctx.lineTo(x + 26, y + height + 36);
    ctx.moveTo(x + width - 26, y + height);
    ctx.lineTo(x + width - 26, y + height + 28);
    ctx.stroke();
    ctx.setLineDash([]);

    // Tapered floating rock underside
    const underGrad = ctx.createLinearGradient(x, y + 10, x, y + height + 32);
    underGrad.addColorStop(0, PALETTE.navyLight);
    underGrad.addColorStop(1, PALETTE.deepNavy);
    ctx.fillStyle = underGrad;
    ctx.beginPath();
    ctx.moveTo(x + 8, y + height - 2);
    ctx.lineTo(x + width - 8, y + height - 2);
    ctx.lineTo(x + width * 0.78, y + height + 22);
    ctx.lineTo(x + width * 0.48, y + height + 34);
    ctx.lineTo(x + width * 0.2, y + height + 20);
    ctx.closePath();
    ctx.fill();

    // Main copper-and-navy deck slab
    const deckGrad = ctx.createLinearGradient(x, y, x, y + height);
    deckGrad.addColorStop(0, this.isMoving ? '#305B8F' : '#284A7A');
    deckGrad.addColorStop(0.32, PALETTE.navyMid);
    deckGrad.addColorStop(1, PALETTE.deepNavy);
    ctx.fillStyle = deckGrad;
    ctx.fillRect(x, y, width, height);

    // Top copper & brass catwalk plating
    const trimGrad = ctx.createLinearGradient(x, y, x + width, y);
    trimGrad.addColorStop(0, this.isMoving ? PALETTE.skyBlue : PALETTE.copper);
    trimGrad.addColorStop(0.5, PALETTE.brassGold);
    trimGrad.addColorStop(1, this.isMoving ? PALETTE.skyBlue : PALETTE.copper);
    ctx.fillStyle = trimGrad;
    ctx.fillRect(x, y, width, 8);

    // Sky-lit rim highlight
    ctx.fillStyle = 'rgba(234, 245, 255, 0.35)';
    ctx.fillRect(x, y, width, 2);

    // Riveted brass border
    ctx.strokeStyle = this.isMoving ? PALETTE.crystalCyan : PALETTE.brassGold;
    ctx.lineWidth = 1.5;
    ctx.strokeRect(x, y, width, height);
    drawRivetRow(ctx, x + 14, x + width - 14, y + 14, 28, PALETTE.brassGold);

    if (this.style === 'cloud-dock') {
      ctx.fillStyle = 'rgba(234, 245, 255, 0.28)';
      ctx.beginPath();
      ctx.arc(x + width * 0.18, y + height + 8, 28, 0, Math.PI * 2);
      ctx.arc(x + width * 0.42, y + height + 14, 34, 0, Math.PI * 2);
      ctx.arc(x + width * 0.68, y + height + 10, 30, 0, Math.PI * 2);
      ctx.arc(x + width * 0.86, y + height + 6, 22, 0, Math.PI * 2);
      ctx.fill();

      // Dock lanterns at edges
      ctx.fillStyle = PALETTE.brassBright;
      ctx.fillRect(x + 12, y - 10, 6, 10);
      ctx.fillRect(x + width - 18, y - 10, 6, 10);
    } else if (this.style === 'crystal-ruin') {
      // Glowing blue crystal outcrops & ancient ruin pillars
      ctx.fillStyle = PALETTE.crystalCyan;
      ctx.beginPath();
      ctx.moveTo(x + 22, y);
      ctx.lineTo(x + 30, y - 22);
      ctx.lineTo(x + 38, y);
      ctx.moveTo(x + width - 38, y);
      ctx.lineTo(x + width - 29, y - 26);
      ctx.lineTo(x + width - 20, y);
      ctx.fill();
    } else if (this.style === 'crystal-bridge') {
      ctx.fillStyle = 'rgba(98, 232, 255, 0.32)';
      ctx.fillRect(x, y - 2, width, 6);
    }

    // Disappearing platform timer bar & label
    if (this.temporary) {
      const ratio = Math.max(0, this.disappearTimer / this.disappearDelay);
      ctx.fillStyle = 'rgba(16, 28, 53, 0.85)';
      ctx.fillRect(x + 12, y + height - 10, width - 24, 5);
      ctx.fillStyle = ratio < 0.32 ? PALETTE.dangerRed : PALETTE.brassBright;
      ctx.fillRect(x + 12, y + height - 10, (width - 24) * ratio, 5);

      if (this.triggered) {
        ctx.font = '700 10px Consolas, monospace';
        ctx.fillStyle = ratio < 0.32 ? PALETTE.dangerRed : PALETTE.brassBright;
        ctx.textAlign = 'center';
        ctx.fillText(`${this.disappearTimer.toFixed(1)}s`, x + width / 2, y - 8);
      }
    }

    // Checkpoint lantern post
    if (this.isCheckpoint) {
      const cx = x + width / 2;
      ctx.fillStyle = PALETTE.copper;
      ctx.fillRect(cx - 3, y - 34, 6, 34);
      ctx.fillStyle = this.checkpointReached ? PALETTE.emeraldBeacon : PALETTE.brassBright;
      ctx.beginPath();
      ctx.arc(cx, y - 38, 6, 0, Math.PI * 2);
      ctx.fill();
    }

    if (this.isMoving) {
      ctx.fillStyle = PALETTE.brassGold;
      drawGear(ctx, x + 14, y + height - 10, 6, 3.8, 6, this.motionTime * 2);
      ctx.fill();
      drawGear(ctx, x + width - 14, y + height - 10, 6, 3.8, 6, -this.motionTime * 2);
      ctx.fill();
    }

    ctx.restore();
  }
}
// --- src/entities/Anchor.js ---
const AnchorTypes = Object.freeze({
  FIXED: 'fixed',
  MOVING: 'moving',
  TEMPORARY: 'temporary',
  CRYSTAL: 'crystal',
  REINFORCED: 'reinforced',
});

/**
 * Mechanical sky-anchor mooring supporting five distinct behavioral types:
 * fixed, moving, temporary, crystal, and reinforced.
 */
class Anchor {
  constructor({
    x,
    y,
    radius = 11,
    type = AnchorTypes.FIXED,
    id = null,
    label = '',
    pairGroup = null,
    sequenceOrder = 0,
    dx = 0,
    dy = 0,
    speed = 1.4,
    phase = 0,
    duration = 2.6,
    respawnDelay = 3.2,
    tensionBonus = 1.65,
  } = {}) {
    this.id = id;
    this.label = label;
    this.baseX = x;
    this.baseY = y;
    this.x = x;
    this.y = y;
    this.radius = type === AnchorTypes.REINFORCED ? radius + 2 : radius;
    this.type = type;
    this.pairGroup = pairGroup;
    this.sequenceOrder = sequenceOrder;

    // Moving anchor parameters
    this.dx = dx;
    this.dy = dy;
    this.speed = speed;
    this.phase = phase;
    this.motionTime = 0;

    // Temporary anchor lifecycle
    this.duration = duration;
    this.respawnDelay = respawnDelay;
    this.activeTimer = duration;
    this.respawnTimer = 0;
    this.triggered = false;
    this.expired = false;

    // Reinforced anchor capacity multiplier
    this.tensionBonus = type === AnchorTypes.REINFORCED ? tensionBonus : 1;

    // Visual selection / pairing / contact state
    this.selected = false;
    this.paired = false;
    this.invalidFlashTimer = 0;
    this.contactPulseTimer = 0;
    this._playerTouching = false;
  }

  getCollisionCircle() {
    return {
      x: this.x,
      y: this.y,
      radius: this.radius,
    };
  }

  triggerContactPulse() {
    this.contactPulseTimer = 0.45;
  }

  isAvailable() {
    return !this.expired;
  }

  onLatched() {
    if (this.type === AnchorTypes.TEMPORARY && !this.expired) {
      this.triggered = true;
    }
  }

  triggerInvalidFlash() {
    this.invalidFlashTimer = 0.55;
  }

  update(dt) {
    if (this.invalidFlashTimer > 0) {
      this.invalidFlashTimer = Math.max(0, this.invalidFlashTimer - dt);
    }
    if (this.contactPulseTimer > 0) {
      this.contactPulseTimer = Math.max(0, this.contactPulseTimer - dt);
    }

    if (this.type === AnchorTypes.MOVING) {
      this.motionTime += dt;
      const offset = Math.sin(this.motionTime * this.speed + this.phase);
      this.x = this.baseX + this.dx * offset;
      this.y = this.baseY + this.dy * offset;
    }

    if (this.type === AnchorTypes.TEMPORARY) {
      if (this.expired) {
        this.respawnTimer -= dt;
        if (this.respawnTimer <= 0) {
          this.expired = false;
          this.triggered = false;
          this.activeTimer = this.duration;
        }
      } else if (this.triggered) {
        this.activeTimer -= dt;
        if (this.activeTimer <= 0) {
          this.expired = true;
          this.triggered = false;
          this.respawnTimer = this.respawnDelay;
        }
      }
    }
  }

  render(ctx) {
    const t = performance.now() * 0.0014;

    ctx.save();

    // Moving anchor track guide
    if (this.type === AnchorTypes.MOVING && (this.dx !== 0 || this.dy !== 0)) {
      ctx.save();
      ctx.strokeStyle = 'rgba(86, 185, 232, 0.32)';
      ctx.lineWidth = 2;
      ctx.setLineDash([5, 5]);
      ctx.beginPath();
      ctx.moveTo(this.baseX - this.dx, this.baseY - this.dy);
      ctx.lineTo(this.baseX + this.dx, this.baseY + this.dy);
      ctx.stroke();
      ctx.restore();
    }

    // Expired temporary anchor ghost outline
    if (this.expired) {
      ctx.strokeStyle = 'rgba(255, 92, 104, 0.45)';
      ctx.lineWidth = 1.6;
      ctx.setLineDash([4, 4]);
      ctx.beginPath();
      ctx.arc(this.x, this.y, this.radius, 0, Math.PI * 2);
      ctx.stroke();

      const progress = 1 - Math.max(0, this.respawnTimer / this.respawnDelay);
      ctx.setLineDash([]);
      ctx.strokeStyle = PALETTE.skyBlue;
      ctx.beginPath();
      ctx.arc(this.x, this.y, this.radius + 4, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * progress);
      ctx.stroke();
      ctx.restore();
      return;
    }

    const palette = this._getTypeStyle();
    const pulse = 0.28 + Math.sin(t * 2.5 + this.x * 0.01) * 0.1;
    drawGlow(ctx, this.x, this.y, 28, palette.glow, pulse);

    // Selection or paired halo
    if (this.selected) {
      ctx.strokeStyle = PALETTE.crystalCyan;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(this.x, this.y, this.radius + 8, 0, Math.PI * 2);
      ctx.stroke();
    } else if (this.paired) {
      ctx.strokeStyle = PALETTE.skyBlue;
      ctx.lineWidth = 1.5;
      ctx.setLineDash([4, 3]);
      ctx.beginPath();
      ctx.arc(this.x, this.y, this.radius + 6, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
    }

    if (this.invalidFlashTimer > 0) {
      ctx.strokeStyle = PALETTE.dangerRed;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(this.x, this.y, this.radius + 10, 0, Math.PI * 2);
      ctx.stroke();
    }

    if (this.contactPulseTimer > 0) {
      const k = 1 - this.contactPulseTimer / 0.45;
      ctx.save();
      ctx.globalAlpha = 1 - k;
      ctx.strokeStyle = PALETTE.crystalCyan;
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.arc(this.x, this.y, this.radius + 6 + k * 14, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // Outer mechanical housing per anchor type
    if (this.type === AnchorTypes.CRYSTAL) {
      this._renderCrystalBody(ctx, t);
    } else if (this.type === AnchorTypes.REINFORCED) {
      this._renderReinforcedBody(ctx, t);
    } else {
      ctx.fillStyle = palette.ring;
      ctx.strokeStyle = palette.stroke;
      ctx.lineWidth = 1.3;
      const spin = this.type === AnchorTypes.MOVING ? t * 1.8 : t;
      drawGear(ctx, this.x, this.y, this.radius + 4, this.radius, 8, spin);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = PALETTE.deepNavy;
      ctx.beginPath();
      ctx.arc(this.x, this.y, this.radius - 2.2, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = palette.core;
      ctx.beginPath();
      ctx.arc(this.x, this.y, 4.6, 0, Math.PI * 2);
      ctx.fill();
    }

    // Temporary anchor countdown ring & visible timer readout
    if (this.type === AnchorTypes.TEMPORARY) {
      const ratio = Math.max(0, this.activeTimer / this.duration);
      ctx.strokeStyle =
        !this.triggered
          ? 'rgba(242, 202, 116, 0.5)'
          : ratio < 0.35
            ? PALETTE.dangerRed
            : PALETTE.brassBright;
      ctx.lineWidth = this.triggered ? 2.6 : 1.5;
      ctx.beginPath();
      ctx.arc(this.x, this.y, this.radius + 6, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * ratio);
      ctx.stroke();

      if (this.triggered) {
        ctx.font = '700 10px Consolas, monospace';
        ctx.textAlign = 'center';
        ctx.fillStyle = ratio < 0.35 ? PALETTE.dangerRed : PALETTE.brassBright;
        ctx.fillText(`${this.activeTimer.toFixed(1)}s`, this.x, this.y + this.radius + 16);
      }
    }

    ctx.restore();
  }

  _renderCrystalBody(ctx, t) {
    const r = this.radius + 3;
    ctx.save();
    ctx.translate(this.x, this.y);
    ctx.rotate(t * 0.8);

    ctx.strokeStyle = PALETTE.brassGold;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.arc(0, 0, r, -0.7, 0.7);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(0, 0, r, Math.PI - 0.7, Math.PI + 0.7);
    ctx.stroke();

    ctx.fillStyle = PALETTE.crystalCyan;
    ctx.strokeStyle = PALETTE.cloudWhite;
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.moveTo(0, -r + 1);
    ctx.lineTo(r - 3, 0);
    ctx.lineTo(0, r - 1);
    ctx.lineTo(-r + 3, 0);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  _renderReinforcedBody(ctx, t) {
    ctx.fillStyle = PALETTE.copper;
    ctx.strokeStyle = PALETTE.brassBright;
    ctx.lineWidth = 1.8;
    drawGear(ctx, this.x, this.y, this.radius + 5, this.radius, 10, t * 0.5);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = PALETTE.deepNavy;
    ctx.strokeStyle = PALETTE.brassGold;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(this.x, this.y, this.radius - 1.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = PALETTE.brassBright;
    ctx.beginPath();
    ctx.arc(this.x, this.y, 4.5, 0, Math.PI * 2);
    ctx.fill();
  }

  _getTypeStyle() {
    switch (this.type) {
      case AnchorTypes.MOVING:
        return {
          glow: PALETTE.skyBlue,
          ring: PALETTE.skyBlue,
          stroke: PALETTE.deepNavy,
          core: PALETTE.cloudWhite,
        };
      case AnchorTypes.TEMPORARY:
        return {
          glow: PALETTE.copper,
          ring: PALETTE.copper,
          stroke: PALETTE.brassBright,
          core: PALETTE.dangerRed,
        };
      case AnchorTypes.CRYSTAL:
        return {
          glow: PALETTE.crystalCyan,
          ring: PALETTE.brassGold,
          stroke: PALETTE.cloudWhite,
          core: PALETTE.crystalCyan,
        };
      case AnchorTypes.REINFORCED:
        return {
          glow: PALETTE.brassBright,
          ring: PALETTE.copper,
          stroke: PALETTE.brassBright,
          core: PALETTE.brassBright,
        };
      case AnchorTypes.FIXED:
      default:
        return {
          glow: PALETTE.brassGold,
          ring: PALETTE.brassGold,
          stroke: PALETTE.copperDark,
          core: PALETTE.crystalCyan,
        };
    }
  }
}
// --- src/entities/Crystal.js ---
/**
 * Floating faceted cyan crystal prism structure mounted with subtle brass filigree.
 */
class Crystal {
  constructor({ x, y, size = 18 }) {
    this.x = x;
    this.y = y;
    this.size = size;
    this.collected = false;
  }

  collect() {
    this.collected = true;
  }

  getBounds() {
    return {
      x: this.x - this.size / 2,
      y: this.y - this.size / 2,
      width: this.size,
      height: this.size,
    };
  }

  render(ctx) {
    if (this.collected) {
      return;
    }

    const t = performance.now() * 0.003;
    const bobY = this.y + Math.sin(t + this.x * 0.02) * 4;
    const pulsePhase = ((t * 0.55 + this.x * 0.01) % 1 + 1) % 1;
    const h = this.size * 0.72;
    const w = this.size * 0.46;

    ctx.save();
    drawGlow(ctx, this.x, bobY, this.size * (1.55 + pulsePhase * 0.45), PALETTE.crystalCyan, 0.38);

    // Expanding crystal pulse ring
    ctx.save();
    ctx.strokeStyle = PALETTE.crystalCyan;
    ctx.globalAlpha = (1 - pulsePhase) * 0.55;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(this.x, bobY, this.size * (0.65 + pulsePhase * 1.15), 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();

    ctx.translate(this.x, bobY);

    // Outer crystal diamond facets
    const grad = ctx.createLinearGradient(-w, -h, w, h);
    grad.addColorStop(0, PALETTE.cloudWhite);
    grad.addColorStop(0.45, PALETTE.crystalCyan);
    grad.addColorStop(1, PALETTE.skyBlue);
    ctx.fillStyle = grad;
    ctx.strokeStyle = PALETTE.cloudWhite;
    ctx.lineWidth = 1.4;

    ctx.beginPath();
    ctx.moveTo(0, -h);
    ctx.lineTo(w, 0);
    ctx.lineTo(0, h);
    ctx.lineTo(-w, 0);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Inner specular prism highlight
    ctx.fillStyle = 'rgba(234, 245, 255, 0.55)';
    ctx.beginPath();
    ctx.moveTo(0, -h * 0.72);
    ctx.lineTo(w * 0.42, 0);
    ctx.lineTo(0, h * 0.32);
    ctx.closePath();
    ctx.fill();

    // Small brass collar band
    ctx.fillStyle = PALETTE.brassGold;
    ctx.fillRect(-w * 0.55, -2, w * 1.1, 4);

    ctx.restore();
  }
}
// --- src/entities/LaserViaduct.js ---
const ViaductModes = Object.freeze({
  HAZARD: 'hazard',
  BRIDGE: 'bridge',
});

/**
 * Optical laser viaduct supporting both:
 * 1. 'hazard': Pulsed optical barrier gates (active = lethal red surge, dormant = safe blue guide)
 * 2. 'bridge': Straight glowing blue walkable laser viaduct connecting paired anchors
 */
class LaserViaduct {
  constructor({
    x = 0,
    y = 0,
    width = 18,
    height = 180,
    period = 3,
    dutyCycle = 0.5,
    phase = 0,
    mode = ViaductModes.HAZARD,
    anchorA = null,
    anchorB = null,
    thickness = 12,
  } = {}) {
    this.mode = mode;
    this.anchorA = anchorA;
    this.anchorB = anchorB;
    this.thickness = thickness;

    this.x = x;
    this.y = y;
    this.width = width;
    this.height = height;
    this.period = period;
    this.dutyCycle = dutyCycle;
    this.timer = phase;
    this.active = true;
    this.animTime = 0;

    if (this.mode === ViaductModes.BRIDGE) {
      this._syncEndpoints();
    }
  }

  _syncEndpoints() {
    if (!this.anchorA || !this.anchorB) {
      return;
    }
    this.x = Math.min(this.anchorA.x, this.anchorB.x);
    this.y = Math.min(this.anchorA.y, this.anchorB.y) - this.thickness / 2;
    this.width = Math.max(12, Math.abs(this.anchorB.x - this.anchorA.x));
    this.height = Math.max(this.thickness, Math.abs(this.anchorB.y - this.anchorA.y) + this.thickness);
  }

  getBridgeSegment() {
    if (!this.anchorA || !this.anchorB) {
      return {
        x1: this.x,
        y1: this.y + this.height / 2,
        x2: this.x + this.width,
        y2: this.y + this.height / 2,
      };
    }
    if (this.anchorA.x <= this.anchorB.x) {
      return {
        x1: this.anchorA.x,
        y1: this.anchorA.y,
        x2: this.anchorB.x,
        y2: this.anchorB.y,
      };
    }
    return {
      x1: this.anchorB.x,
      y1: this.anchorB.y,
      x2: this.anchorA.x,
      y2: this.anchorA.y,
    };
  }

  isWalkableBridge() {
    if (this.mode !== ViaductModes.BRIDGE || !this.active) {
      return false;
    }
    if (this.anchorA && this.anchorB && (this.anchorA.expired || this.anchorB.expired)) {
      return false;
    }
    const seg = this.getBridgeSegment();
    const dx = Math.abs(seg.x2 - seg.x1);
    const dy = Math.abs(seg.y2 - seg.y1);
    return dx > 16 && dy / dx <= 0.85;
  }

  getSurfaceYAt(worldX) {
    const seg = this.getBridgeSegment();
    const span = seg.x2 - seg.x1;
    if (span <= 1) {
      return null;
    }
    if (worldX < seg.x1 - 6 || worldX > seg.x2 + 6) {
      return null;
    }
    const t = Math.max(0, Math.min(1, (worldX - seg.x1) / span));
    return seg.y1 + (seg.y2 - seg.y1) * t - this.thickness * 0.45;
  }

  update(dt) {
    this.animTime += dt;
    if (this.mode === ViaductModes.BRIDGE) {
      this._syncEndpoints();
      this.active = Boolean(
        !this.anchorA?.expired && !this.anchorB?.expired
      );
      return;
    }

    this.timer = (this.timer + dt) % this.period;
    this.active = this.timer < this.period * this.dutyCycle;
  }

  getBounds() {
    return {
      x: this.x,
      y: this.y,
      width: this.width,
      height: this.height,
    };
  }

  render(ctx) {
    if (this.mode === ViaductModes.BRIDGE) {
      this._renderBridge(ctx);
      return;
    }
    this._renderHazardBeam(ctx);
  }

  _renderBridge(ctx) {
    const seg = this.getBridgeSegment();
    const dx = seg.x2 - seg.x1;
    const dy = seg.y2 - seg.y1;
    const len = Math.hypot(dx, dy);
    if (len < 4) {
      return;
    }
    const angle = Math.atan2(dy, dx);

    ctx.save();
    ctx.translate(seg.x1, seg.y1);
    ctx.rotate(angle);

    // Multi-layer laser bloom halo around bridge
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = 0.16 + Math.sin(this.animTime * 4) * 0.05;
    ctx.fillStyle = PALETTE.skyBlue;
    ctx.fillRect(-4, -this.thickness * 1.65, len + 8, this.thickness * 3.3);

    ctx.globalAlpha = 0.26 + Math.sin(this.animTime * 4) * 0.06;
    ctx.fillStyle = PALETTE.crystalCyan;
    ctx.fillRect(0, -this.thickness, len, this.thickness * 2);
    ctx.restore();

    // Core solid optical bridge ribbon
    ctx.globalAlpha = 0.92;
    const bridgeGrad = ctx.createLinearGradient(0, -this.thickness / 2, 0, this.thickness / 2);
    bridgeGrad.addColorStop(0, PALETTE.cloudWhite);
    bridgeGrad.addColorStop(0.4, PALETTE.crystalCyan);
    bridgeGrad.addColorStop(1, PALETTE.skyBlue);
    ctx.fillStyle = bridgeGrad;
    ctx.fillRect(0, -this.thickness * 0.45, len, this.thickness * 0.9);

    // Animated lattice chevrons along bridge deck
    ctx.strokeStyle = PALETTE.cloudWhite;
    ctx.lineWidth = 1.4;
    ctx.setLineDash([12, 10]);
    ctx.lineDashOffset = -this.animTime * 42;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(len, 0);
    ctx.stroke();
    ctx.setLineDash([]);

    // Brass emitter collars near anchor endpoints
    this._drawEmitterCap(ctx, 8, -this.thickness * 0.65, 8, this.thickness * 1.3, false);
    this._drawEmitterCap(ctx, len - 16, -this.thickness * 0.65, 8, this.thickness * 1.3, false);

    ctx.restore();
  }

  _renderHazardBeam(ctx) {
    const { x, y, width, height } = this;
    const t = performance.now() * 0.008;
    const cx = x + width / 2;

    ctx.save();

    if (this.active) {
      drawGlow(ctx, cx, y + height / 2, Math.max(width, height) * 0.65, PALETTE.dangerRed, 0.3);

      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.fillStyle = PALETTE.dangerRed;
      ctx.globalAlpha = 0.22 + Math.sin(t * 1.4) * 0.06;
      ctx.fillRect(x - 6, y, width + 12, height);
      ctx.restore();

      const beamGrad = ctx.createLinearGradient(x, y, x + width, y);
      beamGrad.addColorStop(0, 'rgba(86, 185, 232, 0.35)');
      beamGrad.addColorStop(0.5, PALETTE.dangerRed);
      beamGrad.addColorStop(1, 'rgba(86, 185, 232, 0.35)');
      ctx.fillStyle = beamGrad;
      ctx.fillRect(x, y, width, height);

      const pulseW = Math.max(3, width * (0.28 + Math.sin(t) * 0.08));
      ctx.fillStyle = PALETTE.cloudWhite;
      ctx.fillRect(cx - pulseW / 2, y, pulseW, height);
    } else {
      const safeGrad = ctx.createLinearGradient(x, y, x + width, y);
      safeGrad.addColorStop(0, 'rgba(86, 185, 232, 0.08)');
      safeGrad.addColorStop(0.5, 'rgba(98, 232, 255, 0.32)');
      safeGrad.addColorStop(1, 'rgba(86, 185, 232, 0.08)');
      ctx.fillStyle = safeGrad;
      ctx.fillRect(x, y, width, height);

      ctx.strokeStyle = PALETTE.skyBlue;
      ctx.lineWidth = 1.2;
      ctx.setLineDash([6, 6]);
      ctx.beginPath();
      ctx.moveTo(cx, y);
      ctx.lineTo(cx, y + height);
      ctx.stroke();
      ctx.setLineDash([]);
    }

    this._drawEmitterCap(ctx, x - 4, y - 6, width + 8, 10, this.active);
    this._drawEmitterCap(ctx, x - 4, y + height - 4, width + 8, 10, this.active);

    ctx.restore();
  }

  _drawEmitterCap(ctx, x, y, w, h, isDanger) {
    ctx.fillStyle = PALETTE.copper;
    ctx.strokeStyle = PALETTE.brassGold;
    ctx.lineWidth = 1.5;
    ctx.fillRect(x, y, w, h);
    ctx.strokeRect(x, y, w, h);

    ctx.fillStyle = isDanger ? PALETTE.dangerRed : PALETTE.crystalCyan;
    ctx.fillRect(x + w * 0.35, y + 3, w * 0.3, Math.max(2, h - 6));
  }
}
// --- src/entities/Hazards.js ---
/**
 * Steampunk thermal / arc hazard strip with copper housing and danger-red spires.
 */
class Hazards {
  constructor({ x, y, width, height }) {
    this.x = x;
    this.y = y;
    this.width = width;
    this.height = height;
  }

  getBounds() {
    return {
      x: this.x,
      y: this.y,
      width: this.width,
      height: this.height,
    };
  }

  render(ctx) {
    const { x, y, width, height } = this;
    const t = performance.now() * 0.006;
    const glowAlpha = 0.28 + Math.sin(t) * 0.08;

    ctx.save();
    drawGlow(ctx, x + width / 2, y + height / 2, width * 0.7, PALETTE.dangerRed, glowAlpha);

    // Copper base manifold
    ctx.fillStyle = PALETTE.copperDark;
    ctx.strokeStyle = PALETTE.brassGold;
    ctx.lineWidth = 1.2;
    ctx.fillRect(x, y + height - 5, width, 5);
    ctx.strokeRect(x, y + height - 5, width, 5);

    // Danger-red energy teeth
    const spikes = Math.max(3, Math.floor(width / 12));
    const step = width / spikes;
    ctx.fillStyle = PALETTE.dangerRed;
    ctx.beginPath();
    for (let i = 0; i < spikes; i += 1) {
      const sx = x + i * step;
      ctx.moveTo(sx, y + height - 5);
      ctx.lineTo(sx + step * 0.5, y);
      ctx.lineTo(sx + step, y + height - 5);
    }
    ctx.closePath();
    ctx.fill();

    ctx.restore();
  }
}
// --- src/entities/ReflectiveCrystal.js ---
const CrystalRoles = Object.freeze({
  ENTRY: 'entry',
  RELAY: 'relay',
  RECEPTOR: 'receptor',
});

/**
 * Pure 2D vector reflection: R = I - 2(I · N)N
 */
function reflectDirection(incident, normal) {
  const ilen = Math.hypot(incident.x, incident.y) || 1;
  const nlen = Math.hypot(normal.x, normal.y) || 1;
  const ix = incident.x / ilen;
  const iy = incident.y / ilen;
  const nx = normal.x / nlen;
  const ny = normal.y / nlen;

  const dot = ix * nx + iy * ny;
  const rx = ix - 2 * dot * nx;
  const ry = iy - 2 * dot * ny;
  const rlen = Math.hypot(rx, ry) || 1;
  return { x: rx / rlen, y: ry / rlen };
}

/**
 * Optical reflective crystal node or receptor for multi-step laser resonance puzzles.
 */
class ReflectiveCrystal {
  constructor({
    id,
    x,
    y,
    radius = 20,
    role = CrystalRoles.RELAY,
    normalDeg = 75,
    rotatable = true,
    nextId = null,
    label = '',
  } = {}) {
    this.id = id;
    this.x = x;
    this.y = y;
    this.radius = radius;
    this.role = role;
    this.normalAngle = (normalDeg * Math.PI) / 180;
    this.rotatable = role !== CrystalRoles.RECEPTOR && rotatable;
    this.nextId = nextId;
    this.label = label;

    this.energized = false;
    this.alignedValid = false;
    this.entryPowered = false;
    this.beamOut = null;
    this.pulseTime = 0;
  }

  getNormal() {
    return {
      x: Math.cos(this.normalAngle),
      y: Math.sin(this.normalAngle),
    };
  }

  rotateStep(stepDegrees = 15) {
    if (!this.rotatable) {
      return;
    }
    this.normalAngle = (this.normalAngle + (stepDegrees * Math.PI) / 180) % (Math.PI * 2);
  }

  reflect(incident) {
    return reflectDirection(incident, this.getNormal());
  }

  update(dt) {
    this.pulseTime += dt;
  }

  render(ctx) {
    const t = this.pulseTime;
    const isLit = this.energized;
    const glowColor =
      this.role === CrystalRoles.RECEPTOR
        ? isLit
          ? PALETTE.emeraldBeacon
          : PALETTE.brassGold
        : isLit
          ? PALETTE.crystalCyan
          : PALETTE.skyBlue;

    ctx.save();
    drawGlow(ctx, this.x, this.y, isLit ? 40 : 24, glowColor, isLit ? 0.5 : 0.22);

    // Ancient stone/brass plinth cradle
    ctx.fillStyle = PALETTE.navyMid;
    ctx.strokeStyle = isLit ? PALETTE.crystalCyan : PALETTE.brassGold;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.arc(this.x, this.y, this.radius + 3, 0, Math.PI * 2);
    ctx.stroke();

    if (this.role === CrystalRoles.RECEPTOR) {
      this._renderReceptor(ctx, isLit, t);
    } else {
      this._renderMirrorCrystal(ctx, isLit);
    }

    if (this.label) {
      ctx.font = '700 10px Consolas, monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = isLit ? PALETTE.crystalCyan : PALETTE.cloudWhite;
      ctx.fillText(this.label, this.x, this.y - this.radius - 12);
    }

    ctx.restore();
  }

  _renderMirrorCrystal(ctx, isLit) {
    ctx.save();
    ctx.translate(this.x, this.y);
    ctx.rotate(this.normalAngle);

    // Reflective crystal prism plane perpendicular to surface normal
    const grad = ctx.createLinearGradient(-5, -this.radius, 5, this.radius);
    grad.addColorStop(0, PALETTE.cloudWhite);
    grad.addColorStop(0.5, isLit ? PALETTE.crystalCyan : PALETTE.skyBlue);
    grad.addColorStop(1, PALETTE.navyLight);

    ctx.fillStyle = grad;
    ctx.strokeStyle = isLit ? PALETTE.cloudWhite : PALETTE.brassBright;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(4, -this.radius + 3);
    ctx.lineTo(8, 0);
    ctx.lineTo(4, this.radius - 3);
    ctx.lineTo(-5, this.radius - 5);
    ctx.lineTo(-5, -this.radius + 5);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Subtle normal vector indicator tick on front face
    ctx.strokeStyle = this.alignedValid ? PALETTE.emeraldBeacon : PALETTE.brassGold;
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(8, 0);
    ctx.lineTo(15, 0);
    ctx.stroke();

    ctx.restore();
  }

  _renderReceptor(ctx, isLit, t) {
    ctx.save();
    ctx.translate(this.x, this.y);
    ctx.rotate(t * (isLit ? 2.2 : 0.5));

    ctx.fillStyle = isLit ? PALETTE.emeraldBeacon : PALETTE.deepNavy;
    ctx.strokeStyle = isLit ? PALETTE.cloudWhite : PALETTE.brassGold;
    ctx.lineWidth = 2;
    const r = this.radius - 2;
    ctx.beginPath();
    for (let i = 0; i < 6; i += 1) {
      const a = (i * Math.PI) / 3;
      const px = Math.cos(a) * r;
      const py = Math.sin(a) * r;
      if (i === 0) {
        ctx.moveTo(px, py);
      } else {
        ctx.lineTo(px, py);
      }
    }
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = isLit ? PALETTE.cloudWhite : PALETTE.crystalCyan;
    ctx.beginPath();
    ctx.arc(0, 0, 6, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
}
// --- src/game/LevelManager.js ---
const LEVEL_CATALOG = [Level1, Level2, Level3, Level4, Level5, Level6];

const DEFAULT_TETHER_CONFIG = Object.freeze({
  maxRange: 420,
  minLength: 48,
  reelSpeed: 190,
  stiffness: 45,
  maxTension: 2200,
  warningRatio: 0.72,
  overloadDuration: 0.85,
  noSnap: false,
  maxTethers: 0,
});

/**
 * Loads normalized level configurations and instantiates runtime entities
 * cleanly separated from pure level data.
 */
class LevelManager {
  constructor() {
    this.levels = LEVEL_CATALOG;
    this.currentIndex = 0;
    this.currentLevel = null;
  }

  getAllMetadata() {
    return this.levels.map((lvl, index) => ({
      number: index + 1,
      id: lvl.id,
      name: lvl.name,
      subtitle: lvl.subtitle,
      difficulty: lvl.difficulty || 'Normal',
      description: lvl.description || lvl.subtitle,
      timeTarget: lvl.timeTarget || 60,
      starConditions: lvl.starConditions || null,
      theme: lvl.background || lvl.theme,
      definition: lvl,
    }));
  }

  validateLevel(def, expectedIndex = null) {
    const issues = [];
    if (!def || typeof def !== 'object') {
      issues.push('Level definition is missing or not an object.');
      return { valid: false, issues };
    }
    if (!Number.isFinite(def.worldWidth) || def.worldWidth <= 0) {
      issues.push('Invalid or missing worldWidth.');
    }
    if (!Number.isFinite(def.worldHeight) || def.worldHeight <= 0) {
      issues.push('Invalid or missing worldHeight.');
    }
    if (!def.spawn || !Number.isFinite(def.spawn.x) || !Number.isFinite(def.spawn.y)) {
      issues.push('Invalid or missing spawn point.');
    }
    const goal = def.destination || def.goal;
    if (!goal || !Number.isFinite(goal.x) || !Number.isFinite(goal.y)) {
      issues.push('Invalid or missing destination/goal area.');
    }
    if (!Array.isArray(def.platforms) || def.platforms.length === 0) {
      issues.push('Level has no platforms defined.');
    }
    if (!Array.isArray(def.anchors)) {
      issues.push('Level anchors must be an array.');
    }
    if (expectedIndex !== null && def.id && !String(def.id).includes(String(expectedIndex + 1))) {
      issues.push(`Unexpected id "${def.id}" at slot ${expectedIndex + 1}.`);
    }
    return { valid: issues.length === 0, issues };
  }

  validateAllLevels() {
    const results = this.levels.map((lvl, idx) => ({
      number: idx + 1,
      ...this.validateLevel(lvl, idx),
    }));
    return {
      valid: results.every((r) => r.valid),
      results,
    };
  }

  loadLevel(levelNumber) {
    const parsed = Number(levelNumber);
    const total = this.levels.length;
    if (total === 0) {
      throw new Error('No level definitions are registered in LevelManager.');
    }
    const normalized = Number.isFinite(parsed) ? Math.trunc(parsed) : 1;
    if (!Number.isFinite(parsed) || parsed < 1 || parsed > total) {
      console.warn(
        `[LevelManager] Normalized out-of-range level input "${levelNumber}" -> ${Math.max(1, Math.min(normalized, total))}`
      );
    }
    const index = Math.max(0, Math.min(normalized - 1, total - 1));
    this.currentIndex = index;
    const def = this.levels[index] || {};
    const validation = this.validateLevel(def, index);
    if (!validation.valid) {
      console.warn(`[LevelManager] Level ${index + 1} validation warnings:`, validation.issues);
    }

    const safeWorldWidth = Number.isFinite(def.worldWidth) && def.worldWidth > 0 ? def.worldWidth : 1280;
    const safeWorldHeight = Number.isFinite(def.worldHeight) && def.worldHeight > 0 ? def.worldHeight : 720;
    const safeSpawn =
      def.spawn && Number.isFinite(def.spawn.x) && Number.isFinite(def.spawn.y)
        ? { ...def.spawn }
        : { x: 140, y: 420 };
    const rawGoal = def.destination || def.goal;
    const safeGoal =
      rawGoal && Number.isFinite(rawGoal.x) && Number.isFinite(rawGoal.y)
        ? { width: 72, height: 84, ...rawGoal }
        : { x: safeWorldWidth - 160, y: 380, width: 72, height: 84 };

    const rawPlatforms = Array.isArray(def.platforms) && def.platforms.length > 0
      ? def.platforms.filter((p) => p && typeof p === 'object')
      : [{ x: 60, y: 480, width: 260, height: 42 }];
    const rawAnchors = Array.isArray(def.anchors)
      ? def.anchors.filter((a) => a && typeof a === 'object')
      : [];
    const rawCrystals = Array.isArray(def.crystals)
      ? def.crystals.filter((c) => c && typeof c === 'object')
      : [];
    const rawReflective = Array.isArray(def.reflectiveCrystals)
      ? def.reflectiveCrystals.filter((rc) => rc && typeof rc === 'object')
      : [];
    const rawHazards = Array.isArray(def.hazards)
      ? def.hazards.filter((h) => h && typeof h === 'object')
      : [];
    const rawViaducts = Array.isArray(def.viaducts)
      ? def.viaducts.filter((v) => v && typeof v === 'object')
      : [];

    const background = def.background || def.theme || null;
    const destination = safeGoal;
    const tetherConfig = { ...DEFAULT_TETHER_CONFIG, ...(def.tetherConfig || {}) };
    const weatherConfig =
      typeof def.weather === 'string'
        ? {
            mode: def.weather,
            progressiveFog: Boolean(def.progressiveFog),
            returningFog: Boolean(def.returningFog),
            fogDuration: def.fogDuration || 68,
            wind: def.wind ? { ...def.wind } : null,
          }
        : {
            mode: def.weather?.mode || 'clear',
            progressiveFog: Boolean(def.weather?.progressiveFog),
            returningFog: Boolean(def.weather?.returningFog),
            fogDuration: def.weather?.fogDuration || 68,
            wind: def.weather?.wind ? { ...def.weather.wind } : null,
          };

    const objective = {
      summary: def.objective?.summary || def.subtitle,
      guidedTutorial: Boolean(def.objective?.guidedTutorial ?? def.guidedTutorial),
      requiredBridges: def.objective?.requiredBridges ?? def.requiredBridges ?? 0,
      requiredSequenceOrder: def.objective?.requiredSequenceOrder ?? def.requiredSequenceOrder ?? 0,
      requireOpticalChain: Boolean(def.objective?.requireOpticalChain ?? def.requireOpticalChain),
      isFinale: Boolean(def.objective?.isFinale ?? def.isFinale),
    };

    const anchors = rawAnchors.map((a, idx) => new Anchor({ id: a.id || `a-${idx + 1}`, ...a }));
    const anchorById = new Map(anchors.map((a) => [a.id, a]));
    const hazardViaducts = rawViaducts.map((v) => new LaserViaduct(v));
    const bridgeViaducts = (Array.isArray(def.bridges) ? def.bridges : [])
      .map((pair) => {
        if (!Array.isArray(pair) || pair.length < 2) {
          return null;
        }
        const [idA, idB] = pair;
        const anchorA = anchorById.get(idA);
        const anchorB = anchorById.get(idB);
        if (!anchorA || !anchorB) {
          return null;
        }
        anchorA.paired = true;
        anchorB.paired = true;
        return new LaserViaduct({ mode: ViaductModes.BRIDGE, anchorA, anchorB });
      })
      .filter(Boolean);

    this.currentLevel = {
      number: index + 1,
      id: def.id || `level-${index + 1}`,
      name: def.name || `Sector ${index + 1}`,
      subtitle: def.subtitle || 'Skybound Survey',
      difficulty: def.difficulty || 'Normal',
      description: def.description || def.subtitle || '',
      worldWidth: safeWorldWidth,
      worldHeight: safeWorldHeight,

      // Canonical Phase 19 configuration fields
      background,
      destination,
      tetherConfig,
      weatherConfig,
      objective,
      timeTarget: def.timeTarget || 60,
      starConditions: def.starConditions || null,

      // Runtime subsystem fields
      theme: background,
      goal: destination,
      weather: weatherConfig.mode,
      progressiveFog: weatherConfig.progressiveFog,
      returningFog: weatherConfig.returningFog,
      fogDuration: weatherConfig.fogDuration,
      wind: weatherConfig.wind,
      guidedTutorial: objective.guidedTutorial,
      noCableSnap: tetherConfig.noSnap,
      maxTethers: tetherConfig.maxTethers,
      requiredBridges: objective.requiredBridges,
      requiredSequenceOrder: objective.requiredSequenceOrder,
      requireOpticalChain: objective.requireOpticalChain,
      isFinale: objective.isFinale,

      opticalEmitter: def.opticalEmitter ? { ...def.opticalEmitter, active: false } : null,
      spawn: safeSpawn,
      platforms: rawPlatforms.map((p) => new Platform(p)),
      anchors,
      crystals: rawCrystals.map((c) => new Crystal(c)),
      reflectiveCrystals: rawReflective.map((rc) => new ReflectiveCrystal(rc)),
      viaducts: [...hazardViaducts, ...bridgeViaducts],
      hazards: rawHazards.map((h) => new Hazards(h)),
    };

    return this.currentLevel;
  }

  hasNextLevel() {
    return this.currentIndex >= 0 && this.currentIndex + 1 < this.levels.length;
  }
}
// --- src/game/EntityManager.js ---
/**
 * Manages active level entities, lifecycle updates, pruning, and deterministic render ordering.
 */
class EntityManager {
  constructor() {
    this.platforms = [];
    this.anchors = [];
    this.crystals = [];
    this.reflectiveCrystals = [];
    this.viaducts = [];
    this.hazards = [];
    this.dynamic = [];
    this.player = null;
  }

  clear() {
    this.platforms = [];
    this.anchors = [];
    this.crystals = [];
    this.reflectiveCrystals = [];
    this.viaducts = [];
    this.hazards = [];
    this.dynamic = [];
    this.player = null;
  }

  loadLevel(level, player) {
    this.clear();
    if (!level) {
      return;
    }
    this.platforms = level.platforms;
    this.anchors = level.anchors;
    this.crystals = level.crystals;
    this.reflectiveCrystals = level.reflectiveCrystals || [];
    this.viaducts = level.viaducts;
    this.hazards = level.hazards;
    this.player = player;
  }

  addDynamic(entity) {
    this.dynamic.push(entity);
    return entity;
  }

  removeDynamic(entity) {
    const idx = this.dynamic.indexOf(entity);
    if (idx !== -1) {
      this.dynamic.splice(idx, 1);
    }
  }

  updateSurfaces(dt) {
    for (const platform of this.platforms) {
      if (typeof platform.update === 'function') {
        platform.update(dt);
      }
    }
    for (const anchor of this.anchors) {
      if (typeof anchor.update === 'function') {
        anchor.update(dt);
      }
    }
    for (const rc of this.reflectiveCrystals) {
      if (typeof rc.update === 'function') {
        rc.update(dt);
      }
    }
  }

  update(dt) {
    for (const viaduct of this.viaducts) {
      viaduct.update(dt);
    }
    for (let i = this.dynamic.length - 1; i >= 0; i -= 1) {
      const entity = this.dynamic[i];
      if (typeof entity.update === 'function') {
        entity.update(dt);
      }
      if (entity.destroyed) {
        this.dynamic.splice(i, 1);
      }
    }
  }

  renderWorld(ctx, { tether = null, theodolite = null, winch = null, particles = null } = {}) {
    for (const platform of this.platforms) {
      platform.render(ctx);
    }
    for (const anchor of this.anchors) {
      anchor.render(ctx);
    }
    for (const crystal of this.crystals) {
      crystal.render(ctx);
    }
    for (const rc of this.reflectiveCrystals) {
      rc.render(ctx);
    }
    for (const viaduct of this.viaducts) {
      viaduct.render(ctx);
    }
    for (const hazard of this.hazards) {
      hazard.render(ctx);
    }
    for (const entity of this.dynamic) {
      if (typeof entity.render === 'function') {
        entity.render(ctx);
      }
    }
    if (tether) {
      tether.render(ctx);
    }
    if (this.player) {
      this.player.render(ctx);
      if (theodolite) {
        theodolite.render(ctx, this.player);
      }
    }
    if (particles) {
      particles.render(ctx);
    }
  }
}
// --- src/game/SaveManager.js ---
const STORAGE_KEY = 'harpoon_theodolite_save_v1';
const CURRENT_SCHEMA_VERSION = 2;
const TOTAL_LEVELS = 6;

const DEFAULT_SAVE = {
  version: CURRENT_SCHEMA_VERSION,
  unlockedLevel: 1,
  completedLevels: [],
  bestCrystals: {},
  bestStars: {},
  bestTimes: {},
  bestScores: {},
  totalScore: 0,
  finalCompleted: false,
  settings: {
    soundEnabled: true,
    masterVolume: 0.7,
    musicVolume: 0.55,
    sfxVolume: 0.75,
    screenShake: true,
    showSurveyGrid: true,
  },
};

function isPlainObject(value) {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

/**
 * Persists campaign progression, best times, stars, scores, final completion status,
 * and sound/display preferences in localStorage with corruption/migration safety.
 */
class SaveManager {
  constructor() {
    this.data = this.load();
  }

  load() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) {
        return structuredClone(DEFAULT_SAVE);
      }
      const parsed = JSON.parse(raw);
      if (!isPlainObject(parsed)) {
        return structuredClone(DEFAULT_SAVE);
      }
      const sanitized = this._sanitizeSave(parsed);
      if ((parsed.version ?? 1) < CURRENT_SCHEMA_VERSION) {
        this.data = sanitized;
        this.save();
      }
      return sanitized;
    } catch {
      return structuredClone(DEFAULT_SAVE);
    }
  }

  _sanitizeSave(raw) {
    const clean = structuredClone(DEFAULT_SAVE);

    const rawCompleted = Array.isArray(raw.completedLevels) ? raw.completedLevels : [];
    const validCompleted = new Set();
    for (const num of rawCompleted) {
      const n = Number(num);
      if (Number.isInteger(n) && n >= 1 && n <= TOTAL_LEVELS) {
        validCompleted.add(n);
      }
    }
    clean.completedLevels = Array.from(validCompleted).sort((a, b) => a - b);

    const highestCompleted = clean.completedLevels.length
      ? clean.completedLevels[clean.completedLevels.length - 1]
      : 0;
    const rawUnlocked = Number(raw.unlockedLevel);
    const baseUnlocked = Number.isFinite(rawUnlocked) ? Math.floor(rawUnlocked) : 1;
    clean.unlockedLevel = Math.min(
      TOTAL_LEVELS,
      Math.max(1, baseUnlocked, Math.min(TOTAL_LEVELS, highestCompleted + 1))
    );

    if (isPlainObject(raw.bestCrystals)) {
      for (let i = 1; i <= TOTAL_LEVELS; i += 1) {
        const val = Number(raw.bestCrystals[i]);
        if (Number.isFinite(val) && val >= 0) {
          clean.bestCrystals[i] = Math.min(3, Math.floor(val));
        }
      }
    }

    if (isPlainObject(raw.bestStars)) {
      for (let i = 1; i <= TOTAL_LEVELS; i += 1) {
        const val = Number(raw.bestStars[i]);
        if (Number.isFinite(val) && val >= 0) {
          clean.bestStars[i] = Math.min(3, Math.floor(val));
        }
      }
    }

    if (isPlainObject(raw.bestTimes)) {
      for (let i = 1; i <= TOTAL_LEVELS; i += 1) {
        const val = Number(raw.bestTimes[i]);
        if (Number.isFinite(val) && val > 0 && val < 36000) {
          clean.bestTimes[i] = Number(val.toFixed(2));
        }
      }
    }

    if (isPlainObject(raw.bestScores)) {
      for (let i = 1; i <= TOTAL_LEVELS; i += 1) {
        const val = Number(raw.bestScores[i]);
        if (Number.isFinite(val) && val >= 0) {
          clean.bestScores[i] = Math.floor(val);
        }
      }
    } else {
      // Backfill reasonable scores for migrated v1 saves
      for (const lvlNum of clean.completedLevels) {
        const stars = clean.bestStars[lvlNum] ?? 1;
        const crystals = clean.bestCrystals[lvlNum] ?? 0;
        clean.bestScores[lvlNum] = stars * 1000 + crystals * 250;
      }
    }

    clean.totalScore = this._sumScores(clean.bestScores);
    clean.finalCompleted =
      Boolean(raw.finalCompleted) || clean.completedLevels.includes(TOTAL_LEVELS);

    if (isPlainObject(raw.settings)) {
      const s = raw.settings;
      if (typeof s.soundEnabled === 'boolean') {
        clean.settings.soundEnabled = s.soundEnabled;
      }
      const vol = Number(s.masterVolume);
      if (Number.isFinite(vol)) {
        clean.settings.masterVolume = Math.max(0, Math.min(1, vol));
      }
      const mVol = Number(s.musicVolume);
      if (Number.isFinite(mVol)) {
        clean.settings.musicVolume = Math.max(0, Math.min(1, mVol));
      }
      const sVol = Number(s.sfxVolume);
      if (Number.isFinite(sVol)) {
        clean.settings.sfxVolume = Math.max(0, Math.min(1, sVol));
      }
      if (typeof s.screenShake === 'boolean') {
        clean.settings.screenShake = s.screenShake;
      }
      if (typeof s.showSurveyGrid === 'boolean') {
        clean.settings.showSurveyGrid = s.showSurveyGrid;
      }
    }

    clean.version = CURRENT_SCHEMA_VERSION;
    return clean;
  }

  _sumScores(bestScores) {
    let sum = 0;
    for (let i = 1; i <= TOTAL_LEVELS; i += 1) {
      sum += bestScores[i] ?? 0;
    }
    return sum;
  }

  save() {
    try {
      this.data.version = CURRENT_SCHEMA_VERSION;
      localStorage.setItem(STORAGE_KEY, JSON.stringify(this.data));
    } catch {
      // Ignore storage quota or private-mode failures.
    }
  }

  computeStars(crystalCount, totalCrystals = 3) {
    if (totalCrystals > 0 && crystalCount >= totalCrystals) {
      return 3;
    }
    if (crystalCount >= 1) {
      return 2;
    }
    return 1;
  }

  evaluateStars(
    levelConfig,
    {
      elapsedTime = 0,
      crystalCount = 0,
      totalCrystals = 3,
      tetherLaunches = 0,
      cableSnaps = 0,
    } = {}
  ) {
    const cond = levelConfig?.starConditions;
    if (!cond) {
      return this.computeStars(crystalCount, totalCrystals);
    }

    const two = cond.twoStar || {};
    const three = cond.threeStar || {};
    const twoMaxTime = two.maxTime ?? levelConfig.timeTarget ?? Infinity;
    const threeMaxTime = three.maxTime ?? twoMaxTime;
    const maxTethers = three.maxTethers ?? Infinity;
    const maxSnaps = three.maxSnaps ?? 0;
    const minCrystals = three.minCrystals ?? 0;

    const metThree =
      elapsedTime <= threeMaxTime &&
      tetherLaunches <= maxTethers &&
      cableSnaps <= maxSnaps &&
      crystalCount >= minCrystals;

    if (metThree) {
      return 3;
    }
    if (elapsedTime <= twoMaxTime) {
      return 2;
    }
    return 1;
  }

  computeScoreBreakdown({
    crystalCount = 0,
    totalCrystals = 3,
    elapsedTime = 0,
    timeTarget = 60,
    alignmentAccuracy = 1,
    tetherLaunches = 0,
    parTethers = 6,
    cableSnaps = 0,
  } = {}) {
    const completionBonus = 1000;
    const accuracyBonus = Math.round(Math.max(0, Math.min(1, alignmentAccuracy)) * 600);
    const efficiencyBonus =
      tetherLaunches <= parTethers
        ? 500
        : Math.max(0, 500 - (tetherLaunches - parTethers) * 75);
    const speedBonus = Math.max(0, Math.round((timeTarget - elapsedTime) * 20));
    const noSnapBonus = cableSnaps === 0 ? 400 : 0;
    const optionalBonus =
      crystalCount * 250 +
      (totalCrystals > 0 && crystalCount >= totalCrystals ? 300 : 0);

    const total =
      completionBonus +
      accuracyBonus +
      efficiencyBonus +
      speedBonus +
      noSnapBonus +
      optionalBonus;

    return {
      completionBonus,
      accuracyBonus,
      efficiencyBonus,
      speedBonus,
      noSnapBonus,
      optionalBonus,
      total,
    };
  }

  computeLevelScore(options = {}) {
    return this.computeScoreBreakdown(options).total;
  }

  unlockLevel(levelNumber) {
    const capped = Math.min(TOTAL_LEVELS, Math.max(1, levelNumber));
    if (capped > this.data.unlockedLevel) {
      this.data.unlockedLevel = capped;
      this.save();
    }
  }

  markLevelComplete(
    levelNumber,
    crystalCountOrOptions = 0,
    totalCrystals = 3,
    starsEarned = null
  ) {
    const opts = isPlainObject(crystalCountOrOptions)
      ? crystalCountOrOptions
      : {
          crystalCount: crystalCountOrOptions,
          totalCrystals,
          starsEarned,
        };

    const crystals = Math.max(0, Math.floor(opts.crystalCount ?? 0));
    const total = Math.max(0, Math.floor(opts.totalCrystals ?? 3));
    const elapsedTime = Number.isFinite(opts.elapsedTime) ? Math.max(0.1, opts.elapsedTime) : null;
    const timeTarget = opts.timeTarget ?? 60;

    if (!this.data.completedLevels.includes(levelNumber)) {
      this.data.completedLevels.push(levelNumber);
      this.data.completedLevels.sort((a, b) => a - b);
    }

    const prevCrystals = this.data.bestCrystals[levelNumber] ?? 0;
    if (crystals > prevCrystals) {
      this.data.bestCrystals[levelNumber] = crystals;
    }

    const stars = opts.starsEarned ?? this.computeStars(crystals, total);
    const prevStars = this.data.bestStars[levelNumber] ?? 0;
    if (stars > prevStars) {
      this.data.bestStars[levelNumber] = stars;
    }

    let isNewBestTime = false;
    if (elapsedTime !== null) {
      const roundedTime = Number(elapsedTime.toFixed(2));
      const prevTime = this.data.bestTimes[levelNumber];
      if (prevTime === undefined || roundedTime < prevTime) {
        this.data.bestTimes[levelNumber] = roundedTime;
        isNewBestTime = true;
      }
    }

    const breakdown = this.computeScoreBreakdown({
      crystalCount: crystals,
      totalCrystals: total,
      elapsedTime: elapsedTime ?? timeTarget,
      timeTarget,
      alignmentAccuracy: opts.alignmentAccuracy ?? 1,
      tetherLaunches: opts.tetherLaunches ?? 0,
      parTethers: opts.parTethers ?? 6,
      cableSnaps: opts.cableSnaps ?? 0,
    });
    const score = breakdown.total;
    const prevScore = this.data.bestScores[levelNumber] ?? 0;
    if (score > prevScore) {
      this.data.bestScores[levelNumber] = score;
    }
    this.data.totalScore = this._sumScores(this.data.bestScores);

    if (levelNumber >= TOTAL_LEVELS) {
      this.data.finalCompleted = true;
    }
    this.unlockLevel(levelNumber + 1);
    this.save();

    return {
      stars,
      score,
      breakdown,
      isNewBestTime,
      totalScore: this.data.totalScore,
      finalCompleted: this.data.finalCompleted,
      accuracyPct: Math.round((opts.alignmentAccuracy ?? 1) * 100),
      tetherFailures: opts.tetherFailures ?? 0,
      cableSnaps: opts.cableSnaps ?? 0,
      tetherLaunches: opts.tetherLaunches ?? 0,
    };
  }

  resetProgress({ keepSettings = true } = {}) {
    const preservedSettings = keepSettings
      ? { ...DEFAULT_SAVE.settings, ...this.data.settings }
      : { ...DEFAULT_SAVE.settings };
    this.data = {
      ...structuredClone(DEFAULT_SAVE),
      settings: preservedSettings,
    };
    this.save();
  }

  isLevelUnlocked(levelNumber) {
    return levelNumber <= (this.data.unlockedLevel ?? 1);
  }

  isLevelCompleted(levelNumber) {
    return this.data.completedLevels.includes(levelNumber);
  }

  getEarnedStars(levelNumber) {
    return this.data.bestStars[levelNumber] ?? 0;
  }

  getBestTime(levelNumber) {
    return this.data.bestTimes[levelNumber] ?? null;
  }

  getBestScore(levelNumber) {
    return this.data.bestScores[levelNumber] ?? 0;
  }

  getTotalStars() {
    let total = 0;
    for (let i = 1; i <= TOTAL_LEVELS; i += 1) {
      total += this.data.bestStars[i] ?? 0;
    }
    return total;
  }

  getTotalScore() {
    return this.data.totalScore ?? 0;
  }

  isFinalCompleted() {
    return Boolean(this.data.finalCompleted);
  }

  updateSettings(partial) {
    this.data.settings = { ...this.data.settings, ...partial };
    this.save();
  }
}
// --- src/entities/Player.js ---
const PlayerAnimStates = Object.freeze({
  IDLE: 'idle',
  WALK: 'walk',
  JUMP: 'jump',
  LAND: 'land',
  INTERACT: 'interact',
  FALL: 'fall',
  VICTORY: 'victory',
});

/**
 * Playable sky-surveying engineer who operates the Harpoon Theodolite.
 * Implements 7 animation states and responsive platforming with coyote time & jump buffering.
 */
class Player {
  constructor({ x = 120, y = 420 } = {}) {
    this.x = x;
    this.y = y;
    this.vx = 0;
    this.vy = 0;
    this.width = 28;
    this.height = 42;
    this.moveSpeed = 275;
    this.jumpSpeed = 470;
    this.grounded = false;
    this.groundPlatform = null;
    this.facing = 1;

    this.coyoteTimer = 0;
    this.jumpBufferTimer = 0;
    this.justJumped = false;
    this.moveInputDir = 0;

    this.animState = PlayerAnimStates.IDLE;
    this.animTime = 0;
    this.walkCycle = 0;
    this.landingTimer = 0;
    this.interactTimer = 0;
    this.victoryActive = false;
    this.victoryTimer = 0;
    this.aimAngle = 0;
  }

  handleInput(input, dt = 1 / 60, isTethered = false) {
    this.justJumped = false;
    if (this.victoryActive) {
      this.vx *= 0.85;
      return;
    }

    const left = input.isDown('KeyA') || input.isDown('ArrowLeft');
    const right = input.isDown('KeyD') || input.isDown('ArrowRight');
    const jumpPressed =
      input.wasPressed('Space') ||
      (!isTethered && (input.wasPressed('KeyW') || input.wasPressed('ArrowUp')));

    if (jumpPressed) {
      this.jumpBufferTimer = 0.11;
    } else {
      this.jumpBufferTimer = Math.max(0, this.jumpBufferTimer - dt);
    }

    if (this.grounded) {
      this.coyoteTimer = 0.1;
    } else {
      this.coyoteTimer = Math.max(0, this.coyoteTimer - dt);
    }

    const dir = (right ? 1 : 0) - (left ? 1 : 0);
    this.moveInputDir = dir;
    if (dir !== 0) {
      this.facing = dir;
    }

    if (this.grounded) {
      if (dir !== 0) {
        const targetVx = dir * this.moveSpeed;
        this.vx += (targetVx - this.vx) * Math.min(1, 18 * dt);
      }
    } else if (dir !== 0) {
      this.vx += dir * 920 * dt;
      this.vx = Math.max(-360, Math.min(360, this.vx));
    }

    if (this.jumpBufferTimer > 0 && this.coyoteTimer > 0) {
      this.vy = -this.jumpSpeed;
      this.grounded = false;
      this.coyoteTimer = 0;
      this.jumpBufferTimer = 0;
      this.justJumped = true;
    }
  }

  triggerInteractPulse(duration = 0.22) {
    this.interactTimer = Math.max(this.interactTimer, duration);
  }

  triggerVictory() {
    this.victoryActive = true;
    this.victoryTimer = 0;
    this.vx = 0;
    this.vy = 0;
    this.animState = PlayerAnimStates.VICTORY;
  }

  updateAnimation(dt, { isInteracting = false, aimAngle = 0, justLanded = false, impactSpeed = 0 } = {}) {
    this.animTime += dt;
    this.aimAngle = aimAngle;

    if (this.victoryActive) {
      this.victoryTimer += dt;
      this.animState = PlayerAnimStates.VICTORY;
      return;
    }

    if (justLanded && impactSpeed > 110) {
      this.landingTimer = 0.16;
    } else {
      this.landingTimer = Math.max(0, this.landingTimer - dt);
    }

    if (isInteracting) {
      this.interactTimer = Math.max(this.interactTimer, 0.08);
      if (Math.cos(aimAngle) !== 0) {
        this.facing = Math.cos(aimAngle) >= 0 ? 1 : -1;
      }
    } else {
      this.interactTimer = Math.max(0, this.interactTimer - dt);
    }

    if (this.landingTimer > 0 && this.grounded) {
      this.animState = PlayerAnimStates.LAND;
    } else if (this.interactTimer > 0) {
      this.animState = PlayerAnimStates.INTERACT;
    } else if (!this.grounded) {
      this.animState = this.vy < -25 ? PlayerAnimStates.JUMP : PlayerAnimStates.FALL;
    } else if (Math.abs(this.vx) > 22) {
      this.animState = PlayerAnimStates.WALK;
      this.walkCycle += (Math.abs(this.vx) / this.moveSpeed) * dt * 13;
    } else {
      this.animState = PlayerAnimStates.IDLE;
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
    const state = this.animState;
    const t = this.animTime;

    let scaleX = 1;
    let scaleY = 1;
    let bodyBobY = 0;
    let bodyTilt = 0;
    let legSwing = 0;
    let armAngle = 0;

    switch (state) {
      case PlayerAnimStates.IDLE:
        bodyBobY = Math.sin(t * 3.2) * 1.4;
        armAngle = Math.sin(t * 2.2) * 0.08;
        break;
      case PlayerAnimStates.WALK:
        bodyBobY = Math.abs(Math.sin(this.walkCycle)) * -2.6;
        bodyTilt = this.facing * 0.06;
        legSwing = Math.sin(this.walkCycle) * 7.5;
        armAngle = -Math.sin(this.walkCycle) * 0.45;
        break;
      case PlayerAnimStates.JUMP:
        scaleX = 0.89;
        scaleY = 1.13;
        bodyTilt = this.facing * -0.05;
        legSwing = 4.5;
        armAngle = -0.65 * this.facing;
        break;
      case PlayerAnimStates.LAND: {
        const k = this.landingTimer / 0.16;
        scaleX = 1 + 0.2 * k;
        scaleY = 1 - 0.18 * k;
        legSwing = 3.5;
        armAngle = 0.35 * this.facing;
        break;
      }
      case PlayerAnimStates.INTERACT:
        bodyTilt = this.facing * 0.08;
        armAngle = this.aimAngle;
        break;
      case PlayerAnimStates.FALL:
        scaleX = 0.92;
        scaleY = 1.09;
        legSwing = Math.sin(t * 16) * 3.5;
        armAngle = -1.1 * this.facing + Math.sin(t * 14) * 0.15;
        break;
      case PlayerAnimStates.VICTORY: {
        const bounce = Math.abs(Math.sin(this.victoryTimer * 8)) * 5;
        bodyBobY = -bounce;
        scaleX = 1.03;
        scaleY = 1.05;
        armAngle = -2.2 * this.facing;
        break;
      }
      default:
        break;
    }

    const footY = b.y + b.height;
    const flutter = Math.sin(t * 9 + this.x * 0.05) * (state === PlayerAnimStates.FALL ? 5.5 : 3);

    ctx.save();

    // Ground contact shadow
    if (this.grounded) {
      ctx.fillStyle = 'rgba(8, 14, 28, 0.42)';
      ctx.beginPath();
      ctx.ellipse(this.x, footY + 1, 14 * scaleX, 4, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    // Victory beacon aura
    if (state === PlayerAnimStates.VICTORY) {
      drawGlow(ctx, this.x, this.y, 38, PALETTE.crystalCyan, 0.48);
    }

    // Anchor squash/stretch transform at the surveyor's feet
    ctx.translate(this.x, footY);
    ctx.rotate(bodyTilt);
    ctx.scale(scaleX, scaleY);
    ctx.translate(0, -this.height + bodyBobY);

    // Articulated boots / legs
    const legTop = this.height - 11;
    ctx.fillStyle = PALETTE.copperDark;
    ctx.strokeStyle = PALETTE.brassGold;
    ctx.lineWidth = 1.2;
    const leftLegX = -8 + legSwing * 0.65;
    const rightLegX = 2 - legSwing * 0.65;
    const jumpTuck = state === PlayerAnimStates.JUMP ? -3 : 0;
    ctx.fillRect(leftLegX, legTop + jumpTuck, 6, 11 - jumpTuck * 0.4);
    ctx.strokeRect(leftLegX, legTop + jumpTuck, 6, 11 - jumpTuck * 0.4);
    ctx.fillRect(rightLegX, legTop, 6, 11);
    ctx.strokeRect(rightLegX, legTop, 6, 11);

    // Wind-fluttering surveyor scarf
    const scarfLift = state === PlayerAnimStates.FALL ? -7 : 0;
    ctx.fillStyle = PALETTE.copper;
    ctx.beginPath();
    ctx.moveTo(-this.facing * 4, 13);
    ctx.lineTo(-this.facing * 21, 10 + flutter + scarfLift);
    ctx.lineTo(-this.facing * 18, 18 + flutter + scarfLift);
    ctx.closePath();
    ctx.fill();

    // Copper winch backpack cylinder
    const packX = this.facing > 0 ? -this.width / 2 - 5 : this.width / 2 - 3;
    ctx.fillStyle = PALETTE.copper;
    ctx.strokeStyle = PALETTE.brassGold;
    ctx.lineWidth = 1.4;
    ctx.fillRect(packX, 13, 8, 18);
    ctx.strokeRect(packX, 13, 8, 18);

    // Surveyor coat & harness body
    const coatGrad = ctx.createLinearGradient(0, 0, 0, this.height - 9);
    coatGrad.addColorStop(0, PALETTE.cloudWhite);
    coatGrad.addColorStop(0.35, '#2E4C7D');
    coatGrad.addColorStop(1, PALETTE.deepNavy);
    ctx.fillStyle = coatGrad;
    ctx.strokeStyle = PALETTE.brassGold;
    ctx.lineWidth = 1.8;
    ctx.fillRect(-this.width / 2, 0, this.width, this.height - 9);
    ctx.strokeRect(-this.width / 2, 0, this.width, this.height - 9);

    // Brass surveyor belt
    ctx.fillStyle = PALETTE.brassGold;
    ctx.fillRect(-this.width / 2 + 1, 22, this.width - 2, 4);

    // Glowing cyan optical visor goggles
    drawGlow(ctx, this.facing * 3, 10, 12, PALETTE.crystalCyan, 0.34);
    ctx.fillStyle = PALETTE.brassGold;
    ctx.fillRect(-this.width / 2 + 4, 5, this.width - 8, 9);
    ctx.fillStyle = PALETTE.crystalCyan;
    ctx.fillRect(-this.width / 2 + 6, 7, this.width - 12, 5);

    // Articulated operating / bracing arm
    ctx.save();
    ctx.translate(this.facing * 4, 17);
    if (state === PlayerAnimStates.INTERACT) {
      ctx.rotate(armAngle - bodyTilt);
    } else {
      ctx.rotate(armAngle);
    }
    ctx.fillStyle = PALETTE.brassBright;
    ctx.strokeStyle = PALETTE.copperDark;
    ctx.lineWidth = 1.1;
    ctx.fillRect(0, -2.5, 13, 5);
    ctx.strokeRect(0, -2.5, 13, 5);
    ctx.restore();

    ctx.restore();
  }
}
// --- src/entities/Theodolite.js ---
/**
 * Mechanical Winch-Tether Theodolite surveying instrument.
 * Features rotating telescope, graduated degree dial, brass adjustment wheels,
 * targeting reticle, projected swing trajectory, and live angle/distance telemetry.
 */
class Theodolite {
  constructor({ range = 420 } = {}) {
    this.angle = -Math.PI / 4;
    this.effectiveAngle = -Math.PI / 4;
    this.angleDegrees = 315;
    this.range = range;
    this.targetDistance = 220;
    this.reticle = { x: 0, y: 0 };
    this.wind = { x: 0, y: 0 };
    this.windActive = false;
    this.lockedAnchor = null;
    this.lockedCrystal = null;
    this.hoveredExpiredAnchor = null;
    this.alignment = 0;
    this.newlyLocked = false;
    this.recoil = 0;
    this.pulseTime = 0;
  }

  getOrigin(player) {
    return {
      x: player.x,
      y: player.y - 4,
    };
  }

  triggerRecoil() {
    this.recoil = 5;
  }

  update(dt) {
    this.pulseTime += dt;
    this.recoil = Math.max(0, this.recoil - 26 * dt);
  }

  aimAt(player, worldTarget, anchors = [], wind = null, reflectiveCrystals = []) {
    const origin = this.getOrigin(player);
    const dx = worldTarget.x - origin.x;
    const dy = worldTarget.y - origin.y;
    const rawDist = Math.hypot(dx, dy);

    if (rawDist > 2) {
      this.angle = Math.atan2(dy, dx);
    }
    this.targetDistance = Math.min(rawDist, this.range);
    this.wind = wind || { x: 0, y: 0 };
    this._syncTelemetry(origin, anchors, reflectiveCrystals);
  }

  adjustAngle(
    deltaRadians,
    player,
    anchors = [],
    distance = null,
    wind = null,
    reflectiveCrystals = []
  ) {
    const origin = this.getOrigin(player);
    this.angle = Math.atan2(
      Math.sin(this.angle + deltaRadians),
      Math.cos(this.angle + deltaRadians)
    );
    if (distance !== null) {
      this.targetDistance = Math.max(48, Math.min(distance, this.range));
    }
    if (wind !== null) {
      this.wind = wind;
    }
    this._syncTelemetry(origin, anchors, reflectiveCrystals);
  }

  _syncTelemetry(origin, anchors, reflectiveCrystals = []) {
    this.angleDegrees = ((this.angle * 180) / Math.PI + 360) % 360;

    const windMag = Math.hypot(this.wind.x || 0, this.wind.y || 0);
    this.windActive = windMag > 8;
    const rawDist = Math.max(48, Math.min(this.targetDistance, this.range));
    const driftScale = (rawDist / 300) * 0.24;
    const driftX = (this.wind.x || 0) * driftScale;
    const driftY = (this.wind.y || 0) * driftScale;
    const rawEndX = origin.x + Math.cos(this.angle) * rawDist;
    const rawEndY = origin.y + Math.sin(this.angle) * rawDist;

    this.effectiveAngle = this.windActive
      ? Math.atan2(rawEndY + driftY - origin.y, rawEndX + driftX - origin.x)
      : this.angle;

    const prevLock = this.lockedAnchor;
    const { anchor, expiredAnchor, alignment } = this._evaluateAnchors(
      origin,
      this.effectiveAngle,
      anchors
    );
    this.lockedAnchor = anchor;
    this.hoveredExpiredAnchor = expiredAnchor;
    this.alignment = alignment;
    this.newlyLocked = Boolean(anchor && anchor !== prevLock);

    this.lockedCrystal = this._evaluateCrystals(origin, this.angle, reflectiveCrystals);

    if (anchor) {
      this.reticle.x = anchor.x;
      this.reticle.y = anchor.y;
      this.targetDistance = Math.hypot(anchor.x - origin.x, anchor.y - origin.y);
    } else if (this.lockedCrystal) {
      this.reticle.x = this.lockedCrystal.x;
      this.reticle.y = this.lockedCrystal.y;
      this.targetDistance = Math.hypot(
        this.lockedCrystal.x - origin.x,
        this.lockedCrystal.y - origin.y
      );
    } else if (this.windActive) {
      this.reticle.x = rawEndX + driftX;
      this.reticle.y = rawEndY + driftY;
    } else {
      this.reticle.x = rawEndX;
      this.reticle.y = rawEndY;
    }
  }

  _evaluateCrystals(origin, angle, crystals = []) {
    let best = null;
    let bestScore = Infinity;
    const dirX = Math.cos(angle);
    const dirY = Math.sin(angle);

    for (const c of crystals) {
      if (c.role === 'receptor') {
        continue;
      }
      const dx = c.x - origin.x;
      const dy = c.y - origin.y;
      const dist = Math.hypot(dx, dy);
      if (dist > this.range || dist < 16) {
        continue;
      }
      const dot = (dx / dist) * dirX + (dy / dist) * dirY;
      if (dot > 0.9) {
        const score = dist + (1 - dot) * 400;
        if (score < bestScore) {
          bestScore = score;
          best = c;
        }
      }
    }
    return best;
  }

  _evaluateAnchors(origin, angle, anchors) {
    let best = null;
    let bestScore = Infinity;
    let bestAlignment = 0;
    let expiredCandidate = null;

    const dirX = Math.cos(angle);
    const dirY = Math.sin(angle);

    for (const anchor of anchors) {
      const dx = anchor.x - origin.x;
      const dy = anchor.y - origin.y;
      const dist = Math.hypot(dx, dy);
      if (dist > this.range || dist < 16) {
        continue;
      }
      const dot = (dx / dist) * dirX + (dy / dist) * dirY;
      if (dot > bestAlignment) {
        bestAlignment = dot;
      }
      if (dot > 0.86) {
        if (anchor.isAvailable && !anchor.isAvailable()) {
          expiredCandidate = anchor;
          continue;
        }
        const score = dist + (1 - dot) * 450;
        if (score < bestScore) {
          bestScore = score;
          best = anchor;
        }
      }
    }

    return {
      anchor: best,
      expiredAnchor: expiredCandidate,
      alignment: Math.max(0, bestAlignment),
    };
  }

  findAnchorNearPoint(worldPoint, anchors = [], maxRadius = 42) {
    let best = null;
    let bestDist = maxRadius;
    for (const anchor of anchors) {
      const dist = Math.hypot(anchor.x - worldPoint.x, anchor.y - worldPoint.y);
      if (dist <= bestDist) {
        bestDist = dist;
        best = anchor;
      }
    }
    return best;
  }

  render(ctx, player) {
    const origin = this.getOrigin(player);
    const isLocked = Boolean(this.lockedAnchor || this.lockedCrystal);
    const distMeters = Math.round(this.targetDistance);
    const degText = `${Math.round(this.angleDegrees)}°`;

    ctx.save();

    // 1. Projected sightline and swing trajectory preview
    this._renderSightlineAndTrajectory(ctx, origin, isLocked);

    // 2. Targeting reticle & world telemetry pill
    this._renderReticle(ctx, isLocked, degText, `${distMeters}m`);

    // 3. Mechanical base, angular dial, adjustment wheels & rotating telescope
    this._renderInstrument(ctx, origin, isLocked);

    ctx.restore();
  }

  _renderSightlineAndTrajectory(ctx, origin, isLocked) {
    const endX = this.reticle.x;
    const endY = this.reticle.y;

    // Predicted swing arc when locked onto an anchor
    if (isLocked && this.lockedAnchor) {
      const anchor = this.lockedAnchor;
      const radius = Math.hypot(origin.x - anchor.x, origin.y - anchor.y);
      const baseAngle = Math.atan2(origin.y - anchor.y, origin.x - anchor.x);

      ctx.save();
      ctx.strokeStyle = 'rgba(216, 166, 74, 0.28)';
      ctx.lineWidth = 1.5;
      ctx.setLineDash([4, 6]);
      ctx.beginPath();
      ctx.arc(anchor.x, anchor.y, radius, baseAngle - 0.55, baseAngle + 0.55);
      ctx.stroke();
      ctx.restore();
    }

    const startX = origin.x + Math.cos(this.angle) * 20;
    const startY = origin.y + Math.sin(this.angle) * 20;

    // Show straight raw scope aim line when wind bends the harpoon arc
    if (this.windActive) {
      const dist = Math.max(48, Math.min(this.targetDistance, this.range));
      const rawEndX = origin.x + Math.cos(this.angle) * dist;
      const rawEndY = origin.y + Math.sin(this.angle) * dist;
      ctx.save();
      ctx.strokeStyle = 'rgba(216, 166, 74, 0.28)';
      ctx.lineWidth = 1.2;
      ctx.setLineDash([4, 5]);
      ctx.beginPath();
      ctx.moveTo(startX, startY);
      ctx.lineTo(rawEndX, rawEndY);
      ctx.stroke();
      ctx.restore();
    }

    // Optical sightline / wind-deflected trajectory curve
    const sightGrad = ctx.createLinearGradient(origin.x, origin.y, endX, endY);
    if (isLocked) {
      sightGrad.addColorStop(0, PALETTE.crystalCyan);
      sightGrad.addColorStop(0.6, PALETTE.brassBright);
      sightGrad.addColorStop(1, PALETTE.crystalCyan);
    } else {
      sightGrad.addColorStop(0, 'rgba(98, 232, 255, 0.6)');
      sightGrad.addColorStop(1, 'rgba(216, 166, 74, 0.22)');
    }

    ctx.save();
    ctx.strokeStyle = sightGrad;
    ctx.lineWidth = isLocked ? 2.2 : 1.5;
    ctx.setLineDash(isLocked ? [10, 4] : [6, 6]);
    ctx.lineDashOffset = -this.pulseTime * (isLocked ? 48 : 20);
    ctx.beginPath();
    ctx.moveTo(startX, startY);
    if (this.windActive) {
      const dist = Math.hypot(endX - origin.x, endY - origin.y);
      const ctrlX = origin.x + Math.cos(this.angle) * dist * 0.55;
      const ctrlY = origin.y + Math.sin(this.angle) * dist * 0.55;
      ctx.quadraticCurveTo(ctrlX, ctrlY, endX, endY);
    } else {
      ctx.lineTo(endX, endY);
    }
    ctx.stroke();
    ctx.restore();
  }

  _renderReticle(ctx, isLocked, degText, distText) {
    const rx = this.reticle.x;
    const ry = this.reticle.y;
    const spin = this.pulseTime * (isLocked ? 2.2 : 0.7);
    const radius = isLocked ? 19 + Math.sin(this.pulseTime * 7) * 1.5 : 13;

    ctx.save();
    if (isLocked) {
      drawGlow(ctx, rx, ry, 30, PALETTE.crystalCyan, 0.42);
    }

    ctx.translate(rx, ry);
    ctx.save();
    ctx.rotate(spin);
    ctx.strokeStyle = isLocked ? PALETTE.crystalCyan : PALETTE.brassGold;
    ctx.lineWidth = isLocked ? 2 : 1.4;
    ctx.setLineDash(isLocked ? [6, 4] : [4, 4]);
    ctx.beginPath();
    ctx.arc(0, 0, radius, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();

    // Cardinal aim ticks
    ctx.strokeStyle = isLocked ? PALETTE.brassBright : PALETTE.cloudWhite;
    ctx.lineWidth = 1.4;
    const tickIn = isLocked ? 9 : 5;
    const tickOut = isLocked ? 15 : 10;
    ctx.beginPath();
    ctx.moveTo(-tickOut, 0);
    ctx.lineTo(-tickIn, 0);
    ctx.moveTo(tickIn, 0);
    ctx.lineTo(tickOut, 0);
    ctx.moveTo(0, -tickOut);
    ctx.lineTo(0, -tickIn);
    ctx.moveTo(0, tickIn);
    ctx.lineTo(0, tickOut);
    ctx.stroke();

    // Compact angle & distance indicator near reticle
    const lockPrefix = this.lockedCrystal
      ? 'CRYSTAL LOCK'
      : this.windActive
        ? 'WIND LOCK'
        : 'LOCK';
    const label = isLocked ? `${lockPrefix} ${degText} • ${distText}` : `${degText} • ${distText}`;
    ctx.font = '600 11px Consolas, monospace';
    const boxW = ctx.measureText(label).width + 12;
    const boxX = -boxW / 2;
    const boxY = -radius - 24;

    ctx.fillStyle = 'rgba(16, 28, 53, 0.85)';
    ctx.strokeStyle = isLocked ? PALETTE.crystalCyan : 'rgba(216, 166, 74, 0.7)';
    ctx.lineWidth = 1;
    ctx.fillRect(boxX, boxY, boxW, 17);
    ctx.strokeRect(boxX, boxY, boxW, 17);

    ctx.fillStyle = isLocked ? PALETTE.crystalCyan : PALETTE.cloudWhite;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, 0, boxY + 9);

    ctx.restore();
  }

  _renderInstrument(ctx, origin, isLocked) {
    ctx.save();
    ctx.translate(origin.x, origin.y);

    // Mechanical tripod/yoke base plate
    ctx.fillStyle = PALETTE.copperDark;
    ctx.strokeStyle = PALETTE.brassGold;
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.moveTo(-7, 6);
    ctx.lineTo(7, 6);
    ctx.lineTo(4, -2);
    ctx.lineTo(-4, -2);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Graduated angular measurement dial
    const dialRadius = 21;
    ctx.strokeStyle = isLocked ? PALETTE.crystalCyan : 'rgba(216, 166, 74, 0.65)';
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.arc(0, 0, dialRadius, this.angle - 0.85, this.angle + 0.85);
    ctx.stroke();

    // Degree tick marks along dial
    for (let step = -3; step <= 3; step += 1) {
      const a = this.angle + step * 0.25;
      const r0 = step === 0 ? dialRadius - 5 : dialRadius - 3;
      const r1 = dialRadius + (step === 0 ? 3 : 1);
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * r0, Math.sin(a) * r0);
      ctx.lineTo(Math.cos(a) * r1, Math.sin(a) * r1);
      ctx.stroke();
    }

    // Secondary brass adjustment wheel (rotates with aim angle)
    ctx.fillStyle = PALETTE.copper;
    ctx.strokeStyle = PALETTE.brassBright;
    ctx.lineWidth = 1;
    drawGear(ctx, -4, 3, 5.5, 3.6, 6, -this.angle * 4);
    ctx.fill();
    ctx.stroke();

    // Rotate to sightline angle for barrel + primary vernier wheel
    ctx.rotate(this.angle);
    const kick = -this.recoil;

    // Primary brass elevation adjustment wheel
    ctx.fillStyle = PALETTE.brassGold;
    ctx.strokeStyle = PALETTE.copperDark;
    ctx.lineWidth = 1.1;
    drawGear(ctx, 2, 0, 7.5, 4.8, 8, this.angle * 3);
    ctx.fill();
    ctx.stroke();

    // Copper & brass sighting telescope barrel
    const barrelGrad = ctx.createLinearGradient(0, -4, 0, 4);
    barrelGrad.addColorStop(0, PALETTE.brassBright);
    barrelGrad.addColorStop(0.5, PALETTE.copper);
    barrelGrad.addColorStop(1, PALETTE.copperDark);
    ctx.fillStyle = barrelGrad;
    ctx.strokeStyle = PALETTE.brassGold;
    ctx.lineWidth = 1;
    ctx.fillRect(2 + kick, -3.6, 20, 7.2);
    ctx.strokeRect(2 + kick, -3.6, 20, 7.2);

    // Focusing collar & eyepiece
    ctx.fillStyle = PALETTE.brassGold;
    ctx.fillRect(-3 + kick, -2.5, 5, 5);
    ctx.fillRect(13 + kick, -4.3, 3.5, 8.6);

    // Objective lens glow
    if (isLocked) {
      drawGlow(ctx, 22 + kick, 0, 11, PALETTE.crystalCyan, 0.55);
    }
    ctx.fillStyle = isLocked ? PALETTE.cloudWhite : PALETTE.crystalCyan;
    ctx.fillRect(21 + kick, -2.6, 3, 5.2);

    ctx.restore();
  }
}
// --- src/entities/Winch.js ---
const WinchStates = Object.freeze({
  IDLE: 'idle',
  LAUNCHING: 'launching',
  ATTACHED: 'attached',
  RETRACTING: 'retracting',
  SNAPPED: 'snapped',
});

/**
 * Harpoon winch mechanism handling tether launch, projectile travel,
 * anchor attachment, tension calculation T = k * max(0, L - L0),
 * overload warning, cable snapping, release, and reconnection.
 */
class Winch {
  constructor({
    maxRange = 420,
    minLength = 48,
    reelSpeed = 190,
    projectileSpeed = 1550,
    stiffness = 45,
    maxTension = 2200,
    warningRatio = 0.72,
    overloadDuration = 0.85,
  } = {}) {
    this.maxRange = maxRange;
    this.minLength = minLength;
    this.reelSpeed = reelSpeed;
    this.projectileSpeed = projectileSpeed;
    this.stiffness = stiffness;
    this.maxTension = maxTension;
    this.warningRatio = warningRatio;
    this.overloadDuration = overloadDuration;

    this.state = WinchStates.IDLE;
    this.attachedAnchor = null;
    this.targetAnchor = null;
    this.restLength = 0;
    this.currentLength = 0;
    this.tension = 0;
    this.scrapeTension = 0;
    this.tensionRatio = 0;
    this.isWarning = false;
    this.overloadTimer = 0;
    this.snapCooldown = 0;
    this.noSnap = false;

    this.justConnected = false;
    this.justSnapped = false;
    this.justBlockedByPlatform = false;
    this.lastSnapPoint = null;
    this.lastBlockPoint = null;
    this.wind = { x: 0, y: 0 };

    this.projectile = {
      x: 0,
      y: 0,
      angle: 0,
      traveled: 0,
    };
  }

  get ropeLength() {
    return this.restLength;
  }

  set ropeLength(value) {
    this.restLength = value;
  }

  configure(tetherConfig = {}) {
    if (tetherConfig.maxRange !== undefined) {
      this.maxRange = tetherConfig.maxRange;
    }
    if (tetherConfig.minLength !== undefined) {
      this.minLength = tetherConfig.minLength;
    }
    if (tetherConfig.reelSpeed !== undefined) {
      this.reelSpeed = tetherConfig.reelSpeed;
    }
    if (tetherConfig.stiffness !== undefined) {
      this.stiffness = tetherConfig.stiffness;
    }
    if (tetherConfig.maxTension !== undefined) {
      this.maxTension = tetherConfig.maxTension;
    }
    if (tetherConfig.warningRatio !== undefined) {
      this.warningRatio = tetherConfig.warningRatio;
    }
    if (tetherConfig.overloadDuration !== undefined) {
      this.overloadDuration = tetherConfig.overloadDuration;
    }
    this.noSnap = Boolean(tetherConfig.noSnap);
  }

  /**
   * Launches the harpoon tether along the aimed angle toward a candidate anchor.
   */
  fire(player, angle, anchors = [], preferredAnchor = null, wind = null) {
    this.justConnected = false;
    this.justSnapped = false;
    this.justBlockedByPlatform = false;
    this.wind = wind || { x: 0, y: 0 };

    const target = preferredAnchor || this._findTargetAnchor(player, angle, anchors);
    this.targetAnchor = target;
    this.attachedAnchor = null;
    this.tension = 0;
    this.scrapeTension = 0;
    this.tensionRatio = 0;
    this.isWarning = false;
    this.overloadTimer = 0;

    const launchAngle = target
      ? Math.atan2(target.y - player.y, target.x - player.x)
      : angle;

    this.projectile.x = player.x;
    this.projectile.y = player.y - 4;
    this.projectile.angle = launchAngle;
    this.projectile.traveled = 0;
    this.state = WinchStates.LAUNCHING;
    return true;
  }

  _findTargetAnchor(player, angle, anchors) {
    let bestAnchor = null;
    let bestScore = Infinity;
    const dirX = Math.cos(angle);
    const dirY = Math.sin(angle);

    for (const anchor of anchors) {
      if (anchor.isAvailable && !anchor.isAvailable()) {
        continue;
      }
      const dx = anchor.x - player.x;
      const dy = anchor.y - (player.y - 4);
      const dist = Math.hypot(dx, dy);
      if (dist > this.maxRange || dist < 16) {
        continue;
      }
      const dot = (dx / dist) * dirX + (dy / dist) * dirY;
      if (dot > 0.85) {
        const score = dist + (1 - dot) * 420;
        if (score < bestScore) {
          bestScore = score;
          bestAnchor = anchor;
        }
      }
    }
    return bestAnchor;
  }

  /**
   * Advances projectile flight, reel input, tension T = k * max(0, L - L0),
   * and overload snapping.
   */
  update(player, input, dt, platforms = [], collisions = null) {
    this.justConnected = false;
    this.justSnapped = false;
    this.justBlockedByPlatform = false;

    if (this.state === WinchStates.LAUNCHING) {
      this._updateLaunching(player, dt, platforms, collisions);
      return;
    }

    if (this.state === WinchStates.RETRACTING) {
      this._updateRetracting(player, dt);
      return;
    }

    if (this.state === WinchStates.SNAPPED) {
      this.snapCooldown = Math.max(0, this.snapCooldown - dt);
      if (this.snapCooldown <= 0) {
        this.state = WinchStates.IDLE;
      }
      return;
    }

    if (this.state !== WinchStates.ATTACHED || !this.attachedAnchor) {
      return;
    }

    if (this.attachedAnchor.isAvailable && !this.attachedAnchor.isAvailable()) {
      this.snap(player);
      return;
    }

    if (input.isDown('KeyW') || input.isDown('ArrowUp')) {
      this.restLength = Math.max(this.minLength, this.restLength - this.reelSpeed * dt);
    } else if (input.isDown('KeyS') || input.isDown('ArrowDown')) {
      this.restLength = Math.min(this.maxRange, this.restLength + this.reelSpeed * dt);
    }

    this.recomputeTension(player);

    const effectiveMaxTension = this.maxTension * (this.attachedAnchor.tensionBonus || 1);
    if (!this.noSnap && this.tension >= effectiveMaxTension) {
      this.overloadTimer += dt;
      if (this.overloadTimer >= this.overloadDuration || this.tension >= effectiveMaxTension * 1.45) {
        this.snap(player);
      }
    } else {
      this.overloadTimer = Math.max(0, this.overloadTimer - dt * 1.6);
    }
  }

  recomputeTension(player) {
    if (!this.attachedAnchor) {
      this.currentLength = 0;
      this.tension = 0;
      this.tensionRatio = 0;
      this.isWarning = false;
      return;
    }

    const dx = player.x - this.attachedAnchor.x;
    const dy = player.y - this.attachedAnchor.y;
    this.currentLength = Math.hypot(dx, dy);

    const extension = Math.max(0, this.currentLength - this.restLength);
    this.tension = this.stiffness * extension + this.scrapeTension;
    const effectiveMaxTension = this.maxTension * (this.attachedAnchor.tensionBonus || 1);
    this.tensionRatio = Math.min(this.noSnap ? 0.68 : 1.4, this.tension / effectiveMaxTension);
    this.isWarning = !this.noSnap && this.tensionRatio >= this.warningRatio;
  }

  _updateLaunching(player, dt, platforms = [], collisions = null) {
    const step = this.projectileSpeed * dt;
    const prevX = this.projectile.x;
    const prevY = this.projectile.y;

    let nextX = prevX;
    let nextY = prevY;

    if (this.targetAnchor) {
      const dx = this.targetAnchor.x - prevX;
      const dy = this.targetAnchor.y - prevY;
      const distToTarget = Math.hypot(dx, dy);
      const dirAngle = Math.atan2(dy, dx);
      this.projectile.angle = dirAngle;

      if (distToTarget <= step + 14) {
        nextX = this.targetAnchor.x;
        nextY = this.targetAnchor.y;
      } else {
        nextX = prevX + Math.cos(dirAngle) * step;
        nextY = prevY + Math.sin(dirAngle) * step;
      }

      if (collisions && platforms.length > 0) {
        for (const platform of platforms) {
          if (collisions.segmentIntersectsRect(prevX, prevY, nextX, nextY, platform)) {
            this.projectile.x = nextX;
            this.projectile.y = nextY;
            this.targetAnchor = null;
            this.lastBlockPoint = { x: nextX, y: nextY };
            this.justBlockedByPlatform = true;
            this.state = WinchStates.RETRACTING;
            return;
          }
        }
      }

      const hitCircle = this.targetAnchor.getCollisionCircle
        ? this.targetAnchor.getCollisionCircle()
        : { x: this.targetAnchor.x, y: this.targetAnchor.y, radius: 14 };
      const sweptHit = collisions
        ? collisions.segmentIntersectsCircle(prevX, prevY, nextX, nextY, {
            x: hitCircle.x,
            y: hitCircle.y,
            radius: Math.max(14, hitCircle.radius + 4),
          })
        : distToTarget <= step + 14;

      if (sweptHit || distToTarget <= step + 14) {
        if (this.targetAnchor.isAvailable && !this.targetAnchor.isAvailable()) {
          this.targetAnchor = null;
          this.state = WinchStates.RETRACTING;
          return;
        }
        const playerDist = Math.hypot(
          this.targetAnchor.x - player.x,
          this.targetAnchor.y - player.y
        );
        if (playerDist <= this.maxRange + 28) {
          this._attachToAnchor(player, this.targetAnchor, playerDist);
        } else {
          this.targetAnchor = null;
          this.state = WinchStates.RETRACTING;
        }
        return;
      }

      this.projectile.x = nextX;
      this.projectile.y = nextY;
      this.projectile.traveled += step;
      return;
    }

    nextX = prevX + Math.cos(this.projectile.angle) * step + (this.wind.x || 0) * 0.65 * dt;
    nextY = prevY + Math.sin(this.projectile.angle) * step + (this.wind.y || 0) * 0.65 * dt;

    if (collisions && platforms.length > 0) {
      for (const platform of platforms) {
        if (collisions.segmentIntersectsRect(prevX, prevY, nextX, nextY, platform)) {
          this.projectile.x = nextX;
          this.projectile.y = nextY;
          this.lastBlockPoint = { x: nextX, y: nextY };
          this.justBlockedByPlatform = true;
          this.state = WinchStates.RETRACTING;
          return;
        }
      }
    }

    this.projectile.x = nextX;
    this.projectile.y = nextY;
    this.projectile.traveled += step;

    if (this.projectile.traveled >= this.maxRange) {
      this.state = WinchStates.RETRACTING;
    }
  }

  _updateRetracting(player, dt) {
    const dx = player.x - this.projectile.x;
    const dy = player.y - 4 - this.projectile.y;
    const dist = Math.hypot(dx, dy);
    const step = this.projectileSpeed * 1.15 * dt;

    if (dist <= step + 8) {
      this.state = WinchStates.IDLE;
      return;
    }

    this.projectile.x += (dx / dist) * step;
    this.projectile.y += (dy / dist) * step;
  }

  _attachToAnchor(player, anchor, dist) {
    this.attachedAnchor = anchor;
    this.targetAnchor = null;
    this.state = WinchStates.ATTACHED;
    if (anchor.onLatched) {
      anchor.onLatched();
    }
    this.currentLength = dist;
    this.restLength = Math.max(this.minLength, Math.min(this.maxRange, dist * 0.96));
    this.overloadTimer = 0;
    this.recomputeTension(player);
    this.justConnected = true;
  }

  snap(player) {
    if (this.attachedAnchor) {
      this.lastSnapPoint = {
        x: (player.x + this.attachedAnchor.x) * 0.5,
        y: (player.y + this.attachedAnchor.y) * 0.5,
        anchorX: this.attachedAnchor.x,
        anchorY: this.attachedAnchor.y,
      };
    }
    this.attachedAnchor = null;
    this.targetAnchor = null;
    this.restLength = 0;
    this.currentLength = 0;
    this.tension = 0;
    this.scrapeTension = 0;
    this.tensionRatio = 0;
    this.isWarning = false;
    this.overloadTimer = 0;
    this.snapCooldown = 0.25;
    this.state = WinchStates.SNAPPED;
    this.justSnapped = true;
  }

  release() {
    if (this.state === WinchStates.ATTACHED || this.state === WinchStates.LAUNCHING) {
      if (this.attachedAnchor) {
        this.projectile.x = this.attachedAnchor.x;
        this.projectile.y = this.attachedAnchor.y;
      }
      this.state = WinchStates.RETRACTING;
    } else if (this.state !== WinchStates.RETRACTING) {
      this.state = WinchStates.IDLE;
    }
    this.attachedAnchor = null;
    this.targetAnchor = null;
    this.restLength = 0;
    this.currentLength = 0;
    this.tension = 0;
    this.scrapeTension = 0;
    this.tensionRatio = 0;
    this.isWarning = false;
    this.overloadTimer = 0;
  }

  reset() {
    this.state = WinchStates.IDLE;
    this.attachedAnchor = null;
    this.targetAnchor = null;
    this.restLength = 0;
    this.currentLength = 0;
    this.tension = 0;
    this.scrapeTension = 0;
    this.tensionRatio = 0;
    this.isWarning = false;
    this.overloadTimer = 0;
    this.snapCooldown = 0;
    this.noSnap = false;
    this.justConnected = false;
    this.justSnapped = false;
    this.justBlockedByPlatform = false;
    this.lastSnapPoint = null;
    this.lastBlockPoint = null;
    this.wind = { x: 0, y: 0 };
  }
}
// --- src/entities/Tether.js ---
/**
 * Suspended brass-and-energy harpoon cable with flight animation, catenary slack sag,
 * tension-reactive deformation/vibration, connection pulse, and snap recoil visual.
 */
class Tether {
  constructor() {
    this.startX = 0;
    this.startY = 0;
    this.endX = 0;
    this.endY = 0;
    this.mode = WinchStates.IDLE;
    this.active = false;

    this.restLength = 0;
    this.currentLength = 0;
    this.tensionRatio = 0;
    this.isWarning = false;
    this.time = 0;

    this.connectPulse = null;
    this.snapEffect = null;
  }

  triggerConnectionPulse(anchor) {
    this.connectPulse = {
      x: anchor.x,
      y: anchor.y,
      timer: 0,
      duration: 0.42,
    };
  }

  triggerSnapEffect(startX, startY, endX, endY) {
    this.snapEffect = {
      sx: startX,
      sy: startY,
      ex: endX,
      ey: endY,
      timer: 0,
      duration: 0.35,
    };
  }

  update(player, winch, dt = 1 / 60) {
    this.time += dt;
    this.startX = player.x;
    this.startY = player.y - 4;
    this.mode = winch.state;

    if (this.connectPulse) {
      this.connectPulse.timer += dt;
      if (this.connectPulse.timer >= this.connectPulse.duration) {
        this.connectPulse = null;
      }
    }

    if (this.snapEffect) {
      this.snapEffect.timer += dt;
      if (this.snapEffect.timer >= this.snapEffect.duration) {
        this.snapEffect = null;
      }
    }

    if (winch.state === WinchStates.LAUNCHING || winch.state === WinchStates.RETRACTING) {
      this.endX = winch.projectile.x;
      this.endY = winch.projectile.y;
      this.restLength = Math.hypot(this.endX - this.startX, this.endY - this.startY);
      this.currentLength = this.restLength;
      this.tensionRatio = 0;
      this.isWarning = false;
      this.active = true;
      return;
    }

    if (winch.state === WinchStates.ATTACHED && winch.attachedAnchor) {
      this.endX = winch.attachedAnchor.x;
      this.endY = winch.attachedAnchor.y;
      this.restLength = winch.restLength;
      this.currentLength = winch.currentLength;
      this.tensionRatio = winch.tensionRatio;
      this.isWarning = winch.isWarning;
      this.active = true;
      return;
    }

    this.active = false;
  }

  reset() {
    this.active = false;
    this.mode = WinchStates.IDLE;
    this.tensionRatio = 0;
    this.isWarning = false;
    this.connectPulse = null;
    this.snapEffect = null;
  }

  render(ctx) {
    ctx.save();

    if (this.connectPulse) {
      const k = this.connectPulse.timer / this.connectPulse.duration;
      const radius = 14 + k * 34;
      ctx.save();
      ctx.globalAlpha = 1 - k;
      ctx.strokeStyle = PALETTE.crystalCyan;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(this.connectPulse.x, this.connectPulse.y, radius, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    if (this.snapEffect) {
      this._renderSnapRecoil(ctx, this.snapEffect);
    }

    if (!this.active) {
      ctx.restore();
      return;
    }

    const dx = this.endX - this.startX;
    const dy = this.endY - this.startY;
    const dist = Math.hypot(dx, dy);
    if (dist < 1) {
      ctx.restore();
      return;
    }

    const nx = -dy / dist;
    const ny = dx / dist;
    let midX = (this.startX + this.endX) * 0.5;
    let midY = (this.startY + this.endY) * 0.5;

    if (this.mode === WinchStates.LAUNCHING) {
      // Subtle whip wave while projectile travels
      const wave = Math.sin(this.time * 42) * 8;
      midX += nx * wave;
      midY += ny * wave;
    } else if (this.mode === WinchStates.ATTACHED) {
      const slack = Math.max(0, this.restLength - this.currentLength);
      if (slack > 2) {
        // Gravity catenary sag when cable has slack
        const sag = Math.min(44, slack * 0.65);
        midY += sag;
      } else if (this.isWarning) {
        // High-frequency tension vibration before snapping
        const jitter = Math.sin(this.time * 95) * (2.5 + Math.min(3.5, (this.tensionRatio - 0.7) * 8));
        midX += nx * jitter;
        midY += ny * jitter;
      }
    }

    const coreColor = this._getCableColor();
    const glowColor = this.isWarning ? PALETTE.dangerRed : PALETTE.crystalCyan;
    const glowAlpha = this.isWarning ? 0.55 : 0.25 + Math.min(0.35, this.tensionRatio * 0.35);

    // Outer tension energy aura
    ctx.strokeStyle = glowColor;
    ctx.globalAlpha = glowAlpha;
    ctx.lineWidth = this.isWarning ? 6.5 : 4.8;
    ctx.beginPath();
    ctx.moveTo(this.startX, this.startY);
    ctx.quadraticCurveTo(midX, midY, this.endX, this.endY);
    ctx.stroke();

    // Braided metallic cable core
    ctx.globalAlpha = 1;
    ctx.strokeStyle = coreColor;
    ctx.lineWidth = this.isWarning ? 2.8 : 2.2;
    ctx.beginPath();
    ctx.moveTo(this.startX, this.startY);
    ctx.quadraticCurveTo(midX, midY, this.endX, this.endY);
    ctx.stroke();

    // Harpoon head / anchor ferrule
    const tipAngle = Math.atan2(this.endY - midY, this.endX - midX);
    this._renderHarpoonTip(ctx, this.endX, this.endY, tipAngle, glowColor);

    ctx.restore();
  }

  _getCableColor() {
    if (this.tensionRatio >= 0.92) {
      return Math.sin(this.time * 40) > 0 ? PALETTE.dangerRed : PALETTE.cloudWhite;
    }
    if (this.isWarning) {
      return PALETTE.dangerRed;
    }
    if (this.tensionRatio >= 0.45) {
      return PALETTE.brassBright;
    }
    return PALETTE.skyBlue;
  }

  _renderHarpoonTip(ctx, x, y, angle, glowColor) {
    drawGlow(ctx, x, y, 16, glowColor, 0.48);
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(angle);

    ctx.fillStyle = this.isWarning ? PALETTE.dangerRed : PALETTE.copper;
    ctx.strokeStyle = PALETTE.brassBright;
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(7, 0);
    ctx.lineTo(-5, -4.5);
    ctx.lineTo(-2, 0);
    ctx.lineTo(-5, 4.5);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  _renderSnapRecoil(ctx, eff) {
    const k = eff.timer / eff.duration;
    const midX = (eff.sx + eff.ex) * 0.5;
    const midY = (eff.sy + eff.ey) * 0.5;
    const drop = k * k * 42;

    ctx.save();
    ctx.globalAlpha = 1 - k;
    ctx.strokeStyle = PALETTE.dangerRed;
    ctx.lineWidth = 2.2;

    // Player-side whipping half
    const pEndX = midX + (eff.sx - midX) * (0.3 + k * 0.55);
    const pEndY = midY + (eff.sy - midY) * (0.3 + k * 0.55) + drop;
    ctx.beginPath();
    ctx.moveTo(eff.sx, eff.sy);
    ctx.lineTo(pEndX, pEndY);
    ctx.stroke();

    // Anchor-side whipping half
    const aEndX = midX + (eff.ex - midX) * (0.3 + k * 0.55);
    const aEndY = midY + (eff.ey - midY) * (0.3 + k * 0.55) + drop;
    ctx.beginPath();
    ctx.moveTo(eff.ex, eff.ey);
    ctx.lineTo(aEndX, aEndY);
    ctx.stroke();

    ctx.restore();
  }
}
// --- src/effects/Particles.js ---
const MAX_PARTICLES = 180;

/**
 * Lightweight 2D particle emitter using swap-and-pop removal and object pooling
 * to minimize per-frame GC allocations.
 */
class Particles {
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
// --- src/effects/Weather.js ---
/**
 * Ambient atmospheric weather, wind particle system, and moving fog banks
 * supporting both cyclic mist and progressive fog encroachment.
 */
class Weather {
  constructor() {
    this.mode = 'clear';
    this.windSpeed = 1.0;
    this.tint = PALETTE.cloudWhite;
    this.time = 0;

    this.progressive = false;
    this.returningFog = false;
    this.fogDuration = 68;
    this.fogElapsed = 0;
    this.visibility = 1.0;
    this.fogDensity = 0;
    this.fogApproaching = false;

    this.windConfig = null;
    this.windTimer = 0;
    this.windX = 0;
    this.windY = 0;
    this.windKnots = 0;
    this.windDirectionLabel = 'CALM';
    this.gustIncoming = false;
    this.gustCountdown = 0;
    this.isGusting = false;

    this.flakes = Array.from({ length: 48 }, () => ({
      x: Math.random() * 1280,
      y: Math.random() * 720,
      speed: 24 + Math.random() * 52,
      size: 1.5 + Math.random() * 2.2,
      alpha: 0.18 + Math.random() * 0.25,
    }));

    this.windStreaks = Array.from({ length: 22 }, (_, idx) => ({
      x: (idx * 173) % 1280,
      y: 45 + (idx * 97) % 640,
      length: 36 + (idx % 4) * 18,
      speed: 95 + (idx % 5) * 35,
      alpha: 0.08 + (idx % 3) * 0.06,
      phase: idx * 0.8,
    }));

    this.fogBanks = Array.from({ length: 8 }, (_, idx) => ({
      x: 320 + idx * 170,
      y: 120 + (idx % 4) * 145,
      radiusX: 160 + (idx % 3) * 65,
      radiusY: 75 + (idx % 2) * 35,
      speed: 18 + (idx % 3) * 8,
      phase: idx * 1.1,
    }));
  }

  setMode(
    mode = 'clear',
    {
      windSpeed = 1.0,
      tint = PALETTE.cloudWhite,
      progressive = false,
      returningFog = false,
      fogDuration = 68,
      wind = null,
    } = {}
  ) {
    this.mode = mode;
    this.windSpeed = windSpeed;
    this.tint = tint;
    this.progressive = progressive;
    this.returningFog = returningFog;
    this.fogDuration = Math.max(20, fogDuration);
    this.fogElapsed = 0;
    this.visibility = mode === 'storm' ? 0.78 : progressive ? 0.92 : mode === 'mist' ? 0.9 : 1.0;
    this.fogDensity = 1 - this.visibility;
    this.fogApproaching = false;

    this.windConfig = wind ? { ...wind } : null;
    this.windTimer = 0;
    this._syncWindState();
  }

  _syncWindState() {
    if (!this.windConfig) {
      this.windX = 0;
      this.windY = 0;
      this.windKnots = 0;
      this.windDirectionLabel = 'CALM';
      this.gustIncoming = false;
      this.gustCountdown = 0;
      this.isGusting = false;
      return;
    }

    const {
      baseX = -100,
      baseY = 0,
      gustX = -230,
      gustY = -15,
      cycleDuration = 10.0,
      gustDuration = 2.8,
      warningDuration = 1.8,
    } = this.windConfig;

    const phase = this.windTimer % cycleDuration;
    const gustStart = Math.max(0.5, cycleDuration - gustDuration);
    const warnStart = Math.max(0, gustStart - warningDuration);

    if (phase >= gustStart) {
      this.isGusting = true;
      this.gustIncoming = false;
      this.gustCountdown = 0;
      this.windX = gustX;
      this.windY = gustY;
    } else if (phase >= warnStart) {
      this.isGusting = false;
      this.gustIncoming = true;
      this.gustCountdown = gustStart - phase;
      this.windX = baseX;
      this.windY = baseY;
    } else {
      this.isGusting = false;
      this.gustIncoming = false;
      this.gustCountdown = 0;
      this.windX = baseX;
      this.windY = baseY;
    }

    this.windKnots = Math.round(Math.hypot(this.windX, this.windY) / 10);
    this.windDirectionLabel = this.windX < -5 ? '◄ W' : this.windX > 5 ? '► E' : 'CALM';
  }

  restoreVisibility(minVisibility = 0.58) {
    if (!this.progressive) {
      return;
    }
    this.visibility = Math.max(this.visibility, minVisibility);
    const ratio = Math.max(0, Math.min(1, (0.92 - this.visibility) / 0.8));
    this.fogElapsed = ratio * this.fogDuration;
    this.fogDensity = 1 - this.visibility;
  }

  update(dt, width, height) {
    this.time += dt;
    if (this.windConfig) {
      this.windTimer += dt;
      this._syncWindState();
    }
    const gustMultiplier = this.isGusting ? 2.1 : this.gustIncoming ? 1.35 : 1.0;
    const activeWindSpeed = this.windSpeed * gustMultiplier;
    const speedMultiplier = this.mode === 'storm' ? 3.2 : 1;
    const windDir = this.windConfig && this.windX > 0 ? 1 : -1;
    const windX = (this.mode === 'storm' ? 55 : 18) * windDir * activeWindSpeed;

    if (this.mode === 'clear') {
      this.visibility = 1.0;
      this.fogDensity = 0;
      this.fogApproaching = false;
    } else if (this.returningFog) {
      const cycle = (Math.sin(this.time * 0.42) + 1) * 0.5;
      this.visibility = 0.4 + cycle * 0.48;
      this.fogDensity = Math.max(0, 1 - this.visibility);
      this.fogApproaching = this.visibility < 0.68 || Math.cos(this.time * 0.42) < -0.4;
    } else if (this.progressive) {
      this.fogElapsed += dt;
      const t = Math.min(1, this.fogElapsed / this.fogDuration);
      const rollWave = Math.sin(this.time * 0.45) * 0.04;
      this.visibility = Math.max(0.12, Math.min(0.95, 0.92 - t * 0.8 + rollWave));
      this.fogDensity = Math.max(0, 1 - this.visibility);
      this.fogApproaching = this.visibility < 0.72;
    } else {
      const baseVis = this.mode === 'storm' ? 0.68 : 0.82;
      const swing = this.mode === 'storm' ? 0.18 : 0.14;
      const wave = Math.sin(this.time * 0.24);
      const waveDerivative = Math.cos(this.time * 0.24);
      this.visibility = Math.max(0.45, Math.min(1, baseVis + wave * swing));
      this.fogDensity = Math.max(0, 1 - this.visibility);
      this.fogApproaching =
        this.visibility < 0.72 || (waveDerivative < -0.45 && this.visibility < 0.82);
    }

    for (const bank of this.fogBanks) {
      bank.x -= bank.speed * this.windSpeed * dt;
      if (bank.x + bank.radiusX < -60) {
        bank.x = width + bank.radiusX + 40;
      }
    }

    for (const flake of this.flakes) {
      flake.y += flake.speed * speedMultiplier * dt;
      flake.x += windX * dt;
      if (flake.y > height) {
        flake.y = -6;
        flake.x = Math.random() * width;
      }
      if (flake.x < 0) {
        flake.x = width;
      }
    }

    for (const streak of this.windStreaks) {
      streak.x += streak.speed * windDir * activeWindSpeed * dt;
      streak.y += Math.sin(this.time * 2.1 + streak.phase) * 9 * dt;
      if (windDir < 0 && streak.x + streak.length < -20) {
        streak.x = width + 40;
        streak.y = (streak.y + 83) % Math.max(200, height - 40);
      } else if (windDir > 0 && streak.x > width + 20) {
        streak.x = -streak.length - 40;
        streak.y = (streak.y + 83) % Math.max(200, height - 40);
      }
    }
  }

  render(ctx, width = 1280, height = 720) {
    ctx.save();

    // Rolling atmospheric fog veil + far-side drifting fog banks
    if (this.fogDensity > 0.04) {
      const veilAlpha = Math.min(0.46, this.fogDensity * 0.54);
      const grad = ctx.createLinearGradient(0, 0, width, 0);
      grad.addColorStop(0, `rgba(234, 245, 255, ${veilAlpha * 0.35})`);
      grad.addColorStop(0.55, `rgba(169, 197, 223, ${veilAlpha * 0.65})`);
      grad.addColorStop(1, `rgba(234, 245, 255, ${veilAlpha * (this.progressive ? 1.15 : 0.8)})`);
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, width, height);

      for (const bank of this.fogBanks) {
        const yBob = bank.y + Math.sin(this.time * 0.6 + bank.phase) * 14;
        const bankGrad = ctx.createRadialGradient(
          bank.x,
          yBob,
          bank.radiusY * 0.2,
          bank.x,
          yBob,
          bank.radiusX
        );
        bankGrad.addColorStop(0, `rgba(234, 245, 255, ${Math.min(0.4, this.fogDensity * 0.48)})`);
        bankGrad.addColorStop(1, 'rgba(234, 245, 255, 0)');
        ctx.fillStyle = bankGrad;
        ctx.beginPath();
        ctx.ellipse(bank.x, yBob, bank.radiusX, bank.radiusY, 0, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // Flowing wind streak particles across all sky levels
    for (const streak of this.windStreaks) {
      ctx.globalAlpha = streak.alpha * (this.mode === 'storm' ? 1.5 : 1);
      ctx.strokeStyle = this.tint;
      ctx.lineWidth = 1.3;
      ctx.beginPath();
      ctx.moveTo(streak.x, streak.y);
      ctx.quadraticCurveTo(
        streak.x + streak.length * 0.5,
        streak.y + Math.sin(this.time * 4 + streak.phase) * 4,
        streak.x + streak.length,
        streak.y
      );
      ctx.stroke();
    }

    if (this.mode !== 'clear') {
      for (const flake of this.flakes) {
        ctx.globalAlpha = flake.alpha;
        if (this.mode === 'storm') {
          ctx.strokeStyle = PALETTE.skyBlue;
          ctx.lineWidth = 1.4;
          ctx.beginPath();
          ctx.moveTo(flake.x, flake.y);
          ctx.lineTo(flake.x - 5 * this.windSpeed, flake.y + 12);
          ctx.stroke();
        } else {
          ctx.fillStyle = this.tint;
          ctx.beginPath();
          ctx.arc(flake.x, flake.y, flake.size * 0.75, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }

    ctx.restore();
  }
}
// --- src/effects/AudioManager.js ---
const MusicTracks = Object.freeze({
  MENU: 'menu',
  LEVEL1: 'level1',
  LEVEL2: 'level2',
  LEVEL3: 'level3',
  LEVEL4: 'level4',
  LEVEL5: 'level5',
  LEVEL6: 'level6',
});

const TRACK_CONFIGS = Object.freeze({
  menu: {
    stepDuration: 0.9,
    wave: 'triangle',
    filterFreq: 1100,
    notes: [293.66, 369.99, 440.0, 554.37, 440.0, 369.99, 329.63, 440.0],
    bass: [146.83, 146.83, 110.0, 110.0],
  },
  level1: {
    stepDuration: 1.0,
    wave: 'sine',
    filterFreq: 950,
    notes: [261.63, 329.63, 392.0, 493.88, 523.25, 493.88, 392.0, 329.63],
    bass: [130.81, 130.81, 196.0, 196.0],
  },
  level2: {
    stepDuration: 0.85,
    wave: 'triangle',
    filterFreq: 750,
    notes: [293.66, 349.23, 440.0, 392.0, 329.63, 349.23, 293.66, 261.63],
    bass: [146.83, 130.81, 116.54, 130.81],
  },
  level3: {
    stepDuration: 0.55,
    wave: 'sawtooth',
    filterFreq: 680,
    notes: [220.0, 329.63, 261.63, 293.66, 220.0, 392.0, 329.63, 246.94],
    bass: [110.0, 110.0, 98.0, 82.41],
  },
  level4: {
    stepDuration: 0.78,
    wave: 'sine',
    filterFreq: 1600,
    notes: [369.99, 466.16, 554.37, 659.25, 739.99, 659.25, 554.37, 466.16],
    bass: [185.0, 185.0, 146.83, 164.81],
  },
  level5: {
    stepDuration: 0.5,
    wave: 'triangle',
    filterFreq: 820,
    notes: [329.63, 349.23, 493.88, 523.25, 493.88, 392.0, 349.23, 311.13],
    bass: [164.81, 164.81, 146.83, 130.81],
  },
  level6: {
    stepDuration: 0.6,
    wave: 'sawtooth',
    filterFreq: 1250,
    notes: [293.66, 440.0, 587.33, 698.46, 880.0, 698.46, 587.33, 523.25],
    bass: [146.83, 116.54, 130.81, 146.83],
  },
});

/**
 * Web Audio mixer and procedural synthesizer providing all SFX
 * and 7 adaptive background music themes with independent Master, Music,
 * and SFX volume controls plus instant mute.
 */
class AudioManager {
  constructor(
    settings = {
      soundEnabled: true,
      masterVolume: 0.7,
      musicVolume: 0.55,
      sfxVolume: 0.75,
    }
  ) {
    this.settings = {
      soundEnabled: true,
      masterVolume: 0.7,
      musicVolume: 0.55,
      sfxVolume: 0.75,
      ...settings,
    };
    this.ctx = null;
    this.masterGain = null;
    this.musicGain = null;
    this.sfxGain = null;

    this.currentTrack = MusicTracks.MENU;
    this.musicPlaying = false;
    this.musicStepTimer = 0;
    this.musicStepIndex = 0;
    this.platformHumCooldown = 0;
  }

  updateSettings(settings) {
    this.settings = { ...this.settings, ...settings };
    this._syncGains();
  }

  _ensureContext() {
    if (!this.ctx && typeof window !== 'undefined') {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (AudioCtx) {
        this.ctx = new AudioCtx();
        this.masterGain = this.ctx.createGain();
        this.musicGain = this.ctx.createGain();
        this.sfxGain = this.ctx.createGain();

        this.musicGain.connect(this.masterGain);
        this.sfxGain.connect(this.masterGain);
        this.masterGain.connect(this.ctx.destination);
        this._syncGains();
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  _syncGains() {
    if (!this.ctx || !this.masterGain) {
      return;
    }
    const now = this.ctx.currentTime;
    const muted = !this.settings.soundEnabled;
    const master = muted ? 0 : Math.max(0, Math.min(1, this.settings.masterVolume ?? 0.7));
    const music = Math.max(0, Math.min(1, this.settings.musicVolume ?? 0.55));
    const sfx = Math.max(0, Math.min(1, this.settings.sfxVolume ?? 0.75));

    this.masterGain.gain.setTargetAtTime(master, now, 0.02);
    this.musicGain.gain.setTargetAtTime(music * 0.28, now, 0.04);
    this.sfxGain.gain.setTargetAtTime(sfx, now, 0.02);
  }

  unlockAndStartMusic() {
    this._ensureContext();
    this.musicPlaying = true;
  }

  setMusicTrack(trackId) {
    if (this.currentTrack === trackId) {
      return;
    }
    this.currentTrack = TRACK_CONFIGS[trackId] ? trackId : MusicTracks.MENU;
    this.musicStepIndex = 0;
    this.musicStepTimer = 0;
  }

  update(dt) {
    if (this.platformHumCooldown > 0) {
      this.platformHumCooldown = Math.max(0, this.platformHumCooldown - dt);
    }

    if (!this.musicPlaying || !this.settings.soundEnabled) {
      return;
    }
    if (!this.ctx || this.ctx.state !== 'running') {
      return;
    }

    const cfg = TRACK_CONFIGS[this.currentTrack] || TRACK_CONFIGS.menu;
    this.musicStepTimer -= dt;
    if (this.musicStepTimer <= 0) {
      this.musicStepTimer = cfg.stepDuration;
      this._playMusicStep(cfg);
      this.musicStepIndex += 1;
    }
  }

  _playMusicStep(cfg) {
    if (!this.ctx || !this.musicGain) {
      return;
    }
    const now = this.ctx.currentTime;
    const noteFreq = cfg.notes[this.musicStepIndex % cfg.notes.length];
    const bassFreq = cfg.bass[Math.floor(this.musicStepIndex / 2) % cfg.bass.length];

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(cfg.filterFreq, now);
    filter.connect(this.musicGain);

    // Lead melodic voice
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = cfg.wave;
    osc.frequency.setValueAtTime(noteFreq, now);

    const dur = cfg.stepDuration * 1.15;
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.18, now + 0.06);
    gain.gain.exponentialRampToValueAtTime(0.001, now + dur);

    osc.connect(gain);
    gain.connect(filter);
    osc.start(now);
    osc.stop(now + dur + 0.02);
    osc.onended = () => {
      osc.disconnect();
      gain.disconnect();
      if (this.musicStepIndex % 2 !== 0) {
        filter.disconnect();
      }
    };

    // Warm bass pulse on even steps
    if (this.musicStepIndex % 2 === 0) {
      const bassOsc = this.ctx.createOscillator();
      const bassGain = this.ctx.createGain();
      bassOsc.type = 'sine';
      bassOsc.frequency.setValueAtTime(bassFreq, now);

      const bassDur = cfg.stepDuration * 1.9;
      bassGain.gain.setValueAtTime(0.001, now);
      bassGain.gain.linearRampToValueAtTime(0.22, now + 0.08);
      bassGain.gain.exponentialRampToValueAtTime(0.001, now + bassDur);

      bassOsc.connect(bassGain);
      bassGain.connect(filter);
      bassOsc.start(now);
      bassOsc.stop(now + bassDur + 0.02);
      bassOsc.onended = () => {
        bassOsc.disconnect();
        bassGain.disconnect();
        filter.disconnect();
      };
    }
  }

  playTone(frequency = 440, duration = 0.08, type = 'triangle', peak = 0.14, endFreq = null, delay = 0) {
    if (!this.settings.soundEnabled || (this.settings.masterVolume ?? 0.7) <= 0) {
      return;
    }
    const ctx = this._ensureContext();
    if (!ctx || !this.sfxGain) {
      return;
    }

    const start = ctx.currentTime + Math.max(0, delay);
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(Math.max(20, frequency), start);
    if (endFreq !== null) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(40, endFreq), start + duration);
    }

    gain.gain.setValueAtTime(Math.max(0.001, peak), start);
    gain.gain.exponentialRampToValueAtTime(0.001, start + duration);

    osc.connect(gain);
    gain.connect(this.sfxGain);
    osc.start(start);
    osc.stop(start + duration + 0.01);
    osc.onended = () => {
      osc.disconnect();
      gain.disconnect();
    };
  }

  playButtonClick() {
    this.unlockAndStartMusic();
    this.playTone(620, 0.045, 'triangle', 0.12, 820);
  }

  playTetherLaunch() {
    this.unlockAndStartMusic();
    this.playTone(320, 0.11, 'triangle', 0.16, 760);
  }

  playTetherAttach() {
    this.playTone(740, 0.07, 'triangle', 0.16);
    this.playTone(1110, 0.08, 'sine', 0.13);
  }

  playTensionWarning() {
    this.playTone(880, 0.045, 'square', 0.09, 720);
  }

  playCableSnap() {
    this.playTone(340, 0.16, 'sawtooth', 0.2, 95);
  }

  playLaserActivate() {
    this.playTone(440, 0.12, 'triangle', 0.14, 880);
    this.playTone(990, 0.14, 'sine', 0.12, 1320);
  }

  playCrystalReflection() {
    this.playTone(1046.5, 0.09, 'sine', 0.14);
    this.playTone(1567.98, 0.11, 'sine', 0.1);
  }

  playPlatformMovement() {
    if (this.platformHumCooldown > 0) {
      return;
    }
    this.platformHumCooldown = 0.65;
    this.playTone(135, 0.16, 'sine', 0.05, 160);
  }

  playLevelComplete() {
    const chord = [523.25, 659.25, 783.99, 1046.5];
    chord.forEach((freq, idx) => {
      this.playTone(freq, 0.18, 'triangle', 0.14, null, idx * 0.07);
    });
  }

  playGameOver() {
    const notes = [392.0, 293.66, 196.0];
    notes.forEach((freq, idx) => {
      this.playTone(freq, 0.16, 'sawtooth', 0.13, null, idx * 0.085);
    });
  }

  destroy() {
    this.musicPlaying = false;
    if (this.ctx) {
      const ctx = this.ctx;
      this.ctx = null;
      this.masterGain = null;
      this.musicGain = null;
      this.sfxGain = null;
      if (ctx.state !== 'closed') {
        ctx.close().catch(() => {});
      }
    }
  }
}
// --- src/effects/SkyBackdrop.js ---
/**
 * Multi-layer procedural Canvas sky-world environment featuring:
 * - Distinct per-level celestial lighting (sunlight, eclipse, crescent moon, aurora, stars)
 * - 3 parallax cloud layers with animated billowing lobes
 * - Distant & mid-ground floating islands with spires and sky waterfalls
 * - Distant sky whales & cloud docks with animated tail motion
 * - Animated background bird flocks
 * - Floating debris shards at multiple depths
 * - Atmospheric horizon haze and foreground mist
 */
class SkyBackdrop {
  constructor() {
    this.time = 0;

    this.theme = {
      skyTop: PALETTE.deepNavy,
      skyMid: '#1D3B6B',
      skyLow: '#367AA8',
      skyHorizon: PALETTE.skyBlue,
      glowColor: PALETTE.brassGold,
      accent: PALETTE.crystalCyan,
      hazeColor: 'rgba(86, 185, 232, 0.24)',
      cloudTint: 'rgba(234, 245, 255, 0.45)',
      cloudShadow: 'rgba(86, 185, 232, 0.16)',
      celestial: 'sun',
      stars: false,
      aurora: false,
      lightning: false,
      windSpeed: 1.0,
      isFinale: false,
    };

    this.starField = Array.from({ length: 58 }, (_, idx) => ({
      x: (idx * 197 + 41) % 1280,
      y: (idx * 113 + 23) % 410,
      r: 0.75 + (idx % 3) * 0.55,
      phase: idx * 0.7,
    }));

    // Layer 0 (far), Layer 1 (mid), Layer 2 (low/foreground-adjacent)
    this.clouds = [
      { x: 90, y: 82, scale: 1.0, speed: 4, depth: 0.05, layer: 0, phase: 0.2 },
      { x: 520, y: 68, scale: 1.25, speed: 5, depth: 0.06, layer: 0, phase: 1.7 },
      { x: 980, y: 105, scale: 0.95, speed: 4.2, depth: 0.05, phase: 3.1 },
      { x: 180, y: 180, scale: 1.15, speed: 7.5, depth: 0.14, layer: 1, phase: 0.8 },
      { x: 640, y: 235, scale: 1.38, speed: 9.2, depth: 0.18, layer: 1, phase: 2.3 },
      { x: 1110, y: 190, scale: 1.05, speed: 8.1, depth: 0.15, layer: 1, phase: 4.0 },
      { x: 260, y: 515, scale: 1.5, speed: 14, depth: 0.34, layer: 2, phase: 1.1 },
      { x: 860, y: 545, scale: 1.65, speed: 16, depth: 0.38, layer: 2, phase: 2.8 },
    ];

    this.distantIslands = [
      { x: 160, y: 365, width: 145, height: 68, depth: 0.14, hasSpire: true, hasWaterfall: false, layer: 0 },
      { x: 690, y: 310, width: 210, height: 86, depth: 0.12, hasSpire: false, hasWaterfall: true, layer: 0 },
      { x: 1160, y: 390, width: 175, height: 74, depth: 0.18, hasSpire: true, hasWaterfall: false, layer: 0 },
      { x: 420, y: 455, width: 130, height: 54, depth: 0.28, hasSpire: true, hasWaterfall: true, layer: 1 },
      { x: 1010, y: 480, width: 155, height: 60, depth: 0.31, hasSpire: false, hasWaterfall: false, layer: 1 },
    ];

    this.skyWhales = [
      { x: 250, y: 150, scale: 1.28, speed: 6.4, depth: 0.1, phase: 0, isDock: true },
      { x: 890, y: 105, scale: 0.72, speed: 4.1, depth: 0.05, phase: 2.2, isDock: false },
      { x: 1210, y: 225, scale: 0.56, speed: 3.4, depth: 0.04, phase: 4.1, isDock: false },
    ];

    this.birds = Array.from({ length: 14 }, (_, idx) => ({
      x: (idx * 137) % 1400,
      y: 95 + (idx % 5) * 44 + (idx % 2) * 12,
      speed: 24 + (idx % 4) * 8,
      depth: 0.09 + (idx % 3) * 0.05,
      scale: 0.7 + (idx % 3) * 0.25,
      flapSpeed: 5.5 + (idx % 4) * 1.1,
      phase: idx * 0.9,
    }));

    this.debris = Array.from({ length: 18 }, (_, idx) => ({
      x: (idx * 163) % 1500,
      y: 120 + (idx * 79) % 540,
      size: 4 + (idx % 4) * 2.5,
      speedX: -8 - (idx % 3) * 5,
      depth: idx < 11 ? 0.26 : 0.62,
      foreground: idx >= 11,
      rotSpeed: (idx % 2 === 0 ? 1 : -1) * (0.4 + (idx % 3) * 0.3),
      phase: idx * 1.3,
      kind: idx % 3 === 0 ? 'crystal' : idx % 3 === 1 ? 'brass' : 'rock',
    }));

    this.lightningTimer = 4.5;
    this.lightningFlash = 0;

    // Cached static gradients rebuilt only when theme or dimensions change
    this._gradCache = {
      ctx: null,
      width: 0,
      height: 0,
      skyGrad: null,
      vignetteGrad: null,
      hazeGrad: null,
      auroraGrads: null,
    };
  }

  _invalidateGradCache() {
    this._gradCache.skyGrad = null;
    this._gradCache.vignetteGrad = null;
    this._gradCache.hazeGrad = null;
    this._gradCache.auroraGrads = null;
  }

  setTheme(theme) {
    if (!theme) {
      return;
    }
    this.theme = { ...this.theme, ...theme };
    this._invalidateGradCache();
  }

  update(dt, width = 1280) {
    this.time += dt;
    const wind = this.theme.windSpeed || 1;
    const cloudSpan = width + 420;

    for (const cloud of this.clouds) {
      cloud.x = ((cloud.x + cloud.speed * wind * dt + 210) % cloudSpan) - 210;
    }

    for (const whale of this.skyWhales) {
      whale.x = ((whale.x + whale.speed * dt + 240) % (width + 480)) - 240;
    }

    for (const bird of this.birds) {
      bird.x = ((bird.x + bird.speed * wind * dt + 100) % (width + 240)) - 100;
    }

    for (const shard of this.debris) {
      shard.x = ((shard.x + shard.speedX * wind * dt + width + 220) % (width + 220)) - 110;
    }

    if (this.theme.lightning) {
      this.lightningFlash = Math.max(0, this.lightningFlash - dt * 3.5);
      this.lightningTimer -= dt;
      if (this.lightningTimer <= 0) {
        this.lightningFlash = 0.28;
        this.lightningTimer = 3.2 + Math.abs(Math.sin(this.time * 1.7)) * 4.5;
      }
    } else {
      this.lightningFlash = 0;
    }
  }

  render(ctx, width, height, camera, showSurveyGrid = true) {
    this._renderSkyGradient(ctx, width, height);
    if (this.theme.aurora) {
      this._renderAurora(ctx, width, height);
    }
    this._renderSunlight(ctx, width, height);
    this._renderCloudsByLayer(ctx, width, camera, 0);
    this._renderSkyWhales(ctx, width, camera);
    if (this.theme.isFinale) {
      this._drawSkyWhale(
        ctx,
        width * 0.52 - (camera.x * 0.08) % 240,
        height * 0.32 + Math.sin(this.time * 0.65) * 9,
        2.15,
        true,
        1.1
      );
    }
    this._renderDistantIslandsByLayer(ctx, width, camera, 0);
    this._renderBirds(ctx, width, camera);
    this._renderCloudsByLayer(ctx, width, camera, 1);
    this._renderDistantIslandsByLayer(ctx, width, camera, 1);
    this._renderDebris(ctx, width, camera, false);
    this._renderAtmosphericHaze(ctx, width, height);

    if (this.lightningFlash > 0) {
      ctx.save();
      ctx.fillStyle = `rgba(234, 245, 255, ${this.lightningFlash})`;
      ctx.fillRect(0, 0, width, height);

      // Distant jagged lightning bolt silhouette during storm flash
      const boltX = width * (0.22 + ((Math.floor(this.time * 2) % 3) * 0.28));
      ctx.strokeStyle = `rgba(234, 245, 255, ${Math.min(0.95, this.lightningFlash * 3)})`;
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(boltX, 0);
      ctx.lineTo(boltX - 18, 72);
      ctx.lineTo(boltX + 12, 130);
      ctx.lineTo(boltX - 24, 215);
      ctx.lineTo(boltX + 6, 290);
      ctx.stroke();
      ctx.restore();
    }

    if (showSurveyGrid) {
      this._renderSurveyOverlay(ctx, width, height, camera);
    }
  }

  /**
   * Renders low parallax cloud wisps and foreground floating debris in front of level geometry.
   */
  renderForeground(ctx, width, height, camera) {
    this._renderCloudsByLayer(ctx, width, camera, 2);
    this._renderDebris(ctx, width, camera, true);
  }

  renderVignette(ctx, width, height) {
    ctx.save();
    if (
      !this._gradCache.vignetteGrad ||
      this._gradCache.ctx !== ctx ||
      this._gradCache.width !== width ||
      this._gradCache.height !== height
    ) {
      const grad = ctx.createRadialGradient(
        width * 0.5,
        height * 0.48,
        width * 0.3,
        width * 0.5,
        height * 0.5,
        width * 0.74
      );
      grad.addColorStop(0, 'rgba(16, 28, 53, 0)');
      grad.addColorStop(1, 'rgba(8, 14, 28, 0.48)');
      this._gradCache.vignetteGrad = grad;
      this._gradCache.ctx = ctx;
      this._gradCache.width = width;
      this._gradCache.height = height;
    }
    ctx.fillStyle = this._gradCache.vignetteGrad;
    ctx.fillRect(0, 0, width, height);
    ctx.restore();
  }

  _renderSkyGradient(ctx, width, height) {
    if (
      !this._gradCache.skyGrad ||
      this._gradCache.ctx !== ctx ||
      this._gradCache.width !== width ||
      this._gradCache.height !== height
    ) {
      const sky = ctx.createLinearGradient(0, 0, 0, height);
      sky.addColorStop(0, this.theme.skyTop);
      sky.addColorStop(0.45, this.theme.skyMid);
      sky.addColorStop(0.84, this.theme.skyLow);
      sky.addColorStop(1, this.theme.skyHorizon);
      this._gradCache.skyGrad = sky;
      this._gradCache.ctx = ctx;
      this._gradCache.width = width;
      this._gradCache.height = height;
    }
    ctx.fillStyle = this._gradCache.skyGrad;
    ctx.fillRect(0, 0, width, height);

    if (this.theme.stars) {
      ctx.save();
      for (const s of this.starField) {
        const twinkle = 0.35 + Math.sin(this.time * 1.9 + s.phase) * 0.3;
        ctx.globalAlpha = Math.max(0.1, twinkle);
        ctx.fillStyle = PALETTE.cloudWhite;
        ctx.beginPath();
        ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }
  }

  _renderAurora(ctx, width, height) {
    ctx.save();
    if (
      !this._gradCache.auroraGrads ||
      this._gradCache.ctx !== ctx ||
      this._gradCache.width !== width
    ) {
      this._gradCache.auroraGrads = [0, 1].map((band) => {
        const grad = ctx.createLinearGradient(0, 40, width, 240);
        grad.addColorStop(0, 'rgba(98, 232, 255, 0)');
        grad.addColorStop(
          0.5,
          band === 0 ? 'rgba(76, 232, 184, 0.16)' : 'rgba(98, 232, 255, 0.14)'
        );
        grad.addColorStop(1, 'rgba(86, 185, 232, 0)');
        return grad;
      });
    }
    for (let band = 0; band < 2; band += 1) {
      ctx.fillStyle = this._gradCache.auroraGrads[band];

      ctx.beginPath();
      const baseY = 95 + band * 55;
      ctx.moveTo(0, baseY);
      for (let x = 0; x <= width; x += 80) {
        const wave = Math.sin(x * 0.005 + this.time * 0.7 + band * 1.8) * 28;
        ctx.lineTo(x, baseY + wave);
      }
      ctx.lineTo(width, baseY + 110);
      ctx.lineTo(0, baseY + 110);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  }

  _renderSunlight(ctx, width, height) {
    const sunX = width * 0.77;
    const sunY = this.theme.celestial === 'sunset' ? height * 0.34 : height * 0.2;

    if (this.theme.celestial === 'moon') {
      drawGlow(ctx, sunX, sunY, 170, PALETTE.crystalCyan, 0.18);
      ctx.save();
      ctx.fillStyle = PALETTE.cloudWhite;
      ctx.beginPath();
      ctx.arc(sunX, sunY, 26, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = this.theme.skyTop;
      ctx.beginPath();
      ctx.arc(sunX - 10, sunY - 5, 22, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    } else if (this.theme.celestial === 'eclipse') {
      drawGlow(ctx, sunX, sunY, 220, this.theme.glowColor, 0.26);
      ctx.save();
      ctx.fillStyle = PALETTE.deepNavy;
      ctx.strokeStyle = PALETTE.brassBright;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(sunX, sunY, 28, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    } else {
      drawGlow(ctx, sunX, sunY, 260, this.theme.glowColor, 0.22);
      drawGlow(ctx, sunX, sunY, 105, PALETTE.cloudWhite, 0.28);
      ctx.save();
      ctx.fillStyle = 'rgba(234, 245, 255, 0.65)';
      ctx.beginPath();
      ctx.arc(sunX, sunY, 22, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // Animated diagonal volumetric sunbeams
    ctx.save();
    const pulse = 0.048 + Math.sin(this.time * 0.6) * 0.014;
    const rays = [
      { x: sunX - 190, w: 110 },
      { x: sunX - 20, w: 165 },
      { x: sunX + 145, w: 95 },
    ];
    for (const ray of rays) {
      const grad = ctx.createLinearGradient(ray.x, 0, ray.x - 240, height);
      grad.addColorStop(0, `rgba(234, 245, 255, ${pulse * 1.45})`);
      grad.addColorStop(1, 'rgba(86, 185, 232, 0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.moveTo(ray.x, 0);
      ctx.lineTo(ray.x + ray.w, 0);
      ctx.lineTo(ray.x + ray.w - 300, height);
      ctx.lineTo(ray.x - 300, height);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  }

  _renderSkyWhales(ctx, width, camera) {
    for (const whale of this.skyWhales) {
      const px = this._wrapParallax(whale.x - camera.x * whale.depth, width + 480, 240);
      const py =
        whale.y -
        camera.y * whale.depth * 0.45 +
        Math.sin(this.time * 0.9 + whale.phase) * 8;
      this._drawSkyWhale(ctx, px, py, whale.scale, whale.isDock, whale.phase);
    }
  }

  _drawSkyWhale(ctx, x, y, scale, isDock, phase) {
    const tailWag = Math.sin(this.time * 1.8 + phase) * 6;
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(scale, scale);

    const bodyGrad = ctx.createLinearGradient(0, -34, 0, 34);
    bodyGrad.addColorStop(0, 'rgba(18, 34, 66, 0.9)');
    bodyGrad.addColorStop(0.7, 'rgba(34, 68, 114, 0.72)');
    bodyGrad.addColorStop(1, 'rgba(86, 185, 232, 0.4)');
    ctx.fillStyle = bodyGrad;
    ctx.strokeStyle = 'rgba(234, 245, 255, 0.2)';
    ctx.lineWidth = 1.2;

    ctx.beginPath();
    ctx.moveTo(-95, 4);
    ctx.bezierCurveTo(-72, -30, 12, -34, 72, -14);
    ctx.bezierCurveTo(106, -4, 120, 12, 96, 22);
    ctx.bezierCurveTo(42, 32, -40, 26, -95, 10);
    ctx.lineTo(-124, -12 + tailWag);
    ctx.lineTo(-112, 6 + tailWag * 0.5);
    ctx.lineTo(-128, 22 + tailWag);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    if (isDock) {
      ctx.strokeStyle = 'rgba(216, 166, 74, 0.65)';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(-26, -24);
      ctx.lineTo(42, -22);
      ctx.moveTo(-14, 18);
      ctx.lineTo(-14, 38);
      ctx.moveTo(28, 20);
      ctx.lineTo(28, 38);
      ctx.stroke();

      ctx.fillStyle = PALETTE.copperDark;
      ctx.strokeStyle = PALETTE.brassGold;
      ctx.lineWidth = 1.4;
      ctx.fillRect(-26, 36, 66, 11);
      ctx.strokeRect(-26, 36, 66, 11);

      drawGlow(ctx, -18, 41, 14, PALETTE.brassBright, 0.45);
      drawGlow(ctx, 32, 41, 14, PALETTE.crystalCyan, 0.45);
      ctx.fillStyle = PALETTE.brassBright;
      ctx.fillRect(-20, 39, 4, 4);
      ctx.fillStyle = PALETTE.crystalCyan;
      ctx.fillRect(30, 39, 4, 4);
    }

    ctx.restore();
  }

  _renderDistantIslandsByLayer(ctx, width, camera, layer) {
    for (const island of this.distantIslands) {
      if (island.layer !== layer) {
        continue;
      }
      const px = this._wrapParallax(island.x - camera.x * island.depth, width + 360, 180);
      const bob = Math.sin(this.time * 0.7 + island.x * 0.01) * 3;
      const py = island.y - camera.y * island.depth * 0.45 + bob;
      this._drawDistantIsland(
        ctx,
        px,
        py,
        island.width,
        island.height,
        island.hasSpire,
        island.hasWaterfall,
        layer
      );
    }
  }

  _drawDistantIsland(ctx, x, y, w, h, hasSpire, hasWaterfall, layer) {
    ctx.save();
    ctx.translate(x, y);
    ctx.globalAlpha = layer === 0 ? 0.78 : 0.92;

    const rockGrad = ctx.createLinearGradient(0, 0, 0, h);
    rockGrad.addColorStop(0, 'rgba(35, 61, 107, 0.85)');
    rockGrad.addColorStop(1, 'rgba(16, 28, 53, 0.94)');
    ctx.fillStyle = rockGrad;

    ctx.beginPath();
    ctx.moveTo(-w * 0.5, 0);
    ctx.lineTo(w * 0.5, 0);
    ctx.lineTo(w * 0.3, h * 0.65);
    ctx.lineTo(0, h);
    ctx.lineTo(-w * 0.28, h * 0.6);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = 'rgba(86, 185, 232, 0.36)';
    ctx.fillRect(-w * 0.5, -5, w, 6);

    if (hasWaterfall) {
      const wfGrad = ctx.createLinearGradient(0, 0, 0, h + 65);
      wfGrad.addColorStop(0, 'rgba(98, 232, 255, 0.5)');
      wfGrad.addColorStop(1, 'rgba(234, 245, 255, 0)');
      ctx.fillStyle = wfGrad;
      ctx.fillRect(w * 0.1, 0, 8, h + 65);
    }

    if (hasSpire) {
      ctx.fillStyle = 'rgba(182, 107, 69, 0.6)';
      ctx.fillRect(-8, -32, 16, 28);
      ctx.fillStyle = PALETTE.brassGold;
      ctx.beginPath();
      ctx.arc(0, -34, 4, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  _renderCloudsByLayer(ctx, width, camera, layer) {
    for (const cloud of this.clouds) {
      if (cloud.layer !== layer) {
        continue;
      }
      const px = this._wrapParallax(cloud.x - camera.x * cloud.depth, width + 420, 210);
      const bob = Math.sin(this.time * 0.55 + cloud.phase) * 4;
      const py = cloud.y - camera.y * cloud.depth * 0.4 + bob;
      const pulseScale = cloud.scale * (1 + Math.sin(this.time * 0.8 + cloud.phase) * 0.03);
      this._drawCloudCluster(ctx, px, py, pulseScale, layer);
    }
  }

  _drawCloudCluster(ctx, x, y, scale, layer) {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(scale, scale);
    ctx.globalAlpha = layer === 0 ? 0.55 : layer === 2 ? 0.35 : 0.85;

    const grad = ctx.createLinearGradient(0, -28, 0, 20);
    grad.addColorStop(0, this.theme.cloudTint);
    grad.addColorStop(1, this.theme.cloudShadow);
    ctx.fillStyle = grad;

    ctx.beginPath();
    ctx.arc(-42, 4, 22, 0, Math.PI * 2);
    ctx.arc(-14, -8, 28, 0, Math.PI * 2);
    ctx.arc(20, -4, 24, 0, Math.PI * 2);
    ctx.arc(46, 6, 18, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  _renderBirds(ctx, width, camera) {
    ctx.save();
    ctx.strokeStyle = 'rgba(16, 28, 53, 0.72)';
    ctx.lineWidth = 1.6;
    ctx.lineCap = 'round';

    for (const bird of this.birds) {
      const px = this._wrapParallax(bird.x - camera.x * bird.depth, width + 240, 100);
      const py =
        bird.y -
        camera.y * bird.depth * 0.35 +
        Math.sin(this.time * 1.4 + bird.phase) * 6;
      const wingY = Math.sin(this.time * bird.flapSpeed + bird.phase) * 4.5 * bird.scale;
      const span = 8 * bird.scale;

      ctx.beginPath();
      ctx.moveTo(px - span, py + wingY);
      ctx.quadraticCurveTo(px - span * 0.4, py - Math.abs(wingY) * 0.6 - 2, px, py);
      ctx.quadraticCurveTo(px + span * 0.4, py - Math.abs(wingY) * 0.6 - 2, px + span, py + wingY);
      ctx.stroke();
    }
    ctx.restore();
  }

  _renderDebris(ctx, width, camera, foreground) {
    ctx.save();
    for (const shard of this.debris) {
      if (shard.foreground !== foreground) {
        continue;
      }
      const px = this._wrapParallax(shard.x - camera.x * shard.depth, width + 220, 110);
      const py =
        shard.y -
        camera.y * shard.depth * 0.5 +
        Math.sin(this.time * 1.1 + shard.phase) * 8;
      const rot = this.time * shard.rotSpeed + shard.phase;

      ctx.save();
      ctx.translate(px, py);
      ctx.rotate(rot);
      ctx.globalAlpha = foreground ? 0.55 : 0.42;

      if (shard.kind === 'crystal') {
        ctx.fillStyle = this.theme.accent || PALETTE.crystalCyan;
        ctx.beginPath();
        ctx.moveTo(0, -shard.size);
        ctx.lineTo(shard.size * 0.6, 0);
        ctx.lineTo(0, shard.size);
        ctx.lineTo(-shard.size * 0.6, 0);
        ctx.closePath();
        ctx.fill();
      } else if (shard.kind === 'brass') {
        ctx.strokeStyle = PALETTE.brassGold;
        ctx.lineWidth = 1.5;
        ctx.strokeRect(-shard.size * 0.5, -shard.size * 0.5, shard.size, shard.size);
      } else {
        ctx.fillStyle = PALETTE.navyLight;
        ctx.beginPath();
        ctx.moveTo(-shard.size, -shard.size * 0.4);
        ctx.lineTo(shard.size * 0.7, -shard.size * 0.7);
        ctx.lineTo(shard.size * 0.5, shard.size * 0.8);
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();
    }
    ctx.restore();
  }

  _renderAtmosphericHaze(ctx, width, height) {
    ctx.save();
    if (
      !this._gradCache.hazeGrad ||
      this._gradCache.ctx !== ctx ||
      this._gradCache.width !== width ||
      this._gradCache.height !== height
    ) {
      const hazeGrad = ctx.createLinearGradient(0, height * 0.45, 0, height);
      hazeGrad.addColorStop(0, 'rgba(86, 185, 232, 0)');
      hazeGrad.addColorStop(0.65, this.theme.hazeColor);
      hazeGrad.addColorStop(1, 'rgba(234, 245, 255, 0.14)');
      this._gradCache.hazeGrad = hazeGrad;
    }
    ctx.fillStyle = this._gradCache.hazeGrad;
    ctx.fillRect(0, height * 0.45, width, height * 0.55);
    ctx.restore();
  }

  _renderSurveyOverlay(ctx, width, height, camera) {
    ctx.save();
    ctx.strokeStyle = 'rgba(234, 245, 255, 0.05)';
    ctx.lineWidth = 1;
    const step = 64;
    const offsetX = -(camera.x % step);
    const offsetY = -(camera.y % step);

    for (let x = offsetX; x < width; x += step) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, height);
      ctx.stroke();
    }
    for (let y = offsetY; y < height; y += step) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(width, y);
      ctx.stroke();
    }

    const cx = width - 86;
    const cy = 96;
    ctx.strokeStyle = 'rgba(216, 166, 74, 0.14)';
    ctx.beginPath();
    ctx.arc(cx, cy, 42, 0, Math.PI * 2);
    ctx.arc(cx, cy, 32, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  _wrapParallax(value, span, margin) {
    return ((((value + margin) % span) + span) % span) - margin;
  }
}
// --- src/ui/MainMenu.js ---
const SVG_NS = 'http://www.w3.org/2000/svg';

/**
 * Animated main menu with steampunk title crest and campaign navigation buttons.
 */
class MainMenu {
  constructor(game) {
    this.game = game;
  }

  mount(root) {
    const overlay = document.createElement('div');
    overlay.className = 'ui-overlay';

    const card = document.createElement('div');
    card.className = 'ui-card';

    const hero = document.createElement('div');
    hero.className = 'menu-hero';

    const crest = document.createElement('div');
    crest.className = 'title-crest';
    crest.append(this._gearIcon('crest-gear'), this._gearIcon('crest-gear reverse'));

    const eyebrow = document.createElement('p');
    eyebrow.className = 'ui-eyebrow';
    eyebrow.textContent = '2D Physics Puzzle';

    const title = document.createElement('h1');
    title.className = 'ui-title-animated';
    title.textContent = 'Harpoon Theodolite';

    const subtitle = document.createElement('p');
    subtitle.className = 'ui-subtitle';
    subtitle.textContent = 'A Skybound Physics Adventure';

    hero.append(crest, eyebrow, title, subtitle);

    const unlocked = Math.max(
      1,
      Math.min(
        this.game.saveManager.data.unlockedLevel ?? 1,
        this.game.levelManager.levels.length
      )
    );

    const save = this.game.saveManager;
    if (save.data.completedLevels.length > 0) {
      const progressNote = document.createElement('p');
      progressNote.className = 'menu-progress-note';
      const statusBadge = save.isFinalCompleted() ? 'Campaign Complete ★' : `${save.data.completedLevels.length}/6 Cleared`;
      progressNote.textContent = `${statusBadge} • Stars: ${save.getTotalStars()}/18 • Score: ${save.getTotalScore()}`;
      hero.appendChild(progressNote);
    }

    const actions = document.createElement('div');
    actions.className = 'ui-actions';

    actions.append(
      this._button(
        'Play Game',
        'btn btn-primary',
        () => this.game.continueCampaign(),
        unlocked > 1 ? `Continue Sector ${unlocked}` : 'Sector 1'
      ),
      this._button('Level Selection', 'btn', () => {
        this.game.state.set(GameStates.LEVEL_SELECT);
      }),
      this._button('How to Play', 'btn', () => {
        this.game.state.set(GameStates.TUTORIAL);
      }),
      this._button('Settings', 'btn', () => {
        this.game.state.set(GameStates.SETTINGS);
      }),
      this._button('Credits', 'btn', () => {
        this.game.state.set(GameStates.CREDITS);
      })
    );

    card.append(hero, actions);
    overlay.appendChild(card);
    root.appendChild(overlay);
  }

  _button(label, className, onClick, metaText = '') {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = className;
    btn.appendChild(document.createTextNode(label));

    if (metaText) {
      const meta = document.createElement('span');
      meta.className = 'btn-meta';
      meta.textContent = `(${metaText})`;
      btn.appendChild(meta);
    }

    btn.addEventListener('pointerenter', () => {
      this.game.playMenuHover();
    });
    btn.addEventListener('click', () => {
      this.game.playMenuClick();
      onClick();
    });
    return btn;
  }

  _gearIcon(className) {
    const svg = document.createElementNS(SVG_NS, 'svg');
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('class', className);
    svg.setAttribute('aria-hidden', 'true');

    const path = document.createElementNS(SVG_NS, 'path');
    path.setAttribute('fill', 'currentColor');
    path.setAttribute(
      'd',
      'M10.4 2h3.2l.6 2.3a7.9 7.9 0 0 1 1.9.8l2-1.2 2.3 2.3-1.2 2c.3.6.6 1.2.8 1.9l2.3.6v3.2l-2.3.6a7.9 7.9 0 0 1-.8 1.9l1.2 2-2.3 2.3-2-1.2c-.6.3-1.2.6-1.9.8l-.6 2.3h-3.2l-.6-2.3a7.9 7.9 0 0 1-1.9-.8l-2 1.2-2.3-2.3 1.2-2a7.9 7.9 0 0 1-.8-1.9L2 13.6v-3.2l2.3-.6c.2-.7.5-1.3.8-1.9l-1.2-2L6.2 3.6l2 1.2c.6-.3 1.2-.6 1.9-.8L10.4 2Zm1.6 6.2a3.8 3.8 0 1 0 0 7.6 3.8 3.8 0 0 0 0-7.6Z'
    );
    svg.appendChild(path);
    return svg;
  }
}
// --- src/ui/HUD.js ---
/**
 * Polished non-intrusive gameplay HUD displaying level, objective, progress,
 * star rating, timer, theodolite angle, winch tension, fog visibility,
 * anchor connections, controls, contextual hints, and hazard/system warnings.
 */
class HUD {
  constructor(game) {
    this.game = game;
    this.levelLabel = null;
    this.objectiveLabel = null;
    this.progressLabel = null;
    this.progressFill = null;
    this.timerLabel = null;
    this.starLabel = null;
    this.telemetryLabel = null;
    this.visibilityLabel = null;
    this.visibilityFill = null;
    this.windLabel = null;
    this.connectionsLabel = null;
    this.tensionText = null;
    this.tensionFill = null;
    this.tensionStatus = null;
    this.tensionBox = null;
    this.soundBtn = null;
    this.fullscreenBtn = null;
    this.warningsContainer = null;
    this.hintBanner = null;
    this._cache = {};
    this._lastWarningsKey = null;
    this._lastHintText = null;
  }

  _setText(el, key, value) {
    if (!el || this._cache[key] === value) {
      return;
    }
    this._cache[key] = value;
    el.textContent = value;
  }

  _setWidth(el, key, pctText) {
    if (!el || this._cache[key] === pctText) {
      return;
    }
    this._cache[key] = pctText;
    el.style.width = pctText;
  }

  mount(root) {
    const bar = document.createElement('div');
    bar.className = 'hud-bar';

    // Left Cluster: Level, Objective, Progress, Timer, Stars
    const left = document.createElement('div');
    left.className = 'hud-group hud-cluster-left';

    const leftTop = document.createElement('div');
    leftTop.className = 'hud-line';
    this.levelLabel = document.createElement('span');
    this.levelLabel.className = 'hud-badge';
    this.timerLabel = document.createElement('span');
    this.timerLabel.className = 'hud-timer';
    this.starLabel = document.createElement('span');
    this.starLabel.className = 'hud-stars';
    leftTop.append(this.levelLabel, this.timerLabel, this.starLabel);

    const leftBottom = document.createElement('div');
    leftBottom.className = 'hud-line';
    this.objectiveLabel = document.createElement('span');
    this.objectiveLabel.className = 'hud-objective';
    this.progressLabel = document.createElement('span');
    this.progressLabel.className = 'hud-progress-text';
    leftBottom.append(this.objectiveLabel, this.progressLabel);

    const progressTrack = document.createElement('div');
    progressTrack.className = 'hud-progress-track';
    this.progressFill = document.createElement('div');
    this.progressFill.className = 'hud-progress-fill';
    progressTrack.appendChild(this.progressFill);

    left.append(leftTop, leftBottom, progressTrack);

    // Center Cluster: Theodolite Angle, Winch Tension, Fog Visibility, Anchor Connections
    const center = document.createElement('div');
    center.className = 'hud-group hud-tension-box';
    this.tensionBox = center;

    const tensionHeader = document.createElement('div');
    tensionHeader.className = 'hud-tension-header';
    this.tensionText = document.createElement('span');
    this.tensionStatus = document.createElement('span');
    this.tensionStatus.className = 'hud-tension-status';
    tensionHeader.append(this.tensionText, this.tensionStatus);

    const track = document.createElement('div');
    track.className = 'hud-tension-track';
    this.tensionFill = document.createElement('div');
    this.tensionFill.className = 'hud-tension-fill';
    track.appendChild(this.tensionFill);

    const instrumentLine = document.createElement('div');
    instrumentLine.className = 'hud-line hud-instrument-meta';
    this.telemetryLabel = document.createElement('span');
    this.telemetryLabel.className = 'hud-telemetry';
    const visWrap = document.createElement('span');
    visWrap.className = 'hud-vis-wrap';
    this.visibilityLabel = document.createElement('span');
    this.visibilityLabel.className = 'hud-visibility';
    const visTrack = document.createElement('span');
    visTrack.className = 'hud-vis-track';
    this.visibilityFill = document.createElement('span');
    this.visibilityFill.className = 'hud-vis-fill';
    visTrack.appendChild(this.visibilityFill);
    visWrap.append(this.visibilityLabel, visTrack);

    this.windLabel = document.createElement('span');
    this.windLabel.className = 'hud-wind';

    this.connectionsLabel = document.createElement('span');
    this.connectionsLabel.className = 'hud-connections';
    instrumentLine.append(this.telemetryLabel, visWrap, this.windLabel, this.connectionsLabel);

    center.append(tensionHeader, track, instrumentLine);

    // Right Cluster: Sound, Help, Restart, Pause
    const right = document.createElement('div');
    right.className = 'hud-group hud-controls';

    this.soundBtn = this._hudButton('', () => this.game.toggleSound());
    this.fullscreenBtn = this._hudButton('Full', () => {
      this.game.playMenuClick();
      this.game.toggleFullscreen();
    });
    if (!this.game.isFullscreenSupported()) {
      this.fullscreenBtn.hidden = true;
    }
    const helpBtn = this._hudButton('Help (H)', () => this.game.openHelp());
    const restartBtn = this._hudButton('Restart (R)', () => this.game.restartLevel());
    const pauseBtn = this._hudButton('Pause (Esc)', () => this.game.togglePause());

    right.append(this.soundBtn, this.fullscreenBtn, helpBtn, restartBtn, pauseBtn);
    bar.append(left, center, right);

    // Non-blocking Warnings Tray & Contextual Instruction Banner
    this.warningsContainer = document.createElement('div');
    this.warningsContainer.className = 'hud-warnings';

    this.hintBanner = document.createElement('div');
    this.hintBanner.className = 'hud-hint is-hidden';

    this._cache = {};
    this._lastWarningsKey = null;
    this._lastHintText = null;
    root.append(bar, this.warningsContainer, this.hintBanner);
    this.refresh();
  }

  _hudButton(label, onClick) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'btn hud-btn';
    btn.textContent = label;
    btn.addEventListener('click', onClick);
    return btn;
  }

  refresh() {
    if (!this.levelLabel || !this.game.state.is(GameStates.PLAYING)) {
      return;
    }

    const level = this.game.levelManager.currentLevel;
    const player = this.game.player;
    const theodolite = this.game.theodolite;
    const winch = this.game.winch;
    const weather = this.game.weather;
    const entities = this.game.entities;

    const totalCrystals = level?.crystals.length ?? 0;
    const collected = this.game.collectedCrystals;
    const stars = this.game.saveManager.computeStars(collected, totalCrystals);

    this._setText(this.levelLabel, 'level', `L${level?.number ?? 1}: ${level?.name ?? ''}`);
    this._setText(this.timerLabel, 'timer', `${this.game.elapsedTime.toFixed(1)}s / ${level?.timeTarget ?? 60}s`);
    this._setText(this.starLabel, 'stars', `${'★'.repeat(stars)}${'☆'.repeat(3 - stars)} (${collected}/${totalCrystals})`);

    // Objective & Progress
    const remaining = Math.max(0, totalCrystals - collected);
    const activeBridges = entities.viaducts.filter(
      (v) => v.mode === ViaductModes.BRIDGE && v.active
    ).length;

    let objectiveText = '';
    if (level?.guidedTutorial) {
      objectiveText =
        activeBridges > 0
          ? 'Obj: Cross Laser Viaduct to Destination Dock'
          : 'Obj: Connect Dock Anchors into a Laser Viaduct';
    } else if (level?.requiredBridges > 0) {
      objectiveText =
        activeBridges < level.requiredBridges
          ? `Obj: Connect Bridges (${activeBridges}/${level.requiredBridges}) & Reach Dock`
          : 'Obj: Cross to Destination Dock before Fog Closes!';
    } else if (level?.isFinale) {
      const seq = this.game.completedSequenceOrder;
      const chainDone = this.game.opticalChainSolved ? '✓' : '○';
      objectiveText =
        seq >= 3 && this.game.opticalChainSolved
          ? 'Obj: Ignite the Central Sky-Whale Beacon!'
          : `Obj: Bridges ${seq}/3 • Crystal Chain ${chainDone}`;
    } else if (level?.maxTethers > 0) {
      objectiveText =
        this.game.completedSequenceOrder < 2
          ? `Obj: Link Viaduct Sequence (${this.game.completedSequenceOrder}/2)`
          : 'Obj: Cross Final Viaduct to Destination!';
    } else if (level?.opticalEmitter) {
      objectiveText = this.game.opticalChainSolved
        ? 'Obj: Cross Awakened Crystal Bridges to Exit!'
        : 'Obj: Align Optical Chain (C1 → C2 → C3 → Core)';
    } else {
      objectiveText =
        remaining > 0
          ? `Obj: Reach Beacon (${remaining} crystal${remaining > 1 ? 's' : ''} left)`
          : 'Obj: Reach Triangulation Beacon!';
    }
    this._setText(this.objectiveLabel, 'objective', objectiveText);

    let progressPct = 0;
    if (level && player) {
      const span = Math.max(1, level.goal.x - level.spawn.x);
      progressPct = Math.max(
        0,
        Math.min(100, Math.round(((player.x - level.spawn.x) / span) * 100))
      );
    }
    this._setText(this.progressLabel, 'progressText', `${progressPct}%`);
    this._setWidth(this.progressFill, 'progressFill', `${progressPct}%`);

    // Theodolite Angle, Fog Visibility, Anchor Connections
    const deg = Math.round(theodolite.angleDegrees);
    const dist = Math.round(theodolite.targetDistance);
    const lockTag = theodolite.lockedAnchor ? ' [LOCK]' : '';
    this._setText(this.telemetryLabel, 'telemetry', `Aim: ${deg}° (${dist}m)${lockTag}`);
    this.telemetryLabel.classList.toggle('is-locked', Boolean(theodolite.lockedAnchor));

    const visPct = Math.round((weather?.visibility ?? 1) * 100);
    this._setText(this.visibilityLabel, 'visibility', `Vis: ${visPct}%`);
    this.visibilityLabel.classList.toggle('is-low', visPct < 72);
    if (this.visibilityFill) {
      this._setWidth(this.visibilityFill, 'visFill', `${visPct}%`);
      this.visibilityFill.classList.toggle('is-critical', visPct < 40);
    }

    if (this.windLabel) {
      if (weather?.windConfig) {
        const gustTag = weather.isGusting ? ' GUST!' : weather.gustIncoming ? ' !' : '';
        this._setText(this.windLabel, 'wind', `Wind: ${weather.windDirectionLabel} ${weather.windKnots}kt${gustTag}`);
        this.windLabel.classList.toggle('is-gust', weather.isGusting || weather.gustIncoming);
      } else {
        this._setText(this.windLabel, 'wind', 'Wind: Calm');
        this.windLabel.classList.remove('is-gust');
      }
    }

    const bridgeCount = entities.viaducts.filter(
      (v) => v.mode === ViaductModes.BRIDGE && v.active
    ).length;
    const tetherChargeTag =
      level?.maxTethers > 0 ? ` • Tethers:${this.game.tethersRemaining}/${level.maxTethers}` : '';
    const activeConn = winch.attachedAnchor
      ? `Tether: ${winch.attachedAnchor.type}${tetherChargeTag}`
      : this.game.selectedPairAnchor
        ? `Pairing: ${this.game.selectedPairAnchor.type}${tetherChargeTag}`
        : `Bridges: ${bridgeCount}${tetherChargeTag}`;
    this._setText(this.connectionsLabel, 'connections', activeConn);

    // Tension Gauge
    const pct = Math.min(100, Math.round(winch.tensionRatio * 100));
    const curLen = Math.round(winch.currentLength);
    const restLen = Math.round(winch.restLength);
    this._setWidth(this.tensionFill, 'tensionFill', `${pct}%`);
    this.tensionBox.classList.toggle('is-warning', winch.isWarning);
    this.tensionBox.classList.toggle('is-snapped', winch.state === WinchStates.SNAPPED);

    this._setText(
      this.tensionText,
      'tensionText',
      winch.state === WinchStates.ATTACHED
        ? `TENSION ${pct}% (${curLen}/${restLen}m)`
        : `TENSION ${pct}%`
    );

    let statusText = 'WINCH READY';
    if (winch.state === WinchStates.SNAPPED) {
      statusText = 'CABLE SNAPPED!';
    } else if (winch.isWarning) {
      statusText =
        winch.tension >= winch.maxTension ? 'OVERLOAD — SNAPPING!' : 'HIGH TENSION!';
    } else if (this.game.tetherFeedbackTimer > 0 && this.game.tetherFeedbackText) {
      statusText = this.game.tetherFeedbackText;
    } else if (winch.state === WinchStates.LAUNCHING) {
      statusText = 'LAUNCHING...';
    } else if (winch.state === WinchStates.ATTACHED) {
      statusText = 'TETHERED';
    } else if (winch.state === WinchStates.RETRACTING) {
      statusText = 'RETRACTING';
    }
    this._setText(this.tensionStatus, 'tensionStatus', statusText);

    // Sound & Fullscreen Buttons
    const soundOn = this.game.saveManager.data.settings.soundEnabled;
    this._setText(this.soundBtn, 'soundBtn', soundOn ? 'Sound: ON (M)' : 'Sound: OFF (M)');
    if (this.fullscreenBtn && !this.fullscreenBtn.hidden) {
      this._setText(this.fullscreenBtn, 'fullBtn', this.game.isFullscreen() ? 'Exit Full' : 'Fullscreen');
    }

    // Active Warnings & Contextual Instructions
    this._refreshWarnings();
    this._refreshHint();
  }

  evaluateWarnings() {
    const warnings = [];
    const { winch, theodolite, weather, entities, player } = this.game;

    if (winch.isWarning || winch.state === WinchStates.SNAPPED) {
      warnings.push({
        kind: 'danger',
        text:
          winch.state === WinchStates.SNAPPED
            ? 'CABLE SNAPPED — RECONNECT'
            : 'EXCESSIVE TETHER TENSION',
      });
    }

    const aimingPoorly =
      theodolite.alignment > 0.35 &&
      theodolite.alignment < 0.86 &&
      !theodolite.lockedAnchor &&
      !winch.attachedAnchor;
    const misfiring = winch.state === WinchStates.LAUNCHING && !winch.targetAnchor;
    if (aimingPoorly || misfiring) {
      warnings.push({
        kind: 'caution',
        text: 'POOR ALIGNMENT — ADJUST THEODOLITE',
      });
    }

    if (weather && (weather.fogApproaching || weather.visibility < 0.72)) {
      warnings.push({
        kind: 'fog',
        text: `APPROACHING FOG (${Math.round(weather.visibility * 100)}% VISIBILITY)`,
      });
    }

    if (weather?.gustIncoming) {
      warnings.push({
        kind: 'danger',
        text: `STRONG WIND GUST INCOMING (${weather.gustCountdown.toFixed(1)}s ${weather.windDirectionLabel})`,
      });
    } else if (weather?.isGusting) {
      warnings.push({
        kind: 'caution',
        text: `STORM GUST ACTIVE (${weather.windDirectionLabel} ${weather.windKnots}kt)`,
      });
    }

    const expiringAnchor =
      winch.attachedAnchor?.type === AnchorTypes.TEMPORARY &&
      winch.attachedAnchor.activeTimer <= 1.2
        ? winch.attachedAnchor
        : entities.anchors.find(
            (a) =>
              a.type === AnchorTypes.TEMPORARY &&
              a.triggered &&
              !a.expired &&
              a.activeTimer <= 1.0
          );
    if (expiringAnchor) {
      warnings.push({
        kind: 'danger',
        text: `TEMPORARY ANCHOR EXPIRING (${expiringAnchor.activeTimer.toFixed(1)}s)`,
      });
    }

    if (player) {
      const nearHazardBeam = entities.viaducts.some(
        (v) => v.mode === ViaductModes.HAZARD && v.active && Math.abs(v.x - player.x) < 220
      );
      const nearMovingPlatform = entities.platforms.some(
        (p) =>
          p.isMoving &&
          Math.hypot(p.x + p.width / 2 - player.x, p.y - player.y) < 160
      );
      const nearStaticHazard = entities.hazards.some(
        (h) => Math.abs(h.x + h.width / 2 - player.x) < 150
      );
      if (nearHazardBeam || nearMovingPlatform || nearStaticHazard) {
        warnings.push({
          kind: 'caution',
          text: nearHazardBeam
            ? 'PULSED LASER HAZARD AHEAD'
            : 'MOVING HAZARD / PLATFORM NEARBY',
        });
      }
    }

    return warnings;
  }

  _refreshWarnings() {
    if (!this.warningsContainer) {
      return;
    }
    const warnings = this.evaluateWarnings().slice(0, 3);
    const key = warnings.map((w) => `${w.kind}:${w.text}`).join('|');
    if (key === this._lastWarningsKey) {
      return;
    }
    this._lastWarningsKey = key;
    this.warningsContainer.innerHTML = '';
    for (const w of warnings) {
      const pill = document.createElement('span');
      pill.className = `hud-warning-pill is-${w.kind}`;
      pill.textContent = `⚠ ${w.text}`;
      this.warningsContainer.appendChild(pill);
    }
  }

  _refreshHint() {
    if (!this.hintBanner) {
      return;
    }
    const hint = this.game.activeHint;
    const text = hint && hint.text ? hint.text : '';
    if (text === this._lastHintText) {
      return;
    }
    this._lastHintText = text;
    if (text) {
      this.hintBanner.textContent = text;
      this.hintBanner.classList.remove('is-hidden');
    } else {
      this.hintBanner.classList.add('is-hidden');
    }
  }
}
// --- src/ui/LevelThumbnail.js ---
/**
 * Renders a visually distinct mini-canvas thumbnail illustration for a level card
 * using that level's unique sky theme and actual geometry.
 */
function createLevelThumbnail(meta, locked = false) {
  const canvas = document.createElement('canvas');
  canvas.width = 280;
  canvas.height = 96;
  canvas.className = 'level-thumb-canvas';

  const ctx = canvas.getContext('2d');
  const def = meta.definition;
  const theme = def.background || def.theme || {
    skyTop: PALETTE.deepNavy,
    skyMid: PALETTE.navyMid,
    skyLow: PALETTE.navyLight,
    skyHorizon: PALETTE.skyBlue,
    glowColor: PALETTE.brassGold,
    accent: PALETTE.crystalCyan,
    stars: false,
  };

  // Distinct sky gradient per level
  const sky = ctx.createLinearGradient(0, 0, 0, canvas.height);
  sky.addColorStop(0, theme.skyTop);
  sky.addColorStop(0.5, theme.skyMid);
  sky.addColorStop(0.85, theme.skyLow);
  sky.addColorStop(1, theme.skyHorizon);
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  // Optional starfield for high-altitude levels
  if (theme.stars) {
    ctx.fillStyle = PALETTE.cloudWhite;
    for (let i = 0; i < 18; i += 1) {
      const sx = (i * 53 + meta.number * 17) % canvas.width;
      const sy = (i * 29 + meta.number * 11) % 48;
      ctx.globalAlpha = 0.45 + (i % 3) * 0.2;
      ctx.fillRect(sx, sy, 1.5, 1.5);
    }
    ctx.globalAlpha = 1;
  }

  // Horizon glow sun/beacon
  const glow = ctx.createRadialGradient(220, 24, 2, 220, 24, 58);
  glow.addColorStop(0, theme.glowColor);
  glow.addColorStop(1, 'rgba(16, 28, 53, 0)');
  ctx.globalAlpha = 0.36;
  ctx.fillStyle = glow;
  ctx.fillRect(150, 0, 130, 86);
  ctx.globalAlpha = 1;

  // Distinct motif silhouette per level (cloud banks + sky-whale on levels 1, 4, 6)
  ctx.fillStyle = 'rgba(234, 245, 255, 0.24)';
  ctx.beginPath();
  ctx.arc(44 + meta.number * 8, 28, 12, 0, Math.PI * 2);
  ctx.arc(60 + meta.number * 8, 25, 15, 0, Math.PI * 2);
  ctx.arc(76 + meta.number * 8, 29, 11, 0, Math.PI * 2);
  ctx.fill();

  if (meta.number % 2 === 0) {
    ctx.fillStyle = 'rgba(16, 28, 53, 0.55)';
    ctx.beginPath();
    ctx.ellipse(205, 22, 24, 7, -0.05, 0, Math.PI * 2);
    ctx.fill();
  }

  // Scale world geometry cleanly into thumbnail viewport
  const scaleX = canvas.width / def.worldWidth;
  const scaleY = canvas.height / def.worldHeight;

  // Platforms (floating islands)
  for (const p of def.platforms) {
    const px = p.x * scaleX;
    const py = p.y * scaleY;
    const pw = Math.max(8, p.width * scaleX);
    const ph = Math.max(5, p.height * scaleY);
    ctx.fillStyle = PALETTE.navyMid;
    ctx.fillRect(px, py, pw, ph);
    ctx.fillStyle = PALETTE.brassGold;
    ctx.fillRect(px, py, pw, 2);
  }

  // Laser viaducts
  for (const v of def.viaducts || []) {
    ctx.fillStyle = PALETTE.dangerRed;
    ctx.fillRect(
      v.x * scaleX,
      v.y * scaleY,
      Math.max(2, v.width * scaleX),
      v.height * scaleY
    );
  }

  // Hazards
  for (const h of def.hazards || []) {
    ctx.fillStyle = PALETTE.dangerRed;
    ctx.fillRect(
      h.x * scaleX,
      h.y * scaleY,
      Math.max(4, h.width * scaleX),
      Math.max(2, h.height * scaleY)
    );
  }

  // Anchors
  for (const a of def.anchors) {
    ctx.fillStyle = PALETTE.brassBright;
    ctx.beginPath();
    ctx.arc(a.x * scaleX, a.y * scaleY, 2.5, 0, Math.PI * 2);
    ctx.fill();
  }

  // Crystals
  for (const c of def.crystals) {
    ctx.fillStyle = PALETTE.crystalCyan;
    ctx.fillRect(c.x * scaleX - 1.5, c.y * scaleY - 1.5, 3, 3);
  }

  // Goal beacon
  const goal = def.destination || def.goal;
  ctx.fillStyle = PALETTE.emeraldBeacon;
  ctx.fillRect(
    goal.x * scaleX,
    goal.y * scaleY,
    Math.max(5, goal.width * scaleX),
    Math.max(7, goal.height * scaleY)
  );

  if (locked) {
    ctx.fillStyle = 'rgba(10, 18, 34, 0.58)';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
  }

  return canvas;
}
// --- src/ui/LevelSelect.js ---
/**
 * Six-level sector selection screen displaying thumbnails, difficulty,
 * descriptions, unlock status, best times, total score, and earned stars.
 */
class LevelSelect {
  constructor(game) {
    this.game = game;
    this.confirmingReset = false;
  }

  mount(root) {
    const overlay = document.createElement('div');
    overlay.className = 'ui-overlay';

    const card = document.createElement('div');
    card.className = 'ui-card ui-card-wide';

    const save = this.game.saveManager;
    const totalScore = save.getTotalScore();
    const totalStars = save.getTotalStars();
    const finalStatus = save.isFinalCompleted() ? 'Campaign Complete ★' : 'In Progress';

    const eyebrow = document.createElement('p');
    eyebrow.className = 'ui-eyebrow';
    eyebrow.textContent = `Skybound Atlas • Score: ${totalScore} • Stars: ${totalStars}/18 • ${finalStatus}`;

    const title = document.createElement('h2');
    title.className = 'ui-title';
    title.textContent = 'Level Selection';

    const subtitle = document.createElement('p');
    subtitle.className = 'ui-subtitle';
    subtitle.textContent = 'Select an unlocked sector or replay completed expeditions.';

    const grid = document.createElement('div');
    grid.className = 'level-grid';

    for (const meta of this.game.levelManager.getAllMetadata()) {
      const unlocked = save.isLevelUnlocked(meta.number);
      const completed = save.isLevelCompleted(meta.number);
      const stars = save.getEarnedStars(meta.number);
      const bestTime = save.getBestTime(meta.number);
      const tile = this._createLevelCard(meta, { unlocked, completed, stars, bestTime });
      grid.appendChild(tile);
    }

    const row = document.createElement('div');
    row.className = 'ui-row';

    const backBtn = document.createElement('button');
    backBtn.type = 'button';
    backBtn.className = 'btn';
    backBtn.textContent = 'Back to Menu';
    backBtn.addEventListener('pointerenter', () => this.game.playMenuHover());
    backBtn.addEventListener('click', () => {
      this.confirmingReset = false;
      this.game.playMenuClick();
      this.game.state.set(GameStates.MENU);
    });

    row.appendChild(backBtn);

    if (!this.confirmingReset) {
      const resetBtn = document.createElement('button');
      resetBtn.type = 'button';
      resetBtn.className = 'btn btn-danger';
      resetBtn.textContent = 'Reset Progress';
      resetBtn.addEventListener('click', () => {
        this.game.playMenuClick();
        this.confirmingReset = true;
        this.game.syncUI();
      });
      row.appendChild(resetBtn);
    } else {
      const confirmBtn = document.createElement('button');
      confirmBtn.type = 'button';
      confirmBtn.className = 'btn btn-danger';
      confirmBtn.textContent = 'Confirm Reset All Progress';
      confirmBtn.addEventListener('click', () => {
        this.game.saveManager.resetProgress({ keepSettings: true });
        this.game.loadLevel(1);
        this.confirmingReset = false;
        this.game.playMenuClick();
        this.game.syncUI();
      });

      const cancelBtn = document.createElement('button');
      cancelBtn.type = 'button';
      cancelBtn.className = 'btn';
      cancelBtn.textContent = 'Cancel';
      cancelBtn.addEventListener('click', () => {
        this.confirmingReset = false;
        this.game.playMenuClick();
        this.game.syncUI();
      });

      row.append(confirmBtn, cancelBtn);
    }

    card.append(eyebrow, title, subtitle, grid, row);
    overlay.appendChild(card);
    root.appendChild(overlay);
  }

  _createLevelCard(meta, { unlocked, completed, stars, bestTime }) {
    const cardBtn = document.createElement('button');
    cardBtn.type = 'button';
    cardBtn.className = `btn level-card${unlocked ? '' : ' is-locked'}`;
    cardBtn.disabled = !unlocked;

    const thumbWrap = document.createElement('div');
    thumbWrap.className = 'level-thumb-wrap';
    thumbWrap.appendChild(createLevelThumbnail(meta, !unlocked));

    const statusBadge = document.createElement('span');
    statusBadge.className = `level-status ${
      !unlocked ? 'status-locked' : completed ? 'status-complete' : 'status-open'
    }`;
    statusBadge.textContent = !unlocked
      ? 'Locked'
      : completed
        ? 'Completed'
        : 'Unlocked';
    thumbWrap.appendChild(statusBadge);

    if (!unlocked) {
      const lockPill = document.createElement('span');
      lockPill.className = 'level-lock-overlay';
      lockPill.textContent = `Clear Level ${meta.number - 1}`;
      thumbWrap.appendChild(lockPill);
    }

    const header = document.createElement('div');
    header.className = 'level-card-header';

    const numEl = document.createElement('span');
    numEl.className = 'level-number';
    numEl.textContent = `Level ${meta.number}`;

    const diffEl = document.createElement('span');
    diffEl.className = 'level-difficulty';
    diffEl.textContent = meta.difficulty;

    header.append(numEl, diffEl);

    const nameEl = document.createElement('strong');
    nameEl.className = 'level-name';
    nameEl.textContent = meta.name;

    const descEl = document.createElement('p');
    descEl.className = 'level-desc';
    descEl.textContent = meta.description;

    const footer = document.createElement('div');
    footer.className = 'level-card-footer';

    const starsEl = document.createElement('span');
    starsEl.className = 'level-stars';
    starsEl.setAttribute('aria-label', `${stars} of 3 stars`);
    starsEl.textContent = `${'★'.repeat(stars)}${'☆'.repeat(3 - stars)}`;

    const actionEl = document.createElement('span');
    actionEl.className = 'level-action';
    actionEl.textContent = !unlocked
      ? 'Unavailable'
      : bestTime !== null
        ? `Best: ${bestTime.toFixed(1)}s • Replay →`
        : 'Deploy →';

    footer.append(starsEl, actionEl);
    cardBtn.append(thumbWrap, header, nameEl, descEl, footer);

    if (unlocked) {
      cardBtn.addEventListener('pointerenter', () => this.game.playMenuHover());
      cardBtn.addEventListener('click', () => {
        this.game.playMenuClick();
        this.game.startLevel(meta.number);
      });
    }

    return cardBtn;
  }
}
// --- src/ui/PauseMenu.js ---
/**
 * Pause modal allowing resume, restart, or returning to main menu.
 */
class PauseMenu {
  constructor(game) {
    this.game = game;
  }

  mount(root) {
    const overlay = document.createElement('div');
    overlay.className = 'ui-overlay';

    const card = document.createElement('div');
    card.className = 'ui-card';

    const title = document.createElement('h2');
    title.className = 'ui-title';
    title.textContent = 'Survey Paused';

    const actions = document.createElement('div');
    actions.className = 'ui-actions';

    actions.append(
      this._btn('Resume', 'btn btn-primary', () => {
        this.game.resume();
      }),
      this._btn('Restart Sector', 'btn', () => {
        this.game.restartLevel();
      }),
      this._btn('Main Menu', 'btn', () => {
        this.game.transitionTo(() => {
          this.game.state.set(GameStates.MENU);
        });
      })
    );

    card.append(title, actions);
    overlay.appendChild(card);
    root.appendChild(overlay);
  }

  _btn(text, className, onClick) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = className;
    btn.textContent = text;
    btn.addEventListener('pointerenter', () => this.game.playMenuHover());
    btn.addEventListener('click', () => {
      this.game.playMenuClick();
      onClick();
    });
    return btn;
  }
}
// --- src/ui/VictoryScreen.js ---
/**
 * Displays final score breakdown, time taken, tether failures, accuracy bonus,
 * star rating, and next-level / replay actions upon level completion.
 */
class VictoryScreen {
  constructor(game) {
    this.game = game;
  }

  mount(root) {
    const level = this.game.levelManager.currentLevel;
    const total = level?.crystals.length ?? 0;
    const stars = this.game.lastEarnedStars || 1;
    const clearResult = this.game.lastClearResult;
    const breakdown = clearResult?.breakdown || null;
    const bestTime = this.game.saveManager.getBestTime(level?.number ?? 1);

    const overlay = document.createElement('div');
    overlay.className = 'ui-overlay';

    const card = document.createElement('div');
    card.className = 'ui-card';

    const eyebrow = document.createElement('p');
    eyebrow.className = 'ui-eyebrow';
    eyebrow.textContent =
      level?.isFinale && this.game.saveManager.isFinalCompleted()
        ? 'Final Completion Unlocked — Skybound Master'
        : `Level ${level?.number ?? 1} Complete`;

    const title = document.createElement('h2');
    title.className = 'ui-title';
    title.textContent = level?.isFinale
      ? 'Sky-Whale Network Restored!'
      : 'Beacon Triangulated';

    const starBar = document.createElement('p');
    starBar.className = 'victory-stars';
    starBar.setAttribute('aria-label', `${stars} of 3 stars`);
    starBar.textContent = `${'★'.repeat(stars)}${'☆'.repeat(3 - stars)}`;

    const subtitle = document.createElement('p');
    subtitle.className = 'ui-subtitle';
    subtitle.textContent = `${level?.name ?? 'Sector'} — Final Score: ${clearResult?.score ?? 0}`;

    const statsGrid = document.createElement('div');
    statsGrid.className = 'victory-stats';

    const rows = [
      ['Time Taken', `${this.game.elapsedTime.toFixed(1)}s (Target ${level?.timeTarget ?? 60}s${bestTime ? ` • Best ${bestTime.toFixed(1)}s` : ''})`],
      ['Accuracy Bonus', `${clearResult?.accuracyPct ?? 100}% (+${breakdown?.accuracyBonus ?? 600} pts)`],
      ['Tether Failures', `${clearResult?.tetherFailures ?? 0} (${clearResult?.cableSnaps ?? 0} snaps • +${breakdown?.noSnapBonus ?? 400} pts)`],
      ['Tether Efficiency', `${clearResult?.tetherLaunches ?? 0} launches (+${breakdown?.efficiencyBonus ?? 500} pts)`],
      ['Speed & Optional', `+${breakdown?.speedBonus ?? 0} speed • ${this.game.collectedCrystals}/${total} crystals (+${breakdown?.optionalBonus ?? 0} pts)`],
      ['3★ Condition', level?.starConditions?.threeStar?.label || 'Fast & efficient clear'],
    ];

    for (const [label, val] of rows) {
      const row = document.createElement('div');
      row.className = 'victory-stat-row';
      const l = document.createElement('span');
      l.className = 'victory-stat-label';
      l.textContent = label;
      const v = document.createElement('span');
      v.className = 'victory-stat-val';
      v.textContent = val;
      row.append(l, v);
      statsGrid.appendChild(row);
    }

    const actions = document.createElement('div');
    actions.className = 'ui-actions';

    if (this.game.levelManager.hasNextLevel()) {
      actions.appendChild(
        this._btn(`Next Level (Level ${(level?.number ?? 1) + 1})`, 'btn btn-primary', () => {
          this.game.nextLevel();
        })
      );
    }

    actions.append(
      this._btn('Replay Level', 'btn', () => {
        this.game.restartLevel();
      }),
      this._btn('Level Selection', 'btn', () => {
        this.game.state.set(GameStates.LEVEL_SELECT);
      }),
      this._btn('Main Menu', 'btn', () => {
        this.game.state.set(GameStates.MENU);
      })
    );

    card.append(eyebrow, title, starBar, subtitle, statsGrid, actions);
    overlay.appendChild(card);
    root.appendChild(overlay);
  }

  _btn(text, className, onClick) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = className;
    btn.textContent = text;
    btn.addEventListener('pointerenter', () => this.game.playMenuHover());
    btn.addEventListener('click', () => {
      this.game.playMenuClick();
      onClick();
    });
    return btn;
  }
}
// --- src/ui/FinalVictoryScreen.js ---
/**
 * Celebratory Final Victory screen displayed upon completing Level 6
 * and activating the central sky-whale dock beacon.
 */
class FinalVictoryScreen {
  constructor(game) {
    this.game = game;
  }

  mount(root) {
    const level = this.game.levelManager.currentLevel;
    const total = level?.crystals?.length ?? 0;
    const stars = this.game.lastEarnedStars || 1;
    const clearResult = this.game.lastClearResult;
    const breakdown = clearResult?.breakdown || null;
    const save = this.game.saveManager;
    const bestTime = save.getBestTime(level?.number ?? 6);

    const overlay = document.createElement('div');
    overlay.className = 'ui-overlay';

    const card = document.createElement('div');
    card.className = 'ui-card';

    const eyebrow = document.createElement('p');
    eyebrow.className = 'ui-eyebrow';
    eyebrow.textContent = 'Final Victory — Skybound Master';

    const title = document.createElement('h2');
    title.className = 'ui-title-animated';
    title.textContent = 'Sky-Whale Network Restored!';

    const starBar = document.createElement('p');
    starBar.className = 'victory-stars';
    starBar.setAttribute('aria-label', `${stars} of 3 stars`);
    starBar.textContent = `${'★'.repeat(stars)}${'☆'.repeat(3 - stars)}`;

    const banner = document.createElement('div');
    banner.className = 'final-victory-banner';
    banner.textContent = `Campaign Total Score: ${save.getTotalScore()} • Total Stars: ${save.getTotalStars()}/18`;

    const subtitle = document.createElement('p');
    subtitle.className = 'ui-subtitle';
    subtitle.textContent = `${level?.name ?? 'The Sky Whale Finale'} — Run Score: ${clearResult?.score ?? 0}`;

    const statsGrid = document.createElement('div');
    statsGrid.className = 'victory-stats';

    const rows = [
      ['Time Taken', `${this.game.elapsedTime.toFixed(1)}s (Target ${level?.timeTarget ?? 110}s${bestTime ? ` • Best ${bestTime.toFixed(1)}s` : ''})`],
      ['Accuracy Bonus', `${clearResult?.accuracyPct ?? 100}% (+${breakdown?.accuracyBonus ?? 600} pts)`],
      ['Tether Failures', `${clearResult?.tetherFailures ?? 0} (${clearResult?.cableSnaps ?? 0} snaps • +${breakdown?.noSnapBonus ?? 400} pts)`],
      ['Tether Efficiency', `${clearResult?.tetherLaunches ?? 0} launches (+${breakdown?.efficiencyBonus ?? 500} pts)`],
      ['Speed & Optional', `+${breakdown?.speedBonus ?? 0} speed • ${this.game.collectedCrystals}/${total} crystals (+${breakdown?.optionalBonus ?? 0} pts)`],
    ];

    for (const [label, val] of rows) {
      const row = document.createElement('div');
      row.className = 'victory-stat-row';
      const l = document.createElement('span');
      l.className = 'victory-stat-label';
      l.textContent = label;
      const v = document.createElement('span');
      v.className = 'victory-stat-val';
      v.textContent = val;
      row.append(l, v);
      statsGrid.appendChild(row);
    }

    const actions = document.createElement('div');
    actions.className = 'ui-actions';

    actions.append(
      this._btn('Replay Finale', 'btn btn-primary', () => {
        this.game.restartLevel();
      }),
      this._btn('Level Selection', 'btn', () => {
        this.game.state.set(GameStates.LEVEL_SELECT);
      }),
      this._btn('Credits', 'btn', () => {
        this.game.state.set(GameStates.CREDITS);
      }),
      this._btn('Main Menu', 'btn', () => {
        this.game.state.set(GameStates.MENU);
      })
    );

    card.append(eyebrow, title, starBar, banner, subtitle, statsGrid, actions);
    overlay.appendChild(card);
    root.appendChild(overlay);
  }

  _btn(text, className, onClick) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = className;
    btn.textContent = text;
    btn.addEventListener('pointerenter', () => this.game.playMenuHover());
    btn.addEventListener('click', () => {
      this.game.playMenuClick();
      onClick();
    });
    return btn;
  }
}
// --- src/ui/GameOverScreen.js ---
/**
 * Displayed when the player hits a hazard, laser viaduct, or falls into a chasm.
 * Offers both checkpoint recovery and full sector restart.
 */
class GameOverScreen {
  constructor(game) {
    this.game = game;
  }

  mount(root) {
    const overlay = document.createElement('div');
    overlay.className = 'ui-overlay';

    const card = document.createElement('div');
    card.className = 'ui-card';

    const title = document.createElement('h2');
    title.className = 'ui-title';
    title.textContent = 'Line Severed';

    const subtitle = document.createElement('p');
    subtitle.className = 'ui-subtitle';
    subtitle.textContent =
      this.game.failureReason || 'Re-anchor and try the traverse again.';

    const actions = document.createElement('div');
    actions.className = 'ui-actions';

    if (this.game.lastCheckpoint) {
      actions.appendChild(
        this._btn('Return to Checkpoint', 'btn btn-primary', () => {
          this.game.respawnAtCheckpoint();
        })
      );
    }

    actions.append(
      this._btn(
        'Retry Sector',
        this.game.lastCheckpoint ? 'btn' : 'btn btn-primary',
        () => {
          this.game.restartLevel();
        }
      ),
      this._btn('Level Selection', 'btn', () => {
        this.game.state.set(GameStates.LEVEL_SELECT);
      }),
      this._btn('Main Menu', 'btn', () => {
        this.game.state.set(GameStates.MENU);
      })
    );

    card.append(title, subtitle, actions);
    overlay.appendChild(card);
    root.appendChild(overlay);
  }

  _btn(text, className, onClick) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = className;
    btn.textContent = text;
    btn.addEventListener('pointerenter', () => this.game.playMenuHover());
    btn.addEventListener('click', () => {
      this.game.playMenuClick();
      onClick();
    });
    return btn;
  }
}
// --- src/ui/Settings.js ---
/**
 * Sound, display, and save-data management settings panel.
 */
class Settings {
  constructor(game) {
    this.game = game;
    this.confirmingReset = false;
  }

  mount(root) {
    const settings = this.game.saveManager.data.settings;

    const overlay = document.createElement('div');
    overlay.className = 'ui-overlay';

    const card = document.createElement('div');
    card.className = 'ui-card';

    const title = document.createElement('h2');
    title.className = 'ui-title';
    title.textContent = 'Settings';

    const subtitle = document.createElement('p');
    subtitle.className = 'ui-subtitle';
    subtitle.textContent = 'Sound, Display & Progression Data';

    const list = document.createElement('div');
    list.className = 'settings-list';

    list.append(
      this._sectionHeading('Sound'),
      this._toggleRow('Mute All Audio', !settings.soundEnabled, (muted) => {
        this.game.saveManager.updateSettings({ soundEnabled: !muted });
        this.game.audio.updateSettings(this.game.saveManager.data.settings);
        if (!muted) {
          this.game.audio.unlockAndStartMusic();
          this.game.playMenuClick();
        }
      }),
      this._sliderRow('Master Volume', settings.masterVolume ?? 0.7, (value) => {
        this.game.saveManager.updateSettings({ masterVolume: value });
        this.game.audio.updateSettings(this.game.saveManager.data.settings);
      }),
      this._sliderRow('Music Volume', settings.musicVolume ?? 0.55, (value) => {
        this.game.saveManager.updateSettings({ musicVolume: value });
        this.game.audio.updateSettings(this.game.saveManager.data.settings);
      }),
      this._sliderRow('Sound Effects Volume', settings.sfxVolume ?? 0.75, (value) => {
        this.game.saveManager.updateSettings({ sfxVolume: value });
        this.game.audio.updateSettings(this.game.saveManager.data.settings);
      }),
      this._sectionHeading('Display'),
      this._toggleRow('Screen Shake', settings.screenShake, (checked) => {
        this.game.saveManager.updateSettings({ screenShake: checked });
        this.game.playMenuClick();
      }),
      this._toggleRow('Survey Grid Overlay', settings.showSurveyGrid, (checked) => {
        this.game.saveManager.updateSettings({ showSurveyGrid: checked });
        this.game.playMenuClick();
      }),
      this._fullscreenRow(),
      this._sectionHeading('Save Data'),
      this._buildResetSection(root)
    );

    const row = document.createElement('div');
    row.className = 'ui-row';

    const backBtn = document.createElement('button');
    backBtn.type = 'button';
    backBtn.className = 'btn btn-primary';
    backBtn.textContent = 'Save & Return';
    backBtn.addEventListener('pointerenter', () => this.game.playMenuHover());
    backBtn.addEventListener('click', () => {
      this.confirmingReset = false;
      this.game.playMenuClick();
      this.game.state.set(GameStates.MENU);
    });

    row.appendChild(backBtn);
    card.append(title, subtitle, list, row);
    overlay.appendChild(card);
    root.appendChild(overlay);
  }

  _buildResetSection(root) {
    const box = document.createElement('div');
    box.className = 'reset-box';

    if (!this.confirmingReset) {
      const info = document.createElement('span');
      const save = this.game.saveManager;
      info.textContent = `Score: ${save.getTotalScore()} • Stars: ${save.getTotalStars()}/18`;

      const resetBtn = document.createElement('button');
      resetBtn.type = 'button';
      resetBtn.className = 'btn btn-danger';
      resetBtn.textContent = 'Reset Progress';
      resetBtn.addEventListener('click', () => {
        this.game.playMenuClick();
        this.confirmingReset = true;
        this.game.syncUI();
      });

      box.append(info, resetBtn);
      return box;
    }

    const prompt = document.createElement('span');
    prompt.className = 'reset-confirm-text';
    prompt.textContent = 'Erase all unlocked levels, times, stars & score?';

    const actions = document.createElement('div');
    actions.className = 'reset-confirm-actions';

    const confirmBtn = document.createElement('button');
    confirmBtn.type = 'button';
    confirmBtn.className = 'btn btn-danger';
    confirmBtn.textContent = 'Confirm Reset';
    confirmBtn.addEventListener('click', () => {
      this.game.saveManager.resetProgress({ keepSettings: true });
      this.game.loadLevel(1);
      this.confirmingReset = false;
      this.game.playMenuClick();
      this.game.syncUI();
    });

    const cancelBtn = document.createElement('button');
    cancelBtn.type = 'button';
    cancelBtn.className = 'btn';
    cancelBtn.textContent = 'Cancel';
    cancelBtn.addEventListener('click', () => {
      this.confirmingReset = false;
      this.game.playMenuClick();
      this.game.syncUI();
    });

    actions.append(confirmBtn, cancelBtn);
    box.append(prompt, actions);
    return box;
  }

  _fullscreenRow() {
    const row = document.createElement('div');
    row.className = 'setting-row';

    const span = document.createElement('span');
    span.textContent = 'Fullscreen Display';

    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'btn hud-btn';

    if (!this.game.isFullscreenSupported()) {
      btn.textContent = 'Not Supported';
      btn.disabled = true;
    } else {
      btn.textContent = this.game.isFullscreen() ? 'Exit Fullscreen' : 'Enter Fullscreen';
      btn.addEventListener('click', async () => {
        this.game.playMenuClick();
        await this.game.toggleFullscreen();
        btn.textContent = this.game.isFullscreen() ? 'Exit Fullscreen' : 'Enter Fullscreen';
      });
    }

    row.append(span, btn);
    return row;
  }

  _sectionHeading(text) {
    const heading = document.createElement('div');
    heading.className = 'setting-section';
    heading.textContent = text;
    return heading;
  }

  _toggleRow(labelText, initialValue, onChange) {
    const row = document.createElement('label');
    row.className = 'setting-row';

    const span = document.createElement('span');
    span.textContent = labelText;

    const checkbox = document.createElement('input');
    checkbox.type = 'checkbox';
    checkbox.checked = Boolean(initialValue);
    checkbox.addEventListener('change', () => onChange(checkbox.checked));

    row.append(span, checkbox);
    return row;
  }

  _sliderRow(labelText, initialValue, onChange) {
    const row = document.createElement('label');
    row.className = 'setting-row';

    const span = document.createElement('span');
    const pct = Math.round(initialValue * 100);
    span.textContent = `${labelText} (${pct}%)`;

    const slider = document.createElement('input');
    slider.type = 'range';
    slider.className = 'setting-slider';
    slider.min = '0';
    slider.max = '1';
    slider.step = '0.05';
    slider.value = String(initialValue);
    slider.addEventListener('input', () => {
      const val = Number(slider.value);
      span.textContent = `${labelText} (${Math.round(val * 100)}%)`;
      onChange(val);
    });

    row.append(span, slider);
    return row;
  }
}
// --- src/ui/Tutorial.js ---
/**
 * How to Play / Field Manual screen explaining controls and mechanics.
 */
class Tutorial {
  constructor(game) {
    this.game = game;
  }

  mount(root) {
    const overlay = document.createElement('div');
    overlay.className = 'ui-overlay';

    const card = document.createElement('div');
    card.className = 'ui-card';

    const title = document.createElement('h2');
    title.className = 'ui-title';
    title.textContent = 'How to Play';

    const subtitle = document.createElement('p');
    subtitle.className = 'ui-subtitle';
    subtitle.textContent = 'Surveyor Field Manual & Controls';

    const list = document.createElement('ul');
    list.className = 'tutorial-list';

    const entries = [
      ['Move:', 'A / D or Left / Right Arrow'],
      ['Jump:', 'Space, W, or Up Arrow when grounded'],
      ['Aim Theodolite:', 'Move mouse or press Q / E ([ / ]) to rotate scope'],
      ['Fire Harpoon Winch:', 'Hold Left Mouse Button or F to latch and swing'],
      ['Pair Laser Bridges:', 'Right Click or G/B on two Crystal/paired Anchors'],
      ['Reflective Crystals:', 'Click / F to activate beam; Right Click / G to rotate 15°'],
      ['Reel Cable:', 'W / S (or Up / Down) while tethered'],
      ['Quick Restart / Pause:', 'R to restart sector, Esc to pause'],
    ];

    for (const [key, desc] of entries) {
      const li = document.createElement('li');
      const strong = document.createElement('strong');
      strong.textContent = `${key} `;
      li.append(strong, document.createTextNode(desc));
      list.appendChild(li);
    }

    const row = document.createElement('div');
    row.className = 'ui-row';

    const backBtn = document.createElement('button');
    backBtn.type = 'button';
    backBtn.className = 'btn btn-primary';
    backBtn.textContent = this.game.returnToPlayingFromHelp ? 'Resume Survey' : 'Back to Menu';
    backBtn.addEventListener('pointerenter', () => this.game.playMenuHover());
    backBtn.addEventListener('click', () => {
      this.game.playMenuClick();
      this.game.closeHelp();
    });

    row.appendChild(backBtn);
    card.append(title, subtitle, list, row);
    overlay.appendChild(card);
    root.appendChild(overlay);
  }
}
// --- src/ui/Credits.js ---
/**
 * Credits screen detailing project architecture, visual direction, and audio.
 */
class Credits {
  constructor(game) {
    this.game = game;
  }

  mount(root) {
    const overlay = document.createElement('div');
    overlay.className = 'ui-overlay';

    const card = document.createElement('div');
    card.className = 'ui-card';

    const eyebrow = document.createElement('p');
    eyebrow.className = 'ui-eyebrow';
    eyebrow.textContent = 'Expedition Ledger';

    const title = document.createElement('h2');
    title.className = 'ui-title';
    title.textContent = 'Credits';

    const subtitle = document.createElement('p');
    subtitle.className = 'ui-subtitle';
    subtitle.textContent = 'Harpoon Theodolite — A Skybound Physics Adventure';

    const list = document.createElement('div');
    list.className = 'credits-list';

    const rows = [
      ['Game Design & Physics', 'Skybound Surveying Core & Winch Mechanics'],
      ['Visual Direction', 'Fantasy Steampunk — Brass, Sky-Whales & Crystals'],
      ['Audio Synthesis', 'Procedural Web Audio Engine'],
      ['Engine Stack', 'HTML5 Canvas & Zero-Dependency ES Modules'],
    ];

    for (const [role, detail] of rows) {
      const row = document.createElement('div');
      row.className = 'credit-row';

      const roleEl = document.createElement('span');
      roleEl.className = 'credit-role';
      roleEl.textContent = role;

      const detailEl = document.createElement('span');
      detailEl.className = 'credit-detail';
      detailEl.textContent = detail;

      row.append(roleEl, detailEl);
      list.appendChild(row);
    }

    const row = document.createElement('div');
    row.className = 'ui-row';

    const backBtn = document.createElement('button');
    backBtn.type = 'button';
    backBtn.className = 'btn btn-primary';
    backBtn.textContent = 'Back to Menu';
    backBtn.addEventListener('pointerenter', () => this.game.playMenuHover());
    backBtn.addEventListener('click', () => {
      this.game.playMenuClick();
      this.game.state.set(GameStates.MENU);
    });

    row.appendChild(backBtn);
    card.append(eyebrow, title, subtitle, list, row);
    overlay.appendChild(card);
    root.appendChild(overlay);
  }
}
// --- src/ui/LoadingScreen.js ---
/**
 * Initial loading screen & recoverable runtime error display.
 */
class LoadingScreen {
  constructor(game) {
    this.game = game;
    this.fillEl = null;
    this.statusEl = null;
  }

  mount(root) {
    const overlay = document.createElement('div');
    overlay.className = 'ui-overlay';

    const card = document.createElement('div');
    card.className = 'ui-card';

    const eyebrow = document.createElement('p');
    eyebrow.className = 'ui-eyebrow';
    eyebrow.textContent = 'Calibrating Instruments';

    const title = document.createElement('h1');
    title.className = 'ui-title-animated';
    title.textContent = 'Harpoon Theodolite';

    const subtitle = document.createElement('p');
    subtitle.className = 'ui-subtitle';
    subtitle.textContent = 'A Skybound Physics Adventure';

    if (this.game.lastError) {
      const errorBox = document.createElement('div');
      errorBox.className = 'error-banner';
      errorBox.textContent = `Recovery Notice: ${this.game.lastError}`;

      const actions = document.createElement('div');
      actions.className = 'ui-actions';

      const retryBtn = document.createElement('button');
      retryBtn.type = 'button';
      retryBtn.className = 'btn btn-primary';
      retryBtn.textContent = 'Retry Initialization';
      retryBtn.addEventListener('click', () => {
        this.game.recoverFromError();
      });

      const menuBtn = document.createElement('button');
      menuBtn.type = 'button';
      menuBtn.className = 'btn';
      menuBtn.textContent = 'Continue to Main Menu';
      menuBtn.addEventListener('click', () => {
        this.game.lastError = null;
        this.game.state.set(GameStates.MENU, { force: true });
      });

      actions.append(retryBtn, menuBtn);
      card.append(eyebrow, title, subtitle, errorBox, actions);
      overlay.appendChild(card);
      root.appendChild(overlay);
      this.fillEl = null;
      this.statusEl = null;
      return;
    }

    const track = document.createElement('div');
    track.className = 'loading-bar-track';

    const fill = document.createElement('div');
    fill.className = 'loading-bar-fill';
    track.appendChild(fill);

    const status = document.createElement('p');
    status.className = 'loading-status';

    this.fillEl = fill;
    this.statusEl = status;
    this.refresh();

    card.append(eyebrow, title, subtitle, track, status);
    overlay.appendChild(card);
    root.appendChild(overlay);
  }

  refresh() {
    if (!this.fillEl || !this.statusEl) {
      return;
    }
    const pct = Math.max(0, Math.min(100, Math.round((this.game.loadingProgress || 0) * 100)));
    this.fillEl.style.width = `${pct}%`;
    this.statusEl.textContent = `${this.game.loadingStatus || 'Loading Sky Charts...'} (${pct}%)`;
  }
}
// --- src/game/Game.js ---
const LOGICAL_WIDTH = 1280;
const LOGICAL_HEIGHT = 720;

/**
 * Root game coordinator connecting engine subsystems, entity management,
 * DPR-aware rendering, scene transitions, and UI screens.
 */
class Game {
  constructor({ canvas, uiRoot }) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.uiRoot = uiRoot;
    this.logicalWidth = LOGICAL_WIDTH;
    this.logicalHeight = LOGICAL_HEIGHT;
    this.dpr = 1;

    this.state = new GameState(GameStates.LOADING);
    this.loadingProgress = 0;
    this.loadingStatus = 'Initializing Skybound Engine...';
    this.loadingTimer = 0;
    this.loadingDuration = 0.25;
    this.isLoadingLevel = false;
    this.lastError = null;
    this.helpReturnState = null;
    this.saveManager = new SaveManager();
    this.input = new InputManager(canvas, {
      logicalWidth: this.logicalWidth,
      logicalHeight: this.logicalHeight,
    });
    this.physics = new PhysicsEngine();
    this.collisions = new CollisionManager();
    this.camera = new Camera({
      viewportWidth: this.logicalWidth,
      viewportHeight: this.logicalHeight,
    });
    this.levelManager = new LevelManager();
    this.entities = new EntityManager();
    this.particles = new Particles();
    this.weather = new Weather();
    this.backdrop = new SkyBackdrop();
    this.audio = new AudioManager(this.saveManager.data.settings);

    this.player = null;
    this.theodolite = new Theodolite();
    this.winch = new Winch();
    this.tether = new Tether();
    this.elapsedTime = 0;
    this.collectedCrystals = 0;
    this.lastEarnedStars = 0;
    this.lastClearResult = null;
    this.runMetrics = {
      tetherLaunches: 0,
      tetherFailures: 0,
      cableSnaps: 0,
      shotAttempts: 0,
      accurateLocks: 0,
    };
    this.menuPanTime = 0;
    this.lastCheckpoint = null;
    this.failureReason = '';
    this.aimControlMode = 'idle';
    this._wasFireDown = false;
    this.tensionBeepTimer = 0;
    this.platformSoundCooldown = 0;
    this.tetherFeedbackTimer = 0;
    this.tetherFeedbackText = '';
    this.selectedPairAnchor = null;
    this.invalidConnectionEffect = null;
    this.returnToPlayingFromHelp = false;
    this.activeHint = null;
    this.shownHints = new Set();
    this.guidedStep = 0;
    this.guidedInitialAngle = 0;
    this.fogInsufficientTimer = 0;
    this.opticalSegments = [];
    this.opticalChainSolved = false;
    this.tethersRemaining = 0;
    this.completedSequenceOrder = 0;
    this.finaleBurstStep = 0;
    this.levelClearSequence = {
      active: false,
      timer: 0,
      duration: 0.55,
    };

    this.transition = {
      phase: 'idle',
      alpha: 0,
      duration: 0.14,
      onMidpoint: null,
    };

    this.ui = {
      loading: new LoadingScreen(this),
      menu: new MainMenu(this),
      hud: new HUD(this),
      levelSelect: new LevelSelect(this),
      pause: new PauseMenu(this),
      victory: new VictoryScreen(this),
      finalVictory: new FinalVictoryScreen(this),
      gameOver: new GameOverScreen(this),
      settings: new Settings(this),
      tutorial: new Tutorial(this),
      credits: new Credits(this),
    };

    this.loop = new GameLoop({
      onUpdate: (dt) => this.update(dt),
      onRender: (alpha) => this.render(alpha),
    });

    this._onResize = this.resizeCanvas.bind(this);
    this._onFullscreenChange = this._handleFullscreenChange.bind(this);
    this._onVisibilityChange = this._handleVisibilityChange.bind(this);
    this._onUnlockAudio = () => this.audio.unlockAndStartMusic();
  }

  init() {
    try {
      this.loadingProgress = 0.15;
      this.loadingStatus = 'Validating Expedition Charts...';
      this.resizeCanvas();
      this.input.attach();
      window.addEventListener('resize', this._onResize);
      window.addEventListener('orientationchange', this._onResize);
      window.visualViewport?.addEventListener('resize', this._onResize);
      document.addEventListener('fullscreenchange', this._onFullscreenChange);
      window.addEventListener('pointerdown', this._onUnlockAudio);
      window.addEventListener('keydown', this._onUnlockAudio);
      document.addEventListener('visibilitychange', this._onVisibilityChange);
      this.state.onChange(() => this.syncUI());

      const validation = this.levelManager.validateAllLevels();
      if (!validation.valid) {
        console.warn('[Game] Level validation detected warnings:', validation.results);
      }

      this.loadingProgress = 0.55;
      this.loadingStatus = 'Preparing First Flight Sector...';
      this.loadLevel(1);
      this.loadingProgress = 0.85;
      this.loadingStatus = 'Calibrating Theodolite Optics...';
      this.syncUI();
    } catch (err) {
      this._handleRuntimeError(err, 'Initialization failed.');
    }
  }

  recoverFromError() {
    this.lastError = null;
    this.isLoadingLevel = false;
    this.transition.phase = 'idle';
    this.transition.alpha = 0;
    this.transition.onMidpoint = null;
    try {
      this.loadLevel(1);
      this.loadingProgress = 1;
      this.state.set(GameStates.MENU, { force: true });
    } catch (err) {
      this.lastError = err?.message || 'Unable to recover level state.';
      this.syncUI();
    }
  }

  _handleRuntimeError(err, context = 'Unexpected runtime fault') {
    console.error(`[Game] ${context}:`, err);
    this.input.reset();
    this.isLoadingLevel = false;
    this.transition.phase = 'idle';
    this.transition.alpha = 0;
    this.transition.onMidpoint = null;
    this.lastError = `${context} ${err?.message || ''}`.trim();
    this.state.set(GameStates.LOADING, { force: true });
  }

  start() {
    this.loop.start();
  }

  destroy() {
    this.loop.stop();
    this.input.detach();
    this.audio.destroy();
    this.particles.clear();
    this.entities.clear();
    window.removeEventListener('resize', this._onResize);
    window.removeEventListener('orientationchange', this._onResize);
    window.visualViewport?.removeEventListener('resize', this._onResize);
    document.removeEventListener('fullscreenchange', this._onFullscreenChange);
    window.removeEventListener('pointerdown', this._onUnlockAudio);
    window.removeEventListener('keydown', this._onUnlockAudio);
    document.removeEventListener('visibilitychange', this._onVisibilityChange);
  }

  resizeCanvas() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2.5);
    this.dpr = dpr;
    const rect = this.canvas.getBoundingClientRect();
    const cssWidth =
      this.canvas.clientWidth > 0
        ? this.canvas.clientWidth
        : rect.width > 0
          ? rect.width
          : this.logicalWidth;
    const aspect = this.logicalHeight / this.logicalWidth;
    const targetWidth = Math.max(640, Math.round(cssWidth * dpr));
    const targetHeight = Math.max(360, Math.round(targetWidth * aspect));

    if (this.canvas.width !== targetWidth || this.canvas.height !== targetHeight) {
      this.canvas.width = targetWidth;
      this.canvas.height = targetHeight;
    }

    this.input.setLogicalSize(this.logicalWidth, this.logicalHeight);
  }

  isFullscreenSupported() {
    const target = document.getElementById('app') || document.documentElement;
    return Boolean(
      document.fullscreenEnabled &&
        target &&
        typeof target.requestFullscreen === 'function'
    );
  }

  isFullscreen() {
    return Boolean(document.fullscreenElement);
  }

  async toggleFullscreen() {
    if (!this.isFullscreenSupported()) {
      return false;
    }
    try {
      if (this.isFullscreen()) {
        await document.exitFullscreen();
      } else {
        const target = document.getElementById('app') || document.documentElement;
        await target.requestFullscreen();
      }
      this.resizeCanvas();
      return true;
    } catch (err) {
      console.warn('[Game] Fullscreen toggle unavailable:', err?.message || err);
      return false;
    }
  }

  _handleFullscreenChange() {
    this.resizeCanvas();
    this.ui.hud.refresh();
    if (this.state.is(GameStates.SETTINGS)) {
      this.syncUI();
    }
  }

  _handleVisibilityChange() {
    if (document.hidden) {
      if (this.state.is(GameStates.PLAYING)) {
        this.pause();
      }
    } else {
      this.loop.resetClock();
    }
  }

  transitionTo(onMidpoint) {
    if (typeof onMidpoint !== 'function') {
      return false;
    }
    if (this.transition.phase !== 'idle') {
      return false;
    }
    this.transition.phase = 'out';
    this.transition.alpha = 0;
    this.transition.onMidpoint = onMidpoint;
    this.input.reset();
    return true;
  }

  loadLevel(levelNumber) {
    const level = this.levelManager.loadLevel(levelNumber);
    this.player = new Player(level.spawn);
    this.entities.loadLevel(level, this.player);
    this.winch.reset();
    this.winch.configure(level.tetherConfig);
    this.theodolite.range = level.tetherConfig?.maxRange ?? 420;
    this.tether.reset();
    this.particles.clear();
    this.weather.setMode(level.weather, {
      windSpeed: level.theme?.windSpeed ?? 1.0,
      tint: level.theme?.accent ?? '#EAF5FF',
      progressive: level.progressiveFog,
      returningFog: level.returningFog,
      fogDuration: level.fogDuration,
      wind: level.wind,
    });
    this.fogInsufficientTimer = 0;
    this.tethersRemaining = level.maxTethers || 0;
    this.completedSequenceOrder = 0;
    this.backdrop.setTheme(level.theme);
    this.camera.setBounds(level.worldWidth, level.worldHeight);
    this.camera.follow(this.player, 1);
    this.elapsedTime = 0;
    this.collectedCrystals = 0;
    this.lastEarnedStars = 0;
    this.lastClearResult = null;
    this.runMetrics = {
      tetherLaunches: 0,
      tetherFailures: 0,
      cableSnaps: 0,
      shotAttempts: 0,
      accurateLocks: 0,
    };
    this.lastCheckpoint = { ...level.spawn };
    this.failureReason = '';
    this.aimControlMode = 'idle';
    this._wasFireDown = false;
    this.tensionBeepTimer = 0;
    this.platformSoundCooldown = 0;
    this.tetherFeedbackTimer = 0;
    this.tetherFeedbackText = '';
    this.selectedPairAnchor = null;
    this.invalidConnectionEffect = null;
    this.returnToPlayingFromHelp = false;
    this.shownHints.clear();
    this.guidedStep = 0;
    this.guidedInitialAngle = this.theodolite.angle;
    this.opticalSegments = [];
    this.opticalChainSolved = false;
    if (level.guidedTutorial) {
      this.activeHint = {
        text: 'Welcome, Surveyor! Adjust the telescope angle with Mouse or Q / E.',
        timer: 999,
      };
    } else if (level.isFinale) {
      this.activeHint = {
        text: 'Sky Whale Finale: link Stage 1 (1A-1B), solve C1→C2→Core, then Stage 2 & 3 to ignite the Beacon!',
        timer: 7.5,
      };
      this.shownHints.add('finale_intro');
    } else if (level.maxTethers > 0) {
      this.activeHint = {
        text: 'The Vanishing Dock: connect Stage 1 (1A-1B) then Stage 2 (2A-2B) before platforms vanish!',
        timer: 7.0,
      };
      this.shownHints.add('vanishing_dock');
    } else if (level.reflectiveCrystals?.length > 0) {
      this.activeHint = {
        text: 'Crystal Resonance: aim at C1 & Click/F to activate beam, then rotate C1 → C2 → C3!',
        timer: 7.0,
      };
      this.shownHints.add('crystal_resonance');
    } else if (level.wind) {
      this.activeHint = {
        text: 'Stormwind Crossing: aim upwind so your curved trajectory locks onto anchors!',
        timer: 6.5,
      };
      this.shownHints.add('wind_comp');
    } else {
      this.activeHint = {
        text: 'Aim with Mouse (or Q/E). Hold Left Click or F to grapple & swing.',
        timer: 5.5,
      };
      this.shownHints.add('basics');
    }
    this.levelClearSequence.active = false;
    this.levelClearSequence.timer = 0;
    this.levelClearSequence.duration = level.isFinale ? 1.75 : 0.55;
    this.finaleBurstStep = 0;
    this._syncMusicTrack();
  }

  startLevel(levelNumber = 1) {
    const parsed = Number(levelNumber);
    if (!Number.isFinite(parsed)) {
      console.warn(`[Game] Ignored invalid level number:`, levelNumber);
      return false;
    }
    if (this.isLoadingLevel || this.transition.phase !== 'idle') {
      return false;
    }
    const safeLevel = Math.max(
      1,
      Math.min(Math.trunc(parsed), this.levelManager.levels.length)
    );
    this.isLoadingLevel = true;
    const started = this.transitionTo(() => {
      try {
        this.loadLevel(safeLevel);
        const transitioned = this.state.set(GameStates.PLAYING);
        if (!transitioned && this.state.is(GameStates.PLAYING)) {
          this.ui.hud.refresh();
        }
        this.audio.playButtonClick();
      } catch (err) {
        this._handleRuntimeError(err, `Failed to load Level ${safeLevel}.`);
      } finally {
        this.isLoadingLevel = false;
      }
    });
    if (!started) {
      this.isLoadingLevel = false;
    }
    return started;
  }

  restartLevel() {
    const number = this.levelManager.currentLevel?.number ?? 1;
    this.startLevel(number);
  }

  nextLevel() {
    const current = this.levelManager.currentLevel?.number ?? 1;
    if (this.levelManager.hasNextLevel()) {
      this.startLevel(current + 1);
    } else {
      this.transitionTo(() => {
        this.state.set(GameStates.LEVEL_SELECT);
      });
    }
  }

  respawnAtCheckpoint() {
    if (!this.lastCheckpoint || !this.player) {
      this.restartLevel();
      return;
    }
    this.transitionTo(() => {
      this.player.x = this.lastCheckpoint.x;
      this.player.y = this.lastCheckpoint.y;
      this.player.vx = 0;
      this.player.vy = 0;
      this.player.grounded = false;
      this.winch.reset();
      this.tether.reset();
      const lvl = this.levelManager.currentLevel;
      if (lvl?.maxTethers > 0) {
        this.tethersRemaining = lvl.maxTethers;
      }
      this.weather.restoreVisibility(0.6);
      this.fogInsufficientTimer = 0;
      this.camera.follow(this.player, 1);
      this.state.set(GameStates.PLAYING);
      this.audio.playButtonClick();
    });
  }

  continueCampaign() {
    const unlocked = this.saveManager.data.unlockedLevel ?? 1;
    const total = this.levelManager.levels.length;
    const targetLevel = Math.max(1, Math.min(unlocked, total));
    this.startLevel(targetLevel);
  }

  pause() {
    if (this.state.is(GameStates.PLAYING)) {
      this.input.reset();
      this.state.set(GameStates.PAUSED);
    }
  }

  resume() {
    if (this.state.is(GameStates.PAUSED)) {
      this.loop.resetClock();
      this.state.set(GameStates.PLAYING);
    }
  }

  togglePause() {
    if (this.state.is(GameStates.PLAYING)) {
      this.pause();
    } else if (this.state.is(GameStates.PAUSED)) {
      this.resume();
    }
  }

  toggleSound() {
    const next = !this.saveManager.data.settings.soundEnabled;
    this.saveManager.updateSettings({ soundEnabled: next });
    this.audio.updateSettings(this.saveManager.data.settings);
    if (next) {
      this.playMenuClick();
    }
    this.ui.hud.refresh();
  }

  openHelp() {
    if (this.state.is(GameStates.PLAYING) || this.state.is(GameStates.PAUSED)) {
      this.returnToPlayingFromHelp = true;
      this.helpReturnState = this.state.current;
      this.input.reset();
      this.state.set(GameStates.TUTORIAL);
    } else {
      this.returnToPlayingFromHelp = false;
      this.helpReturnState = GameStates.MENU;
      this.state.set(GameStates.TUTORIAL);
    }
  }

  closeHelp() {
    if (this.returnToPlayingFromHelp) {
      const target =
        this.helpReturnState === GameStates.PAUSED
          ? GameStates.PAUSED
          : GameStates.PLAYING;
      this.returnToPlayingFromHelp = false;
      this.helpReturnState = null;
      this.loop.resetClock();
      this.state.set(target);
    } else {
      this.helpReturnState = null;
      this.state.set(GameStates.MENU);
    }
  }

  _triggerContextualHint(key, text, duration = 5.0) {
    if (this.shownHints.has(key)) {
      return;
    }
    this.shownHints.add(key);
    this.activeHint = { text, timer: duration };
  }

  playMenuClick() {
    this.audio.playButtonClick();
  }

  playMenuHover() {
    this.audio.playTone(420, 0.025, 'sine');
  }

  _syncMusicTrack() {
    const state = this.state.current;
    if (
      state === GameStates.LOADING ||
      state === GameStates.MENU ||
      state === GameStates.LEVEL_SELECT ||
      state === GameStates.SETTINGS ||
      state === GameStates.CREDITS ||
      (state === GameStates.TUTORIAL && !this.returnToPlayingFromHelp)
    ) {
      this.audio.setMusicTrack(MusicTracks.MENU);
      return;
    }
    const levelNum = this.levelManager.currentLevel?.number || 1;
    const trackKey = `LEVEL${levelNum}`;
    this.audio.setMusicTrack(MusicTracks[trackKey] || MusicTracks.LEVEL1);
  }

  syncUI() {
    this._syncMusicTrack();
    this.uiRoot.innerHTML = '';

    switch (this.state.current) {
      case GameStates.LOADING:
        this.ui.loading.mount(this.uiRoot);
        break;
      case GameStates.MENU:
        this.ui.menu.mount(this.uiRoot);
        break;
      case GameStates.LEVEL_SELECT:
        this.ui.levelSelect.mount(this.uiRoot);
        break;
      case GameStates.PLAYING:
        this.ui.hud.mount(this.uiRoot);
        break;
      case GameStates.PAUSED:
        this.ui.hud.mount(this.uiRoot);
        this.ui.pause.mount(this.uiRoot);
        break;
      case GameStates.VICTORY:
        this.ui.victory.mount(this.uiRoot);
        break;
      case GameStates.FINAL_VICTORY:
        this.ui.finalVictory.mount(this.uiRoot);
        break;
      case GameStates.GAME_OVER:
        this.ui.gameOver.mount(this.uiRoot);
        break;
      case GameStates.SETTINGS:
        this.ui.settings.mount(this.uiRoot);
        break;
      case GameStates.TUTORIAL:
        this.ui.tutorial.mount(this.uiRoot);
        break;
      case GameStates.CREDITS:
        this.ui.credits.mount(this.uiRoot);
        break;
      default:
        this.ui.menu.mount(this.uiRoot);
        break;
    }
  }

  update(dt) {
    if (!Number.isFinite(dt) || dt < 0) {
      return;
    }
    try {
      if (this.state.is(GameStates.LOADING)) {
        if (!this.lastError) {
          this.loadingTimer += dt;
          const progress = Math.min(1, 0.85 + (this.loadingTimer / this.loadingDuration) * 0.15);
          this.loadingProgress = progress;
          this.ui.loading.refresh();
          if (this.loadingTimer >= this.loadingDuration) {
            this.loadingProgress = 1;
            this.state.set(GameStates.MENU);
          }
        }
        this.backdrop.update(dt, this.logicalWidth);
        this.weather.update(dt, this.logicalWidth, this.logicalHeight);
        this.input.endFrame();
        return;
      }

      this._updateTransition(dt);
      this.audio.update(dt);

      if (this.transition.phase === 'idle' && (this.input.wasPressed('Escape') || this.input.wasPressed('KeyP'))) {
        if (this.state.is(GameStates.PLAYING) || this.state.is(GameStates.PAUSED)) {
          this.togglePause();
        } else if (this.state.is(GameStates.TUTORIAL) && this.returnToPlayingFromHelp) {
          this.closeHelp();
        }
      }

      if (this.transition.phase === 'idle' && this.state.is(GameStates.PLAYING)) {
        if (this.input.wasPressed('KeyM')) {
          this.toggleSound();
        } else if (this.input.wasPressed('KeyH')) {
          this.openHelp();
        }
      }

      if (this.state.is(GameStates.PLAYING) && this.transition.phase === 'idle') {
        this._updateGameplay(dt);
      } else if (!this.state.is(GameStates.PAUSED)) {
        this.menuPanTime += dt;
        const level = this.levelManager.currentLevel;
        if (level) {
          const maxPan = Math.max(0, level.worldWidth - this.logicalWidth);
          this.camera.x = ((Math.sin(this.menuPanTime * 0.14 - Math.PI / 2) + 1) * 0.5) * maxPan;
          this.camera.y = Math.max(0, level.worldHeight - this.logicalHeight);
        }
        this.backdrop.update(dt, this.logicalWidth);
        this.weather.update(dt, this.logicalWidth, this.logicalHeight);
      }

      this.input.endFrame();
    } catch (err) {
      this._handleRuntimeError(err, 'Runtime update error.');
    }
  }

  _updateTransition(dt) {
    if (this.transition.phase === 'idle') {
      return;
    }

    const step = dt / this.transition.duration;
    if (this.transition.phase === 'out') {
      this.transition.alpha = Math.min(1, this.transition.alpha + step);
      if (this.transition.alpha >= 1) {
        const callback = this.transition.onMidpoint;
        this.transition.onMidpoint = null;
        if (callback) {
          try {
            callback();
          } catch (err) {
            this._handleRuntimeError(err, 'Scene transition error.');
            return;
          }
        }
        this.transition.phase = 'in';
      }
    } else if (this.transition.phase === 'in') {
      this.transition.alpha = Math.max(0, this.transition.alpha - step);
      if (this.transition.alpha <= 0) {
        this.transition.phase = 'idle';
      }
    }
  }

  _updateGameplay(dt) {
    const level = this.levelManager.currentLevel;
    if (!level || !this.player) {
      return;
    }

    if (this.levelClearSequence.active) {
      this._updateLevelClearSequence(dt, level);
      return;
    }

    this.elapsedTime += dt;
    this.theodolite.update(dt);
    this.entities.updateSurfaces(dt);

    const worldPointer = this.camera.screenToWorld(
      this.input.pointer.x,
      this.input.pointer.y
    );

    const aimCCW = this.input.isDown('KeyQ') || this.input.isDown('BracketLeft');
    const aimCW = this.input.isDown('KeyE') || this.input.isDown('BracketRight');
    const aimDelta = (aimCW ? 1 : 0) - (aimCCW ? 1 : 0);

    const windVec = this.weather.windConfig
      ? { x: this.weather.windX, y: this.weather.windY }
      : null;

    if (this.input.pointer.moved || this.input.pointer.justPressed) {
      this.aimControlMode = 'pointer';
    }
    if (aimDelta !== 0) {
      this.aimControlMode = 'keyboard';
      this.theodolite.adjustAngle(
        aimDelta * 1.85 * dt,
        this.player,
        this.entities.anchors,
        null,
        windVec,
        this.entities.reflectiveCrystals
      );
    } else if (this.aimControlMode === 'pointer') {
      this.theodolite.aimAt(
        this.player,
        worldPointer,
        this.entities.anchors,
        windVec,
        this.entities.reflectiveCrystals
      );
    } else {
      this.theodolite.adjustAngle(
        0,
        this.player,
        this.entities.anchors,
        null,
        windVec,
        this.entities.reflectiveCrystals
      );
    }

    if (this.theodolite.newlyLocked) {
      this.audio.playTone(940, 0.035, 'sine');
    }

    const fireDown = this.input.pointer.down || this.input.isDown('KeyF');
    const firePressed = fireDown && !this._wasFireDown;
    const fireReleased = !fireDown && this._wasFireDown;
    this._wasFireDown = fireDown;

    if (firePressed) {
      this.player.triggerInteractPulse();
      this.theodolite.triggerRecoil();
      const crystalTarget =
        this.theodolite.findAnchorNearPoint(
          worldPointer,
          this.entities.reflectiveCrystals,
          40
        ) || this.theodolite.lockedCrystal;

      if (crystalTarget && !this.theodolite.lockedAnchor) {
        this._interactReflectiveCrystal(crystalTarget, level, true);
      } else if (this.theodolite.hoveredExpiredAnchor && !this.theodolite.lockedAnchor) {
        this.theodolite.hoveredExpiredAnchor.triggerInvalidFlash();
        this.runMetrics.tetherFailures += 1;
        this._triggerInvalidFeedback('TEMPORARY ANCHOR RECHARGING');
      } else if (level.maxTethers > 0 && this.tethersRemaining <= 0) {
        this.runMetrics.tetherFailures += 1;
        this._triggerInvalidFeedback('NO TETHER CHARGES LEFT — USE CHECKPOINT');
      } else {
        if (level.maxTethers > 0) {
          this.tethersRemaining = Math.max(0, this.tethersRemaining - 1);
        }
        this.runMetrics.tetherLaunches += 1;
        this.runMetrics.shotAttempts += 1;
        if (this.theodolite.lockedAnchor) {
          this.runMetrics.accurateLocks += 1;
        } else {
          this.runMetrics.tetherFailures += 1;
        }
        this.winch.fire(
          this.player,
          this.theodolite.effectiveAngle,
          this.entities.anchors,
          this.theodolite.lockedAnchor,
          windVec
        );
        this.audio.playTetherLaunch();
      }
    } else if (fireReleased) {
      this.winch.release();
    }

    if (
      this.input.pointer.rightJustPressed ||
      this.input.wasPressed('KeyG') ||
      this.input.wasPressed('KeyB')
    ) {
      const crystalTarget =
        this.theodolite.findAnchorNearPoint(
          worldPointer,
          this.entities.reflectiveCrystals,
          40
        ) || this.theodolite.lockedCrystal;
      if (crystalTarget) {
        this._interactReflectiveCrystal(crystalTarget, level, false);
      } else {
        this._handleAnchorSelectionAndPairing(worldPointer);
      }
    }

    if (this.input.wasPressed('KeyR')) {
      this.restartLevel();
      return;
    }

    this.player.handleInput(this.input, dt, Boolean(this.winch.attachedAnchor));
    this.physics.applyFrictionAndDrag(this.player, dt, this.player.moveInputDir !== 0);
    if (this.player.justJumped) {
      this.particles.emitBurst(this.player.x, this.player.y + this.player.height / 2, PALETTE.cloudWhite, 6);
      this.audio.playTone(390, 0.05, 'sine');
    }

    this.winch.update(
      this.player,
      this.input,
      dt,
      this.entities.platforms,
      this.collisions
    );

    if (this.winch.justBlockedByPlatform && this.winch.lastBlockPoint) {
      this.runMetrics.tetherFailures += 1;
      this.particles.emitBurst(
        this.winch.lastBlockPoint.x,
        this.winch.lastBlockPoint.y,
        PALETTE.brassGold,
        8
      );
      this.audio.playTone(230, 0.06, 'triangle');
      this.tetherFeedbackText = 'HARPOON BLOCKED BY TERRAIN';
      this.tetherFeedbackTimer = 0.8;
    }

    if (this.winch.justConnected && this.winch.attachedAnchor) {
      this.tether.triggerConnectionPulse(this.winch.attachedAnchor);
      this.particles.emitBurst(
        this.winch.attachedAnchor.x,
        this.winch.attachedAnchor.y,
        PALETTE.crystalCyan,
        12
      );
      this.audio.playTetherAttach();
      this.tetherFeedbackText = 'ANCHOR CONNECTED';
      this.tetherFeedbackTimer = 0.9;

      if (this.winch.attachedAnchor.type === AnchorTypes.TEMPORARY) {
        this._triggerContextualHint(
          'temporary_anchor',
          'Temporary Copper Anchor decaying — swing clear before the ring depletes!'
        );
      } else if (this.winch.attachedAnchor.type === AnchorTypes.REINFORCED) {
        this._triggerContextualHint(
          'reinforced_anchor',
          'Reinforced Anchor latched — tolerates 1.65× cable tension for power swings.'
        );
      } else {
        this._triggerContextualHint(
          'reeling',
          'Press W / S (or Up / Down) while tethered to reel cable length in or out.'
        );
      }
    }

    if (this.winch.justSnapped) {
      this.runMetrics.cableSnaps += 1;
      this.runMetrics.tetherFailures += 1;
      const snap = this.winch.lastSnapPoint;
      if (snap) {
        this.tether.triggerSnapEffect(
          this.player.x,
          this.player.y - 4,
          snap.anchorX,
          snap.anchorY
        );
        this.particles.emitBurst(snap.x, snap.y, PALETTE.dangerRed, 14);
      }
      if (this.saveManager.data.settings.screenShake) {
        this.camera.shake(5, 0.18);
      }
      this.audio.playCableSnap();
      this.tetherFeedbackText = 'CABLE SNAPPED!';
      this.tetherFeedbackTimer = 1.1;
    }

    const { justLanded, impactSpeed } = this.physics.stepPlayer(
      this.player,
      dt,
      this.entities.platforms,
      this.collisions,
      this.winch,
      this.entities.viaducts,
      level.worldWidth,
      windVec
    );

    const anchorContacts = this.collisions.checkAnchorCollisions(
      this.player,
      this.entities.anchors
    );
    for (const touchedAnchor of anchorContacts.newlyTouched) {
      touchedAnchor.triggerContactPulse();
      if (touchedAnchor.type === AnchorTypes.CRYSTAL) {
        this.particles.emitBurst(touchedAnchor.x, touchedAnchor.y, PALETTE.crystalCyan, 8);
        this.audio.playCrystalReflection(0.85);
      }
    }

    if (this.winch.attachedAnchor) {
      const scrapedPlatform = this.collisions.checkTetherPlatformCollision(
        this.player,
        this.winch.attachedAnchor,
        this.entities.platforms
      );
      this.winch.scrapeTension = scrapedPlatform ? 180 : 0;
      this.winch.recomputeTension(this.player);
    } else {
      this.winch.scrapeTension = 0;
    }

    this.tether.update(this.player, this.winch, dt);

    if (this.invalidConnectionEffect) {
      this.invalidConnectionEffect.timer += dt;
      if (this.invalidConnectionEffect.timer >= this.invalidConnectionEffect.duration) {
        this.invalidConnectionEffect = null;
      }
    }

    if (this.tetherFeedbackTimer > 0) {
      this.tetherFeedbackTimer = Math.max(0, this.tetherFeedbackTimer - dt);
    }

    if (this.winch.isWarning && this.winch.attachedAnchor) {
      this.tensionBeepTimer -= dt;
      if (this.tensionBeepTimer <= 0) {
        this.tensionBeepTimer = 0.24;
        this.audio.playTensionWarning(this.winch.tensionRatio ?? 0.85);
        const midX = (this.player.x + this.winch.attachedAnchor.x) * 0.5;
        const midY = (this.player.y + this.winch.attachedAnchor.y) * 0.5;
        this.particles.emitBurst(midX, midY, PALETTE.dangerRed, 4);
      }
    } else {
      this.tensionBeepTimer = 0;
    }

    if (justLanded && impactSpeed > 110) {
      this.particles.emitBurst(this.player.x, this.player.y + this.player.height / 2, PALETTE.cloudWhite, 7);
      this.audio.playTone(210, 0.04, 'triangle');
    }

    this.player.updateAnimation(dt, {
      isInteracting: Boolean(this.winch.attachedAnchor || fireDown || aimDelta !== 0),
      aimAngle: this.theodolite.angle,
      justLanded,
      impactSpeed,
    });

    this.platformSoundCooldown = Math.max(0, this.platformSoundCooldown - dt);
    if (this.player.grounded && this.player.groundPlatform) {
      if (this.player.groundPlatform.isMoving && this.platformSoundCooldown <= 0) {
        const platSpeed =
          Math.hypot(this.player.groundPlatform.deltaX || 0, this.player.groundPlatform.deltaY || 0) /
          Math.max(dt, 0.001);
        if (platSpeed > 8) {
          this.audio.playPlatformMovement(Math.min(1, platSpeed / 85));
          this.platformSoundCooldown = 0.42;
        }
      }
      if (typeof this.player.groundPlatform.triggerTemporary === 'function') {
        this.player.groundPlatform.triggerTemporary();
      }
      if (this.player.groundPlatform.isCheckpoint) {
        const cp = this.player.groundPlatform;
        this.lastCheckpoint = { x: cp.x + cp.width / 2, y: cp.y - this.player.height / 2 };
        if (!cp.checkpointReached) {
          cp.checkpointReached = true;
          if (level.maxTethers > 0) {
            this.tethersRemaining = level.maxTethers;
          }
          this.particles.emitBurst(cp.x + cp.width / 2, cp.y - 36, PALETTE.emeraldBeacon, 14);
          this.audio.playCrystalReflection(1.1);
          this.tetherFeedbackText = 'CHECKPOINT — TETHERS RECHARGED';
          this.tetherFeedbackTimer = 1.4;
        }
      }
    }

    if (this.collisions.isSafeStandingSpot(this.player, this.player.groundPlatform, this.entities.hazards)) {
      this.lastCheckpoint = { x: this.player.x, y: this.player.y };
    }

    for (const crystal of this.entities.crystals) {
      if (!crystal.collected && this.collisions.intersectsAABB(this.player.getBounds(), crystal.getBounds())) {
        crystal.collect();
        this.collectedCrystals += 1;
        this.particles.emitBurst(crystal.x, crystal.y, PALETTE.crystalCyan, 12);
        this.audio.playCrystalReflection(1.25);
      }
    }

    this.entities.update(dt);
    if (level.opticalEmitter) {
      this._updateOpticalChain(level);
    }

    for (const viaduct of this.entities.viaducts) {
      if (
        viaduct.mode !== ViaductModes.BRIDGE &&
        viaduct.active &&
        this.collisions.intersectsAABB(this.player.getBounds(), viaduct.getBounds())
      ) {
        this._triggerGameOver('Severed by an active optical viaduct beam.');
        return;
      }
    }

    for (const hazard of this.entities.hazards) {
      if (this.collisions.intersectsAABB(this.player.getBounds(), hazard.getBounds())) {
        this._triggerGameOver('Scorched by a thermal arc vent.');
        return;
      }
    }

    if (this.player.y > level.worldHeight + 100) {
      this._triggerGameOver('Fell into the open sky abyss.');
      return;
    }

    if (level.progressiveFog) {
      if (this.weather.visibility <= 0.15) {
        this.fogInsufficientTimer += dt;
        if (this.fogInsufficientTimer >= 2.0) {
          this._triggerGameOver('Dense sky-fog obscured the far triangulation beacons.');
          return;
        }
      } else {
        this.fogInsufficientTimer = Math.max(0, this.fogInsufficientTimer - dt);
      }
    }

    if (this.collisions.intersectsAABB(this.player.getBounds(), level.goal)) {
      const activeBridges = this.entities.viaducts.filter(
        (v) => v.mode === ViaductModes.BRIDGE && v.active
      ).length;
      if (level.requiredBridges > 0 && activeBridges < level.requiredBridges) {
        this._triggerInvalidFeedback(
          `CONNECT ${level.requiredBridges} BRIDGES FIRST (${activeBridges}/${level.requiredBridges})`
        );
      } else if (
        (level.requiredSequenceOrder > 0 &&
          this.completedSequenceOrder < level.requiredSequenceOrder) ||
        (level.requireOpticalChain && !this.opticalChainSolved)
      ) {
        this._triggerInvalidFeedback(
          'ACTIVATE COMPLETE VIADUCT NETWORK & CRYSTAL CHAIN FIRST!'
        );
      } else {
        this.winch.reset();
        this.tether.reset();
        this.player.triggerVictory();
        this.levelClearSequence.active = true;
        this.levelClearSequence.timer = 0;
        this.finaleBurstStep = 0;
        this.particles.emitBurst(
          level.goal.x + level.goal.width / 2,
          level.goal.y + level.goal.height / 2,
          PALETTE.crystalCyan,
          level.isFinale ? 28 : 18
        );
        this.audio.playLevelComplete(Boolean(level.isFinale));
        if (level.isFinale) {
          if (this.saveManager.data.settings.screenShake) {
            this.camera.shake(6, 0.35);
          }
        }
        return;
      }
    }

    this.particles.update(dt);
    this.backdrop.update(dt, this.logicalWidth);
    this.weather.update(dt, this.logicalWidth, this.logicalHeight);
    this._updateContextualHints(dt, level);
    this.camera.follow(this.player, dt);
    this.ui.hud.refresh();
  }

  _updateContextualHints(dt, level) {
    if (level.guidedTutorial) {
      this._updateGuidedTutorial(level);
      return;
    }

    if (this.activeHint) {
      this.activeHint.timer -= dt;
      if (this.activeHint.timer <= 0) {
        this.activeHint = null;
      }
    }

    if (
      this.theodolite.lockedAnchor?.type === AnchorTypes.CRYSTAL &&
      !this.shownHints.has('crystal_bridge')
    ) {
      this._triggerContextualHint(
        'crystal_bridge',
        'Crystal Anchor detected! Right Click (or G) two paired anchors to form a Laser Viaduct bridge.'
      );
    }

    if (
      this.entities.platforms.some((p) => p.isMoving && Math.abs(p.x - this.player.x) < 260)
    ) {
      this._triggerContextualHint(
        'moving_platform',
        'Moving Sky Platform ahead — land cleanly and ride its momentum.'
      );
    }

    if (
      level.viaducts?.length > 0 &&
      this.entities.viaducts.some(
        (v) => v.mode === ViaductModes.HAZARD && Math.abs(v.x - this.player.x) < 300
      )
    ) {
      this._triggerContextualHint(
        'pulsed_viaduct',
        'Pulsed Optical Viaduct ahead — cross only during its safe blue phase!'
      );
    }
  }

  _updateGuidedTutorial(level) {
    const anchors = this.entities.anchors;
    const anchorA = anchors[0];
    const hasBridge = this.entities.viaducts.some(
      (v) => v.mode === ViaductModes.BRIDGE && v.active
    );

    if (hasBridge && this.guidedStep < 4) {
      this.guidedStep = 4;
      this.activeHint = {
        text: 'Your laser viaduct is ready! Cross the glowing blue bridge to the destination dock.',
        timer: 999,
      };
      return;
    }

    switch (this.guidedStep) {
      case 0:
        if (Math.abs(this.theodolite.angle - this.guidedInitialAngle) > 0.14) {
          this.guidedStep = 1;
          this.activeHint = {
            text: 'Align the reticle with the glowing Anchor 1 target.',
            timer: 999,
          };
        }
        break;
      case 1:
        if (anchorA && this.theodolite.lockedAnchor === anchorA) {
          this.guidedStep = 2;
          this.activeHint = {
            text: 'Launch your tether! Hold Left Click (or F) to test latching onto Anchor 1.',
            timer: 999,
          };
        }
        break;
      case 2:
        if (this.winch.justConnected || this.winch.state === WinchStates.ATTACHED) {
          this.guidedStep = 3;
          this.activeHint = {
            text: 'Connect the docks: Right Click (or G) Anchor 1, then Anchor 2 across the chasm.',
            timer: 999,
          };
        }
        break;
      case 3:
        if (this.selectedPairAnchor === anchorA) {
          this.activeHint = {
            text: 'Anchor 1 selected! Now Right Click (or G) Anchor 2 across the chasm.',
            timer: 999,
          };
        } else {
          this.activeHint = {
            text: 'Connect the docks: Right Click (or G) Anchor 1, then Anchor 2 across the chasm.',
            timer: 999,
          };
        }
        break;
      case 4:
        if (this.player.x >= level.goal.x - 140) {
          this.guidedStep = 5;
          this.activeHint = null;
        }
        break;
      default:
        this.activeHint = null;
        break;
    }
  }

  _updateLevelClearSequence(dt, level) {
    this.levelClearSequence.timer += dt;
    const goalCx = level.goal.x + level.goal.width / 2;
    const goalCy = level.goal.y + level.goal.height - this.player.height / 2 - 10;
    this.player.x += (goalCx - this.player.x) * Math.min(1, 8 * dt);
    this.player.y += (goalCy - this.player.y) * Math.min(1, 8 * dt);
    this.player.updateAnimation(dt);

    this.particles.update(dt);
    this.backdrop.update(dt, this.logicalWidth);
    this.weather.update(dt, this.logicalWidth, this.logicalHeight);
    this.camera.follow(this.player, dt);

    if (level.isFinale) {
      const stepIndex = Math.floor(this.levelClearSequence.timer / 0.32);
      if (stepIndex > this.finaleBurstStep) {
        this.finaleBurstStep = stepIndex;
        const bx = level.goal.x + level.goal.width / 2 + (Math.random() - 0.5) * 90;
        const by = level.goal.y + level.goal.height / 2 - Math.random() * 80;
        const color = stepIndex % 2 === 0 ? PALETTE.brassBright : PALETTE.crystalCyan;
        this.particles.emitBurst(bx, by, color, 16);
        this.audio.playCrystalReflection(0.95 + stepIndex * 0.12);
      }
    }

    if (this.levelClearSequence.timer >= this.levelClearSequence.duration) {
      this.levelClearSequence.active = false;
      const alignmentAccuracy =
        this.runMetrics.shotAttempts > 0
          ? this.runMetrics.accurateLocks / this.runMetrics.shotAttempts
          : 1;
      const evaluatedStars = this.saveManager.evaluateStars(level, {
        elapsedTime: this.elapsedTime,
        crystalCount: this.collectedCrystals,
        totalCrystals: this.entities.crystals.length,
        tetherLaunches: this.runMetrics.tetherLaunches,
        cableSnaps: this.runMetrics.cableSnaps,
      });
      const parTethers = level.starConditions?.threeStar?.maxTethers ?? 6;
      const result = this.saveManager.markLevelComplete(level.number, {
        crystalCount: this.collectedCrystals,
        totalCrystals: this.entities.crystals.length,
        elapsedTime: this.elapsedTime,
        timeTarget: level.timeTarget,
        starsEarned: evaluatedStars,
        alignmentAccuracy,
        tetherLaunches: this.runMetrics.tetherLaunches,
        parTethers,
        cableSnaps: this.runMetrics.cableSnaps,
        tetherFailures: this.runMetrics.tetherFailures,
      });
      this.lastEarnedStars = result.stars;
      this.lastClearResult = result;
      this.state.set(level.isFinale ? GameStates.FINAL_VICTORY : GameStates.VICTORY);
    }
  }

  _handleAnchorSelectionAndPairing(worldPointer) {
    const candidate =
      this.theodolite.findAnchorNearPoint(worldPointer, this.entities.anchors, 48) ||
      this.theodolite.lockedAnchor ||
      this.theodolite.hoveredExpiredAnchor;

    if (!candidate) {
      if (this.selectedPairAnchor) {
        this.selectedPairAnchor.selected = false;
        this.selectedPairAnchor = null;
      }
      this._triggerInvalidFeedback('NO ANCHOR SELECTED');
      return;
    }

    if (candidate.isAvailable && !candidate.isAvailable()) {
      candidate.triggerInvalidFlash();
      this._triggerInvalidFeedback('TEMPORARY ANCHOR EXPIRED');
      return;
    }

    if (!this.selectedPairAnchor) {
      this.selectedPairAnchor = candidate;
      candidate.selected = true;
      this.particles.emitBurst(candidate.x, candidate.y, PALETTE.crystalCyan, 8);
      this.audio.playButtonClick();
      this.tetherFeedbackText = `SELECTED ${candidate.type.toUpperCase()} ANCHOR`;
      this.tetherFeedbackTimer = 1.2;
      return;
    }

    const first = this.selectedPairAnchor;
    if (first === candidate) {
      first.selected = false;
      this.selectedPairAnchor = null;
      this.tetherFeedbackText = 'SELECTION CLEARED';
      this.tetherFeedbackTimer = 0.7;
      return;
    }

    const validation = this.validateAnchorPair(first, candidate);
    first.selected = false;
    this.selectedPairAnchor = null;

    if (!validation.valid) {
      first.triggerInvalidFlash();
      candidate.triggerInvalidFlash();
      this.invalidConnectionEffect = {
        x1: first.x,
        y1: first.y,
        x2: candidate.x,
        y2: candidate.y,
        timer: 0,
        duration: 0.65,
      };
      this._triggerInvalidFeedback(validation.reason);
      return;
    }

    first.paired = true;
    candidate.paired = true;
    const seqOrder = Math.max(first.sequenceOrder || 0, candidate.sequenceOrder || 0);
    if (seqOrder > this.completedSequenceOrder) {
      this.completedSequenceOrder = seqOrder;
    }
    const bridge = new LaserViaduct({
      mode: ViaductModes.BRIDGE,
      anchorA: first,
      anchorB: candidate,
    });
    this.entities.viaducts.push(bridge);

    const midX = (first.x + candidate.x) * 0.5;
    const midY = (first.y + candidate.y) * 0.5;
    this.particles.emitBurst(midX, midY, PALETTE.crystalCyan, 16);
    this.audio.playLaserActivate();
    this.tetherFeedbackText = 'LASER VIADUCT ACTIVATED';
    this.tetherFeedbackTimer = 1.4;
  }

  validateAnchorPair(anchorA, anchorB) {
    if (!anchorA || !anchorB || anchorA === anchorB) {
      return { valid: false, reason: 'INVALID PAIR: SAME ANCHOR' };
    }
    if (!anchorA.isAvailable() || !anchorB.isAvailable()) {
      return { valid: false, reason: 'INVALID PAIR: ANCHOR OFFLINE' };
    }
    if (
      anchorA.type === AnchorTypes.TEMPORARY ||
      anchorB.type === AnchorTypes.TEMPORARY
    ) {
      return { valid: false, reason: 'INVALID PAIR: TEMPORARY ANCHOR UNSTABLE' };
    }

    const dist = Math.hypot(anchorB.x - anchorA.x, anchorB.y - anchorA.y);
    if (dist > 520) {
      return { valid: false, reason: 'INVALID PAIR: EXCEEDS 520m SPAN' };
    }

    const hasCrystal =
      anchorA.type === AnchorTypes.CRYSTAL || anchorB.type === AnchorTypes.CRYSTAL;
    const samePairGroup =
      anchorA.pairGroup && anchorA.pairGroup === anchorB.pairGroup;
    if (!hasCrystal && !samePairGroup) {
      return { valid: false, reason: 'INVALID PAIR: REQUIRES CRYSTAL ANCHOR' };
    }

    const orderA = anchorA.sequenceOrder || 0;
    const orderB = anchorB.sequenceOrder || 0;
    if (orderA > 0 || orderB > 0) {
      if (orderA !== orderB) {
        return { valid: false, reason: 'INVALID PAIR: SEQUENCE MISMATCH' };
      }
      if (orderA > this.completedSequenceOrder + 1) {
        return { valid: false, reason: `CONNECT STAGE ${orderA - 1} VIADUCT FIRST!` };
      }
    }

    const alreadyPaired = this.entities.viaducts.some(
      (v) =>
        v.mode === ViaductModes.BRIDGE &&
        ((v.anchorA === anchorA && v.anchorB === anchorB) ||
          (v.anchorA === anchorB && v.anchorB === anchorA))
    );
    if (alreadyPaired) {
      return { valid: false, reason: 'BRIDGE ALREADY ACTIVE' };
    }

    for (const platform of this.entities.platforms) {
      if (
        this.collisions.segmentIntersectsRect(
          anchorA.x,
          anchorA.y,
          anchorB.x,
          anchorB.y,
          platform
        )
      ) {
        return { valid: false, reason: 'INVALID PAIR: BEAM OBSTRUCTED' };
      }
    }

    return { valid: true, reason: '' };
  }

  _triggerInvalidFeedback(reason) {
    this.tetherFeedbackText = reason;
    this.tetherFeedbackTimer = 1.3;
    this.audio.playTone(170, 0.12, 'sawtooth');
  }

  _triggerGameOver(reason = 'Re-anchor and try the traverse again.') {
    this.failureReason = reason;
    if (this.saveManager.data.settings.screenShake) {
      this.camera.shake(8, 0.25);
    }
    this.audio.playGameOver();
    this.state.set(GameStates.GAME_OVER);
  }

  render() {
    try {
      const ctx = this.ctx;
      const width = this.logicalWidth;
      const height = this.logicalHeight;
      const level = this.levelManager.currentLevel;

      const scaleX = this.canvas.width / width;
      const scaleY = this.canvas.height / height;
      ctx.setTransform(scaleX, 0, 0, scaleY, 0, 0);
      ctx.clearRect(0, 0, width, height);

      this.backdrop.render(
        ctx,
        width,
        height,
        this.camera,
        this.saveManager.data.settings.showSurveyGrid
      );

      if (level) {
        ctx.save();
        this.camera.applyTransform(ctx);
        this._renderGoalBeacon(ctx, level.goal);
        this._renderOpticalChain(ctx, level);
        this.entities.renderWorld(ctx, {
          tether: this.tether,
          theodolite: this.theodolite,
          winch: this.winch,
          particles: this.particles,
        });
        this._renderPairingOverlays(ctx);
        this._renderAnchorIndicators(ctx);
        if (this.levelClearSequence.active && level.isFinale) {
          this._renderFinaleVictoryEffects(ctx, level);
        }
        if (level.guidedTutorial) {
          this._renderGuidedTargetIndicator(ctx, level);
        }
        ctx.restore();
      }

      this.backdrop.renderForeground(ctx, width, height, this.camera);
      this.weather.render(ctx, width, height);
      this.backdrop.renderVignette(ctx, width, height);

      if (this.transition.phase !== 'idle' && this.transition.alpha > 0) {
        ctx.save();
        ctx.globalAlpha = this.transition.alpha;
        ctx.fillStyle = PALETTE.deepNavy;
        ctx.fillRect(0, 0, width, height);
        ctx.restore();
      }
    } catch (err) {
      this._handleRuntimeError(err, 'Render loop error.');
    }
  }

  _interactReflectiveCrystal(crystal, level, allowActivateEmitter) {
    this.runMetrics.shotAttempts += 1;
    this.runMetrics.accurateLocks += 1;
    if (
      allowActivateEmitter &&
      level.opticalEmitter &&
      !level.opticalEmitter.active &&
      crystal.role === CrystalRoles.ENTRY
    ) {
      level.opticalEmitter.active = true;
      this.particles.emitBurst(crystal.x, crystal.y, PALETTE.crystalCyan, 12);
      this.audio.playLaserActivate();
      this.tetherFeedbackText = 'OPTICAL EMITTER ACTIVATED';
      this.tetherFeedbackTimer = 1.2;
      this._updateOpticalChain(level);
      return;
    }

    if (crystal.rotatable) {
      crystal.rotateStep(15);
      this.particles.emitBurst(crystal.x, crystal.y, PALETTE.brassBright, 6);
      this.audio.playCrystalReflection(crystal.alignedValid ? 1.2 : 0.9);
      this._updateOpticalChain(level);
      if (crystal.alignedValid) {
        this.audio.playCrystalReflection(1.3);
        this.tetherFeedbackText = `${crystal.label} ALIGNED!`;
        this.tetherFeedbackTimer = 1.1;
      }
    }
  }

  _updateOpticalChain(level) {
    const crystals = this.entities.reflectiveCrystals;
    const byId = new Map(crystals.map((c) => [c.id, c]));
    for (const c of crystals) {
      c.energized = false;
      c.alignedValid = false;
    }
    this.opticalSegments = [];

    const emitter = level.opticalEmitter;
    if (!emitter || !emitter.active) {
      return;
    }

    let current = byId.get(emitter.targetId);
    if (!current) {
      return;
    }

    current.energized = true;
    let incident = { x: emitter.dirX, y: emitter.dirY };
    this.opticalSegments.push({
      x1: emitter.x,
      y1: emitter.y,
      x2: current.x,
      y2: current.y,
      valid: true,
    });

    const visited = new Set([current.id]);
    while (current && current.nextId) {
      const reflected = current.reflect(incident);
      const nextNode = byId.get(current.nextId);
      if (!nextNode || visited.has(nextNode.id)) {
        break;
      }

      const dx = nextNode.x - current.x;
      const dy = nextNode.y - current.y;
      const dist = Math.hypot(dx, dy) || 1;
      const toNext = { x: dx / dist, y: dy / dist };
      const alignmentDot = reflected.x * toNext.x + reflected.y * toNext.y;

      const blocked = this.entities.platforms.some((p) =>
        this.collisions.segmentIntersectsRect(current.x, current.y, nextNode.x, nextNode.y, p)
      );

      if (alignmentDot >= 0.965 && !blocked) {
        current.alignedValid = true;
        nextNode.energized = true;
        this.opticalSegments.push({
          x1: current.x,
          y1: current.y,
          x2: nextNode.x,
          y2: nextNode.y,
          valid: true,
        });
        visited.add(nextNode.id);
        incident = toNext;
        current = nextNode;
      } else {
        this.opticalSegments.push({
          x1: current.x,
          y1: current.y,
          x2: current.x + reflected.x * 230,
          y2: current.y + reflected.y * 230,
          valid: false,
        });
        break;
      }
    }

    const receptor = crystals.find((c) => c.role === CrystalRoles.RECEPTOR);
    if (receptor?.energized && !this.opticalChainSolved) {
      this.opticalChainSolved = true;
      for (const platform of this.entities.platforms) {
        if (platform.dormant && !platform.activated) {
          platform.activate();
          this.particles.emitBurst(
            platform.x + platform.width / 2,
            platform.y + platform.height / 2,
            PALETTE.crystalCyan,
            18
          );
        }
      }
      this.audio.playLaserActivate();
      this.audio.playCrystalReflection(1.35);
      this.tetherFeedbackText = 'OPTICAL CHAIN COMPLETE — BRIDGES ACTIVE!';
      this.tetherFeedbackTimer = 2.0;
    }
  }

  _renderOpticalChain(ctx, level) {
    const emitter = level.opticalEmitter;
    if (!emitter) {
      return;
    }

    ctx.save();
    // Ancient pedestal emitter housing
    ctx.fillStyle = PALETTE.copper;
    ctx.strokeStyle = PALETTE.brassGold;
    ctx.lineWidth = 1.6;
    ctx.fillRect(emitter.x - 14, emitter.y - 12, 28, 24);
    ctx.strokeRect(emitter.x - 14, emitter.y - 12, 28, 24);
    ctx.fillStyle = emitter.active ? PALETTE.crystalCyan : PALETTE.navyLight;
    ctx.beginPath();
    ctx.arc(emitter.x, emitter.y, 7, 0, Math.PI * 2);
    ctx.fill();

    // Subtle sequence sight guide before chain is solved
    if (!this.opticalChainSolved && this.entities.reflectiveCrystals.length > 1) {
      ctx.save();
      ctx.strokeStyle = 'rgba(98, 232, 255, 0.14)';
      ctx.lineWidth = 1.2;
      ctx.setLineDash([4, 8]);
      const byId = new Map(this.entities.reflectiveCrystals.map((c) => [c.id, c]));
      for (const c of this.entities.reflectiveCrystals) {
        const next = c.nextId ? byId.get(c.nextId) : null;
        if (next) {
          ctx.beginPath();
          ctx.moveTo(c.x, c.y);
          ctx.lineTo(next.x, next.y);
          ctx.stroke();
        }
      }
      ctx.restore();
    }

    // Active reflected optical rays with multi-layer bloom
    for (const seg of this.opticalSegments) {
      ctx.save();
      if (seg.valid) {
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        ctx.strokeStyle = 'rgba(86, 185, 232, 0.22)';
        ctx.lineWidth = 14;
        ctx.beginPath();
        ctx.moveTo(seg.x1, seg.y1);
        ctx.lineTo(seg.x2, seg.y2);
        ctx.stroke();

        ctx.strokeStyle = 'rgba(98, 232, 255, 0.42)';
        ctx.lineWidth = 7;
        ctx.beginPath();
        ctx.moveTo(seg.x1, seg.y1);
        ctx.lineTo(seg.x2, seg.y2);
        ctx.stroke();
        ctx.restore();

        ctx.strokeStyle = PALETTE.cloudWhite;
        ctx.lineWidth = 2.4;
        ctx.beginPath();
        ctx.moveTo(seg.x1, seg.y1);
        ctx.lineTo(seg.x2, seg.y2);
        ctx.stroke();
      } else {
        ctx.strokeStyle = 'rgba(216, 166, 74, 0.65)';
        ctx.lineWidth = 2;
        ctx.setLineDash([6, 5]);
        ctx.beginPath();
        ctx.moveTo(seg.x1, seg.y1);
        ctx.lineTo(seg.x2, seg.y2);
        ctx.stroke();
      }
      ctx.restore();
    }

    ctx.restore();
  }

  _renderFinaleVictoryEffects(ctx, level) {
    const cx = level.goal.x + level.goal.width / 2;
    const cy = level.goal.y + level.goal.height / 2;
    const progress = Math.min(1, this.levelClearSequence.timer / this.levelClearSequence.duration);

    ctx.save();

    // Towering skyward light pillar from the awakened Central Beacon
    const beamWidth = 42 + Math.sin(progress * Math.PI) * 58;
    const beamGrad = ctx.createLinearGradient(cx - beamWidth / 2, 0, cx + beamWidth / 2, 0);
    beamGrad.addColorStop(0, 'rgba(98, 232, 255, 0)');
    beamGrad.addColorStop(0.5, 'rgba(234, 245, 255, 0.72)');
    beamGrad.addColorStop(1, 'rgba(98, 232, 255, 0)');
    ctx.fillStyle = beamGrad;
    ctx.fillRect(cx - beamWidth / 2, 0, beamWidth, cy);

    // Expanding harmonic brass & crystal shockwave rings
    for (let i = 0; i < 3; i += 1) {
      const ringPhase = (progress * 2.2 - i * 0.3) % 1;
      if (ringPhase > 0) {
        ctx.globalAlpha = (1 - ringPhase) * 0.85;
        ctx.strokeStyle = i % 2 === 0 ? PALETTE.crystalCyan : PALETTE.brassBright;
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(cx, cy, 24 + ringPhase * 220, 0, Math.PI * 2);
        ctx.stroke();
      }
    }

    ctx.restore();
  }

  _renderAnchorIndicators(ctx) {
    if (!this.player || !this.state.is(GameStates.PLAYING)) {
      return;
    }
    const vis = this.weather.visibility ?? 1;
    const fogDensity = this.weather.fogDensity ?? 0;

    ctx.save();
    ctx.font = '700 10px Consolas, monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    for (const anchor of this.entities.anchors) {
      if (!anchor.label || (anchor.isAvailable && !anchor.isAvailable())) {
        continue;
      }
      const dist = Math.hypot(anchor.x - this.player.x, anchor.y - this.player.y);
      const farAttenuation = Math.max(0, (dist - 280) / 560) * fogDensity * 1.15;
      const alpha = Math.max(0.08, Math.min(0.92, vis - farAttenuation));
      if (alpha <= 0.1) {
        continue;
      }

      ctx.save();
      ctx.globalAlpha = alpha;
      const labelY = anchor.y - anchor.radius - 14;
      const w = ctx.measureText(anchor.label).width + 10;
      ctx.fillStyle = 'rgba(16, 28, 53, 0.8)';
      ctx.strokeStyle =
        anchor.type === AnchorTypes.CRYSTAL ? PALETTE.crystalCyan : PALETTE.brassGold;
      ctx.lineWidth = 1;
      ctx.fillRect(anchor.x - w / 2, labelY - 7, w, 14);
      ctx.strokeRect(anchor.x - w / 2, labelY - 7, w, 14);

      ctx.fillStyle =
        anchor.type === AnchorTypes.CRYSTAL ? PALETTE.crystalCyan : PALETTE.cloudWhite;
      ctx.fillText(anchor.label, anchor.x, labelY);
      ctx.restore();
    }
    ctx.restore();
  }

  _renderGuidedTargetIndicator(ctx, level) {
    if (this.guidedStep >= 5 || !this.state.is(GameStates.PLAYING)) {
      return;
    }

    const anchors = this.entities.anchors;
    let targetX = null;
    let targetY = null;
    let label = '';

    if (this.guidedStep >= 1 && this.guidedStep <= 2 && anchors[0]) {
      targetX = anchors[0].x;
      targetY = anchors[0].y;
      label = 'TARGET: ANCHOR 1';
    } else if (this.guidedStep === 3) {
      if (!this.selectedPairAnchor && anchors[0]) {
        targetX = anchors[0].x;
        targetY = anchors[0].y;
        label = 'PAIR: ANCHOR 1 (G / R-CLICK)';
      } else if (anchors[1]) {
        targetX = anchors[1].x;
        targetY = anchors[1].y;
        label = 'PAIR: ANCHOR 2 (G / R-CLICK)';
      }
    } else if (this.guidedStep === 4) {
      targetX = level.goal.x + level.goal.width / 2;
      targetY = level.goal.y - 10;
      label = 'DESTINATION DOCK';
    }

    if (targetX === null || targetY === null) {
      return;
    }

    const bob = Math.sin(performance.now() * 0.006) * 5;
    const pulseR = 22 + Math.sin(performance.now() * 0.005) * 4;

    ctx.save();
    ctx.strokeStyle = PALETTE.crystalCyan;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(targetX, targetY, pulseR, 0, Math.PI * 2);
    ctx.stroke();

    // Downward indicator chevron
    const arrowY = targetY - 34 + bob;
    ctx.fillStyle = PALETTE.brassBright;
    ctx.beginPath();
    ctx.moveTo(targetX, arrowY + 10);
    ctx.lineTo(targetX - 7, arrowY);
    ctx.lineTo(targetX + 7, arrowY);
    ctx.closePath();
    ctx.fill();

    ctx.font = '700 11px Consolas, monospace';
    const textW = ctx.measureText(label).width + 12;
    ctx.fillStyle = 'rgba(16, 28, 53, 0.88)';
    ctx.strokeStyle = PALETTE.brassGold;
    ctx.lineWidth = 1;
    ctx.fillRect(targetX - textW / 2, arrowY - 22, textW, 17);
    ctx.strokeRect(targetX - textW / 2, arrowY - 22, textW, 17);

    ctx.fillStyle = PALETTE.crystalCyan;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, targetX, arrowY - 13);
    ctx.restore();
  }

  _renderPairingOverlays(ctx) {
    if (this.selectedPairAnchor) {
      ctx.save();
      ctx.strokeStyle = 'rgba(98, 232, 255, 0.55)';
      ctx.lineWidth = 1.8;
      ctx.setLineDash([6, 5]);
      ctx.beginPath();
      ctx.moveTo(this.selectedPairAnchor.x, this.selectedPairAnchor.y);
      ctx.lineTo(this.theodolite.reticle.x, this.theodolite.reticle.y);
      ctx.stroke();
      ctx.restore();
    }

    if (this.invalidConnectionEffect) {
      const eff = this.invalidConnectionEffect;
      const k = 1 - eff.timer / eff.duration;
      ctx.save();
      ctx.globalAlpha = k;
      ctx.strokeStyle = PALETTE.dangerRed;
      ctx.lineWidth = 2.6;
      ctx.setLineDash([7, 5]);
      ctx.beginPath();
      ctx.moveTo(eff.x1, eff.y1);
      ctx.lineTo(eff.x2, eff.y2);
      ctx.stroke();
      ctx.restore();
    }
  }

  _renderGoalBeacon(ctx, goal) {
    const cx = goal.x + goal.width / 2;
    const cy = goal.y + goal.height / 2;
    const t = performance.now() * 0.002;

    ctx.save();
    drawGlow(ctx, cx, cy, 62, PALETTE.crystalCyan, 0.35);

    const fieldGrad = ctx.createLinearGradient(goal.x, goal.y, goal.x, goal.y + goal.height);
    fieldGrad.addColorStop(0, 'rgba(98, 232, 255, 0.45)');
    fieldGrad.addColorStop(1, 'rgba(86, 185, 232, 0.14)');
    ctx.fillStyle = fieldGrad;
    ctx.strokeStyle = PALETTE.brassGold;
    ctx.lineWidth = 2;
    ctx.fillRect(goal.x, goal.y, goal.width, goal.height);
    ctx.strokeRect(goal.x, goal.y, goal.width, goal.height);

    ctx.fillStyle = PALETTE.copper;
    ctx.fillRect(goal.x - 4, goal.y + goal.height - 10, goal.width + 8, 10);
    ctx.strokeRect(goal.x - 4, goal.y + goal.height - 10, goal.width + 8, 10);

    ctx.strokeStyle = PALETTE.brassBright;
    ctx.lineWidth = 1.6;
    drawGear(ctx, cx, cy - 4, 18, 14, 10, t);
    ctx.stroke();

    ctx.fillStyle = PALETTE.crystalCyan;
    ctx.beginPath();
    ctx.arc(cx, cy - 4, 6, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  }
}
// --- src/main.js ---
/**
 * Application entry point for Harpoon Theodolite.
 * Boots the game controller once the DOM is ready.
 */
function bootstrap() {
  const canvas = document.getElementById('game-canvas');
  const uiRoot = document.getElementById('ui-root');

  if (!canvas || !uiRoot) {
    throw new Error('Required DOM containers (#game-canvas, #ui-root) were not found.');
  }

  const game = new Game({ canvas, uiRoot });
  game.init();
  game.start();

  // Expose instance for debugging during development.
  window.__HARPOON_THEODOLITE__ = game;
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', bootstrap, { once: true });
} else {
  bootstrap();
}
})();
