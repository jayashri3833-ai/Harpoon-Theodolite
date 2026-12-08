import { GameStates } from '../game/GameState.js';
import { createLevelThumbnail } from './LevelThumbnail.js';

/**
 * Six-level sector selection screen displaying thumbnails, difficulty,
 * descriptions, unlock status, and earned stars.
 */
export class LevelSelect {
  constructor(game) {
    this.game = game;
  }

  mount(root) {
    const overlay = document.createElement('div');
    overlay.className = 'ui-overlay';

    const card = document.createElement('div');
    card.className = 'ui-card ui-card-wide';

    const eyebrow = document.createElement('p');
    eyebrow.className = 'ui-eyebrow';
    eyebrow.textContent = 'Skybound Atlas';

    const title = document.createElement('h2');
    title.className = 'ui-title';
    title.textContent = 'Level Selection';

    const subtitle = document.createElement('p');
    subtitle.className = 'ui-subtitle';
    subtitle.textContent = 'Select an unlocked sector or replay completed expeditions.';

    const grid = document.createElement('div');
    grid.className = 'level-grid';

    const save = this.game.saveManager;

    for (const meta of this.game.levelManager.getAllMetadata()) {
      const unlocked = save.isLevelUnlocked(meta.number);
      const completed = save.isLevelCompleted(meta.number);
      const stars = save.getEarnedStars(meta.number);
      const tile = this._createLevelCard(meta, { unlocked, completed, stars });
      grid.appendChild(tile);
    }

    const row = document.createElement('div');
    row.className = 'ui-row';

    const backBtn = document.createElement('button');
    backBtn.type = 'button';
    backBtn.className = 'btn';
    backBtn.textContent = 'Back to Menu';
    backBtn.addEventListener('pointerenter', () => this.game.playMenuHover());
    backBtn.addEventListener('click', () => {
      this.game.playMenuClick();
      this.game.state.set(GameStates.MENU);
    });

    row.appendChild(backBtn);
    card.append(eyebrow, title, subtitle, grid, row);
    overlay.appendChild(card);
    root.appendChild(overlay);
  }

  _createLevelCard(meta, { unlocked, completed, stars }) {
    const cardBtn = document.createElement('button');
    cardBtn.type = 'button';
    cardBtn.className = `btn level-card${unlocked ? '' : ' is-locked'}`;
    cardBtn.disabled = !unlocked;

    const thumbWrap = document.createElement('div');
    thumbWrap.className = 'level-thumb-wrap';
    thumbWrap.appendChild(createLevelThumbnail(meta, !unlocked));

    const statusBadge = document.createElement('span');
    statusBadge.className = `level-status ${
      !unlocked ? 'status-locked' : completed ? 'status-complete' : 'status-open'
    }`;
    statusBadge.textContent = !unlocked
      ? 'Locked'
      : completed
        ? 'Completed'
        : 'Unlocked';
    thumbWrap.appendChild(statusBadge);

    if (!unlocked) {
      const lockPill = document.createElement('span');
      lockPill.className = 'level-lock-overlay';
      lockPill.textContent = `Clear Level ${meta.number - 1}`;
      thumbWrap.appendChild(lockPill);
    }

    const header = document.createElement('div');
    header.className = 'level-card-header';

    const numEl = document.createElement('span');
    numEl.className = 'level-number';
    numEl.textContent = `Level ${meta.number}`;

    const diffEl = document.createElement('span');
    diffEl.className = 'level-difficulty';
    diffEl.textContent = meta.difficulty;

    header.append(numEl, diffEl);

    const nameEl = document.createElement('strong');
    nameEl.className = 'level-name';
    nameEl.textContent = meta.name;

    const descEl = document.createElement('p');
    descEl.className = 'level-desc';
    descEl.textContent = meta.description;

    const footer = document.createElement('div');
    footer.className = 'level-card-footer';

    const starsEl = document.createElement('span');
    starsEl.className = 'level-stars';
    starsEl.setAttribute('aria-label', `${stars} of 3 stars`);
    starsEl.textContent = `${'★'.repeat(stars)}${'☆'.repeat(3 - stars)}`;

    const actionEl = document.createElement('span');
    actionEl.className = 'level-action';
    actionEl.textContent = !unlocked
      ? 'Unavailable'
      : completed
        ? 'Replay →'
        : 'Deploy →';

    footer.append(starsEl, actionEl);
    cardBtn.append(thumbWrap, header, nameEl, descEl, footer);

    if (unlocked) {
      cardBtn.addEventListener('pointerenter', () => this.game.playMenuHover());
      cardBtn.addEventListener('click', () => {
        this.game.playMenuClick();
        this.game.startLevel(meta.number);
      });
    }

    return cardBtn;
  }
}
