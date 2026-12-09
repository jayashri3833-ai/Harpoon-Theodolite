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

  loadLevel(levelNumber) {
    const index = Math.max(0, Math.min(levelNumber - 1, this.levels.length - 1));
    this.currentIndex = index;
    const def = this.levels[index];

    const background = def.background || def.theme || null;
    const destination = { ...(def.destination || def.goal) };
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

    const anchors = def.anchors.map((a, idx) => new Anchor({ id: a.id || `a-${idx + 1}`, ...a }));
    const anchorById = new Map(anchors.map((a) => [a.id, a]));
    const hazardViaducts = (def.viaducts || []).map((v) => new LaserViaduct(v));
    const bridgeViaducts = (def.bridges || [])
      .map(([idA, idB]) => {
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
      id: def.id,
      name: def.name,
      subtitle: def.subtitle,
      difficulty: def.difficulty || 'Normal',
      description: def.description || def.subtitle,
      worldWidth: def.worldWidth,
      worldHeight: def.worldHeight,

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
      spawn: { ...def.spawn },
      platforms: def.platforms.map((p) => new Platform(p)),
      anchors,
      crystals: def.crystals.map((c) => new Crystal(c)),
      reflectiveCrystals: (def.reflectiveCrystals || []).map((rc) => new ReflectiveCrystal(rc)),
      viaducts: [...hazardViaducts, ...bridgeViaducts],
      hazards: (def.hazards || []).map((h) => new Hazards(h)),
    };

    return this.currentLevel;
  }

  hasNextLevel() {
    return this.currentIndex + 1 < this.levels.length;
  }
}
