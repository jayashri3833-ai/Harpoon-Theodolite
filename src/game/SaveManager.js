const STORAGE_KEY = 'harpoon_theodolite_save_v1';

const DEFAULT_SAVE = {
  unlockedLevel: 1,
  completedLevels: [],
  bestCrystals: {},
  settings: {
    soundEnabled: true,
    masterVolume: 0.7,
    screenShake: true,
    showSurveyGrid: true,
  },
};

/**
 * Persists campaign progress and user settings in localStorage.
 */
export class SaveManager {
  constructor() {
    this.data = this.load();
  }

  load() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) {
        return structuredClone(DEFAULT_SAVE);
      }
      const parsed = JSON.parse(raw);
      return {
        ...structuredClone(DEFAULT_SAVE),
        ...parsed,
        settings: {
          ...DEFAULT_SAVE.settings,
          ...(parsed.settings || {}),
        },
      };
    } catch {
      return structuredClone(DEFAULT_SAVE);
    }
  }

  save() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(this.data));
    } catch {
      // Ignore storage quota or private-mode failures.
    }
  }

  unlockLevel(levelNumber) {
    if (levelNumber > this.data.unlockedLevel) {
      this.data.unlockedLevel = levelNumber;
      this.save();
    }
  }

  markLevelComplete(levelNumber, crystalCount) {
    if (!this.data.completedLevels.includes(levelNumber)) {
      this.data.completedLevels.push(levelNumber);
    }
    const prevBest = this.data.bestCrystals[levelNumber] ?? 0;
    if (crystalCount > prevBest) {
      this.data.bestCrystals[levelNumber] = crystalCount;
    }
    this.unlockLevel(levelNumber + 1);
    this.save();
  }

  updateSettings(partial) {
    this.data.settings = { ...this.data.settings, ...partial };
    this.save();
  }
}
