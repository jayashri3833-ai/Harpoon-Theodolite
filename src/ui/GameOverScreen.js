import { GameStates } from '../game/GameState.js';

/**
 * Displayed when the player hits a hazard, laser viaduct, or falls out of bounds.
 */
export class GameOverScreen {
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
    subtitle.textContent = 'Re-anchor and try the traverse again.';

    const actions = document.createElement('div');
    actions.className = 'ui-actions';

    actions.append(
      this._btn('Retry Sector', 'btn btn-primary', () => {
        this.game.restartLevel();
      }),
      this._btn('Select Sector', 'btn', () => {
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
    btn.addEventListener('click', onClick);
    return btn;
  }
}
