import { GameStates } from '../game/GameState.js';

/**
 * Credits screen detailing project architecture, visual direction, and audio.
 */
export class Credits {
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
    eyebrow.textContent = 'Expedition Ledger';

    const title = document.createElement('h2');
    title.className = 'ui-title';
    title.textContent = 'Credits';

    const subtitle = document.createElement('p');
    subtitle.className = 'ui-subtitle';
    subtitle.textContent = 'Harpoon Theodolite — A Skybound Physics Adventure';

    const list = document.createElement('div');
    list.className = 'credits-list';

    const rows = [
      ['Game Design & Physics', 'Skybound Surveying Core & Winch Mechanics'],
      ['Visual Direction', 'Fantasy Steampunk — Brass, Sky-Whales & Crystals'],
      ['Audio Synthesis', 'Procedural Web Audio Engine'],
      ['Engine Stack', 'HTML5 Canvas & Zero-Dependency ES Modules'],
    ];

    for (const [role, detail] of rows) {
      const row = document.createElement('div');
      row.className = 'credit-row';

      const roleEl = document.createElement('span');
      roleEl.className = 'credit-role';
      roleEl.textContent = role;

      const detailEl = document.createElement('span');
      detailEl.className = 'credit-detail';
      detailEl.textContent = detail;

      row.append(roleEl, detailEl);
      list.appendChild(row);
    }

    const row = document.createElement('div');
    row.className = 'ui-row';

    const backBtn = document.createElement('button');
    backBtn.type = 'button';
    backBtn.className = 'btn btn-primary';
    backBtn.textContent = 'Back to Menu';
    backBtn.addEventListener('pointerenter', () => this.game.playMenuHover());
    backBtn.addEventListener('click', () => {
      this.game.playMenuClick();
      this.game.state.set(GameStates.MENU);
    });

    row.appendChild(backBtn);
    card.append(eyebrow, title, subtitle, list, row);
    overlay.appendChild(card);
    root.appendChild(overlay);
  }
}
