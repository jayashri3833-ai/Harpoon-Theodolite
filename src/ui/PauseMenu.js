import { GameStates } from '../game/GameState.js';

/**
 * Pause modal allowing resume, restart, or returning to main menu.
 */
export class PauseMenu {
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
