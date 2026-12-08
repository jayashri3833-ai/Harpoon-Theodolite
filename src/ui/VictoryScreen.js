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

    const overlay = document.createElement('div');
    overlay.className = 'ui-overlay';

    const card = document.createElement('div');
    card.className = 'ui-card';

    const title = document.createElement('h2');
    title.className = 'ui-title';
    title.textContent = 'Beacon Triangulated';

    const subtitle = document.createElement('p');
    subtitle.className = 'ui-subtitle';
    subtitle.textContent = `${level?.name ?? 'Sector'} cleared in ${this.game.elapsedTime.toFixed(1)}s — Crystals: ${this.game.collectedCrystals}/${total}`;

    const actions = document.createElement('div');
    actions.className = 'ui-actions';

    if (this.game.levelManager.hasNextLevel()) {
      actions.appendChild(
        this._btn('Next Sector', 'btn btn-primary', () => {
          this.game.nextLevel();
        })
      );
    }

    actions.append(
      this._btn('Replay Sector', 'btn', () => {
        this.game.restartLevel();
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
    btn.addEventListener('click', onClick);
    return btn;
  }
}
