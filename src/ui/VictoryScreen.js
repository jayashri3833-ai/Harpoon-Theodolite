import { GameStates } from '../game/GameState.js';

/**
 * Displays final score breakdown, time taken, tether failures, accuracy bonus,
 * star rating, and next-level / replay actions upon level completion.
 */
export class VictoryScreen {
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
