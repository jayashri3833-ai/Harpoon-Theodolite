import { PALETTE, drawGlow } from './Theme.js';

/**
 * Multi-layer parallax sky backdrop featuring floating sky islands,
 * giant sky-whale cloud docks, drifting cloud banks, and atmospheric sunshafts.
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
      stars: false,
    };

    this.starField = Array.from({ length: 42 }, (_, idx) => ({
      x: ((idx * 197) % 1280),
      y: ((idx * 113) % 360),
      r: 0.8 + (idx % 3) * 0.55,
      phase: idx * 0.7,
    }));

    this.clouds = [
      { x: 140, y: 120, scale: 1.15, speed: 6, depth: 0.12 },
      { x: 540, y: 90, scale: 0.9, speed: 4.5, depth: 0.08 },
      { x: 960, y: 150, scale: 1.3, speed: 7, depth: 0.14 },
      { x: 320, y: 270, scale: 1.05, speed: 9, depth: 0.2 },
      { x: 820, y: 310, scale: 1.4, speed: 11, depth: 0.24 },
      { x: 1180, y: 240, scale: 0.95, speed: 8, depth: 0.18 },
    ];

    this.distantIslands = [
      { x: 210, y: 380, width: 150, height: 65, depth: 0.18, hasSpire: true },
      { x: 740, y: 320, width: 200, height: 80, depth: 0.15, hasSpire: false },
      { x: 1180, y: 410, width: 170, height: 70, depth: 0.22, hasSpire: true },
    ];

    this.skyWhales = [
      { x: 260, y: 145, scale: 1.35, speed: 6.5, depth: 0.1, phase: 0 },
      { x: 980, y: 105, scale: 0.85, speed: 4.2, depth: 0.06, phase: 2.1 },
    ];
  }

  setTheme(theme) {
    if (!theme) {
      return;
    }
    this.theme = { ...this.theme, ...theme };
  }

  update(dt, width = 1280) {
    this.time += dt;
    const span = width + 360;

    for (const cloud of this.clouds) {
      cloud.x = ((cloud.x + cloud.speed * dt + 180) % span) - 180;
    }
    for (const whale of this.skyWhales) {
      whale.x = ((whale.x + whale.speed * dt + 220) % (width + 440)) - 220;
    }
  }

  render(ctx, width, height, camera, showSurveyGrid = true) {
    this._renderSkyGradient(ctx, width, height);
    this._renderSunShafts(ctx, width, height);
    this._renderSkyWhaleDocks(ctx, width, camera);
    this._renderDistantIslands(ctx, width, camera);
    this._renderClouds(ctx, width, camera);

    if (showSurveyGrid) {
      this._renderSurveyOverlay(ctx, width, height, camera);
    }
  }

  renderVignette(ctx, width, height) {
    ctx.save();
    const grad = ctx.createRadialGradient(
      width * 0.5,
      height * 0.48,
      width * 0.28,
      width * 0.5,
      height * 0.5,
      width * 0.72
    );
    grad.addColorStop(0, 'rgba(16, 28, 53, 0)');
    grad.addColorStop(1, 'rgba(8, 14, 28, 0.52)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, width, height);
    ctx.restore();
  }

  _renderSkyGradient(ctx, width, height) {
    const sky = ctx.createLinearGradient(0, 0, 0, height);
    sky.addColorStop(0, this.theme.skyTop);
    sky.addColorStop(0.45, this.theme.skyMid);
    sky.addColorStop(0.84, this.theme.skyLow);
    sky.addColorStop(1, this.theme.skyHorizon);
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, width, height);

    if (this.theme.stars) {
      ctx.save();
      for (const s of this.starField) {
        const twinkle = 0.35 + Math.sin(this.time * 1.8 + s.phase) * 0.25;
        ctx.globalAlpha = Math.max(0.1, twinkle);
        ctx.fillStyle = PALETTE.cloudWhite;
        ctx.beginPath();
        ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    // Warm/themed atmospheric glow
    drawGlow(ctx, width * 0.76, height * 0.22, 260, this.theme.glowColor, 0.2);
    drawGlow(ctx, width * 0.76, height * 0.22, 110, PALETTE.cloudWhite, 0.22);
  }

  _renderSunShafts(ctx, width, height) {
    ctx.save();
    const pulse = 0.055 + Math.sin(this.time * 0.6) * 0.015;
    const rays = [
      { x: width * 0.62, w: 120 },
      { x: width * 0.78, w: 170 },
      { x: width * 0.92, w: 95 },
    ];
    for (const ray of rays) {
      const grad = ctx.createLinearGradient(ray.x, 0, ray.x - 240, height);
      grad.addColorStop(0, `rgba(234, 245, 255, ${pulse * 1.4})`);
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

  _renderSkyWhaleDocks(ctx, width, camera) {
    for (const whale of this.skyWhales) {
      const px = this._wrapParallax(whale.x - camera.x * whale.depth, width + 440, 220);
      const py = whale.y - camera.y * whale.depth * 0.5 + Math.sin(this.time * 0.9 + whale.phase) * 7;
      this._drawSkyWhaleDock(ctx, px, py, whale.scale);
    }
  }

  _drawSkyWhaleDock(ctx, x, y, scale) {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(scale, scale);

    // Whale silhouette body
    const bodyGrad = ctx.createLinearGradient(0, -34, 0, 34);
    bodyGrad.addColorStop(0, 'rgba(18, 34, 66, 0.92)');
    bodyGrad.addColorStop(0.7, 'rgba(34, 68, 114, 0.76)');
    bodyGrad.addColorStop(1, 'rgba(86, 185, 232, 0.45)');
    ctx.fillStyle = bodyGrad;
    ctx.strokeStyle = 'rgba(234, 245, 255, 0.22)';
    ctx.lineWidth = 1.2;

    ctx.beginPath();
    ctx.moveTo(-95, 4);
    ctx.bezierCurveTo(-72, -30, 12, -34, 72, -14);
    ctx.bezierCurveTo(106, -4, 120, 12, 96, 22);
    ctx.bezierCurveTo(42, 32, -40, 26, -95, 10);
    // Tail fluke
    ctx.lineTo(-124, -12);
    ctx.lineTo(-112, 6);
    ctx.lineTo(-128, 22);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Brass dorsal dock rigging & suspended cloud-dock gondola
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

    // Suspended wooden/copper dock deck
    ctx.fillStyle = PALETTE.copperDark;
    ctx.strokeStyle = PALETTE.brassGold;
    ctx.lineWidth = 1.4;
    ctx.fillRect(-26, 36, 66, 11);
    ctx.strokeRect(-26, 36, 66, 11);

    // Glowing lantern beacons along dock
    drawGlow(ctx, -18, 41, 14, PALETTE.brassBright, 0.45);
    drawGlow(ctx, 32, 41, 14, PALETTE.crystalCyan, 0.45);
    ctx.fillStyle = PALETTE.brassBright;
    ctx.fillRect(-20, 39, 4, 4);
    ctx.fillStyle = PALETTE.crystalCyan;
    ctx.fillRect(30, 39, 4, 4);

    ctx.restore();
  }

  _renderDistantIslands(ctx, width, camera) {
    for (const island of this.distantIslands) {
      const px = this._wrapParallax(island.x - camera.x * island.depth, width + 360, 180);
      const py = island.y - camera.y * island.depth * 0.45;
      this._drawDistantIsland(ctx, px, py, island.width, island.height, island.hasSpire);
    }
  }

  _drawDistantIsland(ctx, x, y, w, h, hasSpire) {
    ctx.save();
    ctx.translate(x, y);

    const rockGrad = ctx.createLinearGradient(0, 0, 0, h);
    rockGrad.addColorStop(0, 'rgba(35, 61, 107, 0.78)');
    rockGrad.addColorStop(1, 'rgba(16, 28, 53, 0.88)');
    ctx.fillStyle = rockGrad;

    ctx.beginPath();
    ctx.moveTo(-w * 0.5, 0);
    ctx.lineTo(w * 0.5, 0);
    ctx.lineTo(w * 0.3, h * 0.65);
    ctx.lineTo(0, h);
    ctx.lineTo(-w * 0.28, h * 0.6);
    ctx.closePath();
    ctx.fill();

    // Top sky-turf rim
    ctx.fillStyle = 'rgba(86, 185, 232, 0.35)';
    ctx.fillRect(-w * 0.5, -5, w, 6);

    if (hasSpire) {
      ctx.fillStyle = 'rgba(182, 107, 69, 0.55)';
      ctx.fillRect(-8, -32, 16, 28);
      ctx.fillStyle = PALETTE.brassGold;
      ctx.beginPath();
      ctx.arc(0, -34, 4, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  _renderClouds(ctx, width, camera) {
    for (const cloud of this.clouds) {
      const px = this._wrapParallax(cloud.x - camera.x * cloud.depth, width + 360, 180);
      const py = cloud.y - camera.y * cloud.depth * 0.4;
      this._drawCloudCluster(ctx, px, py, cloud.scale);
    }
  }

  _drawCloudCluster(ctx, x, y, scale) {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(scale, scale);

    const grad = ctx.createLinearGradient(0, -28, 0, 20);
    grad.addColorStop(0, 'rgba(234, 245, 255, 0.42)');
    grad.addColorStop(1, 'rgba(86, 185, 232, 0.14)');
    ctx.fillStyle = grad;

    ctx.beginPath();
    ctx.arc(-42, 4, 22, 0, Math.PI * 2);
    ctx.arc(-14, -8, 28, 0, Math.PI * 2);
    ctx.arc(20, -4, 24, 0, Math.PI * 2);
    ctx.arc(46, 6, 18, 0, Math.PI * 2);
    ctx.fill();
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

    // Subtle brass compass reticle watermark in top-right sky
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
