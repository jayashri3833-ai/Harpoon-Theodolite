import { GameStates } from '../game/GameState.js';
import { WinchStates } from '../entities/Winch.js';

/**
 * In-game heads-up display showing sector info, crystal count, timer,
 * Harpoon Theodolite telemetry, and live cable tension meter.
 */
export class HUD {
  constructor(game) {
    this.game = game;
    this.levelLabel = null;
    this.crystalLabel = null;
    this.timerLabel = null;
    this.telemetryLabel = null;
    this.tensionText = null;
    this.tensionFill = null;
    this.tensionStatus = null;
    this.tensionBox = null;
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

    center.append(tensionHeader, track);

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
    bar.append(left, center, right);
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
    const winch = this.game.winch;
    const deg = Math.round(theodolite.angleDegrees);
    const dist = Math.round(theodolite.targetDistance);
    const lockTag = theodolite.lockedAnchor ? ' [LOCK]' : '';

    this.levelLabel.textContent = `S${level?.number ?? 1}: ${level?.name ?? ''}`;
    this.crystalLabel.textContent = `Crystals: ${this.game.collectedCrystals}/${totalCrystals}`;
    this.timerLabel.textContent = `Time: ${this.game.elapsedTime.toFixed(1)}s`;
    this.telemetryLabel.textContent = `Angle: ${deg}° | Dist: ${dist}m${lockTag}`;
    this.telemetryLabel.classList.toggle('is-locked', Boolean(theodolite.lockedAnchor));

    const pct = Math.min(100, Math.round(winch.tensionRatio * 100));
    const curLen = Math.round(winch.currentLength);
    const restLen = Math.round(winch.restLength);

    this.tensionFill.style.width = `${pct}%`;
    this.tensionBox.classList.toggle('is-warning', winch.isWarning);
    this.tensionBox.classList.toggle('is-snapped', winch.state === WinchStates.SNAPPED);

    if (winch.state === WinchStates.ATTACHED) {
      this.tensionText.textContent = `TENSION ${pct}% (${curLen}/${restLen}m)`;
    } else {
      this.tensionText.textContent = `TENSION ${pct}%`;
    }

    if (winch.state === WinchStates.SNAPPED) {
      this.tensionStatus.textContent = 'CABLE SNAPPED!';
    } else if (winch.isWarning) {
      this.tensionStatus.textContent =
        winch.tension >= winch.maxTension ? 'OVERLOAD — SNAPPING!' : 'HIGH TENSION!';
    } else if (this.game.tetherFeedbackTimer > 0 && this.game.tetherFeedbackText) {
      this.tensionStatus.textContent = this.game.tetherFeedbackText;
    } else if (winch.state === WinchStates.LAUNCHING) {
      this.tensionStatus.textContent = 'LAUNCHING...';
    } else if (winch.state === WinchStates.ATTACHED) {
      this.tensionStatus.textContent = 'TETHERED';
    } else if (winch.state === WinchStates.RETRACTING) {
      this.tensionStatus.textContent = 'RETRACTING';
    } else {
      this.tensionStatus.textContent = 'WINCH READY';
    }
  }
}
