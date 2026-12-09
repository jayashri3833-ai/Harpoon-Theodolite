const STORAGE_KEY = 'harpoon_theodolite_save_v1';
const CURRENT_SCHEMA_VERSION = 2;
const TOTAL_LEVELS = 6;

const DEFAULT_SAVE = {
  version: CURRENT_SCHEMA_VERSION,
  unlockedLevel: 1,
  completedLevels: [],
  bestCrystals: {},
  bestStars: {},
  bestTimes: {},
  bestScores: {},
  totalScore: 0,
  finalCompleted: false,
  settings: {
    soundEnabled: true,
    masterVolume: 0.7,
    musicVolume: 0.55,
    sfxVolume: 0.75,
    screenShake: true,
    showSurveyGrid: true,
  },
};

function isPlainObject(value) {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

/**
 * Persists campaign progression, best times, stars, scores, final completion status,
 * and sound/display preferences in localStorage with corruption/migration safety.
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
      if (!isPlainObject(parsed)) {
        return structuredClone(DEFAULT_SAVE);
      }
      const sanitized = this._sanitizeSave(parsed);
      if ((parsed.version ?? 1) < CURRENT_SCHEMA_VERSION) {
        this.data = sanitized;
        this.save();
      }
      return sanitized;
    } catch {
      return structuredClone(DEFAULT_SAVE);
    }
  }

  _sanitizeSave(raw) {
    const clean = structuredClone(DEFAULT_SAVE);

    const rawCompleted = Array.isArray(raw.completedLevels) ? raw.completedLevels : [];
    const validCompleted = new Set();
    for (const num of rawCompleted) {
      const n = Number(num);
      if (Number.isInteger(n) && n >= 1 && n <= TOTAL_LEVELS) {
        validCompleted.add(n);
      }
    }
    clean.completedLevels = Array.from(validCompleted).sort((a, b) => a - b);

    const highestCompleted = clean.completedLevels.length
      ? clean.completedLevels[clean.completedLevels.length - 1]
      : 0;
    const rawUnlocked = Number(raw.unlockedLevel);
    const baseUnlocked = Number.isFinite(rawUnlocked) ? Math.floor(rawUnlocked) : 1;
    clean.unlockedLevel = Math.min(
      TOTAL_LEVELS,
      Math.max(1, baseUnlocked, Math.min(TOTAL_LEVELS, highestCompleted + 1))
    );

    if (isPlainObject(raw.bestCrystals)) {
      for (let i = 1; i <= TOTAL_LEVELS; i += 1) {
        const val = Number(raw.bestCrystals[i]);
        if (Number.isFinite(val) && val >= 0) {
          clean.bestCrystals[i] = Math.min(3, Math.floor(val));
        }
      }
    }

    if (isPlainObject(raw.bestStars)) {
      for (let i = 1; i <= TOTAL_LEVELS; i += 1) {
        const val = Number(raw.bestStars[i]);
        if (Number.isFinite(val) && val >= 0) {
          clean.bestStars[i] = Math.min(3, Math.floor(val));
        }
      }
    }

    if (isPlainObject(raw.bestTimes)) {
      for (let i = 1; i <= TOTAL_LEVELS; i += 1) {
        const val = Number(raw.bestTimes[i]);
        if (Number.isFinite(val) && val > 0 && val < 36000) {
          clean.bestTimes[i] = Number(val.toFixed(2));
        }
      }
    }

    if (isPlainObject(raw.bestScores)) {
      for (let i = 1; i <= TOTAL_LEVELS; i += 1) {
        const val = Number(raw.bestScores[i]);
        if (Number.isFinite(val) && val >= 0) {
          clean.bestScores[i] = Math.floor(val);
        }
      }
    } else {
      // Backfill reasonable scores for migrated v1 saves
      for (const lvlNum of clean.completedLevels) {
        const stars = clean.bestStars[lvlNum] ?? 1;
        const crystals = clean.bestCrystals[lvlNum] ?? 0;
        clean.bestScores[lvlNum] = stars * 1000 + crystals * 250;
      }
    }

    clean.totalScore = this._sumScores(clean.bestScores);
    clean.finalCompleted =
      Boolean(raw.finalCompleted) || clean.completedLevels.includes(TOTAL_LEVELS);

    if (isPlainObject(raw.settings)) {
      const s = raw.settings;
      if (typeof s.soundEnabled === 'boolean') {
        clean.settings.soundEnabled = s.soundEnabled;
      }
      const vol = Number(s.masterVolume);
      if (Number.isFinite(vol)) {
        clean.settings.masterVolume = Math.max(0, Math.min(1, vol));
      }
      const mVol = Number(s.musicVolume);
      if (Number.isFinite(mVol)) {
        clean.settings.musicVolume = Math.max(0, Math.min(1, mVol));
      }
      const sVol = Number(s.sfxVolume);
      if (Number.isFinite(sVol)) {
        clean.settings.sfxVolume = Math.max(0, Math.min(1, sVol));
      }
      if (typeof s.screenShake === 'boolean') {
        clean.settings.screenShake = s.screenShake;
      }
      if (typeof s.showSurveyGrid === 'boolean') {
        clean.settings.showSurveyGrid = s.showSurveyGrid;
      }
    }

    clean.version = CURRENT_SCHEMA_VERSION;
    return clean;
  }

  _sumScores(bestScores) {
    let sum = 0;
    for (let i = 1; i <= TOTAL_LEVELS; i += 1) {
      sum += bestScores[i] ?? 0;
    }
    return sum;
  }

  save() {
    try {
      this.data.version = CURRENT_SCHEMA_VERSION;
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

  evaluateStars(
    levelConfig,
    {
      elapsedTime = 0,
      crystalCount = 0,
      totalCrystals = 3,
      tetherLaunches = 0,
      cableSnaps = 0,
    } = {}
  ) {
    const cond = levelConfig?.starConditions;
    if (!cond) {
      return this.computeStars(crystalCount, totalCrystals);
    }

    const two = cond.twoStar || {};
    const three = cond.threeStar || {};
    const twoMaxTime = two.maxTime ?? levelConfig.timeTarget ?? Infinity;
    const threeMaxTime = three.maxTime ?? twoMaxTime;
    const maxTethers = three.maxTethers ?? Infinity;
    const maxSnaps = three.maxSnaps ?? 0;
    const minCrystals = three.minCrystals ?? 0;

    const metThree =
      elapsedTime <= threeMaxTime &&
      tetherLaunches <= maxTethers &&
      cableSnaps <= maxSnaps &&
      crystalCount >= minCrystals;

    if (metThree) {
      return 3;
    }
    if (elapsedTime <= twoMaxTime) {
      return 2;
    }
    return 1;
  }

  computeScoreBreakdown({
    crystalCount = 0,
    totalCrystals = 3,
    elapsedTime = 0,
    timeTarget = 60,
    alignmentAccuracy = 1,
    tetherLaunches = 0,
    parTethers = 6,
    cableSnaps = 0,
  } = {}) {
    const completionBonus = 1000;
    const accuracyBonus = Math.round(Math.max(0, Math.min(1, alignmentAccuracy)) * 600);
    const efficiencyBonus =
      tetherLaunches <= parTethers
        ? 500
        : Math.max(0, 500 - (tetherLaunches - parTethers) * 75);
    const speedBonus = Math.max(0, Math.round((timeTarget - elapsedTime) * 20));
    const noSnapBonus = cableSnaps === 0 ? 400 : 0;
    const optionalBonus =
      crystalCount * 250 +
      (totalCrystals > 0 && crystalCount >= totalCrystals ? 300 : 0);

    const total =
      completionBonus +
      accuracyBonus +
      efficiencyBonus +
      speedBonus +
      noSnapBonus +
      optionalBonus;

    return {
      completionBonus,
      accuracyBonus,
      efficiencyBonus,
      speedBonus,
      noSnapBonus,
      optionalBonus,
      total,
    };
  }

  computeLevelScore(options = {}) {
    return this.computeScoreBreakdown(options).total;
  }

  unlockLevel(levelNumber) {
    const capped = Math.min(TOTAL_LEVELS, Math.max(1, levelNumber));
    if (capped > this.data.unlockedLevel) {
      this.data.unlockedLevel = capped;
      this.save();
    }
  }

  markLevelComplete(
    levelNumber,
    crystalCountOrOptions = 0,
    totalCrystals = 3,
    starsEarned = null
  ) {
    const opts = isPlainObject(crystalCountOrOptions)
      ? crystalCountOrOptions
      : {
          crystalCount: crystalCountOrOptions,
          totalCrystals,
          starsEarned,
        };

    const crystals = Math.max(0, Math.floor(opts.crystalCount ?? 0));
    const total = Math.max(0, Math.floor(opts.totalCrystals ?? 3));
    const elapsedTime = Number.isFinite(opts.elapsedTime) ? Math.max(0.1, opts.elapsedTime) : null;
    const timeTarget = opts.timeTarget ?? 60;

    if (!this.data.completedLevels.includes(levelNumber)) {
      this.data.completedLevels.push(levelNumber);
      this.data.completedLevels.sort((a, b) => a - b);
    }

    const prevCrystals = this.data.bestCrystals[levelNumber] ?? 0;
    if (crystals > prevCrystals) {
      this.data.bestCrystals[levelNumber] = crystals;
    }

    const stars = opts.starsEarned ?? this.computeStars(crystals, total);
    const prevStars = this.data.bestStars[levelNumber] ?? 0;
    if (stars > prevStars) {
      this.data.bestStars[levelNumber] = stars;
    }

    let isNewBestTime = false;
    if (elapsedTime !== null) {
      const roundedTime = Number(elapsedTime.toFixed(2));
      const prevTime = this.data.bestTimes[levelNumber];
      if (prevTime === undefined || roundedTime < prevTime) {
        this.data.bestTimes[levelNumber] = roundedTime;
        isNewBestTime = true;
      }
    }

    const breakdown = this.computeScoreBreakdown({
      crystalCount: crystals,
      totalCrystals: total,
      elapsedTime: elapsedTime ?? timeTarget,
      timeTarget,
      alignmentAccuracy: opts.alignmentAccuracy ?? 1,
      tetherLaunches: opts.tetherLaunches ?? 0,
      parTethers: opts.parTethers ?? 6,
      cableSnaps: opts.cableSnaps ?? 0,
    });
    const score = breakdown.total;
    const prevScore = this.data.bestScores[levelNumber] ?? 0;
    if (score > prevScore) {
      this.data.bestScores[levelNumber] = score;
    }
    this.data.totalScore = this._sumScores(this.data.bestScores);

    if (levelNumber >= TOTAL_LEVELS) {
      this.data.finalCompleted = true;
    }
    this.unlockLevel(levelNumber + 1);
    this.save();

    return {
      stars,
      score,
      breakdown,
      isNewBestTime,
      totalScore: this.data.totalScore,
      finalCompleted: this.data.finalCompleted,
      accuracyPct: Math.round((opts.alignmentAccuracy ?? 1) * 100),
      tetherFailures: opts.tetherFailures ?? 0,
      cableSnaps: opts.cableSnaps ?? 0,
      tetherLaunches: opts.tetherLaunches ?? 0,
    };
  }

  resetProgress({ keepSettings = true } = {}) {
    const preservedSettings = keepSettings
      ? { ...DEFAULT_SAVE.settings, ...this.data.settings }
      : { ...DEFAULT_SAVE.settings };
    this.data = {
      ...structuredClone(DEFAULT_SAVE),
      settings: preservedSettings,
    };
    this.save();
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

  getBestTime(levelNumber) {
    return this.data.bestTimes[levelNumber] ?? null;
  }

  getBestScore(levelNumber) {
    return this.data.bestScores[levelNumber] ?? 0;
  }

  getTotalStars() {
    let total = 0;
    for (let i = 1; i <= TOTAL_LEVELS; i += 1) {
      total += this.data.bestStars[i] ?? 0;
    }
    return total;
  }

  getTotalScore() {
    return this.data.totalScore ?? 0;
  }

  isFinalCompleted() {
    return Boolean(this.data.finalCompleted);
  }

  updateSettings(partial) {
    this.data.settings = { ...this.data.settings, ...partial };
    this.save();
  }
}
