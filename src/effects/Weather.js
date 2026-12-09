import { PALETTE } from './Theme.js';

/**
 * Ambient atmospheric weather, wind particle system, and moving fog banks
 * supporting both cyclic mist and progressive fog encroachment.
 */
export class Weather {
  constructor() {
    this.mode = 'clear';
    this.windSpeed = 1.0;
    this.tint = PALETTE.cloudWhite;
    this.time = 0;

    this.progressive = false;
    this.returningFog = false;
    this.fogDuration = 68;
    this.fogElapsed = 0;
    this.visibility = 1.0;
    this.fogDensity = 0;
    this.fogApproaching = false;

    this.windConfig = null;
    this.windTimer = 0;
    this.windX = 0;
    this.windY = 0;
    this.windKnots = 0;
    this.windDirectionLabel = 'CALM';
    this.gustIncoming = false;
    this.gustCountdown = 0;
    this.isGusting = false;

    this.flakes = Array.from({ length: 48 }, () => ({
      x: Math.random() * 1280,
      y: Math.random() * 720,
      speed: 24 + Math.random() * 52,
      size: 1.5 + Math.random() * 2.2,
      alpha: 0.18 + Math.random() * 0.25,
    }));

    this.windStreaks = Array.from({ length: 22 }, (_, idx) => ({
      x: (idx * 173) % 1280,
      y: 45 + (idx * 97) % 640,
      length: 36 + (idx % 4) * 18,
      speed: 95 + (idx % 5) * 35,
      alpha: 0.08 + (idx % 3) * 0.06,
      phase: idx * 0.8,
    }));

    this.fogBanks = Array.from({ length: 8 }, (_, idx) => ({
      x: 320 + idx * 170,
      y: 120 + (idx % 4) * 145,
      radiusX: 160 + (idx % 3) * 65,
      radiusY: 75 + (idx % 2) * 35,
      speed: 18 + (idx % 3) * 8,
      phase: idx * 1.1,
    }));
  }

  setMode(
    mode = 'clear',
    {
      windSpeed = 1.0,
      tint = PALETTE.cloudWhite,
      progressive = false,
      returningFog = false,
      fogDuration = 68,
      wind = null,
    } = {}
  ) {
    this.mode = mode;
    this.windSpeed = windSpeed;
    this.tint = tint;
    this.progressive = progressive;
    this.returningFog = returningFog;
    this.fogDuration = Math.max(20, fogDuration);
    this.fogElapsed = 0;
    this.visibility = mode === 'storm' ? 0.78 : progressive ? 0.92 : mode === 'mist' ? 0.9 : 1.0;
    this.fogDensity = 1 - this.visibility;
    this.fogApproaching = false;

    this.windConfig = wind ? { ...wind } : null;
    this.windTimer = 0;
    this._syncWindState();
  }

  _syncWindState() {
    if (!this.windConfig) {
      this.windX = 0;
      this.windY = 0;
      this.windKnots = 0;
      this.windDirectionLabel = 'CALM';
      this.gustIncoming = false;
      this.gustCountdown = 0;
      this.isGusting = false;
      return;
    }

    const {
      baseX = -100,
      baseY = 0,
      gustX = -230,
      gustY = -15,
      cycleDuration = 10.0,
      gustDuration = 2.8,
      warningDuration = 1.8,
    } = this.windConfig;

    const phase = this.windTimer % cycleDuration;
    const gustStart = Math.max(0.5, cycleDuration - gustDuration);
    const warnStart = Math.max(0, gustStart - warningDuration);

    if (phase >= gustStart) {
      this.isGusting = true;
      this.gustIncoming = false;
      this.gustCountdown = 0;
      this.windX = gustX;
      this.windY = gustY;
    } else if (phase >= warnStart) {
      this.isGusting = false;
      this.gustIncoming = true;
      this.gustCountdown = gustStart - phase;
      this.windX = baseX;
      this.windY = baseY;
    } else {
      this.isGusting = false;
      this.gustIncoming = false;
      this.gustCountdown = 0;
      this.windX = baseX;
      this.windY = baseY;
    }

    this.windKnots = Math.round(Math.hypot(this.windX, this.windY) / 10);
    this.windDirectionLabel = this.windX < -5 ? '◄ W' : this.windX > 5 ? '► E' : 'CALM';
  }

  restoreVisibility(minVisibility = 0.58) {
    if (!this.progressive) {
      return;
    }
    this.visibility = Math.max(this.visibility, minVisibility);
    const ratio = Math.max(0, Math.min(1, (0.92 - this.visibility) / 0.8));
    this.fogElapsed = ratio * this.fogDuration;
    this.fogDensity = 1 - this.visibility;
  }

  update(dt, width, height) {
    this.time += dt;
    if (this.windConfig) {
      this.windTimer += dt;
      this._syncWindState();
    }
    const gustMultiplier = this.isGusting ? 2.1 : this.gustIncoming ? 1.35 : 1.0;
    const activeWindSpeed = this.windSpeed * gustMultiplier;
    const speedMultiplier = this.mode === 'storm' ? 3.2 : 1;
    const windDir = this.windConfig && this.windX > 0 ? 1 : -1;
    const windX = (this.mode === 'storm' ? 55 : 18) * windDir * activeWindSpeed;

    if (this.mode === 'clear') {
      this.visibility = 1.0;
      this.fogDensity = 0;
      this.fogApproaching = false;
    } else if (this.returningFog) {
      const cycle = (Math.sin(this.time * 0.42) + 1) * 0.5;
      this.visibility = 0.4 + cycle * 0.48;
      this.fogDensity = Math.max(0, 1 - this.visibility);
      this.fogApproaching = this.visibility < 0.68 || Math.cos(this.time * 0.42) < -0.4;
    } else if (this.progressive) {
      this.fogElapsed += dt;
      const t = Math.min(1, this.fogElapsed / this.fogDuration);
      const rollWave = Math.sin(this.time * 0.45) * 0.04;
      this.visibility = Math.max(0.12, Math.min(0.95, 0.92 - t * 0.8 + rollWave));
      this.fogDensity = Math.max(0, 1 - this.visibility);
      this.fogApproaching = this.visibility < 0.72;
    } else {
      const baseVis = this.mode === 'storm' ? 0.68 : 0.82;
      const swing = this.mode === 'storm' ? 0.18 : 0.14;
      const wave = Math.sin(this.time * 0.24);
      const waveDerivative = Math.cos(this.time * 0.24);
      this.visibility = Math.max(0.45, Math.min(1, baseVis + wave * swing));
      this.fogDensity = Math.max(0, 1 - this.visibility);
      this.fogApproaching =
        this.visibility < 0.72 || (waveDerivative < -0.45 && this.visibility < 0.82);
    }

    for (const bank of this.fogBanks) {
      bank.x -= bank.speed * this.windSpeed * dt;
      if (bank.x + bank.radiusX < -60) {
        bank.x = width + bank.radiusX + 40;
      }
    }

    for (const flake of this.flakes) {
      flake.y += flake.speed * speedMultiplier * dt;
      flake.x += windX * dt;
      if (flake.y > height) {
        flake.y = -6;
        flake.x = Math.random() * width;
      }
      if (flake.x < 0) {
        flake.x = width;
      }
    }

    for (const streak of this.windStreaks) {
      streak.x += streak.speed * windDir * activeWindSpeed * dt;
      streak.y += Math.sin(this.time * 2.1 + streak.phase) * 9 * dt;
      if (windDir < 0 && streak.x + streak.length < -20) {
        streak.x = width + 40;
        streak.y = (streak.y + 83) % Math.max(200, height - 40);
      } else if (windDir > 0 && streak.x > width + 20) {
        streak.x = -streak.length - 40;
        streak.y = (streak.y + 83) % Math.max(200, height - 40);
      }
    }
  }

  render(ctx, width = 1280, height = 720) {
    ctx.save();

    // Rolling atmospheric fog veil + far-side drifting fog banks
    if (this.fogDensity > 0.04) {
      const veilAlpha = Math.min(0.46, this.fogDensity * 0.54);
      const grad = ctx.createLinearGradient(0, 0, width, 0);
      grad.addColorStop(0, `rgba(234, 245, 255, ${veilAlpha * 0.35})`);
      grad.addColorStop(0.55, `rgba(169, 197, 223, ${veilAlpha * 0.65})`);
      grad.addColorStop(1, `rgba(234, 245, 255, ${veilAlpha * (this.progressive ? 1.15 : 0.8)})`);
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, width, height);

      for (const bank of this.fogBanks) {
        const yBob = bank.y + Math.sin(this.time * 0.6 + bank.phase) * 14;
        const bankGrad = ctx.createRadialGradient(
          bank.x,
          yBob,
          bank.radiusY * 0.2,
          bank.x,
          yBob,
          bank.radiusX
        );
        bankGrad.addColorStop(0, `rgba(234, 245, 255, ${Math.min(0.4, this.fogDensity * 0.48)})`);
        bankGrad.addColorStop(1, 'rgba(234, 245, 255, 0)');
        ctx.fillStyle = bankGrad;
        ctx.beginPath();
        ctx.ellipse(bank.x, yBob, bank.radiusX, bank.radiusY, 0, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // Flowing wind streak particles across all sky levels
    for (const streak of this.windStreaks) {
      ctx.globalAlpha = streak.alpha * (this.mode === 'storm' ? 1.5 : 1);
      ctx.strokeStyle = this.tint;
      ctx.lineWidth = 1.3;
      ctx.beginPath();
      ctx.moveTo(streak.x, streak.y);
      ctx.quadraticCurveTo(
        streak.x + streak.length * 0.5,
        streak.y + Math.sin(this.time * 4 + streak.phase) * 4,
        streak.x + streak.length,
        streak.y
      );
      ctx.stroke();
    }

    if (this.mode !== 'clear') {
      for (const flake of this.flakes) {
        ctx.globalAlpha = flake.alpha;
        if (this.mode === 'storm') {
          ctx.strokeStyle = PALETTE.skyBlue;
          ctx.lineWidth = 1.4;
          ctx.beginPath();
          ctx.moveTo(flake.x, flake.y);
          ctx.lineTo(flake.x - 5 * this.windSpeed, flake.y + 12);
          ctx.stroke();
        } else {
          ctx.fillStyle = this.tint;
          ctx.beginPath();
          ctx.arc(flake.x, flake.y, flake.size * 0.75, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }

    ctx.restore();
  }
}
