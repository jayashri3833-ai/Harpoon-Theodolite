export const Level5 = {
  id: 'level-5',
  name: 'Refraction Spire',
  subtitle: 'Chain consecutive anchor latches across the laser array.',
  worldWidth: 2100,
  worldHeight: 780,
  weather: 'storm',
  spawn: { x: 110, y: 560 },
  goal: { x: 1920, y: 320, width: 56, height: 80 },
  platforms: [
    { x: 40, y: 620, width: 260, height: 48 },
    { x: 760, y: 540, width: 220, height: 40 },
    { x: 1320, y: 460, width: 200, height: 40 },
    { x: 1800, y: 400, width: 240, height: 48 },
  ],
  anchors: [
    { x: 400, y: 340 },
    { x: 630, y: 300 },
    { x: 1140, y: 250 },
    { x: 1660, y: 210 },
  ],
  crystals: [
    { x: 515, y: 390 },
    { x: 1140, y: 360 },
    { x: 1660, y: 310 },
  ],
  viaducts: [
    { x: 615, y: 340, width: 18, height: 220, period: 2.6, dutyCycle: 0.4, phase: 0 },
    { x: 1125, y: 290, width: 18, height: 220, period: 2.6, dutyCycle: 0.4, phase: 1.3 },
  ],
  hazards: [
    { x: 840, y: 526, width: 64, height: 14 },
  ],
};
