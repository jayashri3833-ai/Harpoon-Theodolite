import { GameLoop } from './GameLoop.js';
import { GameState, GameStates } from './GameState.js';
import { InputManager } from './InputManager.js';
import { PhysicsEngine } from './PhysicsEngine.js';
import { CollisionManager } from './CollisionManager.js';
import { Camera } from './Camera.js';
import { LevelManager } from './LevelManager.js';
import { SaveManager } from './SaveManager.js';
import { Player } from '../entities/Player.js';
import { Theodolite } from '../entities/Theodolite.js';
import { Winch } from '../entities/Winch.js';
import { Tether } from '../entities/Tether.js';
import { Particles } from '../effects/Particles.js';
import { Weather } from '../effects/Weather.js';
import { AudioManager } from '../effects/AudioManager.js';
import { MainMenu } from '../ui/MainMenu.js';
import { HUD } from '../ui/HUD.js';
import { LevelSelect } from '../ui/LevelSelect.js';
import { PauseMenu } from '../ui/PauseMenu.js';
import { VictoryScreen } from '../ui/VictoryScreen.js';
import { GameOverScreen } from '../ui/GameOverScreen.js';
import { Settings } from '../ui/Settings.js';
import { Tutorial } from '../ui/Tutorial.js';

/**
 * Root game coordinator connecting engine subsystems, entities, and UI screens.
 */
export class Game {
  constructor({ canvas, uiRoot }) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.uiRoot = uiRoot;

    this.state = new GameState(GameStates.MENU);
    this.saveManager = new SaveManager();
    this.input = new InputManager(canvas);
    this.physics = new PhysicsEngine();
    this.collisions = new CollisionManager();
    this.camera = new Camera({
      viewportWidth: canvas.width,
      viewportHeight: canvas.height,
    });
    this.levelManager = new LevelManager();
    this.particles = new Particles();
    this.weather = new Weather();
    this.audio = new AudioManager(this.saveManager.data.settings);

    this.player = null;
    this.theodolite = new Theodolite();
    this.winch = new Winch();
    this.tether = new Tether();
    this.elapsedTime = 0;
    this.collectedCrystals = 0;

    this.ui = {
      menu: new MainMenu(this),
      hud: new HUD(this),
      levelSelect: new LevelSelect(this),
      pause: new PauseMenu(this),
      victory: new VictoryScreen(this),
      gameOver: new GameOverScreen(this),
      settings: new Settings(this),
      tutorial: new Tutorial(this),
    };

    this.loop = new GameLoop({
      onUpdate: (dt) => this.update(dt),
      onRender: () => this.render(),
    });
  }

  init() {
    this.input.attach();
    this.state.onChange(() => this.syncUI());
    this.loadLevel(1);
    this.syncUI();
  }

  start() {
    this.loop.start();
  }

  destroy() {
    this.loop.stop();
    this.input.detach();
  }

  loadLevel(levelNumber) {
    const level = this.levelManager.loadLevel(levelNumber);
    this.player = new Player(level.spawn);
    this.winch.release();
    this.tether.reset();
    this.particles.clear();
    this.weather.setMode(level.weather);
    this.camera.setBounds(level.worldWidth, level.worldHeight);
    this.camera.follow(this.player, 1);
    this.elapsedTime = 0;
    this.collectedCrystals = 0;
  }

  startLevel(levelNumber = 1) {
    this.loadLevel(levelNumber);
    this.state.set(GameStates.PLAYING);
    this.audio.playTone(520, 0.08);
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
      this.state.set(GameStates.LEVEL_SELECT);
    }
  }

  togglePause() {
    if (this.state.is(GameStates.PLAYING)) {
      this.state.set(GameStates.PAUSED);
    } else if (this.state.is(GameStates.PAUSED)) {
      this.state.set(GameStates.PLAYING);
    }
  }

  syncUI() {
    this.uiRoot.innerHTML = '';

    switch (this.state.current) {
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
      case GameStates.GAME_OVER:
        this.ui.gameOver.mount(this.uiRoot);
        break;
      case GameStates.SETTINGS:
        this.ui.settings.mount(this.uiRoot);
        break;
      case GameStates.TUTORIAL:
        this.ui.tutorial.mount(this.uiRoot);
        break;
      default:
        break;
    }
  }

  update(dt) {
    if (this.input.wasPressed('Escape')) {
      if (this.state.is(GameStates.PLAYING) || this.state.is(GameStates.PAUSED)) {
        this.togglePause();
      }
    }

    if (this.state.is(GameStates.PLAYING)) {
      this._updateGameplay(dt);
    } else {
      this.weather.update(dt, this.canvas.width, this.canvas.height);
    }

    this.input.endFrame();
  }

  _updateGameplay(dt) {
    const level = this.levelManager.currentLevel;
    if (!level || !this.player) {
      return;
    }

    this.elapsedTime += dt;

    const worldPointer = this.camera.screenToWorld(
      this.input.pointer.x,
      this.input.pointer.y
    );
    this.theodolite.aimAt(this.player, worldPointer);

    if (this.input.pointer.justPressed) {
      this.winch.fire(this.player, this.theodolite.angle, level.anchors);
      this.audio.playTone(680, 0.06);
    } else if (this.input.pointer.justReleased) {
      this.winch.release();
    }

    if (this.input.wasPressed('KeyR')) {
      this.restartLevel();
      return;
    }

    this.player.handleInput(this.input, dt);
    this.winch.update(this.player, this.input, dt);

    this.physics.integrateBody(this.player, dt);
    if (this.winch.attachedAnchor) {
      this.physics.applyTetherConstraint(
        this.player,
        this.winch.attachedAnchor,
        this.winch.ropeLength
      );
      this.tether.update(this.player, this.winch.attachedAnchor);
    } else {
      this.tether.reset();
    }

    this.collisions.resolvePlayerPlatforms(this.player, level.platforms);

    for (const crystal of level.crystals) {
      if (!crystal.collected && this.collisions.intersectsAABB(this.player.getBounds(), crystal.getBounds())) {
        crystal.collect();
        this.collectedCrystals += 1;
        this.particles.emitBurst(crystal.x, crystal.y, '#4cc9f0', 12);
        this.audio.playTone(880, 0.08);
      }
    }

    for (const viaduct of level.viaducts) {
      viaduct.update(dt);
      if (viaduct.active && this.collisions.intersectsAABB(this.player.getBounds(), viaduct.getBounds())) {
        this._triggerGameOver();
        return;
      }
    }

    for (const hazard of level.hazards) {
      if (this.collisions.intersectsAABB(this.player.getBounds(), hazard.getBounds())) {
        this._triggerGameOver();
        return;
      }
    }

    if (this.player.y > level.worldHeight + 120) {
      this._triggerGameOver();
      return;
    }

    if (this.collisions.intersectsAABB(this.player.getBounds(), level.goal)) {
      this.saveManager.markLevelComplete(level.number, this.collectedCrystals);
      this.audio.playTone(760, 0.14);
      this.state.set(GameStates.VICTORY);
      return;
    }

    this.particles.update(dt);
    this.weather.update(dt, this.canvas.width, this.canvas.height);
    this.camera.follow(this.player, dt);
    this.ui.hud.refresh();
  }

  _triggerGameOver() {
    if (this.saveManager.data.settings.screenShake) {
      this.camera.shake(8, 0.25);
    }
    this.audio.playTone(190, 0.18);
    this.state.set(GameStates.GAME_OVER);
  }

  render() {
    const ctx = this.ctx;
    const { width, height } = this.canvas;
    const level = this.levelManager.currentLevel;

    ctx.clearRect(0, 0, width, height);

    // Sky backdrop gradient
    const sky = ctx.createLinearGradient(0, 0, 0, height);
    sky.addColorStop(0, '#0a1622');
    sky.addColorStop(1, '#162f46');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, width, height);

    if (this.saveManager.data.settings.showSurveyGrid) {
      this._renderSurveyGrid(ctx, width, height);
    }

    if (level) {
      ctx.save();
      this.camera.applyTransform(ctx);

      this._renderGoalBeacon(ctx, level.goal);
      for (const platform of level.platforms) {
        platform.render(ctx);
      }
      for (const anchor of level.anchors) {
        anchor.render(ctx);
      }
      for (const crystal of level.crystals) {
        crystal.render(ctx);
      }
      for (const viaduct of level.viaducts) {
        viaduct.render(ctx);
      }
      for (const hazard of level.hazards) {
        hazard.render(ctx);
      }
      if (this.winch.attachedAnchor) {
        this.tether.render(ctx);
      }
      if (this.player) {
        this.player.render(ctx);
        this.theodolite.render(ctx, this.player);
      }
      this.particles.render(ctx);
      ctx.restore();
    }

    this.weather.render(ctx);
  }

  _renderSurveyGrid(ctx, width, height) {
    ctx.save();
    ctx.strokeStyle = 'rgba(76, 201, 240, 0.08)';
    ctx.lineWidth = 1;
    const step = 64;
    for (let x = step; x < width; x += step) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, height);
      ctx.stroke();
    }
    for (let y = step; y < height; y += step) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(width, y);
      ctx.stroke();
    }
    ctx.restore();
  }

  _renderGoalBeacon(ctx, goal) {
    ctx.save();
    ctx.fillStyle = 'rgba(6, 214, 160, 0.18)';
    ctx.strokeStyle = '#06d6a0';
    ctx.lineWidth = 2;
    ctx.fillRect(goal.x, goal.y, goal.width, goal.height);
    ctx.strokeRect(goal.x, goal.y, goal.width, goal.height);
    ctx.restore();
  }
}
