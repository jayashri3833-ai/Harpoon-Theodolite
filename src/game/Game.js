import { GameLoop } from './GameLoop.js';
import { GameState, GameStates } from './GameState.js';
import { InputManager } from './InputManager.js';
import { PhysicsEngine } from './PhysicsEngine.js';
import { CollisionManager } from './CollisionManager.js';
import { Camera } from './Camera.js';
import { LevelManager } from './LevelManager.js';
import { EntityManager } from './EntityManager.js';
import { SaveManager } from './SaveManager.js';
import { Player } from '../entities/Player.js';
import { AnchorTypes } from '../entities/Anchor.js';
import { CrystalRoles } from '../entities/ReflectiveCrystal.js';
import { ViaductModes, LaserViaduct } from '../entities/LaserViaduct.js';
import { Theodolite } from '../entities/Theodolite.js';
import { Winch, WinchStates } from '../entities/Winch.js';
import { Tether } from '../entities/Tether.js';
import { Particles } from '../effects/Particles.js';
import { Weather } from '../effects/Weather.js';
import { AudioManager, MusicTracks } from '../effects/AudioManager.js';
import { SkyBackdrop } from '../effects/SkyBackdrop.js';
import { PALETTE, drawGear, drawGlow } from '../effects/Theme.js';
import { MainMenu } from '../ui/MainMenu.js';
import { HUD } from '../ui/HUD.js';
import { LevelSelect } from '../ui/LevelSelect.js';
import { PauseMenu } from '../ui/PauseMenu.js';
import { VictoryScreen } from '../ui/VictoryScreen.js';
import { FinalVictoryScreen } from '../ui/FinalVictoryScreen.js';
import { GameOverScreen } from '../ui/GameOverScreen.js';
import { Settings } from '../ui/Settings.js';
import { Tutorial } from '../ui/Tutorial.js';
import { Credits } from '../ui/Credits.js';
import { LoadingScreen } from '../ui/LoadingScreen.js';

export const LOGICAL_WIDTH = 1280;
export const LOGICAL_HEIGHT = 720;

/**
 * Root game coordinator connecting engine subsystems, entity management,
 * DPR-aware rendering, scene transitions, and UI screens.
 */
export class Game {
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
