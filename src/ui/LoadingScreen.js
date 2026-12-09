import { GameStates } from '../game/GameState.js';

/**
 * Initial loading screen & recoverable runtime error display.
 */
export class LoadingScreen {
  constructor(game) {
    this.game = game;
    this.fillEl = null;
    this.statusEl = null;
  }

  mount(root) {
    const overlay = document.createElement('div');
    overlay.className = 'ui-overlay';

    const card = document.createElement('div');
    card.className = 'ui-card';

    const eyebrow = document.createElement('p');
    eyebrow.className = 'ui-eyebrow';
    eyebrow.textContent = 'Calibrating Instruments';

    const title = document.createElement('h1');
    title.className = 'ui-title-animated';
    title.textContent = 'Harpoon Theodolite';

    const subtitle = document.createElement('p');
    subtitle.className = 'ui-subtitle';
    subtitle.textContent = 'A Skybound Physics Adventure';

    if (this.game.lastError) {
      const errorBox = document.createElement('div');
      errorBox.className = 'error-banner';
      errorBox.textContent = `Recovery Notice: ${this.game.lastError}`;

      const actions = document.createElement('div');
      actions.className = 'ui-actions';

      const retryBtn = document.createElement('button');
      retryBtn.type = 'button';
      retryBtn.className = 'btn btn-primary';
      retryBtn.textContent = 'Retry Initialization';
      retryBtn.addEventListener('click', () => {
        this.game.recoverFromError();
      });

      const menuBtn = document.createElement('button');
      menuBtn.type = 'button';
      menuBtn.className = 'btn';
      menuBtn.textContent = 'Continue to Main Menu';
      menuBtn.addEventListener('click', () => {
        this.game.lastError = null;
        this.game.state.set(GameStates.MENU, { force: true });
      });

      actions.append(retryBtn, menuBtn);
      card.append(eyebrow, title, subtitle, errorBox, actions);
      overlay.appendChild(card);
      root.appendChild(overlay);
      this.fillEl = null;
      this.statusEl = null;
      return;
    }

    const track = document.createElement('div');
    track.className = 'loading-bar-track';

    const fill = document.createElement('div');
    fill.className = 'loading-bar-fill';
    track.appendChild(fill);

    const status = document.createElement('p');
    status.className = 'loading-status';

    this.fillEl = fill;
    this.statusEl = status;
    this.refresh();

    card.append(eyebrow, title, subtitle, track, status);
    overlay.appendChild(card);
    root.appendChild(overlay);
  }

  refresh() {
    if (!this.fillEl || !this.statusEl) {
      return;
    }
    const pct = Math.max(0, Math.min(100, Math.round((this.game.loadingProgress || 0) * 100)));
    this.fillEl.style.width = `${pct}%`;
    this.statusEl.textContent = `${this.game.loadingStatus || 'Loading Sky Charts...'} (${pct}%)`;
  }
}
