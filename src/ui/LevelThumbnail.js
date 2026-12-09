import { PALETTE } from '../effects/Theme.js';

/**
 * Renders a visually distinct mini-canvas thumbnail illustration for a level card
 * using that level's unique sky theme and actual geometry.
 */
export function createLevelThumbnail(meta, locked = false) {
  const canvas = document.createElement('canvas');
  canvas.width = 280;
  canvas.height = 96;
  canvas.className = 'level-thumb-canvas';

  const ctx = canvas.getContext('2d');
  const def = meta.definition;
  const theme = def.background || def.theme || {
    skyTop: PALETTE.deepNavy,
    skyMid: PALETTE.navyMid,
    skyLow: PALETTE.navyLight,
    skyHorizon: PALETTE.skyBlue,
    glowColor: PALETTE.brassGold,
    accent: PALETTE.crystalCyan,
    stars: false,
  };

  // Distinct sky gradient per level
  const sky = ctx.createLinearGradient(0, 0, 0, canvas.height);
  sky.addColorStop(0, theme.skyTop);
  sky.addColorStop(0.5, theme.skyMid);
  sky.addColorStop(0.85, theme.skyLow);
  sky.addColorStop(1, theme.skyHorizon);
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  // Optional starfield for high-altitude levels
  if (theme.stars) {
    ctx.fillStyle = PALETTE.cloudWhite;
    for (let i = 0; i < 18; i += 1) {
      const sx = (i * 53 + meta.number * 17) % canvas.width;
      const sy = (i * 29 + meta.number * 11) % 48;
      ctx.globalAlpha = 0.45 + (i % 3) * 0.2;
      ctx.fillRect(sx, sy, 1.5, 1.5);
    }
    ctx.globalAlpha = 1;
  }

  // Horizon glow sun/beacon
  const glow = ctx.createRadialGradient(220, 24, 2, 220, 24, 58);
  glow.addColorStop(0, theme.glowColor);
  glow.addColorStop(1, 'rgba(16, 28, 53, 0)');
  ctx.globalAlpha = 0.36;
  ctx.fillStyle = glow;
  ctx.fillRect(150, 0, 130, 86);
  ctx.globalAlpha = 1;

  // Distinct motif silhouette per level (cloud banks + sky-whale on levels 1, 4, 6)
  ctx.fillStyle = 'rgba(234, 245, 255, 0.24)';
  ctx.beginPath();
  ctx.arc(44 + meta.number * 8, 28, 12, 0, Math.PI * 2);
  ctx.arc(60 + meta.number * 8, 25, 15, 0, Math.PI * 2);
  ctx.arc(76 + meta.number * 8, 29, 11, 0, Math.PI * 2);
  ctx.fill();

  if (meta.number % 2 === 0) {
    ctx.fillStyle = 'rgba(16, 28, 53, 0.55)';
    ctx.beginPath();
    ctx.ellipse(205, 22, 24, 7, -0.05, 0, Math.PI * 2);
    ctx.fill();
  }

  // Scale world geometry cleanly into thumbnail viewport
  const scaleX = canvas.width / def.worldWidth;
  const scaleY = canvas.height / def.worldHeight;

  // Platforms (floating islands)
  for (const p of def.platforms) {
    const px = p.x * scaleX;
    const py = p.y * scaleY;
    const pw = Math.max(8, p.width * scaleX);
    const ph = Math.max(5, p.height * scaleY);
    ctx.fillStyle = PALETTE.navyMid;
    ctx.fillRect(px, py, pw, ph);
    ctx.fillStyle = PALETTE.brassGold;
    ctx.fillRect(px, py, pw, 2);
  }

  // Laser viaducts
  for (const v of def.viaducts || []) {
    ctx.fillStyle = PALETTE.dangerRed;
    ctx.fillRect(
      v.x * scaleX,
      v.y * scaleY,
      Math.max(2, v.width * scaleX),
      v.height * scaleY
    );
  }

  // Hazards
  for (const h of def.hazards || []) {
    ctx.fillStyle = PALETTE.dangerRed;
    ctx.fillRect(
      h.x * scaleX,
      h.y * scaleY,
      Math.max(4, h.width * scaleX),
      Math.max(2, h.height * scaleY)
    );
  }

  // Anchors
  for (const a of def.anchors) {
    ctx.fillStyle = PALETTE.brassBright;
    ctx.beginPath();
    ctx.arc(a.x * scaleX, a.y * scaleY, 2.5, 0, Math.PI * 2);
    ctx.fill();
  }

  // Crystals
  for (const c of def.crystals) {
    ctx.fillStyle = PALETTE.crystalCyan;
    ctx.fillRect(c.x * scaleX - 1.5, c.y * scaleY - 1.5, 3, 3);
  }

  // Goal beacon
  const goal = def.destination || def.goal;
  ctx.fillStyle = PALETTE.emeraldBeacon;
  ctx.fillRect(
    goal.x * scaleX,
    goal.y * scaleY,
    Math.max(5, goal.width * scaleX),
    Math.max(7, goal.height * scaleY)
  );

  if (locked) {
    ctx.fillStyle = 'rgba(10, 18, 34, 0.58)';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
  }

  return canvas;
}
