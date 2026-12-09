/**
 * Manages active level entities, lifecycle updates, pruning, and deterministic render ordering.
 */
export class EntityManager {
  constructor() {
    this.platforms = [];
    this.anchors = [];
    this.crystals = [];
    this.reflectiveCrystals = [];
    this.viaducts = [];
    this.hazards = [];
    this.dynamic = [];
    this.player = null;
  }

  clear() {
    this.platforms = [];
    this.anchors = [];
    this.crystals = [];
    this.reflectiveCrystals = [];
    this.viaducts = [];
    this.hazards = [];
    this.dynamic = [];
    this.player = null;
  }

  loadLevel(level, player) {
    this.clear();
    if (!level) {
      return;
    }
    this.platforms = level.platforms;
    this.anchors = level.anchors;
    this.crystals = level.crystals;
    this.reflectiveCrystals = level.reflectiveCrystals || [];
    this.viaducts = level.viaducts;
    this.hazards = level.hazards;
    this.player = player;
  }

  addDynamic(entity) {
    this.dynamic.push(entity);
    return entity;
  }

  removeDynamic(entity) {
    const idx = this.dynamic.indexOf(entity);
    if (idx !== -1) {
      this.dynamic.splice(idx, 1);
    }
  }

  updateSurfaces(dt) {
    for (const platform of this.platforms) {
      if (typeof platform.update === 'function') {
        platform.update(dt);
      }
    }
    for (const anchor of this.anchors) {
      if (typeof anchor.update === 'function') {
        anchor.update(dt);
      }
    }
    for (const rc of this.reflectiveCrystals) {
      if (typeof rc.update === 'function') {
        rc.update(dt);
      }
    }
  }

  update(dt) {
    for (const viaduct of this.viaducts) {
      viaduct.update(dt);
    }
    for (let i = this.dynamic.length - 1; i >= 0; i -= 1) {
      const entity = this.dynamic[i];
      if (typeof entity.update === 'function') {
        entity.update(dt);
      }
      if (entity.destroyed) {
        this.dynamic.splice(i, 1);
      }
    }
  }

  renderWorld(ctx, { tether = null, theodolite = null, winch = null, particles = null } = {}) {
    for (const platform of this.platforms) {
      platform.render(ctx);
    }
    for (const anchor of this.anchors) {
      anchor.render(ctx);
    }
    for (const crystal of this.crystals) {
      crystal.render(ctx);
    }
    for (const rc of this.reflectiveCrystals) {
      rc.render(ctx);
    }
    for (const viaduct of this.viaducts) {
      viaduct.render(ctx);
    }
    for (const hazard of this.hazards) {
      hazard.render(ctx);
    }
    for (const entity of this.dynamic) {
      if (typeof entity.render === 'function') {
        entity.render(ctx);
      }
    }
    if (tether) {
      tether.render(ctx);
    }
    if (this.player) {
      this.player.render(ctx);
      if (theodolite) {
        theodolite.render(ctx, this.player);
      }
    }
    if (particles) {
      particles.render(ctx);
    }
  }
}
