import { GameStates } from '../game/GameState.js';

/**
 * Persisted audio and display preferences panel.
 */
export class Settings {
  constructor(game) {
    this.game = game;
  }

  mount(root) {
    const settings = this.game.saveManager.data.settings;

    const overlay = document.createElement('div');
    overlay.className = 'ui-overlay';

    const card = document.createElement('div');
    card.className = 'ui-card';

    const title = document.createElement('h2');
    title.className = 'ui-title';
    title.textContent = 'Settings';

    const list = document.createElement('div');
    list.className = 'settings-list';

    list.append(
      this._toggleRow('Sound Effects', settings.soundEnabled, (checked) => {
        this.game.saveManager.updateSettings({ soundEnabled: checked });
        this.game.audio.updateSettings(this.game.saveManager.data.settings);
      }),
      this._toggleRow('Screen Shake', settings.screenShake, (checked) => {
        this.game.saveManager.updateSettings({ screenShake: checked });
      }),
      this._toggleRow('Survey Grid Overlay', settings.showSurveyGrid, (checked) => {
        this.game.saveManager.updateSettings({ showSurveyGrid: checked });
      })
    );

    const row = document.createElement('div');
    row.className = 'ui-row';

    const backBtn = document.createElement('button');
    backBtn.type = 'button';
    backBtn.className = 'btn btn-primary';
    backBtn.textContent = 'Save & Return';
    backBtn.addEventListener('click', () => {
      this.game.state.set(GameStates.MENU);
    });

    row.appendChild(backBtn);
    card.append(title, list, row);
    overlay.appendChild(card);
    root.appendChild(overlay);
  }

  _toggleRow(labelText, initialValue, onChange) {
    const row = document.createElement('label');
    row.className = 'setting-row';

    const span = document.createElement('span');
    span.textContent = labelText;

    const checkbox = document.createElement('input');
    checkbox.type = 'checkbox';
    checkbox.checked = Boolean(initialValue);
    checkbox.addEventListener('change', () => onChange(checkbox.checked));

    row.append(span, checkbox);
    return row;
  }
}
