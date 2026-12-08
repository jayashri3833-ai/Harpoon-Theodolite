import { GameStates } from '../game/GameState.js';

/**
 * Campaign sector selection screen showing unlock status and best crystal counts.
 */
export class LevelSelect {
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
    title.textContent = 'Select Sector';

    const subtitle = document.createElement('p');
    subtitle.className = 'ui-subtitle';
    subtitle.textContent = 'Choose a triangulation route to deploy.';

    const grid = document.createElement('div');
    grid.className = 'level-grid';

    const unlocked = this.game.saveManager.data.unlockedLevel;
    const bestCrystals = this.game.saveManager.data.bestCrystals;

    for (const meta of this.game.levelManager.getAllMetadata()) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'btn level-tile';
      btn.disabled = meta.number > unlocked;

      const nameEl = document.createElement('strong');
      nameEl.textContent = `${meta.number}. ${meta.name}`;

      const infoEl = document.createElement('small');
      const best = bestCrystals[meta.number] ?? 0;
      infoEl.textContent =
        meta.number > unlocked ? 'Locked' : `Best Crystals: ${best}/3`;

      btn.append(nameEl, infoEl);
      btn.addEventListener('click', () => this.game.startLevel(meta.number));
      grid.appendChild(btn);
    }

    const row = document.createElement('div');
    row.className = 'ui-row';

    const backBtn = document.createElement('button');
    backBtn.type = 'button';
    backBtn.className = 'btn';
    backBtn.textContent = 'Back to Menu';
    backBtn.addEventListener('click', () => {
      this.game.state.set(GameStates.MENU);
    });

    row.appendChild(backBtn);
    card.append(title, subtitle, grid, row);
    overlay.appendChild(card);
    root.appendChild(overlay);
  }
}
