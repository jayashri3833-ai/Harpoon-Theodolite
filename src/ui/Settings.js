import { GameStates } from '../game/GameState.js';

/**
 * Sound, display, and save-data management settings panel.
 */
export class Settings {
  constructor(game) {
    this.game = game;
    this.confirmingReset = false;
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
    subtitle.textContent = 'Sound, Display & Progression Data';

    const list = document.createElement('div');
    list.className = 'settings-list';

    list.append(
      this._sectionHeading('Sound'),
      this._toggleRow('Mute All Audio', !settings.soundEnabled, (muted) => {
        this.game.saveManager.updateSettings({ soundEnabled: !muted });
        this.game.audio.updateSettings(this.game.saveManager.data.settings);
        if (!muted) {
          this.game.audio.unlockAndStartMusic();
          this.game.playMenuClick();
        }
      }),
      this._sliderRow('Master Volume', settings.masterVolume ?? 0.7, (value) => {
        this.game.saveManager.updateSettings({ masterVolume: value });
        this.game.audio.updateSettings(this.game.saveManager.data.settings);
      }),
      this._sliderRow('Music Volume', settings.musicVolume ?? 0.55, (value) => {
        this.game.saveManager.updateSettings({ musicVolume: value });
        this.game.audio.updateSettings(this.game.saveManager.data.settings);
      }),
      this._sliderRow('Sound Effects Volume', settings.sfxVolume ?? 0.75, (value) => {
        this.game.saveManager.updateSettings({ sfxVolume: value });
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
      }),
      this._fullscreenRow(),
      this._sectionHeading('Save Data'),
      this._buildResetSection(root)
    );

    const row = document.createElement('div');
    row.className = 'ui-row';

    const backBtn = document.createElement('button');
    backBtn.type = 'button';
    backBtn.className = 'btn btn-primary';
    backBtn.textContent = 'Save & Return';
    backBtn.addEventListener('pointerenter', () => this.game.playMenuHover());
    backBtn.addEventListener('click', () => {
      this.confirmingReset = false;
      this.game.playMenuClick();
      this.game.state.set(GameStates.MENU);
    });

    row.appendChild(backBtn);
    card.append(title, subtitle, list, row);
    overlay.appendChild(card);
    root.appendChild(overlay);
  }

  _buildResetSection(root) {
    const box = document.createElement('div');
    box.className = 'reset-box';

    if (!this.confirmingReset) {
      const info = document.createElement('span');
      const save = this.game.saveManager;
      info.textContent = `Score: ${save.getTotalScore()} • Stars: ${save.getTotalStars()}/18`;

      const resetBtn = document.createElement('button');
      resetBtn.type = 'button';
      resetBtn.className = 'btn btn-danger';
      resetBtn.textContent = 'Reset Progress';
      resetBtn.addEventListener('click', () => {
        this.game.playMenuClick();
        this.confirmingReset = true;
        this.game.syncUI();
      });

      box.append(info, resetBtn);
      return box;
    }

    const prompt = document.createElement('span');
    prompt.className = 'reset-confirm-text';
    prompt.textContent = 'Erase all unlocked levels, times, stars & score?';

    const actions = document.createElement('div');
    actions.className = 'reset-confirm-actions';

    const confirmBtn = document.createElement('button');
    confirmBtn.type = 'button';
    confirmBtn.className = 'btn btn-danger';
    confirmBtn.textContent = 'Confirm Reset';
    confirmBtn.addEventListener('click', () => {
      this.game.saveManager.resetProgress({ keepSettings: true });
      this.game.loadLevel(1);
      this.confirmingReset = false;
      this.game.playMenuClick();
      this.game.syncUI();
    });

    const cancelBtn = document.createElement('button');
    cancelBtn.type = 'button';
    cancelBtn.className = 'btn';
    cancelBtn.textContent = 'Cancel';
    cancelBtn.addEventListener('click', () => {
      this.confirmingReset = false;
      this.game.playMenuClick();
      this.game.syncUI();
    });

    actions.append(confirmBtn, cancelBtn);
    box.append(prompt, actions);
    return box;
  }

  _fullscreenRow() {
    const row = document.createElement('div');
    row.className = 'setting-row';

    const span = document.createElement('span');
    span.textContent = 'Fullscreen Display';

    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'btn hud-btn';

    if (!this.game.isFullscreenSupported()) {
      btn.textContent = 'Not Supported';
      btn.disabled = true;
    } else {
      btn.textContent = this.game.isFullscreen() ? 'Exit Fullscreen' : 'Enter Fullscreen';
      btn.addEventListener('click', async () => {
        this.game.playMenuClick();
        await this.game.toggleFullscreen();
        btn.textContent = this.game.isFullscreen() ? 'Exit Fullscreen' : 'Enter Fullscreen';
      });
    }

    row.append(span, btn);
    return row;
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
