import { GameStates } from '../game/GameState.js';

/**
 * Quick-reference field manual explaining controls and mechanics.
 */
export class Tutorial {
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
    title.textContent = 'Field Manual';

    const list = document.createElement('ul');
    list.className = 'tutorial-list';

    const entries = [
      ['Move:', 'A / D or Left / Right Arrow'],
      ['Jump:', 'Space, W, or Up Arrow when grounded'],
      ['Aim Theodolite:', 'Move mouse pointer toward a golden Anchor'],
      ['Fire Harpoon Winch:', 'Hold Left Mouse Button to latch and swing'],
      ['Reel Cable:', 'W / S (or Up / Down) while tethered'],
      ['Quick Restart / Pause:', 'R to restart sector, Esc to pause'],
    ];

    for (const [key, desc] of entries) {
      const li = document.createElement('li');
      const strong = document.createElement('strong');
      strong.textContent = `${key} `;
      li.append(strong, document.createTextNode(desc));
      list.appendChild(li);
    }

    const row = document.createElement('div');
    row.className = 'ui-row';

    const backBtn = document.createElement('button');
    backBtn.type = 'button';
    backBtn.className = 'btn btn-primary';
    backBtn.textContent = 'Back to Menu';
    backBtn.addEventListener('click', () => {
      this.game.state.set(GameStates.MENU);
    });

    row.appendChild(backBtn);
    card.append(title, list, row);
    overlay.appendChild(card);
    root.appendChild(overlay);
  }
}
