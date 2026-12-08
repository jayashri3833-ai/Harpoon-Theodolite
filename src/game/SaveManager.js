const STORAGE_KEY = 'harpoon_theodolite_save_v1';
const TOTAL_LEVELS = 6;

const DEFAULT_SAVE = {
  unlockedLevel: 1,
  completedLevels: [],
  bestCrystals: {},
  bestStars: {},
  settings: {
    soundEnabled: true,
    masterVolume: 0.7,
    screenShake: true,
    showSurveyGrid: true,
  },
};

/**
 * Persists campaign progress, earned stars, and user settings in localStorage.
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

  computeStars(crystalCount, totalCrystals = 3) {
    if (totalCrystals > 0 && crystalCount >= totalCrystals) {
      return 3;
    }
    if (crystalCount >= 1) {
      return 2;
    }
    return 1;
  }

  unlockLevel(levelNumber) {
    const capped = Math.min(TOTAL_LEVELS, Math.max(1, levelNumber));
    if (capped > this.data.unlockedLevel) {
      this.data.unlockedLevel = capped;
      this.save();
    }
  }

  markLevelComplete(levelNumber, crystalCount, totalCrystals = 3) {
    if (!this.data.completedLevels.includes(levelNumber)) {
      this.data.completedLevels.push(levelNumber);
    }
    const prevBest = this.data.bestCrystals[levelNumber] ?? 0;
    if (crystalCount > prevBest) {
      this.data.bestCrystals[levelNumber] = crystalCount;
    }
    const stars = this.computeStars(crystalCount, totalCrystals);
    const prevStars = this.data.bestStars[levelNumber] ?? 0;
    if (stars > prevStars) {
      this.data.bestStars[levelNumber] = stars;
    }
    this.unlockLevel(levelNumber + 1);
    this.save();
    return stars;
  }

  isLevelUnlocked(levelNumber) {
    return levelNumber <= (this.data.unlockedLevel ?? 1);
  }

  isLevelCompleted(levelNumber) {
    return this.data.completedLevels.includes(levelNumber);
  }

  getEarnedStars(levelNumber) {
    return this.data.bestStars[levelNumber] ?? 0;
  }

  updateSettings(partial) {
    this.data.settings = { ...this.data.settings, ...partial };
    this.save();
  }
}
