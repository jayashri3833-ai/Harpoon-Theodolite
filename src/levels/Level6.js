export const Level6 = {
  id: 'level-6',
  name: 'Zenith Observatory',
  subtitle: 'Reach the summit triangulation beacon.',
  worldWidth: 2200,
  worldHeight: 820,
  weather: 'mist',
  spawn: { x: 110, y: 620 },
  goal: { x: 2020, y: 240, width: 60, height: 84 },
  platforms: [
    { x: 40, y: 680, width: 260, height: 48 },
    { x: 640, y: 580, width: 200, height: 40 },
    { x: 1200, y: 460, width: 200, height: 40 },
    { x: 1920, y: 324, width: 220, height: 48 },
  ],
  anchors: [
    { x: 380, y: 380 },
    { x: 540, y: 320 },
    { x: 1020, y: 270 },
    { x: 1560, y: 200 },
    { x: 1800, y: 150 },
  ],
  crystals: [
    { x: 460, y: 420 },
    { x: 1020, y: 370 },
    { x: 1680, y: 250 },
  ],
  viaducts: [
    { x: 1005, y: 300, width: 18, height: 240, period: 2.5, dutyCycle: 0.42, phase: 0.5 },
    { x: 1545, y: 230, width: 18, height: 240, period: 2.5, dutyCycle: 0.42, phase: 1.75 },
  ],
  hazards: [
    { x: 700, y: 566, width: 64, height: 14 },
    { x: 1260, y: 446, width: 64, height: 14 },
  ],
};
