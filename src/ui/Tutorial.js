import { GameStates } from '../game/GameState.js';

/**
 * How to Play / Field Manual screen explaining controls and mechanics.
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
    title.textContent = 'How to Play';

    const subtitle = document.createElement('p');
    subtitle.className = 'ui-subtitle';
    subtitle.textContent = 'Surveyor Field Manual & Controls';

    const list = document.createElement('ul');
    list.className = 'tutorial-list';

    const entries = [
      ['Move:', 'A / D or Left / Right Arrow'],
      ['Jump:', 'Space, W, or Up Arrow when grounded'],
      ['Aim Theodolite:', 'Move mouse or press Q / E ([ / ]) to rotate scope'],
      ['Fire Harpoon Winch:', 'Hold Left Mouse Button or F to latch and swing'],
      ['Pair Laser Bridges:', 'Right Click or G/B on two Crystal/paired Anchors'],
      ['Reflective Crystals:', 'Click / F to activate beam; Right Click / G to rotate 15°'],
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
    backBtn.textContent = this.game.returnToPlayingFromHelp ? 'Resume Survey' : 'Back to Menu';
    backBtn.addEventListener('pointerenter', () => this.game.playMenuHover());
    backBtn.addEventListener('click', () => {
      this.game.playMenuClick();
      this.game.closeHelp();
    });

    row.appendChild(backBtn);
    card.append(title, subtitle, list, row);
    overlay.appendChild(card);
    root.appendChild(overlay);
  }
}
