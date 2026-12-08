/**
 * Shared visual design system tokens and canvas drawing primitives
 * for HARPOON THEODOLITE: A Skybound Physics Adventure.
 */
export const PALETTE = Object.freeze({
  deepNavy: '#101C35',
  navyMid: '#182A4D',
  navyLight: '#233D6B',
  skyBlue: '#56B9E8',
  cloudWhite: '#EAF5FF',
  brassGold: '#D8A64A',
  brassBright: '#F2CA74',
  brassDark: '#8C6423',
  copper: '#B66B45',
  copperDark: '#784026',
  crystalCyan: '#62E8FF',
  dangerRed: '#FF5C68',
  emeraldBeacon: '#4CE8B8',
});

/**
 * Draws a steampunk toothed gear centered at (cx, cy).
 */
export function drawGear(ctx, cx, cy, outerRadius, innerRadius, teeth = 8, rotation = 0) {
  const step = (Math.PI * 2) / teeth;
  ctx.beginPath();
  for (let i = 0; i < teeth; i += 1) {
    const a0 = rotation + i * step;
    const a1 = a0 + step * 0.22;
    const a2 = a0 + step * 0.5;
    const a3 = a0 + step * 0.72;

    const p0x = cx + Math.cos(a0) * innerRadius;
    const p0y = cy + Math.sin(a0) * innerRadius;
    if (i === 0) {
      ctx.moveTo(p0x, p0y);
    } else {
      ctx.lineTo(p0x, p0y);
    }
    ctx.lineTo(cx + Math.cos(a1) * outerRadius, cy + Math.sin(a1) * outerRadius);
    ctx.lineTo(cx + Math.cos(a2) * outerRadius, cy + Math.sin(a2) * outerRadius);
    ctx.lineTo(cx + Math.cos(a3) * innerRadius, cy + Math.sin(a3) * innerRadius);
  }
  ctx.closePath();
}

/**
 * Draws a soft radial glow halo centered at (x, y).
 */
export function drawGlow(ctx, x, y, radius, color, alpha = 0.4) {
  ctx.save();
  ctx.globalAlpha = alpha;
  const grad = ctx.createRadialGradient(x, y, 0, x, y, radius);
  grad.addColorStop(0, color);
  grad.addColorStop(1, 'rgba(16, 28, 53, 0)');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.arc(x, y, radius, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

/**
 * Draws small metallic rivets along a horizontal span.
 */
export function drawRivetRow(ctx, startX, endX, y, spacing = 22, color = PALETTE.brassGold) {
  ctx.save();
  ctx.fillStyle = color;
  for (let x = startX; x <= endX; x += spacing) {
    ctx.beginPath();
    ctx.arc(x, y, 1.8, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}
