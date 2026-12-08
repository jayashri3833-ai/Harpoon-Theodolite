import { GameStates } from '../game/GameState.js';

/**
 * Sound and display settings panel persisted via SaveManager.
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

    const subtitle = document.createElement('p');
    subtitle.className = 'ui-subtitle';
    subtitle.textContent = 'Sound & Display Calibration';

    const list = document.createElement('div');
    list.className = 'settings-list';

    list.append(
      this._sectionHeading('Sound'),
      this._toggleRow('Sound Effects', settings.soundEnabled, (checked) => {
        this.game.saveManager.updateSettings({ soundEnabled: checked });
        this.game.audio.updateSettings(this.game.saveManager.data.settings);
        if (checked) {
          this.game.playMenuClick();
        }
      }),
      this._sliderRow('Master Volume', settings.masterVolume ?? 0.7, (value) => {
        this.game.saveManager.updateSettings({ masterVolume: value });
        this.game.audio.updateSettings(this.game.saveManager.data.settings);
      }),
      this._sectionHeading('Display'),
      this._toggleRow('Screen Shake', settings.screenShake, (checked) => {
        this.game.saveManager.updateSettings({ screenShake: checked });
        this.game.playMenuClick();
      }),
      this._toggleRow('Survey Grid Overlay', settings.showSurveyGrid, (checked) => {
        this.game.saveManager.updateSettings({ showSurveyGrid: checked });
        this.game.playMenuClick();
      })
    );

    const row = document.createElement('div');
    row.className = 'ui-row';

    const backBtn = document.createElement('button');
    backBtn.type = 'button';
    backBtn.className = 'btn btn-primary';
    backBtn.textContent = 'Save & Return';
    backBtn.addEventListener('pointerenter', () => this.game.playMenuHover());
    backBtn.addEventListener('click', () => {
      this.game.playMenuClick();
      this.game.state.set(GameStates.MENU);
    });

    row.appendChild(backBtn);
    card.append(title, subtitle, list, row);
    overlay.appendChild(card);
    root.appendChild(overlay);
  }

  _sectionHeading(text) {
    const heading = document.createElement('div');
    heading.className = 'setting-section';
    heading.textContent = text;
    return heading;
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

  _sliderRow(labelText, initialValue, onChange) {
    const row = document.createElement('label');
    row.className = 'setting-row';

    const span = document.createElement('span');
    const pct = Math.round(initialValue * 100);
    span.textContent = `${labelText} (${pct}%)`;

    const slider = document.createElement('input');
    slider.type = 'range';
    slider.className = 'setting-slider';
    slider.min = '0';
    slider.max = '1';
    slider.step = '0.05';
    slider.value = String(initialValue);
    slider.addEventListener('input', () => {
      const val = Number(slider.value);
      span.textContent = `${labelText} (${Math.round(val * 100)}%)`;
      onChange(val);
    });

    row.append(span, slider);
    return row;
  }
}
