export const Level4 = {
  id: 'level-4',
  name: 'Meridian Gorge',
  subtitle: 'Ascend staggered cliff ledges under crosswind gusts.',
  worldWidth: 2000,
  worldHeight: 820,
  weather: 'storm',
  spawn: { x: 120, y: 620 },
  goal: { x: 1820, y: 280, width: 56, height: 80 },
  platforms: [
    { x: 40, y: 680, width: 280, height: 48 },
    { x: 520, y: 580, width: 220, height: 40 },
    { x: 980, y: 480, width: 220, height: 40 },
    { x: 1440, y: 380, width: 200, height: 40 },
    { x: 1720, y: 360, width: 220, height: 48 },
  ],
  anchors: [
    { x: 410, y: 360 },
    { x: 860, y: 280 },
    { x: 1320, y: 200 },
    { x: 1660, y: 160 },
  ],
  crystals: [
    { x: 410, y: 480 },
    { x: 860, y: 390 },
    { x: 1320, y: 300 },
  ],
  viaducts: [
    { x: 1310, y: 240, width: 18, height: 200, period: 2.8, dutyCycle: 0.45, phase: 1.1 },
  ],
  hazards: [
    { x: 1050, y: 466, width: 64, height: 14 },
  ],
};
