import { GameStates } from '../game/GameState.js';

/**
 * In-game heads-up display showing sector info, crystal count, timer,
 * and live Harpoon Theodolite angle/distance telemetry.
 */
export class HUD {
  constructor(game) {
    this.game = game;
    this.levelLabel = null;
    this.crystalLabel = null;
    this.timerLabel = null;
    this.telemetryLabel = null;
  }

  mount(root) {
    const bar = document.createElement('div');
    bar.className = 'hud-bar';

    const left = document.createElement('div');
    left.className = 'hud-group';

    this.levelLabel = document.createElement('span');
    this.levelLabel.className = 'hud-badge';

    this.crystalLabel = document.createElement('span');
    this.crystalLabel.className = 'hud-crystals';

    this.timerLabel = document.createElement('span');
    this.timerLabel.className = 'hud-timer';

    this.telemetryLabel = document.createElement('span');
    this.telemetryLabel.className = 'hud-telemetry';

    left.append(this.levelLabel, this.crystalLabel, this.timerLabel, this.telemetryLabel);

    const right = document.createElement('div');
    right.className = 'hud-group';

    const restartBtn = document.createElement('button');
    restartBtn.type = 'button';
    restartBtn.className = 'btn';
    restartBtn.textContent = 'Restart (R)';
    restartBtn.addEventListener('click', () => this.game.restartLevel());

    const pauseBtn = document.createElement('button');
    pauseBtn.type = 'button';
    pauseBtn.className = 'btn';
    pauseBtn.textContent = 'Pause (Esc)';
    pauseBtn.addEventListener('click', () => this.game.togglePause());

    right.append(restartBtn, pauseBtn);
    bar.append(left, right);
    root.appendChild(bar);
    this.refresh();
  }

  refresh() {
    if (!this.levelLabel || !this.game.state.is(GameStates.PLAYING)) {
      return;
    }
    const level = this.game.levelManager.currentLevel;
    const totalCrystals = level?.crystals.length ?? 0;
    const theodolite = this.game.theodolite;
    const deg = Math.round(theodolite.angleDegrees);
    const dist = Math.round(theodolite.targetDistance);
    const lockTag = theodolite.lockedAnchor ? ' [LOCK]' : '';

    this.levelLabel.textContent = `S${level?.number ?? 1}: ${level?.name ?? ''}`;
    this.crystalLabel.textContent = `Crystals: ${this.game.collectedCrystals}/${totalCrystals}`;
    this.timerLabel.textContent = `Time: ${this.game.elapsedTime.toFixed(1)}s`;
    this.telemetryLabel.textContent = `Angle: ${deg}° | Dist: ${dist}m${lockTag}`;
    this.telemetryLabel.classList.toggle('is-locked', Boolean(theodolite.lockedAnchor));
  }
}
