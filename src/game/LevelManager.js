import { Level1 } from '../levels/Level1.js';
import { Level2 } from '../levels/Level2.js';
import { Level3 } from '../levels/Level3.js';
import { Level4 } from '../levels/Level4.js';
import { Level5 } from '../levels/Level5.js';
import { Level6 } from '../levels/Level6.js';
import { Platform } from '../entities/Platform.js';
import { Anchor } from '../entities/Anchor.js';
import { Crystal } from '../entities/Crystal.js';
import { LaserViaduct, ViaductModes } from '../entities/LaserViaduct.js';
import { Hazards } from '../entities/Hazards.js';
import { ReflectiveCrystal } from '../entities/ReflectiveCrystal.js';

const LEVEL_CATALOG = [Level1, Level2, Level3, Level4, Level5, Level6];

const DEFAULT_TETHER_CONFIG = Object.freeze({
  maxRange: 420,
  minLength: 48,
  reelSpeed: 190,
  stiffness: 45,
  maxTension: 2200,
  warningRatio: 0.72,
  overloadDuration: 0.85,
  noSnap: false,
  maxTethers: 0,
});

/**
 * Loads normalized level configurations and instantiates runtime entities
 * cleanly separated from pure level data.
 */
export class LevelManager {
  constructor() {
    this.levels = LEVEL_CATALOG;
    this.currentIndex = 0;
    this.currentLevel = null;
  }

  getAllMetadata() {
    return this.levels.map((lvl, index) => ({
      number: index + 1,
      id: lvl.id,
      name: lvl.name,
      subtitle: lvl.subtitle,
      difficulty: lvl.difficulty || 'Normal',
      description: lvl.description || lvl.subtitle,
      timeTarget: lvl.timeTarget || 60,
      starConditions: lvl.starConditions || null,
      theme: lvl.background || lvl.theme,
      definition: lvl,
    }));
  }

  validateLevel(def, expectedIndex = null) {
    const issues = [];
    if (!def || typeof def !== 'object') {
      issues.push('Level definition is missing or not an object.');
      return { valid: false, issues };
    }
    if (!Number.isFinite(def.worldWidth) || def.worldWidth <= 0) {
      issues.push('Invalid or missing worldWidth.');
    }
    if (!Number.isFinite(def.worldHeight) || def.worldHeight <= 0) {
      issues.push('Invalid or missing worldHeight.');
    }
    if (!def.spawn || !Number.isFinite(def.spawn.x) || !Number.isFinite(def.spawn.y)) {
      issues.push('Invalid or missing spawn point.');
    }
    const goal = def.destination || def.goal;
    if (!goal || !Number.isFinite(goal.x) || !Number.isFinite(goal.y)) {
      issues.push('Invalid or missing destination/goal area.');
    }
    if (!Array.isArray(def.platforms) || def.platforms.length === 0) {
      issues.push('Level has no platforms defined.');
    }
    if (!Array.isArray(def.anchors)) {
      issues.push('Level anchors must be an array.');
    }
    if (expectedIndex !== null && def.id && !String(def.id).includes(String(expectedIndex + 1))) {
      issues.push(`Unexpected id "${def.id}" at slot ${expectedIndex + 1}.`);
    }
    return { valid: issues.length === 0, issues };
  }

  validateAllLevels() {
    const results = this.levels.map((lvl, idx) => ({
      number: idx + 1,
      ...this.validateLevel(lvl, idx),
    }));
    return {
      valid: results.every((r) => r.valid),
      results,
    };
  }

  loadLevel(levelNumber) {
    const parsed = Number(levelNumber);
    const total = this.levels.length;
    if (total === 0) {
      throw new Error('No level definitions are registered in LevelManager.');
    }
    const normalized = Number.isFinite(parsed) ? Math.trunc(parsed) : 1;
    if (!Number.isFinite(parsed) || parsed < 1 || parsed > total) {
      console.warn(
        `[LevelManager] Normalized out-of-range level input "${levelNumber}" -> ${Math.max(1, Math.min(normalized, total))}`
      );
    }
    const index = Math.max(0, Math.min(normalized - 1, total - 1));
    this.currentIndex = index;
    const def = this.levels[index] || {};
    const validation = this.validateLevel(def, index);
    if (!validation.valid) {
      console.warn(`[LevelManager] Level ${index + 1} validation warnings:`, validation.issues);
    }

    const safeWorldWidth = Number.isFinite(def.worldWidth) && def.worldWidth > 0 ? def.worldWidth : 1280;
    const safeWorldHeight = Number.isFinite(def.worldHeight) && def.worldHeight > 0 ? def.worldHeight : 720;
    const safeSpawn =
      def.spawn && Number.isFinite(def.spawn.x) && Number.isFinite(def.spawn.y)
        ? { ...def.spawn }
        : { x: 140, y: 420 };
    const rawGoal = def.destination || def.goal;
    const safeGoal =
      rawGoal && Number.isFinite(rawGoal.x) && Number.isFinite(rawGoal.y)
        ? { width: 72, height: 84, ...rawGoal }
        : { x: safeWorldWidth - 160, y: 380, width: 72, height: 84 };

    const rawPlatforms = Array.isArray(def.platforms) && def.platforms.length > 0
      ? def.platforms.filter((p) => p && typeof p === 'object')
      : [{ x: 60, y: 480, width: 260, height: 42 }];
    const rawAnchors = Array.isArray(def.anchors)
      ? def.anchors.filter((a) => a && typeof a === 'object')
      : [];
    const rawCrystals = Array.isArray(def.crystals)
      ? def.crystals.filter((c) => c && typeof c === 'object')
      : [];
    const rawReflective = Array.isArray(def.reflectiveCrystals)
      ? def.reflectiveCrystals.filter((rc) => rc && typeof rc === 'object')
      : [];
    const rawHazards = Array.isArray(def.hazards)
      ? def.hazards.filter((h) => h && typeof h === 'object')
      : [];
    const rawViaducts = Array.isArray(def.viaducts)
      ? def.viaducts.filter((v) => v && typeof v === 'object')
      : [];

    const background = def.background || def.theme || null;
    const destination = safeGoal;
    const tetherConfig = { ...DEFAULT_TETHER_CONFIG, ...(def.tetherConfig || {}) };
    const weatherConfig =
      typeof def.weather === 'string'
        ? {
            mode: def.weather,
            progressiveFog: Boolean(def.progressiveFog),
            returningFog: Boolean(def.returningFog),
            fogDuration: def.fogDuration || 68,
            wind: def.wind ? { ...def.wind } : null,
          }
        : {
            mode: def.weather?.mode || 'clear',
            progressiveFog: Boolean(def.weather?.progressiveFog),
            returningFog: Boolean(def.weather?.returningFog),
            fogDuration: def.weather?.fogDuration || 68,
            wind: def.weather?.wind ? { ...def.weather.wind } : null,
          };

    const objective = {
      summary: def.objective?.summary || def.subtitle,
      guidedTutorial: Boolean(def.objective?.guidedTutorial ?? def.guidedTutorial),
      requiredBridges: def.objective?.requiredBridges ?? def.requiredBridges ?? 0,
      requiredSequenceOrder: def.objective?.requiredSequenceOrder ?? def.requiredSequenceOrder ?? 0,
      requireOpticalChain: Boolean(def.objective?.requireOpticalChain ?? def.requireOpticalChain),
      isFinale: Boolean(def.objective?.isFinale ?? def.isFinale),
    };

    const anchors = rawAnchors.map((a, idx) => new Anchor({ id: a.id || `a-${idx + 1}`, ...a }));
    const anchorById = new Map(anchors.map((a) => [a.id, a]));
    const hazardViaducts = rawViaducts.map((v) => new LaserViaduct(v));
    const bridgeViaducts = (Array.isArray(def.bridges) ? def.bridges : [])
      .map((pair) => {
        if (!Array.isArray(pair) || pair.length < 2) {
          return null;
        }
        const [idA, idB] = pair;
        const anchorA = anchorById.get(idA);
        const anchorB = anchorById.get(idB);
        if (!anchorA || !anchorB) {
          return null;
        }
        anchorA.paired = true;
        anchorB.paired = true;
        return new LaserViaduct({ mode: ViaductModes.BRIDGE, anchorA, anchorB });
      })
      .filter(Boolean);

    this.currentLevel = {
      number: index + 1,
      id: def.id || `level-${index + 1}`,
      name: def.name || `Sector ${index + 1}`,
      subtitle: def.subtitle || 'Skybound Survey',
      difficulty: def.difficulty || 'Normal',
      description: def.description || def.subtitle || '',
      worldWidth: safeWorldWidth,
      worldHeight: safeWorldHeight,

      // Canonical Phase 19 configuration fields
      background,
      destination,
      tetherConfig,
      weatherConfig,
      objective,
      timeTarget: def.timeTarget || 60,
      starConditions: def.starConditions || null,

      // Runtime subsystem fields
      theme: background,
      goal: destination,
      weather: weatherConfig.mode,
      progressiveFog: weatherConfig.progressiveFog,
      returningFog: weatherConfig.returningFog,
      fogDuration: weatherConfig.fogDuration,
      wind: weatherConfig.wind,
      guidedTutorial: objective.guidedTutorial,
      noCableSnap: tetherConfig.noSnap,
      maxTethers: tetherConfig.maxTethers,
      requiredBridges: objective.requiredBridges,
      requiredSequenceOrder: objective.requiredSequenceOrder,
      requireOpticalChain: objective.requireOpticalChain,
      isFinale: objective.isFinale,

      opticalEmitter: def.opticalEmitter ? { ...def.opticalEmitter, active: false } : null,
      spawn: safeSpawn,
      platforms: rawPlatforms.map((p) => new Platform(p)),
      anchors,
      crystals: rawCrystals.map((c) => new Crystal(c)),
      reflectiveCrystals: rawReflective.map((rc) => new ReflectiveCrystal(rc)),
      viaducts: [...hazardViaducts, ...bridgeViaducts],
      hazards: rawHazards.map((h) => new Hazards(h)),
    };

    return this.currentLevel;
  }

  hasNextLevel() {
    return this.currentIndex >= 0 && this.currentIndex + 1 < this.levels.length;
  }
}
