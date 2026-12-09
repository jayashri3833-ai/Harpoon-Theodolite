import { GameStates } from '../game/GameState.js';
import { WinchStates } from '../entities/Winch.js';
import { AnchorTypes } from '../entities/Anchor.js';
import { ViaductModes } from '../entities/LaserViaduct.js';

/**
 * Polished non-intrusive gameplay HUD displaying level, objective, progress,
 * star rating, timer, theodolite angle, winch tension, fog visibility,
 * anchor connections, controls, contextual hints, and hazard/system warnings.
 */
export class HUD {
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
