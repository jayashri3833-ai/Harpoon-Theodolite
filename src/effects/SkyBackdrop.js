import { PALETTE, drawGlow } from './Theme.js';

/**
 * Multi-layer procedural Canvas sky-world environment featuring:
 * - Distinct per-level celestial lighting (sunlight, eclipse, crescent moon, aurora, stars)
 * - 3 parallax cloud layers with animated billowing lobes
 * - Distant & mid-ground floating islands with spires and sky waterfalls
 * - Distant sky whales & cloud docks with animated tail motion
 * - Animated background bird flocks
 * - Floating debris shards at multiple depths
 * - Atmospheric horizon haze and foreground mist
 */
export class SkyBackdrop {
  constructor() {
    this.time = 0;

    this.theme = {
      skyTop: PALETTE.deepNavy,
      skyMid: '#1D3B6B',
      skyLow: '#367AA8',
      skyHorizon: PALETTE.skyBlue,
      glowColor: PALETTE.brassGold,
      accent: PALETTE.crystalCyan,
      hazeColor: 'rgba(86, 185, 232, 0.24)',
      cloudTint: 'rgba(234, 245, 255, 0.45)',
      cloudShadow: 'rgba(86, 185, 232, 0.16)',
      celestial: 'sun',
      stars: false,
      aurora: false,
      lightning: false,
      windSpeed: 1.0,
      isFinale: false,
    };

    this.starField = Array.from({ length: 58 }, (_, idx) => ({
      x: (idx * 197 + 41) % 1280,
      y: (idx * 113 + 23) % 410,
      r: 0.75 + (idx % 3) * 0.55,
      phase: idx * 0.7,
    }));

    // Layer 0 (far), Layer 1 (mid), Layer 2 (low/foreground-adjacent)
    this.clouds = [
      { x: 90, y: 82, scale: 1.0, speed: 4, depth: 0.05, layer: 0, phase: 0.2 },
      { x: 520, y: 68, scale: 1.25, speed: 5, depth: 0.06, layer: 0, phase: 1.7 },
      { x: 980, y: 105, scale: 0.95, speed: 4.2, depth: 0.05, phase: 3.1 },
      { x: 180, y: 180, scale: 1.15, speed: 7.5, depth: 0.14, layer: 1, phase: 0.8 },
      { x: 640, y: 235, scale: 1.38, speed: 9.2, depth: 0.18, layer: 1, phase: 2.3 },
      { x: 1110, y: 190, scale: 1.05, speed: 8.1, depth: 0.15, layer: 1, phase: 4.0 },
      { x: 260, y: 515, scale: 1.5, speed: 14, depth: 0.34, layer: 2, phase: 1.1 },
      { x: 860, y: 545, scale: 1.65, speed: 16, depth: 0.38, layer: 2, phase: 2.8 },
    ];

    this.distantIslands = [
      { x: 160, y: 365, width: 145, height: 68, depth: 0.14, hasSpire: true, hasWaterfall: false, layer: 0 },
      { x: 690, y: 310, width: 210, height: 86, depth: 0.12, hasSpire: false, hasWaterfall: true, layer: 0 },
      { x: 1160, y: 390, width: 175, height: 74, depth: 0.18, hasSpire: true, hasWaterfall: false, layer: 0 },
      { x: 420, y: 455, width: 130, height: 54, depth: 0.28, hasSpire: true, hasWaterfall: true, layer: 1 },
      { x: 1010, y: 480, width: 155, height: 60, depth: 0.31, hasSpire: false, hasWaterfall: false, layer: 1 },
    ];

    this.skyWhales = [
      { x: 250, y: 150, scale: 1.28, speed: 6.4, depth: 0.1, phase: 0, isDock: true },
      { x: 890, y: 105, scale: 0.72, speed: 4.1, depth: 0.05, phase: 2.2, isDock: false },
      { x: 1210, y: 225, scale: 0.56, speed: 3.4, depth: 0.04, phase: 4.1, isDock: false },
    ];

    this.birds = Array.from({ length: 14 }, (_, idx) => ({
      x: (idx * 137) % 1400,
      y: 95 + (idx % 5) * 44 + (idx % 2) * 12,
      speed: 24 + (idx % 4) * 8,
      depth: 0.09 + (idx % 3) * 0.05,
      scale: 0.7 + (idx % 3) * 0.25,
      flapSpeed: 5.5 + (idx % 4) * 1.1,
      phase: idx * 0.9,
    }));

    this.debris = Array.from({ length: 18 }, (_, idx) => ({
      x: (idx * 163) % 1500,
      y: 120 + (idx * 79) % 540,
      size: 4 + (idx % 4) * 2.5,
      speedX: -8 - (idx % 3) * 5,
      depth: idx < 11 ? 0.26 : 0.62,
      foreground: idx >= 11,
      rotSpeed: (idx % 2 === 0 ? 1 : -1) * (0.4 + (idx % 3) * 0.3),
      phase: idx * 1.3,
      kind: idx % 3 === 0 ? 'crystal' : idx % 3 === 1 ? 'brass' : 'rock',
    }));

    this.lightningTimer = 4.5;
    this.lightningFlash = 0;

    // Cached static gradients rebuilt only when theme or dimensions change
    this._gradCache = {
      ctx: null,
      width: 0,
      height: 0,
      skyGrad: null,
      vignetteGrad: null,
      hazeGrad: null,
      auroraGrads: null,
    };
  }

  _invalidateGradCache() {
    this._gradCache.skyGrad = null;
    this._gradCache.vignetteGrad = null;
    this._gradCache.hazeGrad = null;
    this._gradCache.auroraGrads = null;
  }

  setTheme(theme) {
    if (!theme) {
      return;
    }
    this.theme = { ...this.theme, ...theme };
    this._invalidateGradCache();
  }

  update(dt, width = 1280) {
    this.time += dt;
    const wind = this.theme.windSpeed || 1;
    const cloudSpan = width + 420;

    for (const cloud of this.clouds) {
      cloud.x = ((cloud.x + cloud.speed * wind * dt + 210) % cloudSpan) - 210;
    }

    for (const whale of this.skyWhales) {
      whale.x = ((whale.x + whale.speed * dt + 240) % (width + 480)) - 240;
    }

    for (const bird of this.birds) {
      bird.x = ((bird.x + bird.speed * wind * dt + 100) % (width + 240)) - 100;
    }

    for (const shard of this.debris) {
      shard.x = ((shard.x + shard.speedX * wind * dt + width + 220) % (width + 220)) - 110;
    }

    if (this.theme.lightning) {
      this.lightningFlash = Math.max(0, this.lightningFlash - dt * 3.5);
      this.lightningTimer -= dt;
      if (this.lightningTimer <= 0) {
        this.lightningFlash = 0.28;
        this.lightningTimer = 3.2 + Math.abs(Math.sin(this.time * 1.7)) * 4.5;
      }
    } else {
      this.lightningFlash = 0;
    }
  }

  render(ctx, width, height, camera, showSurveyGrid = true) {
    this._renderSkyGradient(ctx, width, height);
    if (this.theme.aurora) {
      this._renderAurora(ctx, width, height);
    }
    this._renderSunlight(ctx, width, height);
    this._renderCloudsByLayer(ctx, width, camera, 0);
    this._renderSkyWhales(ctx, width, camera);
    if (this.theme.isFinale) {
      this._drawSkyWhale(
        ctx,
        width * 0.52 - (camera.x * 0.08) % 240,
        height * 0.32 + Math.sin(this.time * 0.65) * 9,
        2.15,
        true,
        1.1
      );
    }
    this._renderDistantIslandsByLayer(ctx, width, camera, 0);
    this._renderBirds(ctx, width, camera);
    this._renderCloudsByLayer(ctx, width, camera, 1);
    this._renderDistantIslandsByLayer(ctx, width, camera, 1);
    this._renderDebris(ctx, width, camera, false);
    this._renderAtmosphericHaze(ctx, width, height);

    if (this.lightningFlash > 0) {
      ctx.save();
      ctx.fillStyle = `rgba(234, 245, 255, ${this.lightningFlash})`;
      ctx.fillRect(0, 0, width, height);

      // Distant jagged lightning bolt silhouette during storm flash
      const boltX = width * (0.22 + ((Math.floor(this.time * 2) % 3) * 0.28));
      ctx.strokeStyle = `rgba(234, 245, 255, ${Math.min(0.95, this.lightningFlash * 3)})`;
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(boltX, 0);
      ctx.lineTo(boltX - 18, 72);
      ctx.lineTo(boltX + 12, 130);
      ctx.lineTo(boltX - 24, 215);
      ctx.lineTo(boltX + 6, 290);
      ctx.stroke();
      ctx.restore();
    }

    if (showSurveyGrid) {
      this._renderSurveyOverlay(ctx, width, height, camera);
    }
  }

  /**
   * Renders low parallax cloud wisps and foreground floating debris in front of level geometry.
   */
  renderForeground(ctx, width, height, camera) {
    this._renderCloudsByLayer(ctx, width, camera, 2);
    this._renderDebris(ctx, width, camera, true);
  }

  renderVignette(ctx, width, height) {
    ctx.save();
    if (
      !this._gradCache.vignetteGrad ||
      this._gradCache.ctx !== ctx ||
      this._gradCache.width !== width ||
      this._gradCache.height !== height
    ) {
      const grad = ctx.createRadialGradient(
        width * 0.5,
        height * 0.48,
        width * 0.3,
        width * 0.5,
        height * 0.5,
        width * 0.74
      );
      grad.addColorStop(0, 'rgba(16, 28, 53, 0)');
      grad.addColorStop(1, 'rgba(8, 14, 28, 0.48)');
      this._gradCache.vignetteGrad = grad;
      this._gradCache.ctx = ctx;
      this._gradCache.width = width;
      this._gradCache.height = height;
    }
    ctx.fillStyle = this._gradCache.vignetteGrad;
    ctx.fillRect(0, 0, width, height);
    ctx.restore();
  }

  _renderSkyGradient(ctx, width, height) {
    if (
      !this._gradCache.skyGrad ||
      this._gradCache.ctx !== ctx ||
      this._gradCache.width !== width ||
      this._gradCache.height !== height
    ) {
      const sky = ctx.createLinearGradient(0, 0, 0, height);
      sky.addColorStop(0, this.theme.skyTop);
      sky.addColorStop(0.45, this.theme.skyMid);
      sky.addColorStop(0.84, this.theme.skyLow);
      sky.addColorStop(1, this.theme.skyHorizon);
      this._gradCache.skyGrad = sky;
      this._gradCache.ctx = ctx;
      this._gradCache.width = width;
      this._gradCache.height = height;
    }
    ctx.fillStyle = this._gradCache.skyGrad;
    ctx.fillRect(0, 0, width, height);

    if (this.theme.stars) {
      ctx.save();
      for (const s of this.starField) {
        const twinkle = 0.35 + Math.sin(this.time * 1.9 + s.phase) * 0.3;
        ctx.globalAlpha = Math.max(0.1, twinkle);
        ctx.fillStyle = PALETTE.cloudWhite;
        ctx.beginPath();
        ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }
  }

  _renderAurora(ctx, width, height) {
    ctx.save();
    if (
      !this._gradCache.auroraGrads ||
      this._gradCache.ctx !== ctx ||
      this._gradCache.width !== width
    ) {
      this._gradCache.auroraGrads = [0, 1].map((band) => {
        const grad = ctx.createLinearGradient(0, 40, width, 240);
        grad.addColorStop(0, 'rgba(98, 232, 255, 0)');
        grad.addColorStop(
          0.5,
          band === 0 ? 'rgba(76, 232, 184, 0.16)' : 'rgba(98, 232, 255, 0.14)'
        );
        grad.addColorStop(1, 'rgba(86, 185, 232, 0)');
        return grad;
      });
    }
    for (let band = 0; band < 2; band += 1) {
      ctx.fillStyle = this._gradCache.auroraGrads[band];

      ctx.beginPath();
      const baseY = 95 + band * 55;
      ctx.moveTo(0, baseY);
      for (let x = 0; x <= width; x += 80) {
        const wave = Math.sin(x * 0.005 + this.time * 0.7 + band * 1.8) * 28;
        ctx.lineTo(x, baseY + wave);
      }
      ctx.lineTo(width, baseY + 110);
      ctx.lineTo(0, baseY + 110);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  }

  _renderSunlight(ctx, width, height) {
    const sunX = width * 0.77;
    const sunY = this.theme.celestial === 'sunset' ? height * 0.34 : height * 0.2;

    if (this.theme.celestial === 'moon') {
      drawGlow(ctx, sunX, sunY, 170, PALETTE.crystalCyan, 0.18);
      ctx.save();
      ctx.fillStyle = PALETTE.cloudWhite;
      ctx.beginPath();
      ctx.arc(sunX, sunY, 26, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = this.theme.skyTop;
      ctx.beginPath();
      ctx.arc(sunX - 10, sunY - 5, 22, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    } else if (this.theme.celestial === 'eclipse') {
      drawGlow(ctx, sunX, sunY, 220, this.theme.glowColor, 0.26);
      ctx.save();
      ctx.fillStyle = PALETTE.deepNavy;
      ctx.strokeStyle = PALETTE.brassBright;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(sunX, sunY, 28, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    } else {
      drawGlow(ctx, sunX, sunY, 260, this.theme.glowColor, 0.22);
      drawGlow(ctx, sunX, sunY, 105, PALETTE.cloudWhite, 0.28);
      ctx.save();
      ctx.fillStyle = 'rgba(234, 245, 255, 0.65)';
      ctx.beginPath();
      ctx.arc(sunX, sunY, 22, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // Animated diagonal volumetric sunbeams
    ctx.save();
    const pulse = 0.048 + Math.sin(this.time * 0.6) * 0.014;
    const rays = [
      { x: sunX - 190, w: 110 },
      { x: sunX - 20, w: 165 },
      { x: sunX + 145, w: 95 },
    ];
    for (const ray of rays) {
      const grad = ctx.createLinearGradient(ray.x, 0, ray.x - 240, height);
      grad.addColorStop(0, `rgba(234, 245, 255, ${pulse * 1.45})`);
      grad.addColorStop(1, 'rgba(86, 185, 232, 0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.moveTo(ray.x, 0);
      ctx.lineTo(ray.x + ray.w, 0);
      ctx.lineTo(ray.x + ray.w - 300, height);
      ctx.lineTo(ray.x - 300, height);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  }

  _renderSkyWhales(ctx, width, camera) {
    for (const whale of this.skyWhales) {
      const px = this._wrapParallax(whale.x - camera.x * whale.depth, width + 480, 240);
      const py =
        whale.y -
        camera.y * whale.depth * 0.45 +
        Math.sin(this.time * 0.9 + whale.phase) * 8;
      this._drawSkyWhale(ctx, px, py, whale.scale, whale.isDock, whale.phase);
    }
  }

  _drawSkyWhale(ctx, x, y, scale, isDock, phase) {
    const tailWag = Math.sin(this.time * 1.8 + phase) * 6;
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(scale, scale);

    const bodyGrad = ctx.createLinearGradient(0, -34, 0, 34);
    bodyGrad.addColorStop(0, 'rgba(18, 34, 66, 0.9)');
    bodyGrad.addColorStop(0.7, 'rgba(34, 68, 114, 0.72)');
    bodyGrad.addColorStop(1, 'rgba(86, 185, 232, 0.4)');
    ctx.fillStyle = bodyGrad;
    ctx.strokeStyle = 'rgba(234, 245, 255, 0.2)';
    ctx.lineWidth = 1.2;

    ctx.beginPath();
    ctx.moveTo(-95, 4);
    ctx.bezierCurveTo(-72, -30, 12, -34, 72, -14);
    ctx.bezierCurveTo(106, -4, 120, 12, 96, 22);
    ctx.bezierCurveTo(42, 32, -40, 26, -95, 10);
    ctx.lineTo(-124, -12 + tailWag);
    ctx.lineTo(-112, 6 + tailWag * 0.5);
    ctx.lineTo(-128, 22 + tailWag);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    if (isDock) {
      ctx.strokeStyle = 'rgba(216, 166, 74, 0.65)';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(-26, -24);
      ctx.lineTo(42, -22);
      ctx.moveTo(-14, 18);
      ctx.lineTo(-14, 38);
      ctx.moveTo(28, 20);
      ctx.lineTo(28, 38);
      ctx.stroke();

      ctx.fillStyle = PALETTE.copperDark;
      ctx.strokeStyle = PALETTE.brassGold;
      ctx.lineWidth = 1.4;
      ctx.fillRect(-26, 36, 66, 11);
      ctx.strokeRect(-26, 36, 66, 11);

      drawGlow(ctx, -18, 41, 14, PALETTE.brassBright, 0.45);
      drawGlow(ctx, 32, 41, 14, PALETTE.crystalCyan, 0.45);
      ctx.fillStyle = PALETTE.brassBright;
      ctx.fillRect(-20, 39, 4, 4);
      ctx.fillStyle = PALETTE.crystalCyan;
      ctx.fillRect(30, 39, 4, 4);
    }

    ctx.restore();
  }

  _renderDistantIslandsByLayer(ctx, width, camera, layer) {
    for (const island of this.distantIslands) {
      if (island.layer !== layer) {
        continue;
      }
      const px = this._wrapParallax(island.x - camera.x * island.depth, width + 360, 180);
      const bob = Math.sin(this.time * 0.7 + island.x * 0.01) * 3;
      const py = island.y - camera.y * island.depth * 0.45 + bob;
      this._drawDistantIsland(
        ctx,
        px,
        py,
        island.width,
        island.height,
        island.hasSpire,
        island.hasWaterfall,
        layer
      );
    }
  }

  _drawDistantIsland(ctx, x, y, w, h, hasSpire, hasWaterfall, layer) {
    ctx.save();
    ctx.translate(x, y);
    ctx.globalAlpha = layer === 0 ? 0.78 : 0.92;

    const rockGrad = ctx.createLinearGradient(0, 0, 0, h);
    rockGrad.addColorStop(0, 'rgba(35, 61, 107, 0.85)');
    rockGrad.addColorStop(1, 'rgba(16, 28, 53, 0.94)');
    ctx.fillStyle = rockGrad;

    ctx.beginPath();
    ctx.moveTo(-w * 0.5, 0);
    ctx.lineTo(w * 0.5, 0);
    ctx.lineTo(w * 0.3, h * 0.65);
    ctx.lineTo(0, h);
    ctx.lineTo(-w * 0.28, h * 0.6);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = 'rgba(86, 185, 232, 0.36)';
    ctx.fillRect(-w * 0.5, -5, w, 6);

    if (hasWaterfall) {
      const wfGrad = ctx.createLinearGradient(0, 0, 0, h + 65);
      wfGrad.addColorStop(0, 'rgba(98, 232, 255, 0.5)');
      wfGrad.addColorStop(1, 'rgba(234, 245, 255, 0)');
      ctx.fillStyle = wfGrad;
      ctx.fillRect(w * 0.1, 0, 8, h + 65);
    }

    if (hasSpire) {
      ctx.fillStyle = 'rgba(182, 107, 69, 0.6)';
      ctx.fillRect(-8, -32, 16, 28);
      ctx.fillStyle = PALETTE.brassGold;
      ctx.beginPath();
      ctx.arc(0, -34, 4, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  _renderCloudsByLayer(ctx, width, camera, layer) {
    for (const cloud of this.clouds) {
      if (cloud.layer !== layer) {
        continue;
      }
      const px = this._wrapParallax(cloud.x - camera.x * cloud.depth, width + 420, 210);
      const bob = Math.sin(this.time * 0.55 + cloud.phase) * 4;
      const py = cloud.y - camera.y * cloud.depth * 0.4 + bob;
      const pulseScale = cloud.scale * (1 + Math.sin(this.time * 0.8 + cloud.phase) * 0.03);
      this._drawCloudCluster(ctx, px, py, pulseScale, layer);
    }
  }

  _drawCloudCluster(ctx, x, y, scale, layer) {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(scale, scale);
    ctx.globalAlpha = layer === 0 ? 0.55 : layer === 2 ? 0.35 : 0.85;

    const grad = ctx.createLinearGradient(0, -28, 0, 20);
    grad.addColorStop(0, this.theme.cloudTint);
    grad.addColorStop(1, this.theme.cloudShadow);
    ctx.fillStyle = grad;

    ctx.beginPath();
    ctx.arc(-42, 4, 22, 0, Math.PI * 2);
    ctx.arc(-14, -8, 28, 0, Math.PI * 2);
    ctx.arc(20, -4, 24, 0, Math.PI * 2);
    ctx.arc(46, 6, 18, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  _renderBirds(ctx, width, camera) {
    ctx.save();
    ctx.strokeStyle = 'rgba(16, 28, 53, 0.72)';
    ctx.lineWidth = 1.6;
    ctx.lineCap = 'round';

    for (const bird of this.birds) {
      const px = this._wrapParallax(bird.x - camera.x * bird.depth, width + 240, 100);
      const py =
        bird.y -
        camera.y * bird.depth * 0.35 +
        Math.sin(this.time * 1.4 + bird.phase) * 6;
      const wingY = Math.sin(this.time * bird.flapSpeed + bird.phase) * 4.5 * bird.scale;
      const span = 8 * bird.scale;

      ctx.beginPath();
      ctx.moveTo(px - span, py + wingY);
      ctx.quadraticCurveTo(px - span * 0.4, py - Math.abs(wingY) * 0.6 - 2, px, py);
      ctx.quadraticCurveTo(px + span * 0.4, py - Math.abs(wingY) * 0.6 - 2, px + span, py + wingY);
      ctx.stroke();
    }
    ctx.restore();
  }

  _renderDebris(ctx, width, camera, foreground) {
    ctx.save();
    for (const shard of this.debris) {
      if (shard.foreground !== foreground) {
        continue;
      }
      const px = this._wrapParallax(shard.x - camera.x * shard.depth, width + 220, 110);
      const py =
        shard.y -
        camera.y * shard.depth * 0.5 +
        Math.sin(this.time * 1.1 + shard.phase) * 8;
      const rot = this.time * shard.rotSpeed + shard.phase;

      ctx.save();
      ctx.translate(px, py);
      ctx.rotate(rot);
      ctx.globalAlpha = foreground ? 0.55 : 0.42;

      if (shard.kind === 'crystal') {
        ctx.fillStyle = this.theme.accent || PALETTE.crystalCyan;
        ctx.beginPath();
        ctx.moveTo(0, -shard.size);
        ctx.lineTo(shard.size * 0.6, 0);
        ctx.lineTo(0, shard.size);
        ctx.lineTo(-shard.size * 0.6, 0);
        ctx.closePath();
        ctx.fill();
      } else if (shard.kind === 'brass') {
        ctx.strokeStyle = PALETTE.brassGold;
        ctx.lineWidth = 1.5;
        ctx.strokeRect(-shard.size * 0.5, -shard.size * 0.5, shard.size, shard.size);
      } else {
        ctx.fillStyle = PALETTE.navyLight;
        ctx.beginPath();
        ctx.moveTo(-shard.size, -shard.size * 0.4);
        ctx.lineTo(shard.size * 0.7, -shard.size * 0.7);
        ctx.lineTo(shard.size * 0.5, shard.size * 0.8);
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();
    }
    ctx.restore();
  }

  _renderAtmosphericHaze(ctx, width, height) {
    ctx.save();
    if (
      !this._gradCache.hazeGrad ||
      this._gradCache.ctx !== ctx ||
      this._gradCache.width !== width ||
      this._gradCache.height !== height
    ) {
      const hazeGrad = ctx.createLinearGradient(0, height * 0.45, 0, height);
      hazeGrad.addColorStop(0, 'rgba(86, 185, 232, 0)');
      hazeGrad.addColorStop(0.65, this.theme.hazeColor);
      hazeGrad.addColorStop(1, 'rgba(234, 245, 255, 0.14)');
      this._gradCache.hazeGrad = hazeGrad;
    }
    ctx.fillStyle = this._gradCache.hazeGrad;
    ctx.fillRect(0, height * 0.45, width, height * 0.55);
    ctx.restore();
  }

  _renderSurveyOverlay(ctx, width, height, camera) {
    ctx.save();
    ctx.strokeStyle = 'rgba(234, 245, 255, 0.05)';
    ctx.lineWidth = 1;
    const step = 64;
    const offsetX = -(camera.x % step);
    const offsetY = -(camera.y % step);

    for (let x = offsetX; x < width; x += step) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, height);
      ctx.stroke();
    }
    for (let y = offsetY; y < height; y += step) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(width, y);
      ctx.stroke();
    }

    const cx = width - 86;
    const cy = 96;
    ctx.strokeStyle = 'rgba(216, 166, 74, 0.14)';
    ctx.beginPath();
    ctx.arc(cx, cy, 42, 0, Math.PI * 2);
    ctx.arc(cx, cy, 32, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  _wrapParallax(value, span, margin) {
    return ((((value + margin) % span) + span) % span) - margin;
  }
}
