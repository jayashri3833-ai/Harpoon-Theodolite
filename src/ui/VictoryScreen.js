import { GameStates } from '../game/GameState.js';

/**
 * Displayed upon reaching the sector triangulation goal beacon.
 */
export class VictoryScreen {
  constructor(game) {
    this.game = game;
  }

  mount(root) {
    const level = this.game.levelManager.currentLevel;
    const total = level?.crystals.length ?? 0;
    const stars = this.game.lastEarnedStars || 1;

    const overlay = document.createElement('div');
    overlay.className = 'ui-overlay';

    const card = document.createElement('div');
    card.className = 'ui-card';

    const eyebrow = document.createElement('p');
    eyebrow.className = 'ui-eyebrow';
    eyebrow.textContent = `Level ${level?.number ?? 1} Complete`;

    const title = document.createElement('h2');
    title.className = 'ui-title';
    title.textContent = level?.isFinale
      ? 'Sky-Whale Network Restored!'
      : 'Beacon Triangulated';

    const starBar = document.createElement('p');
    starBar.className = 'victory-stars';
    starBar.textContent = `${'★'.repeat(stars)}${'☆'.repeat(3 - stars)}`;

    const subtitle = document.createElement('p');
    subtitle.className = 'ui-subtitle';
    const targetText = level?.timeTarget ? ` (Target: ${level.timeTarget}s)` : '';
    subtitle.textContent = `${level?.name ?? 'Sector'} cleared in ${this.game.elapsedTime.toFixed(1)}s${targetText} — Crystals: ${this.game.collectedCrystals}/${total}`;

    const condNote = document.createElement('p');
    condNote.className = 'ui-eyebrow';
    condNote.textContent = level?.starConditions?.threeStar?.label
      ? `3★ Target: ${level.starConditions.threeStar.label}`
      : '';

    const actions = document.createElement('div');
    actions.className = 'ui-actions';

    if (this.game.levelManager.hasNextLevel()) {
      actions.appendChild(
        this._btn(`Next Sector (Level ${(level?.number ?? 1) + 1})`, 'btn btn-primary', () => {
          this.game.nextLevel();
        })
      );
    }

    actions.append(
      this._btn('Replay Sector', 'btn', () => {
        this.game.restartLevel();
      }),
      this._btn('Level Selection', 'btn', () => {
        this.game.state.set(GameStates.LEVEL_SELECT);
      }),
      this._btn('Main Menu', 'btn', () => {
        this.game.state.set(GameStates.MENU);
      })
    );

    card.append(eyebrow, title, starBar, subtitle, condNote, actions);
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
