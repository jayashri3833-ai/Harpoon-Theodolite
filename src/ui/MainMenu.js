import { GameStates } from '../game/GameState.js';

/**
 * Primary landing screen presenting the steampunk skybound identity and menu actions.
 */
export class MainMenu {
  constructor(game) {
    this.game = game;
  }

  mount(root) {
    const overlay = document.createElement('div');
    overlay.className = 'ui-overlay';

    const card = document.createElement('div');
    card.className = 'ui-card';

    const eyebrow = document.createElement('p');
    eyebrow.className = 'ui-eyebrow';
    eyebrow.textContent = '2D Physics Puzzle';

    const title = document.createElement('h1');
    title.className = 'ui-title';
    title.textContent = 'Harpoon Theodolite';

    const subtitle = document.createElement('p');
    subtitle.className = 'ui-subtitle';
    subtitle.textContent = 'A Skybound Physics Adventure';

    const actions = document.createElement('div');
    actions.className = 'ui-actions';

    actions.appendChild(
      this._button('Start Survey (Level 1)', 'btn btn-primary', () => {
        this.game.startLevel(1);
      })
    );
    actions.appendChild(
      this._button('Select Sector', 'btn', () => {
        this.game.state.set(GameStates.LEVEL_SELECT);
      })
    );
    actions.appendChild(
      this._button('Field Manual / Controls', 'btn', () => {
        this.game.state.set(GameStates.TUTORIAL);
      })
    );
    actions.appendChild(
      this._button('Settings', 'btn', () => {
        this.game.state.set(GameStates.SETTINGS);
      })
    );

    card.append(eyebrow, title, subtitle, actions);
    overlay.appendChild(card);
    root.appendChild(overlay);
  }

  _button(label, className, onClick) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = className;
    btn.textContent = label;
    btn.addEventListener('click', onClick);
    return btn;
  }
}
