import { GameStates } from '../game/GameState.js';

const SVG_NS = 'http://www.w3.org/2000/svg';

/**
 * Animated main menu with steampunk title crest and campaign navigation buttons.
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

    const hero = document.createElement('div');
    hero.className = 'menu-hero';

    const crest = document.createElement('div');
    crest.className = 'title-crest';
    crest.append(this._gearIcon('crest-gear'), this._gearIcon('crest-gear reverse'));

    const eyebrow = document.createElement('p');
    eyebrow.className = 'ui-eyebrow';
    eyebrow.textContent = '2D Physics Puzzle';

    const title = document.createElement('h1');
    title.className = 'ui-title-animated';
    title.textContent = 'Harpoon Theodolite';

    const subtitle = document.createElement('p');
    subtitle.className = 'ui-subtitle';
    subtitle.textContent = 'A Skybound Physics Adventure';

    hero.append(crest, eyebrow, title, subtitle);

    const unlocked = Math.max(
      1,
      Math.min(
        this.game.saveManager.data.unlockedLevel ?? 1,
        this.game.levelManager.levels.length
      )
    );

    const save = this.game.saveManager;
    if (save.data.completedLevels.length > 0) {
      const progressNote = document.createElement('p');
      progressNote.className = 'menu-progress-note';
      const statusBadge = save.isFinalCompleted() ? 'Campaign Complete ★' : `${save.data.completedLevels.length}/6 Cleared`;
      progressNote.textContent = `${statusBadge} • Stars: ${save.getTotalStars()}/18 • Score: ${save.getTotalScore()}`;
      hero.appendChild(progressNote);
    }

    const actions = document.createElement('div');
    actions.className = 'ui-actions';

    actions.append(
      this._button(
        'Play Game',
        'btn btn-primary',
        () => this.game.continueCampaign(),
        unlocked > 1 ? `Continue Sector ${unlocked}` : 'Sector 1'
      ),
      this._button('Level Selection', 'btn', () => {
        this.game.state.set(GameStates.LEVEL_SELECT);
      }),
      this._button('How to Play', 'btn', () => {
        this.game.state.set(GameStates.TUTORIAL);
      }),
      this._button('Settings', 'btn', () => {
        this.game.state.set(GameStates.SETTINGS);
      }),
      this._button('Credits', 'btn', () => {
        this.game.state.set(GameStates.CREDITS);
      })
    );

    card.append(hero, actions);
    overlay.appendChild(card);
    root.appendChild(overlay);
  }

  _button(label, className, onClick, metaText = '') {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = className;
    btn.appendChild(document.createTextNode(label));

    if (metaText) {
      const meta = document.createElement('span');
      meta.className = 'btn-meta';
      meta.textContent = `(${metaText})`;
      btn.appendChild(meta);
    }

    btn.addEventListener('pointerenter', () => {
      this.game.playMenuHover();
    });
    btn.addEventListener('click', () => {
      this.game.playMenuClick();
      onClick();
    });
    return btn;
  }

  _gearIcon(className) {
    const svg = document.createElementNS(SVG_NS, 'svg');
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('class', className);
    svg.setAttribute('aria-hidden', 'true');

    const path = document.createElementNS(SVG_NS, 'path');
    path.setAttribute('fill', 'currentColor');
    path.setAttribute(
      'd',
      'M10.4 2h3.2l.6 2.3a7.9 7.9 0 0 1 1.9.8l2-1.2 2.3 2.3-1.2 2c.3.6.6 1.2.8 1.9l2.3.6v3.2l-2.3.6a7.9 7.9 0 0 1-.8 1.9l1.2 2-2.3 2.3-2-1.2c-.6.3-1.2.6-1.9.8l-.6 2.3h-3.2l-.6-2.3a7.9 7.9 0 0 1-1.9-.8l-2 1.2-2.3-2.3 1.2-2a7.9 7.9 0 0 1-.8-1.9L2 13.6v-3.2l2.3-.6c.2-.7.5-1.3.8-1.9l-1.2-2L6.2 3.6l2 1.2c.6-.3 1.2-.6 1.9-.8L10.4 2Zm1.6 6.2a3.8 3.8 0 1 0 0 7.6 3.8 3.8 0 0 0 0-7.6Z'
    );
    svg.appendChild(path);
    return svg;
  }
}
