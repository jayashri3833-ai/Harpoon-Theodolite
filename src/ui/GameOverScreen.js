import { GameStates } from '../game/GameState.js';

/**
 * Displayed when the player hits a hazard, laser viaduct, or falls into a chasm.
 * Offers both checkpoint recovery and full sector restart.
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
    subtitle.textContent =
      this.game.failureReason || 'Re-anchor and try the traverse again.';

    const actions = document.createElement('div');
    actions.className = 'ui-actions';

    if (this.game.lastCheckpoint) {
      actions.appendChild(
        this._btn('Return to Checkpoint', 'btn btn-primary', () => {
          this.game.respawnAtCheckpoint();
        })
      );
    }

    actions.append(
      this._btn(
        'Retry Sector',
        this.game.lastCheckpoint ? 'btn' : 'btn btn-primary',
        () => {
          this.game.restartLevel();
        }
      ),
      this._btn('Level Selection', 'btn', () => {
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
    btn.addEventListener('pointerenter', () => this.game.playMenuHover());
    btn.addEventListener('click', () => {
      this.game.playMenuClick();
      onClick();
    });
    return btn;
  }
}
